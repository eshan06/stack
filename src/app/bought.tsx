/**
 * "Did you buy it?" (buyCheck.ts): asked once when the app comes back from a swap's store. Yes
 * records the swap made; when the product swapped away from is in the stack, the pick takes its
 * place there and the Stack tab opens with the new score and Undo, so the stack score and this
 * week's score move together. When it was only scanned, the sheet says the week now counts the
 * pick, with Undo. Not yet, or a tap on the dim, records nothing.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { averageOf, productKey } from '../core/stack';
import { useLog } from '../data/LogState';
import type { SwapChanges } from '../data/scanLog';
import { scanLog } from '../data/scanLogStore';
import { postStackNotice } from '../features/stack/stackNotice';
import { askingBuy, type PendingBuy } from '../features/swaps/buyCheck';
import { boughtCopy } from '../features/swaps/swapCopy';
import { PillButton, TintIcon } from '../ui/components';
import { nav, Redirect } from '../ui/nav';
import { Sheet, SheetLink } from '../ui/Sheet';
import { colors, type, unbounded } from '../ui/theme';
import { Text } from '../ui/Text';

export default function Bought() {
  const log = useLog();
  const [buy] = useState<PendingBuy | null>(askingBuy);
  const [counted, setCounted] = useState<SwapChanges | null>(null);
  const [busy, setBusy] = useState(false);
  if (!buy) return <Redirect href="/" />;

  const inStack = buy.from !== null && log.isInStack(buy.from);
  const copy = boughtCopy(buy.pickName, buy.fromName, inStack);

  const yes = async () => {
    setBusy(true);
    const before = log.stackScore.clean;
    const fromKey = buy.from ? productKey(buy.from) : null;
    const pickKey = productKey(buy.pick);
    const rest = log.stack.filter((e) => e.key !== fromKey && e.key !== pickKey).map((e) => e.scores ?? { clean: null, gains: null });
    const after = averageOf([...rest, buy.pickScores]).clean;
    const changes = await (await scanLog())?.confirmSwap(buy.from, buy.pick).catch(() => null);
    if (!changes) {
      setBusy(false);
      return;
    }
    if (changes.replaced) {
      postStackNotice({
        kind: 'swapped',
        title: 'Swapped in your stack',
        detail: `${buy.pickName}. Stack score ${before ?? 0} → ${after ?? 0}`,
        undo: changes,
        reopen: null,
      });
      void nav.dismissTo('/stack');
      return;
    }
    setCounted(changes);
    setBusy(false);
  };

  if (counted) {
    return (
      <Sheet label="Swap counted" testID="bought-sheet">
        <View style={styles.body}>
          <TintIcon icon="check" color={colors.good} alpha={0.16} size={52} iconSize={24} strokeWidth={2.4} />
          <Text kind="title" style={styles.title} accessibilityRole="header">
            Swap counted.
          </Text>
          <Text kind="body" style={[type.body, styles.text]}>{copy.counted}</Text>
        </View>
        <PillButton label="Done" onPress={() => nav.back()} style={styles.pill} testID="bought-done" />
        <SheetLink
          label="Undo"
          onPress={() => {
            void log.undoChanges(counted).then(() => nav.back());
          }}
          testID="bought-undo"
        />
      </Sheet>
    );
  }

  return (
    <Sheet label={copy.title} testID="bought-sheet">
      <View style={styles.body}>
        <TintIcon icon="swaps" color={colors.good} alpha={0.16} size={52} iconSize={24} strokeWidth={2.2} />
        <Text kind="title" style={styles.title} accessibilityRole="header">
          {copy.title}
        </Text>
        <Text kind="body" style={[type.body, styles.text]}>{copy.body}</Text>
      </View>
      <PillButton label="Yes" disabled={busy} onPress={() => void yes()} style={styles.pill} testID="bought-yes" />
      <SheetLink label="Not yet" onPress={() => nav.back()} testID="bought-not-yet" />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { marginTop: 22, alignItems: 'center' },
  title: { marginTop: 16, ...unbounded(20, 25, -0.2), color: colors.text, textAlign: 'center' },
  text: { marginTop: 8, maxWidth: 300, textAlign: 'center' },
  pill: { marginTop: 28 },
});
