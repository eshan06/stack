/**
 * Stack (approved boards 5a to 5c and 8b): the saved products' score, lowest Clean first, each
 * with its best swap. Swipe a row left, or tap Edit, to remove it; the toast says what that did
 * to the score and offers Undo. Share opens the share card. A product saved from its result, or a
 * swap bought, lands here with its own toast and Undo (stackNotice.ts); undoing a save opens that
 * product's result again.
 */
import { useIsFocused } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useTabBarBottom, useTabBarSpace } from '../../ui/TabBar';
import { Toast, useToast } from '../../ui/Toast';
import { colors, layout } from '../../ui/theme';
import { averageOf, productKey } from '../../core/stack';
import { useLog } from '../../data/LogState';
import type { StackEntry } from '../../data/logView';
import { useOpenProduct } from '../../features/stack/openProduct';
import { useStackNotice, type StackNotice } from '../../features/stack/stackNotice';
import { EmptyState, ListCard, NavFade, SectionHead, TabHeader, useHeaderTop } from '../../features/stack/parts';
import { AddRow, StackRow, StackScoreCard } from '../../features/stack/StackParts';
import { dateLine } from '../../features/stack/stackCopy';
import { nav } from '../../ui/nav';

/** Lowest Clean first; products with no Clean score last. */
function lowestFirst(a: StackEntry, b: StackEntry): number {
  const ca = a.scores?.clean ?? Infinity;
  const cb = b.scores?.clean ?? Infinity;
  return ca - cb || a.addedAt - b.addedAt;
}

export default function StackScreen() {
  const top = useHeaderTop();
  const bottom = useTabBarSpace();
  const barBottom = useTabBarBottom();
  const log = useLog();
  const openProduct = useOpenProduct();
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [toast, showToast] = useToast();
  const rows = useMemo(() => [...log.stack].sort(lowestFirst), [log.stack]);

  const remove = useCallback(
    async (entry: StackEntry) => {
      const before = log.stackScore.clean;
      const rest = log.stack.filter((e) => e.key !== entry.key).map((e) => e.scores ?? { clean: null, gains: null });
      const after = averageOf(rest).clean;
      setOpenKey(null);
      const id = await log.changeStack(entry, 'remove');
      if (id === null) return;
      if (rest.length === 0) setEditing(false);
      showToast({
        title: 'Removed from your stack',
        detail: after === null ? 'Your stack is empty' : `Stack score ${before} → ${after}`,
        icon: 'trash',
        color: colors.muted,
        action: {
          label: 'Undo',
          onPress: () => {
            showToast(null);
            void log.undoStackChange(id);
          },
        },
      });
    },
    [log, showToast],
  );

  // A change made elsewhere (a save from a result, a swap bought) says so here, with its Undo.
  const onNotice = useCallback(
    (n: StackNotice) => {
      showToast({
        title: n.title,
        detail: n.detail,
        icon: n.kind === 'swapped' ? 'swaps' : 'check',
        color: colors.good,
        action: {
          label: 'Undo',
          onPress: () => {
            showToast(null);
            void log.undoChanges(n.undo).then(() => {
              const product = n.reopen ? log.products.get(productKey(n.reopen)) : undefined;
              if (product) openProduct(product);
            });
          },
        },
      });
    },
    [log, openProduct, showToast],
  );
  useStackNotice(useIsFocused(), onNotice);

  const addProduct = () => nav.push('/pick');
  const empty = log.loaded && rows.length === 0;

  return (
    <View style={styles.screen} testID="stack">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom + (toast ? 76 : 0) }]}
      >
        <TabHeader
          date={dateLine(log.today)}
          title="Stack"
          button={
            rows.length > 0 && log.stackScore.clean !== null
              ? { icon: 'share', label: 'Share your stack', onPress: () => nav.push('/share'), testID: 'share-stack' }
              : undefined
          }
        />
        {empty ? (
          <EmptyState
            testID="stack-empty"
            title="Nothing saved yet."
            body="Add what you actually take: your protein, your bars, your pre-workout. I average their Clean scores into one number."
            primary={{ label: 'Scan a product', onPress: () => nav.push('/scan'), testID: 'stack-scan' }}
            secondary={log.scans.length > 0 ? { label: 'Pick from your scans', onPress: addProduct, testID: 'stack-pick' } : undefined}
          />
        ) : rows.length > 0 ? (
          <>
            <View style={styles.card}>
              <StackScoreCard average={log.stackScore} />
            </View>
            <SectionHead
              label="LOWEST CLEAN FIRST"
              link={{
                text: editing ? 'Done' : 'Edit',
                onPress: () => {
                  setEditing((e) => !e);
                  setOpenKey(null);
                },
                testID: 'edit-stack',
              }}
              style={styles.sectionHead}
            />
            <ListCard style={styles.list}>
              {rows.map((entry, i) => (
                <StackRow
                  key={entry.key}
                  index={i}
                  entry={entry}
                  first={i === 0}
                  open={editing || openKey === entry.key}
                  onOpen={(key) => {
                    if (!editing) setOpenKey(key);
                  }}
                  onRemove={() => void remove(entry)}
                  onPress={() => openProduct(entry)}
                />
              ))}
              <AddRow first={false} onPress={addProduct} />
            </ListCard>
          </>
        ) : null}
      </ScrollView>
      <NavFade />
      <Toast message={toast} bottom={barBottom + 60 + 12} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  card: { marginTop: 16 },
  sectionHead: { marginTop: 28 },
  list: { marginTop: 10, paddingVertical: 0, overflow: 'hidden' },
});
