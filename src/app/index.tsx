/**
 * Scan: camera, corner brackets and the mascot. A barcode read freezes the frame, locks the
 * brackets and shows the Looking it up sheet until the result is ready.
 * Also opened by the test link stack://lookup/<barcode>, which skips the camera.
 */
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { normalizeBarcode, type NormalizedBarcode } from '../core/barcode';
import { setLastLookup } from '../data/lastLookup';
import { lookupBarcode } from '../data/offClient';
import { BottomFade, NoCameraBackdrop } from '../features/scan/backdrops';
import { CameraOff } from '../features/scan/CameraOff';
import { CameraPermission } from '../features/scan/CameraPermission';
import { LookingItUp, type LookupStep } from '../features/scan/LookingItUp';
import { ScanTopBar } from '../features/scan/ScanTopBar';
import { Brackets } from '../ui/components';
import { ScanMascot } from '../ui/ScanMascot';
import { colors, layout } from '../ui/theme';

const BARCODE_TYPES = ['ean13', 'upc_a', 'upc_e', 'ean8'] as const;

/** Long enough to see the last step tick, short enough to stay inside the 2 second budget. */
const TICK_MS = 150;

type Lookup = { barcode: NormalizedBarcode; step: LookupStep; fromLink: boolean };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ code?: string }>();
  const [permission, requestPermission, getPermission] = useCameraPermissions();
  const [notNow, setNotNow] = useState(false);
  const [torch, setTorch] = useState(false);
  const [focused, setFocused] = useState(true);
  const [lookup, setLookup] = useState<Lookup | null>(null);
  const busy = useRef(false);
  const camera = useRef<CameraView>(null);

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

  const startLookup = useCallback(async (barcode: NormalizedBarcode, fromLink: boolean) => {
    if (busy.current) return;
    busy.current = true;
    if (!fromLink) {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      void camera.current?.pausePreview().catch(() => {});
    }
    setLookup({ barcode, step: 'finding', fromLink });

    const outcome = await lookupBarcode(barcode.code);
    setLastLookup({ barcode, outcome });
    if (outcome.kind === 'scored') {
      setLookup({ barcode, step: 'scoring', fromLink });
      await wait(TICK_MS);
      setLookup({ barcode, step: 'done', fromLink });
      await wait(TICK_MS);
      router.push({ pathname: '/result/[code]', params: { code: barcode.code } });
    } else {
      router.push({ pathname: '/not-found/[code]', params: { code: barcode.code } });
    }
  }, []);

  // The test link: stack://lookup/<barcode> redirects here with ?code=.
  useEffect(() => {
    if (!params.code) return;
    const barcode = normalizeBarcode(params.code);
    router.setParams({ code: undefined });
    // The link is an outside event, like a scan: answering it starts the network lookup,
    // which shows its progress through state.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (barcode) void startLookup(barcode, true);
  }, [params.code, startLookup]);

  const onBarcodeScanned = useCallback(
    (result: BarcodeScanningResult) => {
      if (busy.current) return;
      const barcode = normalizeBarcode(result.data, result.type);
      if (barcode) void startLookup(barcode, false);
    },
    [startLookup],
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

  if (lookup?.fromLink) {
    return (
      <View style={styles.screen}>
        <NoCameraBackdrop />
        <Brackets color={colors.good} style={[styles.frame, { top: frameTop, left: frameLeft }]} />
        <ScanTopBar top={barTop} torchDisabled />
        <BottomFade />
        <LookingItUp barcode={lookup.barcode} step={lookup.step} />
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
      <Brackets
        color={lookup ? colors.good : colors.text}
        style={[styles.frame, { top: frameTop, left: frameLeft }]}
      />
      <ScanTopBar top={barTop} torchOn={torch} onToggleTorch={() => setTorch((on) => !on)} />
      <BottomFade />
      {lookup ? (
        <LookingItUp barcode={lookup.barcode} step={lookup.step} />
      ) : (
        <ScanMascot bottom={insets.bottom + 206} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cameraBase },
  frame: { position: 'absolute' },
});
