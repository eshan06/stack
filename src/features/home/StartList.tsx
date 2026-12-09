/**
 * Home's "Start your stack" (approved M6 board 8): the kinds picked in onboarding, each opening
 * the scanner in the right mode and ticked once a product of that kind is in the stack. It goes
 * away once every kind picked is in.
 */
import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { kindOf, scanModeFor, showStartList, startList, type Kind } from '../../core/onboarding';
import type { Product } from '../../core/product';
import type { SupplementLabel } from '../../core/supplement';
import { useAccess } from '../../data/Access';
import { useAppState } from '../../data/AppState';
import type { StackEntry } from '../../data/logView';
import { ListCard, SectionHead } from '../stack/parts';
import { CheckRow, KIND_COPY, KindSwatch } from '../onboarding/parts';

const HOW: Record<Kind, string> = {
  powder: 'Scan the tub',
  bar: 'Scan the wrapper',
  shake: 'Scan the bottle or can',
  preworkout: 'Scan it in Supplement mode',
  other: 'Scan it in Supplement mode',
};

export function useStartList(stack: readonly StackEntry[]) {
  const { kinds } = useAccess();
  const { catalog } = useAppState();
  return useMemo(() => {
    const inStack = new Set<Kind>();
    for (const item of stack) {
      const kind =
        item.mode === 'food'
          ? kindOf({ mode: 'food', data: item.row.data as Product }, catalog.rules)
          : kindOf({ mode: 'supplement', data: item.row.data as SupplementLabel }, catalog.rules);
      if (kind) inStack.add(kind);
    }
    const list = startList(kinds, inStack);
    return showStartList(list) ? list : null;
  }, [kinds, stack, catalog.rules]);
}

export function StartList({ list, style }: { list: { kind: Kind; done: boolean }[]; style?: object }) {
  const { setMode } = useAppState();
  const added = list.filter((r) => r.done).length;
  return (
    <View style={style} testID="start-list">
      <SectionHead label="START YOUR STACK" aside={`${added} of ${list.length} added`} />
      <ListCard style={styles.card}>
        {list.map((r, i) => (
          <CheckRow
            key={r.kind}
            first={i === 0}
            lead={<KindSwatch kind={r.kind} />}
            title={KIND_COPY[r.kind].title}
            detail={r.done ? 'In your stack' : HOW[r.kind]}
            on={r.done}
            role="button"
            onPress={
              r.done
                ? undefined
                : () => {
                    setMode(scanModeFor(r.kind));
                    router.push('/scan');
                  }
            }
            testID={`start-${r.kind}`}
          />
        ))}
      </ListCard>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 8 },
});
