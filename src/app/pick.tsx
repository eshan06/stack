/**
 * Add a product to the stack: scan one, or pick from what this phone has scanned, newest first.
 * A tap adds or removes the product, with the same toast and Undo as a result screen.
 */
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { averageOf, productKey } from '../core/stack';
import { PillButton } from '../ui/components';
import { Icon } from '../ui/Icon';
import { Page } from '../ui/Page';
import { Toast, useToast } from '../ui/Toast';
import { colors, tint, type } from '../ui/theme';
import { useLog } from '../data/LogState';
import type { LoggedProduct } from '../data/logView';
import { ListCard, ProductRow } from '../features/stack/parts';
import { formOf, modeWord, savedDetail, whenLine } from '../features/stack/stackCopy';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function PickScreen() {
  const insets = useSafeAreaInsets();
  const log = useLog();
  const [toast, showToast] = useToast();

  /** Each scanned product once, at its latest scan. */
  const scanned = useMemo(() => {
    const seen = new Set<string>();
    const out: { product: LoggedProduct; at: number; offset: number }[] = [];
    for (const scan of log.scans) {
      const key = productKey(scan);
      const product = log.products.get(key);
      if (seen.has(key) || !product || !product.scores) continue;
      seen.add(key);
      out.push({ product, at: scan.at, offset: scan.offset });
    }
    return out;
  }, [log.scans, log.products]);

  const toggle = async (product: LoggedProduct) => {
    const saved = log.isInStack(product);
    const others = log.stack.filter((e) => e.key !== product.key).map((e) => e.scores ?? { clean: null, gains: null });
    const mine = product.scores ?? { clean: null, gains: null };
    const before = averageOf(saved ? [...others, mine] : others);
    const after = averageOf(saved ? others : [...others, mine]);
    const id = await log.changeStack(product, saved ? 'remove' : 'add');
    if (id === null) return;
    const action = {
      label: 'Undo',
      onPress: () => {
        showToast(null);
        void log.undoStackChange(id);
      },
    };
    showToast(
      saved
        ? {
            title: 'Removed from your stack',
            detail: after.clean === null ? 'Your stack is empty' : `Stack score ${before.clean} → ${after.clean}`,
            icon: 'trash',
            color: colors.muted,
            action,
          }
        : {
            title: 'Saved to your stack',
            detail: savedDetail(after, mine.clean !== null, others.length + 1),
            icon: 'check',
            color: colors.good,
            action,
          },
    );
  };

  return (
    <View style={styles.screen}>
      <Page title="Add a product" back="Back" testID="pick">
        <PillButton label="Scan a product" icon="barcode" onPress={() => nav.push('/scan')} style={styles.scan} testID="pick-scan" />
        {scanned.length > 0 ? (
          <>
            <Text kind="label" style={[type.label, styles.label]}>FROM YOUR SCANS</Text>
            <ListCard style={styles.list}>
              {scanned.map(({ product, at, offset }, i) => {
                const saved = log.isInStack(product);
                return (
                  <ProductRow
                    key={product.key}
                    first={i === 0}
                    seed={product.row.brand ?? product.code}
                    form={formOf(product)}
                    title={product.title}
                    detail={`${modeWord(product)} · ${whenLine(at, offset, log.today)}`}
                    label={`${product.title}. ${saved ? 'In your stack. Remove it' : 'Add to stack'}`}
                    onPress={() => void toggle(product)}
                    testID={`pick-${i}`}
                    chevron={false}
                    right={
                      <View style={[styles.mark, saved && styles.saved]}>
                        <Icon name={saved ? 'check' : 'plus'} size={18} color={saved ? colors.good : colors.text} strokeWidth={2.4} />
                      </View>
                    }
                  />
                );
              })}
            </ListCard>
          </>
        ) : null}
      </Page>
      <Toast message={toast} bottom={Math.max(insets.bottom, 16) + 8} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  scan: { marginTop: 20 },
  label: { marginTop: 28 },
  list: { marginTop: 8, paddingVertical: 0 },
  mark: { width: 36, height: 36, borderRadius: 999, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  saved: { backgroundColor: tint(colors.good, 0.2) },
});
