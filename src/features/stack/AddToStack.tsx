/**
 * A result's actions (food and supplement results alike), at the bottom of the screen: "Add to
 * stack" is the main pill, and under it a quieter outlined pill, "Find a better alternative" when
 * the product has swaps, "Scan another" when it has none. Saving goes straight to the Stack tab,
 * with the scanner and the result gone from the way back, and the Stack tab says "Saved to your
 * stack" with the product, the new score and Undo, which takes it out and opens this result
 * again. A product already saved says "In your stack" with a sage check; tapping it takes the
 * product out again, with Undo, and stays on the result.
 */
import { useCallback } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';

import { averageOf, type ProductRef, type Scores } from '../../core/stack';
import { useLog } from '../../data/LogState';
import { OutlinePill, PillButton } from '../../ui/components';
import type { ToastMessage } from '../../ui/Toast';
import { nav } from '../../ui/nav';
import { colors, layout, tintOver } from '../../ui/theme';
import { postStackNotice } from './stackNotice';
import { savedDetail } from './stackCopy';

/** Space between the two pills, as on Share. */
const GAP = 12;

/** The second action under "Add to stack". */
export type ResultAction = { label: string; onPress: () => void; testID: string };

export function ResultActions({
  product,
  name,
  scores,
  onToast,
  other,
  onLayout,
}: {
  product: ProductRef;
  /** The product as the result titles it, for the Stack tab's toast. */
  name: string;
  /** This product's scores, to say what saving it does to the stack score. */
  scores: Scores;
  onToast: (message: ToastMessage | null) => void;
  other: ResultAction;
  /** Reports the actions' height, which grows when large text wraps a label. */
  onLayout: (e: LayoutChangeEvent) => void;
}) {
  const log = useLog();
  const saved = log.isInStack(product);

  const toggle = useCallback(async () => {
    const others = log.stack.filter((e) => !(e.code === product.code && e.mode === product.mode)).map((e) => e.scores ?? { clean: null, gains: null });
    const before = averageOf(saved ? [...others, scores] : others);
    const after = averageOf(saved ? others : [...others, scores]);
    const id = await log.changeStack(product, saved ? 'remove' : 'add');
    if (id === null) return;
    if (saved) {
      onToast({
        title: 'Removed from your stack',
        detail: after.clean === null ? 'Your stack is empty' : `Stack score ${before.clean} → ${after.clean}`,
        icon: 'trash',
        color: colors.muted,
        action: {
          label: 'Undo',
          onPress: () => {
            onToast(null);
            void log.undoStackChange(id);
          },
        },
      });
      return;
    }
    postStackNotice({
      kind: 'saved',
      title: 'Saved to your stack',
      detail: `${name}. ${savedDetail(after, scores.clean !== null, others.length + 1)}`,
      undo: { stackEvents: [id], swap: null },
      reopen: { code: product.code, mode: product.mode },
    });
    // Back from the stack never lands on the scanner or this result again.
    void nav.dismissTo('/stack');
  }, [log, product, name, saved, scores, onToast]);

  // Without the scan log there is no stack to add to, so the other action is the main one.
  if (!log.available) {
    return (
      <View onLayout={onLayout}>
        <PillButton {...other} />
      </View>
    );
  }
  return (
    <View style={styles.actions} onLayout={onLayout}>
      {saved ? (
        <PillButton
          label="In your stack"
          icon="check"
          color={tintOver(colors.good, 0.2, colors.background)}
          labelColor={colors.good}
          selected
          accessibilityLabel="In your stack. Remove it"
          onPress={() => void toggle()}
          testID="in-stack"
        />
      ) : (
        <PillButton label="Add to stack" icon="plus" onPress={() => void toggle()} testID="add-to-stack" />
      )}
      <OutlinePill {...other} />
    </View>
  );
}

/** The actions' height before they are laid out: two one-line pills and the space between. */
export const RESULT_ACTIONS_HEIGHT = layout.pillHeight * 2 + GAP;

/** The fade above a result's actions, the footer's top padding. */
export const RESULT_FADE = 40;

/**
 * Where a result footer's fade turns solid, as a fraction of the footer, so the fade keeps the
 * height it had over one pill (`oneButton`, the fraction then) now that the footer holds two.
 */
export function fadeStop(oneButton: number, actionsHeight: number, bottomPad: number): number {
  return (oneButton * (RESULT_FADE + layout.pillHeight + bottomPad)) / (RESULT_FADE + actionsHeight + bottomPad);
}

const styles = StyleSheet.create({
  actions: { gap: GAP },
});
