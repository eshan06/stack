/**
 * "Add to stack" on a result (approved boards 6a and 6b, with the captain's fix): a 44 px round
 * button at the top right, clear of the mascot, a plus before and a sage check after. Saving
 * shows "Saved to your stack" with the new score and Undo; tapping the check takes it out again.
 */
import { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { averageOf, type ProductRef, type Scores } from '../../core/stack';
import { Icon } from '../../ui/Icon';
import type { ToastMessage } from '../../ui/Toast';
import { colors, layout, tint } from '../../ui/theme';
import { useLog } from '../../data/LogState';
import { products } from './stackCopy';

export function AddToStackButton({
  product,
  scores,
  onToast,
}: {
  product: ProductRef;
  /** This product's scores, to say what saving it does to the stack score. */
  scores: Scores;
  onToast: (message: ToastMessage | null) => void;
}) {
  const log = useLog();
  const saved = log.isInStack(product);

  const toggle = useCallback(async () => {
    const others = log.stack.filter((e) => !(e.code === product.code && e.mode === product.mode)).map((e) => e.scores ?? { clean: null, gains: null });
    const before = averageOf(saved ? [...others, scores] : others);
    const after = averageOf(saved ? others : [...others, scores]);
    const id = await log.changeStack(product, saved ? 'remove' : 'add');
    if (id === null) return;
    const undo = {
      label: 'Undo',
      onPress: () => {
        onToast(null);
        void log.undoStackChange(id);
      },
    };
    if (saved) {
      onToast({
        title: 'Removed from your stack',
        detail: after.clean === null ? 'Your stack is empty' : `Stack score ${before.clean} → ${after.clean}`,
        icon: 'trash',
        color: colors.muted,
        action: undo,
      });
    } else {
      onToast({
        title: 'Saved to your stack',
        detail: after.clean === null ? products(after.n) : `Stack score ${after.clean} · ${products(after.n)}`,
        icon: 'check',
        color: colors.good,
        action: undo,
      });
    }
  }, [log, product, saved, scores, onToast]);

  if (!log.available) return null;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={saved ? 'In your stack. Remove it' : 'Add to stack'}
      accessibilityState={{ selected: saved }}
      onPress={() => void toggle()}
      hitSlop={4}
      testID={saved ? 'in-stack' : 'add-to-stack'}
      style={({ pressed }) => [styles.button, saved && styles.saved, pressed && { opacity: 0.7 }]}
    >
      <Icon name={saved ? 'check' : 'plus'} size={20} color={saved ? colors.good : colors.text} strokeWidth={2.4} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: layout.iconButton,
    height: layout.iconButton,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  saved: { backgroundColor: tint(colors.good, 0.2) },
});
