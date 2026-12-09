/**
 * The launch intro (approved M6 boards 14b and 14c), the one place stack moves.
 *
 * It draws over the first screen the gate opens (Welcome, the paywall or Home) and starts on the
 * native splash's own frame: the mascot alone on the background, the same size and in the same
 * place (launchPlan.ts), so the splash can hide under it without a jump. Then, once per cold
 * launch, the lid pops, the body gives one shake and the wordmark slides up, and the overlay fades
 * into the screen under it. With Reduce Motion on, nothing moves: the wordmark simply appears.
 * The lid and body are separate layers of the same drawing, so they move on their own while the
 * shadow stays put.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import Svg from 'react-native-svg';
import type { ReactNode } from 'react';

import { MASCOT_PIVOT, MascotBody, MascotFaceArt, MascotLid, MascotShadow } from '../../ui/Mascot';
import { colors, unbounded } from '../../ui/theme';
import {
  HANDOVER_MS,
  LID_LIFT,
  LID_TURN,
  SHAKE,
  SPLASH_VIEWBOX,
  STILL_WORD_MS,
  UNIT,
  WORD_FADE,
  WORD_RISE,
  handoverAt,
  launchMode,
  splashLayout,
  timeline,
  toSplashPoint,
  type LaunchMode,
  type Track,
} from './launchPlan';
import { Text } from '../../ui/Text';

/** Set once the intro has handed over; lives as long as the JavaScript runtime, so a warm resume never replays it. */
let played = false;

const VIEWBOX = `${SPLASH_VIEWBOX.x} ${SPLASH_VIEWBOX.y} ${SPLASH_VIEWBOX.side} ${SPLASH_VIEWBOX.side}`;
// CSS turns each group on the middle of the bottom of its box: the lid on the bottom of its
// collar (70, 50), the body on the middle of its base.
const LID_ORIGIN = toSplashPoint(70, 50);
const BODY_ORIGIN = toSplashPoint(MASCOT_PIVOT.x, MASCOT_PIVOT.y);

/** Runs a board track on a shared value. */
function play(value: SharedValue<number>, track: Track) {
  const { from, delay, steps } = timeline(track);
  const easing = Easing.bezier(...track.easing);
  value.value = from;
  value.value = withDelay(delay, withSequence(...steps.map((step) => withTiming(step.to, { duration: step.ms, easing }))));
}

/**
 * The overlay. `onFirstFrame` runs once its first frame (or, when it has already played, nothing)
 * is on screen: the moment to hide the native splash. `onDone` runs once, when the overlay is gone.
 */
export function LaunchIntro({ onFirstFrame, onDone }: { onFirstFrame: () => void; onDone?: () => void }) {
  const window = useWindowDimensions();
  const [skip] = useState(() => played);
  // Unknown until Reduce Motion answers; the still frame shows meanwhile.
  const [mode, setMode] = useState<LaunchMode | null>(skip ? 'skip' : null);
  const [phase, setPhase] = useState<'playing' | 'leaving' | 'done'>(skip ? 'done' : 'playing');
  const shown = useRef(false);

  const lidLift = useSharedValue(0);
  const lidTurn = useSharedValue(0);
  const shake = useSharedValue(0);
  const wordRise = useSharedValue(0);
  const wordShown = useSharedValue(0);
  const cover = useSharedValue(1);

  const firstFrame = useCallback(() => {
    if (shown.current) return;
    shown.current = true;
    onFirstFrame();
  }, [onFirstFrame]);

  // Nothing to draw: the splash can go now.
  useEffect(() => {
    if (skip) firstFrame();
  }, [skip, firstFrame]);

  useEffect(() => {
    if (skip) return;
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then(
      (reduce) => live && setMode(launchMode(false, reduce)),
      // When the setting can't be read, stay still: the safe side for someone who asked for it.
      () => live && setMode(launchMode(false, true)),
    );
    return () => {
      live = false;
    };
  }, [skip]);

  // Plays the chosen mode once, then hands over: a fade that takes no touches, then nothing.
  useEffect(() => {
    if (mode === null || mode === 'skip') return;
    if (mode === 'intro') {
      play(lidLift, LID_LIFT);
      play(lidTurn, LID_TURN);
      play(shake, SHAKE);
      play(wordRise, WORD_RISE);
      play(wordShown, WORD_FADE);
    }
    const timers = [
      ...(mode === 'still' ? [setTimeout(() => (wordShown.value = 1), STILL_WORD_MS)] : []),
      setTimeout(() => {
        played = true;
        setPhase((now) => (now === 'done' ? now : 'leaving'));
        // A dissolve, not motion, so it stays with Reduce Motion on.
        cover.value = withTiming(0, { duration: HANDOVER_MS, easing: Easing.linear, reduceMotion: ReduceMotion.Never });
      }, handoverAt(mode)),
      setTimeout(() => setPhase('done'), handoverAt(mode) + HANDOVER_MS),
    ];
    return () => timers.forEach(clearTimeout);
  }, [mode, lidLift, lidTurn, shake, wordRise, wordShown, cover]);

  const doneRef = useRef(false);
  useEffect(() => {
    if (phase !== 'done' || doneRef.current) return;
    doneRef.current = true;
    onDone?.();
  }, [phase, onDone]);

  // Leaving mid-intro ends it, so coming back lands on the app, not on the rest of the intro.
  useEffect(() => {
    if (phase === 'done') return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'background') return;
      played = true;
      setPhase('done');
    });
    return () => sub.remove();
  }, [phase]);

  const coverStyle = useAnimatedStyle(() => ({ opacity: cover.value }));
  const bodyStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${shake.value}deg` }] }));
  const lidStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: lidLift.value * UNIT }, { rotate: `${lidTurn.value}deg` }],
  }));
  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordShown.value,
    transform: [{ translateY: wordRise.value }],
  }));

  if (phase === 'done') return null;
  const { left, top, size, wordTop } = splashLayout(window);
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.cover, coverStyle]}
      pointerEvents={phase === 'playing' ? 'auto' : 'none'}
      onLayout={firstFrame}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      testID="launch-intro"
    >
      <View style={[styles.box, { left, top, width: size, height: size }]}>
        <Layer size={size}>
          <MascotShadow />
        </Layer>
        <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [BODY_ORIGIN.x, BODY_ORIGIN.y, 0] }, bodyStyle]}>
          <Animated.View style={[StyleSheet.absoluteFill, { transformOrigin: [LID_ORIGIN.x, LID_ORIGIN.y, 0] }, lidStyle]}>
            <Layer size={size}>
              <MascotLid color={colors.good} />
            </Layer>
          </Animated.View>
          <Layer size={size}>
            <MascotBody />
            <MascotFaceArt face="default" />
          </Layer>
        </Animated.View>
      </View>
      <Animated.View style={[styles.word, { top: wordTop }, wordStyle]}>
        {/* The logo, at the board's size whatever the text size: it is hidden from VoiceOver. */}
        <Text kind="fixed" style={styles.wordmark}>
          stack
        </Text>
      </Animated.View>
    </Animated.View>
  );
}

/** One layer of the mascot, on the splash image's own square, so every layer lines up with it. */
function Layer({ size, children }: { size: number; children: ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox={VIEWBOX} style={StyleSheet.absoluteFill}>
      {children}
    </Svg>
  );
}

const styles = StyleSheet.create({
  cover: { backgroundColor: colors.background },
  box: { position: 'absolute' },
  word: { position: 'absolute', left: 0, right: 0 },
  wordmark: { ...unbounded(26, undefined, -0.52), color: colors.text, textAlign: 'center' },
});
