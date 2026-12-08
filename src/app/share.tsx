/**
 * Show off your stack (handoff BuddyDark-Share): the tilted card with the stack score, then
 * Share to Stories and Challenge a friend. Both capture the card as an image on the phone.
 */
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { IconButton, PillButton } from '../ui/components';
import { colors, fonts, layout } from '../ui/theme';
import { useLog } from '../data/LogState';
import { ShareCard, type CardHandle } from '../features/share/ShareCard';
import { challengeFriend, shareCardImage, shareCardToStories, storiesReady } from '../features/share/sharing';
import { OutlinePill } from '../features/stack/parts';

export default function ShareScreen() {
  const insets = useSafeAreaInsets();
  const log = useLog();
  const card = useRef<CardHandle>(null);
  const [stories, setStories] = useState(false);
  const [busy, setBusy] = useState(false);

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
      <View style={[styles.bar, { top: insets.top + 6 }]}>
        <IconButton icon="close" label="Close" strokeWidth={2.2} onPress={() => router.back()} testID="close-share" />
        <Text style={styles.title} accessibilityRole="header">
          Show off your stack
        </Text>
        <View style={styles.spacer} />
      </View>
      <View style={styles.middle}>
        {score !== null ? <ShareCard ref={card} average={log.stackScore} stack={log.stack} /> : null}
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

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  bar: { position: 'absolute', left: layout.side, right: layout.side, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', zIndex: 1 },
  title: { fontFamily: fonts.manrope800, fontSize: 17, color: colors.text },
  spacer: { width: layout.iconButton },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: 40 },
  buttons: { paddingHorizontal: layout.side, gap: 12 },
});
