/**
 * Scan: camera and corner brackets. A barcode read freezes the frame, locks the
 * brackets and shows the Looking it up sheet until the result is ready. A failed lookup
 * (offline, the API down, Open Food Facts' shared budget used up) keeps the frame frozen
 * and shows the error panel with the barcode saved for one tap.
 * The switch at the bottom picks Food or Supplement lookups; Label opens the label-photo flow.
 * Also opened by the test link stack://lookup/<barcode>, which skips the camera.
 */
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { normalizeBarcode, type NormalizedBarcode } from '../core/barcode';
import { computeClean } from '../core/clean';
import { computeGains, isUnscorable } from '../core/gains';
import { computeSafety } from '../core/safety';
import { lookupProduct, lookupSupplement, type ErrorReason } from '../data/api';
import { track } from '../data/telemetry';
import { useAppState, type ScanMode } from '../data/AppState';
import { scanLog } from '../data/scanLogStore';
import { foodRecord, recordScan, supplementRecord } from '../data/scanRecords';
import { BottomFade, NoCameraBackdrop } from '../features/scan/backdrops';
import { missingParam } from '../features/scan/missing';
import { CameraOff } from '../features/scan/CameraOff';
import { CameraPermission } from '../features/scan/CameraPermission';
import { LookingItUp, type LookupStep } from '../features/scan/LookingItUp';
import { LookupError } from '../features/scan/LookupError';
import { ModeSwitch } from '../features/scan/ModeSwitch';
import { closeScanner, ScanTopBar } from '../features/scan/ScanTopBar';
import { Brackets } from '../ui/components';
import { colors, layout } from '../ui/theme';
import { nav, type Href } from '../ui/nav';

const BARCODE_TYPES = ['ean13', 'upc_a', 'upc_e', 'ean8'] as const;

/** Long enough to see the last step tick, short enough to stay inside the 2 second budget. */
const TICK_MS = 150;

type Lookup = {
  barcode: NormalizedBarcode;
  mode: ScanMode;
  step: LookupStep;
  fromLink: boolean;
  error?: { reason: ErrorReason; retryAt: number | null; visitor?: boolean };
};

/** Pushes once the stack is still, so the lookup's own fade never overlaps the next screen's. */
const goTo = (href: Href) => nav.push(href);

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ code?: string; mode?: string; at?: string }>();
  const handledLink = useRef<string | null>(null);
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [notNow, setNotNow] = useState(false);
  const [torch, setTorch] = useState(false);
  const [focused, setFocused] = useState(true);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const busy = useRef(false);
  const camera = useRef<CameraView>(null);
  const { rules, remember, mode, setMode, rememberSupplement, avoidList } = useAppState();

  // Coming back from a result: scan again.
  const leftScreen = useRef(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      if (leftScreen.current) {
        leftScreen.current = false;
        busy.current = false;
        setLookup(null);
        void camera.current?.resumePreview().catch(() => {});
      }
      return () => {
        leftScreen.current = true;
        setFocused(false);
        setTorch(false);
      };
    }, []),
  );

  // Coming back from Settings: the camera may be on now.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') void getPermission();
    });
    return () => sub.remove();
  }, [getPermission]);

  const startLookup = useCallback(
    async (barcode: NormalizedBarcode, fromLink: boolean, as: ScanMode) => {
      if (busy.current) return;
      busy.current = true;
      if (!fromLink) {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        void camera.current?.pausePreview().catch(() => {});
      }
      setLookup({ barcode, mode: as, step: 'finding', fromLink });
      const code = barcode.code;

      if (as === 'supplement') {
        const found = await lookupSupplement(code);
        switch (found.kind) {
          case 'found': {
            const card = computeSafety(found.label, rules.safety);
            if (!card) {
              track({ name: 'scan', props: { mode: 'supplement', found: false, source: found.source.name, why: 'incomplete' } });
              goTo({ pathname: '/not-found/[code]', params: { code, why: 'incomplete', source: found.source.name, mode: 'supplement' } });
              return;
            }
            track({ name: 'scan', props: { mode: 'supplement', found: true, source: found.source.name } });
            rememberSupplement({ key: code, label: found.label, source: found.source, at: Date.now() });
            void scanLog().then((log) => recordScan(log, supplementRecord(found.label, found.source, card, rules, avoidList)));
            setLookup({ barcode, mode: as, step: 'scoring', fromLink });
            await wait(TICK_MS);
            setLookup({ barcode, mode: as, step: 'done', fromLink });
            await wait(TICK_MS);
            goTo({ pathname: '/supplement/[key]', params: { key: code } });
            return;
          }
          case 'not-found':
            track({ name: 'scan', props: { mode: 'supplement', found: false, why: 'not-found' } });
            goTo({ pathname: '/not-found/[code]', params: { code, mode: 'supplement' } });
            return;
          case 'error': {
            const retryAt = found.retryAfter ? Date.now() + found.retryAfter * 1000 : null;
            setLookup({ barcode, mode: as, step: 'finding', fromLink, error: { reason: found.reason, retryAt, visitor: found.visitor } });
            return;
          }
        }
      }

      const outcome = await lookupProduct(code);
      switch (outcome.kind) {
        case 'found': {
          // The phone scores with its own rules; the API's scores are only for other clients.
          // Numbers that cannot both be right come first; then a record missing what Clean needs.
          const gains = computeGains(outcome.product, rules.gains);
          const clean = computeClean(outcome.product, rules.clean);
          if (isUnscorable(gains) || isUnscorable(clean)) {
            const missing = !isUnscorable(gains) && isUnscorable(clean) ? (clean.unscorable === 'missing-data' ? clean.missing : 'label') : null;
            const why = missing ? 'missing-data' : 'unscorable';
            track({ name: 'scan', props: { mode: 'food', found: false, source: outcome.source.name, why } });
            goTo({
              pathname: '/not-found/[code]',
              params: missing
                ? { code, why, source: outcome.source.name, missing: missingParam(missing), kind: outcome.product.kind ?? 'food' }
                : { code, why },
            });
            return;
          }
          track({ name: 'scan', props: { mode: 'food', found: true, source: outcome.source.name } });
          remember({ product: outcome.product, source: outcome.source, at: Date.now() });
          void scanLog().then((log) => recordScan(log, foodRecord(outcome.product, outcome.source, rules, avoidList)));
          setLookup({ barcode, mode: as, step: 'scoring', fromLink });
          await wait(TICK_MS);
          setLookup({ barcode, mode: as, step: 'done', fromLink });
          await wait(TICK_MS);
          goTo({ pathname: '/result/[code]', params: { code } });
          return;
        }
        case 'incomplete':
          track({ name: 'scan', props: { mode: 'food', found: false, source: outcome.source.name, why: 'incomplete' } });
          goTo({
            pathname: '/not-found/[code]',
            params: { code, why: 'incomplete', source: outcome.source.name },
          });
          return;
        case 'not-found':
          track({ name: 'scan', props: { mode: 'food', found: false, why: 'not-found' } });
          goTo({ pathname: '/not-found/[code]', params: { code } });
          return;
        case 'error': {
          const retryAt = outcome.retryAfter ? Date.now() + outcome.retryAfter * 1000 : null;
          setLookup({ barcode, mode: as, step: 'finding', fromLink, error: { reason: outcome.reason, retryAt, visitor: outcome.visitor } });
        }
      }
    },
    [rules, remember, rememberSupplement, avoidList],
  );

  const retry = useCallback(() => {
    if (!lookup) return;
    busy.current = false;
    void startLookup(lookup.barcode, lookup.fromLink, lookup.mode);
  }, [lookup, startLookup]);

  const scanAnother = useCallback(() => {
    busy.current = false;
    setLookup(null);
    void camera.current?.resumePreview().catch(() => {});
  }, []);

  // The test link stack://lookup/<barcode> lands here with ?code= and a fresh ?at= (see
  // +native-intent.tsx). The params stay put: clearing them would change the navigation state
  // while the screen is still fading in. `at` tells a new link from the one already answered.
  useEffect(() => {
    if (!params.code) return;
    const link = `${params.code}|${params.mode ?? ''}|${params.at ?? ''}`;
    if (handledLink.current === link) return;
    handledLink.current = link;
    const barcode = normalizeBarcode(params.code);
    const as: ScanMode = params.mode === 'supplement' ? 'supplement' : 'food';
    // The link is an outside event, like a scan: answering it starts the network lookup,
    // which shows its progress through state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (barcode) void startLookup(barcode, true, as);
  }, [params.code, params.mode, params.at, startLookup]);

  const onBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (busy.current) return;
      const barcode = normalizeBarcode(result.data, result.type);
      if (barcode) void startLookup(barcode, false, mode);
    },
    [startLookup, mode],
  );

  const onOpenSettings = useCallback(async () => {
    // Never asked yet ("Not now"): the phone's own prompt is the quickest way back.
    if (permission?.canAskAgain) {
      await requestPermission();
      return;
    }
    await Linking.openSettings();
  }, [permission?.canAskAgain, requestPermission]);

  const barTop = insets.top + 6;
  const frameTop = barTop + layout.iconButton + 54;
  const frameLeft = (width - layout.bracketBox.width) / 2;

  const bracketColor = lookup?.error ? 'rgba(167,168,173,0.45)' : lookup ? colors.good : colors.text;
  const sheet = lookup ? (
    lookup.error ? (
      <LookupError
        barcode={lookup.barcode}
        reason={lookup.error.reason}
        retryAt={lookup.error.retryAt}
        visitor={lookup.error.visitor}
        onRetry={retry}
        onScanAnother={scanAnother}
      />
    ) : (
      <LookingItUp
        barcode={lookup.barcode}
        step={lookup.step}
        scoring={lookup.mode === 'supplement' ? 'Running the safety checks' : undefined}
      />
    )
  ) : null;

  if (lookup?.fromLink) {
    return (
      <View style={styles.screen}>
        <NoCameraBackdrop />
        <Brackets color={bracketColor} style={[styles.frame, { top: frameTop, left: frameLeft }]} />
        <ScanTopBar top={barTop} torchDisabled onClose={lookup.error ? closeScanner : undefined} />
        <BottomFade />
        {sheet}
      </View>
    );
  }

  if (!permission) return <View style={styles.screen} />;

  if (!permission.granted) {
    return notNow || !permission.canAskAgain ? (
      <CameraOff onOpenSettings={onOpenSettings} />
    ) : (
      <CameraPermission onAllow={() => void requestPermission()} onNotNow={() => setNotNow(true)} />
    );
  }

  return (
    <View style={styles.screen} testID="scan">
      <CameraView
        ref={camera}
        style={StyleSheet.absoluteFill}
        facing="back"
        active={focused}
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={lookup ? undefined : onBarcodeScanned}
      />
      <Brackets color={bracketColor} style={[styles.frame, { top: frameTop, left: frameLeft }]} />
      <ScanTopBar
        top={barTop}
        torchOn={torch}
        onToggleTorch={() => setTorch((on) => !on)}
        onClose={!lookup || lookup.error ? closeScanner : undefined}
      />
      <BottomFade />
      {lookup ? null : (
        <ModeSwitch
          mode={mode}
          onMode={setMode}
          onLabel={() => nav.push('/label/capture')}
          bottom={Math.max(insets.bottom, 16) + 42}
        />
      )}
      {sheet}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cameraBase },
  frame: { position: 'absolute' },
});
