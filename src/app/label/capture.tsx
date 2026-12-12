/**
 * Label photo (approved designs 3a to 3c): two photos, the facts panel and then the ingredient
 * list, from the camera or the photo library. The phone reads the text itself; only that text
 * goes to stack, which sorts it into fields for the person to check. The photos are deleted
 * once the label is checked or the flow is left.
 * Opened from Not found yet with the barcode, or from Scan's Label switch without one.
 */
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatBarcode, normalizeBarcode } from '../../core/barcode';
import { readLabelText, type ErrorReason } from '../../data/api';
import { useAppState } from '../../data/AppState';
import { deletePhotos, readPhoto } from '../../features/label/photos';
import { BottomFade } from '../../features/scan/backdrops';
import { StepMark } from '../../features/scan/LookingItUp';
import { Brackets, Card, IconButton, PillButton, TintIcon } from '../../ui/components';
import { Icon, type IconName } from '../../ui/Icon';
import { colors, fonts, layout, pillBox, type } from '../../ui/theme';
import { canReadText } from '../../../modules/label-text';
import { nav } from '../../ui/nav';
import { Text, useAccessibilityText } from '../../ui/Text';

type Shot = 'panel' | 'ingredients';
type Stage = 'text' | 'sorting' | 'ready';
type Failure = { title: string; detail: string; retry: boolean };

const SHOTS: Record<Shot, { title: string; sub: string; frame: { width: number; height: number; top: number }; tips: { icon: IconName; title: string; detail: string }[] }> = {
  panel: {
    title: 'Facts panel',
    sub: 'Photo 1 of 2',
    frame: { width: 230, height: 314, top: 52 },
    tips: [
      { icon: 'sun', title: 'Glare hides numbers', detail: 'Tilt the tub until the shine is off' },
      { icon: 'flashOff', title: 'Flash stays off', detail: 'Light from the side reads best' },
    ],
  },
  ingredients: {
    title: 'Ingredient list',
    sub: 'Photo 2 of 2',
    frame: { width: 326, height: 196, top: 108 },
    tips: [
      { icon: 'text', title: 'Every word, in one photo', detail: 'From “Ingredients” to the last one' },
      { icon: 'sun', title: 'Curved tub?', detail: 'Turn it so the list faces you flat' },
    ],
  },
};

const FAILURE: Record<ErrorReason, Failure> = {
  offline: { title: "You're offline", detail: 'The text is read. Connect to sort it into fields.', retry: true },
  down: { title: "stack isn't answering", detail: 'The text is read. Try again in a moment.', retry: true },
  busy: { title: 'Lots of labels right now', detail: 'Try again in a minute.', retry: true },
};

/** The four dim panels around the frame, so the label inside stays bright. */
function Dim({ left, top, width, height }: { left: number; top: number; width: number; height: number }) {
  const dim = { position: 'absolute', backgroundColor: 'rgba(12,12,14,0.55)' } as const;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[dim, { left: 0, right: 0, top: 0, height: top }]} />
      <View style={[dim, { left: 0, right: 0, top: top + height, bottom: 0 }]} />
      <View style={[dim, { left: 0, width: left, top, height }]} />
      <View style={[dim, { left: left + width, right: 0, top, height }]} />
    </View>
  );
}

function Progress({ shot }: { shot: Shot }) {
  const seg = (name: string, state: 'done' | 'now' | 'next') => (
    <View style={styles.seg}>
      <View style={[styles.segBar, { backgroundColor: state === 'done' ? colors.good : state === 'now' ? colors.text : colors.line }]} />
      <View style={styles.segLabel}>
        {state === 'done' ? <Icon name="check" size={13} color={colors.good} strokeWidth={3} /> : null}
        <Text kind="body" style={[styles.segText, state === 'next' && { color: colors.muted }]}>{name}</Text>
      </View>
    </View>
  );
  return (
    <View style={styles.progress} accessibilityLabel={shot === 'panel' ? 'Photo 1 of 2' : 'Photo 2 of 2'}>
      {seg('Facts panel', shot === 'panel' ? 'now' : 'done')}
      {seg('Ingredient list', shot === 'panel' ? 'next' : 'now')}
    </View>
  );
}

function StepRow({ state, text }: { state: 'done' | 'now' | 'next'; text: string }) {
  return (
    <View style={styles.step}>
      <StepMark state={state} />
      <Text kind="body" style={[styles.stepText, state === 'next' && { color: colors.muted }]}>{text}</Text>
    </View>
  );
}

/** The shutter's size. */
const SHUTTER = 84;

/** What sits under the frame: a plain block, or one that scrolls when it has a bottom to stop at. */
function BelowFrame({ scroll, style, children }: { scroll: boolean; style: StyleProp<ViewStyle>; children: ReactNode }) {
  if (!scroll) return <View style={style}>{children}</View>;
  return (
    <ScrollView style={style} contentContainerStyle={styles.belowScroll} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  );
}

export default function LabelCapture() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const big = useAccessibilityText();
  const params = useLocalSearchParams<{ code?: string }>();
  const barcode = params.code ? normalizeBarcode(params.code) : null;
  const { setPendingLabel } = useAppState();
  const [permission, requestPermission] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [shot, setShot] = useState<Shot>('panel');
  const [photos, setPhotos] = useState<{ panel?: string; ingredients?: string }>({});
  const [stage, setStage] = useState<Stage | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [torch, setTorch] = useState(false);
  const [taking, setTaking] = useState(false);
  const handedOff = useRef(false);
  const kept = useRef(photos);
  useEffect(() => {
    kept.current = photos;
  }, [photos]);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  // Leaving without checking a label: the photos go.
  useEffect(
    () => () => {
      if (!handedOff.current) deletePhotos(kept.current.panel, kept.current.ingredients);
    },
    [],
  );

  const read = useCallback(
    async (panel: string, ingredients: string) => {
      setFailure(null);
      setStage('text');
      let text: { panel: string; ingredients: string };
      try {
        text = { panel: await readPhoto(panel), ingredients: await readPhoto(ingredients) };
      } catch {
        setFailure({ title: "Couldn't read the photos", detail: 'Take them again, close and in focus.', retry: false });
        return;
      }
      if (text.panel.trim().length < 20) {
        setFailure({ title: 'No facts panel in that photo', detail: 'Take it again with the whole panel in the frame.', retry: false });
        return;
      }
      setStage('sorting');
      const outcome = await readLabelText(text);
      if (outcome.kind === 'unreadable') {
        setFailure({ title: "That doesn't look like a facts panel", detail: 'Take it again with the whole panel in the frame.', retry: false });
        return;
      }
      if (outcome.kind === 'error') {
        setFailure(FAILURE[outcome.reason]);
        return;
      }
      setStage('ready');
      handedOff.current = true;
      setPendingLabel({ code: barcode?.code ?? null, photos: { panel, ingredients }, draft: outcome.draft });
      nav.replace('/label/check');
    },
    [barcode?.code, setPendingLabel],
  );

  const accept = useCallback(
    (uri: string) => {
      if (shot === 'panel') {
        setPhotos((p) => ({ ...p, panel: uri }));
        setShot('ingredients');
        return;
      }
      const panel = kept.current.panel!;
      setPhotos((p) => ({ ...p, ingredients: uri }));
      void read(panel, uri);
    },
    [shot, read],
  );

  const takePhoto = useCallback(async () => {
    if (taking || !camera.current) return;
    setTaking(true);
    try {
      const photo = await camera.current.takePictureAsync({ quality: 0.9 });
      if (photo?.uri) accept(photo.uri);
    } catch (e) {
      console.warn('photo failed', e);
    } finally {
      setTaking(false);
    }
  }, [taking, accept]);

  const pickPhoto = useCallback(async () => {
    const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (!picked.canceled && picked.assets[0]?.uri) accept(picked.assets[0].uri);
  }, [accept]);

  const retake = useCallback(() => {
    deletePhotos(kept.current.panel, kept.current.ingredients);
    setPhotos({});
    setStage(null);
    setFailure(null);
    setShot('panel');
  }, []);

  const retakePanel = useCallback(() => {
    deletePhotos(kept.current.panel);
    setPhotos((p) => ({ ...p, panel: undefined }));
    setShot('panel');
  }, []);

  const spec = SHOTS[shot];
  const barTop = insets.top + 6;
  const frame = { width: spec.frame.width, height: spec.frame.height, left: (width - spec.frame.width) / 2, top: barTop + spec.frame.top };
  const reading = stage !== null || failure !== null;
  const cameraOn = !!permission?.granted && canReadText;

  return (
    <View style={styles.screen} testID="label-capture">
      {cameraOn ? (
        <CameraView ref={camera} style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} active={!reading} />
      ) : null}
      {reading && photos.ingredients ? (
        <Image source={{ uri: photos.ingredients }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : null}
      <Dim {...frame} />
      <Brackets color={reading && !failure ? colors.good : colors.text} width={frame.width} height={frame.height} arm={36} style={{ position: 'absolute', left: frame.left, top: frame.top }} />
      <BottomFade />

      <View style={[styles.topBar, { top: barTop }]}>
        <IconButton icon="close" label="Close" strokeWidth={2.2} onPress={() => nav.back()} testID="capture-close" />
        <View style={styles.title}>
          <Text kind="body" style={type.rowTitle} accessibilityRole="header">
            {spec.title}
          </Text>
          <Text kind="body" style={styles.sub}>{spec.sub}</Text>
        </View>
        <IconButton
          icon={torch ? 'flash' : 'flashOff'}
          label={torch ? 'Flash is on. Turn it off' : 'Flash is off. Turn it on'}
          onPress={cameraOn && !reading ? () => setTorch((on) => !on) : undefined}
          disabled={!cameraOn || reading}
        />
      </View>

      {reading ? null : (
        <>
          {/* At the accessibility sizes the tips outgrow the room above the shutter, so they
              scroll between the frame and the shutter instead of running under it. */}
          <BelowFrame scroll={big} style={[styles.below, { top: barTop + 380 }, big && { bottom: insets.bottom + 10 + SHUTTER + 12 }]}>
            <Progress shot={shot} />
            <Card style={styles.tips}>
              {spec.tips.map((tip, i) => (
                <View key={tip.title} style={[styles.tip, i > 0 && styles.divider]}>
                  <TintIcon icon={tip.icon} color={colors.muted} alpha={0.12} size={34} iconSize={17} strokeWidth={2} />
                  <View style={styles.text}>
                    <Text kind="body" style={type.rowTitle}>{tip.title}</Text>
                    <Text kind="body" style={type.secondary}>{tip.detail}</Text>
                  </View>
                </View>
              ))}
            </Card>
            <View style={styles.privacy}>
              <Icon name="lock" size={14} color={colors.muted} strokeWidth={2.2} />
              <Text kind="body" style={type.secondary}>
                {cameraOn ? 'The photo stays on this phone.' : 'No camera here. Choose a photo instead.'}
              </Text>
            </View>
          </BelowFrame>

          <View style={[styles.shutterRow, { bottom: insets.bottom + 10 }]}>
            {shot === 'ingredients' && photos.panel ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Photo 1, the facts panel. Retake" onPress={retakePanel} style={styles.thumb} testID="retake-panel">
                <Image source={{ uri: photos.panel }} style={StyleSheet.absoluteFill} />
                <View style={styles.thumbCheck}>
                  <Icon name="check" size={11} color={colors.ink} strokeWidth={3.4} />
                </View>
              </Pressable>
            ) : (
              <IconButton icon="image" label="Choose a photo instead" size={52} onPress={() => void pickPhoto()} testID="choose-photo" />
            )}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Take photo"
              accessibilityState={{ disabled: !cameraOn || taking }}
              disabled={!cameraOn || taking}
              onPress={() => void takePhoto()}
              style={({ pressed }) => [styles.shutter, (!cameraOn || pressed) && { opacity: 0.5 }]}
              testID="take-photo"
            >
              <View style={styles.shutterInner} />
            </Pressable>
            {shot === 'ingredients' ? (
              <IconButton icon="image" label="Choose a photo instead" size={52} onPress={() => void pickPhoto()} testID="choose-photo" />
            ) : (
              <View style={styles.spacer} />
            )}
          </View>
        </>
      )}

      {reading ? (
        <View accessibilityRole="summary" accessibilityLiveRegion="polite" style={[styles.sheet, { paddingBottom: insets.bottom + 30 }]} testID="reading-label">
          <View style={styles.headRow}>
            <Text kind="label" style={type.label}>{failure ? 'NOT READ YET' : 'READING THE LABEL'}</Text>
            <View style={styles.chip}>
              <Text kind="body" style={styles.chipText}>2 PHOTOS</Text>
            </View>
          </View>
          <Text kind="title" style={styles.code}>{barcode ? formatBarcode(barcode) : 'No barcode'}</Text>
          {failure ? (
            <View style={styles.steps}>
              <Text kind="body" style={type.rowTitle}>{failure.title}</Text>
              <Text kind="body" style={[type.secondary, { marginTop: 2 }]}>{failure.detail}</Text>
              {failure.retry ? (
                <PillButton label="Try again" onPress={() => void read(photos.panel!, photos.ingredients!)} style={styles.pill} testID="read-again" />
              ) : null}
              <PillButton
                label="Retake the photos"
                icon="camera"
                color={failure.retry ? colors.surface2 : colors.text}
                onPress={retake}
                style={failure.retry ? styles.pillSecond : styles.pill}
                testID="retake-photos"
              />
            </View>
          ) : (
            <View style={styles.steps}>
              <StepRow state={stage === 'text' ? 'now' : 'done'} text="Text read on this phone" />
              <StepRow state={stage === 'sorting' ? 'now' : stage === 'text' ? 'next' : 'done'} text="Sorting it into fields" />
              <StepRow state={stage === 'ready' ? 'done' : 'next'} text="Ready for you to check" />
            </View>
          )}
          <View style={styles.sheetPrivacy}>
            <Icon name="lock" size={14} color={colors.muted} strokeWidth={2.2} />
            <Text kind="body" style={type.secondary}>Only the text goes to stack. The photos stay here.</Text>
          </View>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.cameraBase },
  topBar: { position: 'absolute', left: layout.side, right: layout.side, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { alignItems: 'center' },
  sub: { fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16, color: colors.muted, fontVariant: ['tabular-nums'] },
  below: { position: 'absolute', left: layout.side, right: layout.side },
  belowScroll: { paddingBottom: 8 },
  progress: { flexDirection: 'row', gap: 10 },
  seg: { flex: 1, minWidth: 0 },
  segBar: { height: 4, borderRadius: 999 },
  segLabel: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 5 },
  segText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text },
  tips: { marginTop: 30 },
  tip: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 56 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  text: { flex: 1, minWidth: 0 },
  privacy: { marginTop: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  shutterRow: { position: 'absolute', left: 36, right: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  shutter: { width: SHUTTER, height: SHUTTER, borderRadius: 999, borderWidth: 4, borderColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 66, height: 66, borderRadius: 999, backgroundColor: colors.text },
  spacer: { width: 52, height: 52 },
  thumb: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden', borderWidth: 2, borderColor: colors.good, backgroundColor: colors.surface },
  thumbCheck: { position: 'absolute', right: 3, bottom: 3, width: 18, height: 18, borderRadius: 999, backgroundColor: colors.good, alignItems: 'center', justifyContent: 'center' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingTop: 22,
    paddingHorizontal: layout.side,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: colors.surface,
  },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  chip: { ...pillBox(24, { fontSize: 12 }), paddingHorizontal: 10, borderRadius: 999, backgroundColor: colors.surface2, justifyContent: 'center' },
  chipText: { fontFamily: fonts.manrope800, fontSize: 12, color: colors.muted },
  code: { marginTop: 6, fontFamily: fonts.manrope800, fontSize: 22, lineHeight: 30, letterSpacing: 0.88, color: colors.text, fontVariant: ['tabular-nums'] },
  steps: { marginTop: 14, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  stepText: { fontFamily: fonts.manrope700, fontSize: 15, color: colors.text },
  sheetPrivacy: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  pill: { marginTop: 14 },
  pillSecond: { marginTop: 10 },
});
