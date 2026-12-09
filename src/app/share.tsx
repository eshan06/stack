/**
 * Show off your stack (handoff BuddyDark-Share): the tilted card with the stack score, then
 * Share to Stories and Challenge a friend. Both capture the card as an image on the phone.
 */
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { IconButton, OutlinePill, PillButton } from '../ui/components';
import { colors, fonts, layout } from '../ui/theme';
import { useLog } from '../data/LogState';
import { SHOT_HEIGHT, ShareCard, type CardHandle } from '../features/share/ShareCard';
import { challengeFriend, shareCardImage, shareCardToStories, storiesReady } from '../features/share/sharing';
import { nav } from '../ui/nav';
import { Text, useAccessibilityText } from '../ui/Text';

export default function ShareScreen() {
  const insets = useSafeAreaInsets();
  const log = useLog();
  const card = useRef<CardHandle>(null);
  const [stories, setStories] = useState(false);
  const [busy, setBusy] = useState(false);
  const fit = useCardFit(insets.top);

  useEffect(() => {
    void storiesReady().then(setStories);
  }, []);

  const withImage = async (send: (uri: string) => Promise<void>) => {
    if (busy || !card.current) return;
    setBusy(true);
    try {
      const uri = await captureRef(card, { format: 'png', quality: 1, result: 'tmpfile' });
      await send(uri);
    } catch {
      // The person closed the sheet, or capture failed: nothing to undo.
    } finally {
      setBusy(false);
    }
  };

  const score = log.stackScore.clean;
  return (
    <View style={styles.screen} testID="share">
      <View style={[styles.bar, { top: insets.top + 6 }]} onLayout={fit.onBar}>
        <IconButton icon="close" label="Close" strokeWidth={2.2} onPress={() => nav.back()} testID="close-share" />
        <Text kind="title" style={styles.title} accessibilityRole="header">
          Show off your stack
        </Text>
        <View style={styles.spacer} />
      </View>
      <View style={[styles.middle, fit.middle]} onLayout={fit.onMiddle}>
        {score !== null ? (
          <View style={fit.card}>
            <ShareCard ref={card} average={log.stackScore} stack={log.stack} />
          </View>
        ) : null}
      </View>
      <View style={[styles.buttons, { paddingBottom: Math.max(insets.bottom - 4, 16) + 14 }]}>
        <PillButton
          label={stories ? 'Share to Stories' : 'Share image'}
          disabled={busy || score === null}
          onPress={() => void withImage(stories ? shareCardToStories : shareCardImage)}
          testID="share-stories"
        />
        <OutlinePill label="Challenge a friend" onPress={() => score !== null && void withImage((uri) => challengeFriend(uri, score))} testID="challenge" />
      </View>
    </View>
  );
}

/**
 * At the accessibility sizes the title and the buttons grow and leave the card less room than its
 * picture needs, so the card shrinks, as a picture would, to fit between them. The shared image
 * keeps its full size: the scale is on the view around the one captured.
 */
function useCardFit(safeTop: number) {
  const big = useAccessibilityText();
  const [bar, setBar] = useState(0);
  const [middle, setMiddle] = useState(0);
  if (!big) return { onBar: undefined, onMiddle: undefined, middle: null, card: null };
  const top = safeTop + 6 + bar + 12;
  const scale = middle > 0 ? Math.min(1, (middle - top - 12) / SHOT_HEIGHT) : 1;
  return {
    onBar: (e: LayoutChangeEvent) => setBar(e.nativeEvent.layout.height),
    onMiddle: (e: LayoutChangeEvent) => setMiddle(e.nativeEvent.layout.height),
    middle: { paddingTop: top },
    card: { transform: [{ scale }] },
  };
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { position: 'absolute', left: layout.side, right: layout.side, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 1 },
  title: { fontFamily: fonts.manrope800, fontSize: 17, color: colors.text },
  spacer: { width: layout.iconButton },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  buttons: { paddingHorizontal: layout.side, gap: 12 },
});
