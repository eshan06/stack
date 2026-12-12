/**
 * Swaps (approved boards 7, 8c and 8d): one card per stack product that has a cleaner pick,
 * biggest gain to the stack score first. A card opens that product's full swap list. With no
 * stack it points to the Stack tab; when nothing beats the stack it says so and lists it.
 */
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Icon } from '../../ui/Icon';
import { Chevron } from '../../ui/parts';
import { Swatch } from '../../ui/Swatch';
import { useTabBarSpace } from '../../ui/TabBar';
import { colors, fonts, layout, type } from '../../ui/theme';
import { useLog } from '../../data/LogState';
import { rankedSwaps, type StackEntry, type StackSwap } from '../../data/logView';
import { useOpenProduct, useOpenSwaps } from '../../features/stack/openProduct';
import {
  EmptyState,
  ListCard,
  NavFade,
  PROFILE_BUTTON,
  ProductRow,
  scoreColor,
  SectionHead,
  TabHeader,
  useHeaderTop,
} from '../../features/stack/parts';
import { dateLine, entryForm, formOf, modeWord, stackScoreAside } from '../../features/stack/stackCopy';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

/** "A", "A or B", "A, B or C". */
function orList(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} or ${names[names.length - 1]}`;
}

/** "Clean 37 · Gains 71", "Clean 85 · 2 of 5 checks", with the price for a pick. */
function ScoreLine({ clean, rest }: { clean: number | null; rest: string[] }) {
  return (
    <Text kind="body" style={styles.scoreLine} lines={1}>
      {clean !== null ? <Text kind="body" style={{ color: scoreColor(clean), fontFamily: fonts.manrope800 }}>Clean {clean}</Text> : 'No Clean score'}
      {rest.length ? ` · ${rest.join(' · ')}` : ''}
    </Text>
  );
}

function yourDetail(entry: StackEntry): string[] {
  if (entry.mode === 'supplement') {
    const s = entry.scores?.safety;
    return s ? [`${s.passed} of ${s.total} checks`] : [];
  }
  return entry.scores?.gains != null ? [`Gains ${entry.scores.gains}`] : [];
}

function pickDetail(swap: StackSwap): string[] {
  const { pick } = swap;
  const out: string[] = [];
  if (pick.gains) out.push(`Gains ${pick.gains.score}`);
  if (pick.safety) out.push(`${pick.safety.passed} of ${pick.safety.total} checks`);
  out.push(pick.perGram !== null ? `$${pick.perGram.toFixed(2)}/g` : `$${pick.perServing.toFixed(2)}/serving`);
  return out;
}

function SwapCard({ entry, swap, index, onPress }: { entry: StackEntry; swap: StackSwap; index: number; onPress: () => void }) {
  const head = swap.gain > 0 ? `+${swap.gain} TO YOUR STACK SCORE` : 'CLEANER, SAME STACK SCORE';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${head.toLowerCase()}: swap ${entry.title} for ${swap.title}`}
      onPress={onPress}
      testID={`swap-card-${index}`}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.cardHead}>
        <Text kind="label" style={[styles.gain, swap.gain === 0 && { color: colors.muted }]}>{head}</Text>
        <Chevron />
      </View>
      <View style={styles.pair}>
        <Swatch seed={entry.row.brand ?? entry.code} size="small" form={formOf(entry)} />
        <View style={styles.flex}>
          <Text kind="body" style={styles.name} lines={1}>
            {entry.title}
          </Text>
          <ScoreLine clean={entry.scores?.clean ?? null} rest={yourDetail(entry)} />
        </View>
      </View>
      <View style={styles.arrow}>
        <Icon name="down" size={14} color={colors.chevron} strokeWidth={2.2} />
      </View>
      <View style={styles.pair}>
        <Swatch seed={swap.pick.entry.brand} size="small" form={entryForm(swap.pick.entry)} />
        <View style={styles.flex}>
          <Text kind="body" style={styles.name} lines={1}>
            {swap.title}
          </Text>
          <ScoreLine clean={swap.scores.clean} rest={pickDetail(swap)} />
        </View>
      </View>
    </Pressable>
  );
}

export default function SwapsTab() {
  const top = useHeaderTop();
  const bottom = useTabBarSpace();
  const log = useLog();
  const openSwaps = useOpenSwaps();
  const openProduct = useOpenProduct();
  const ranked = rankedSwaps(log.stack);
  const without = log.stack.filter((e) => !e.swap).map((e) => e.title);

  let body;
  if (!log.loaded) body = null;
  else if (log.stack.length === 0) {
    body = (
      <EmptyState
        testID="swaps-empty"
        title="No swaps yet."
        body="Swaps come from your stack. Add what you take and I'll find cleaner picks, cheapest per gram first."
        primary={{ label: 'Go to your stack', onPress: () => nav.navigate('/stack'), testID: 'go-to-stack' }}
      />
    );
  } else if (ranked.length === 0) {
    body = (
      <>
        <EmptyState
          testID="swaps-nothing"
          face="shades"
          title="Nothing to swap."
          body="Nothing I track beats these on both scores. I recheck weekly."
        />
        <SectionHead label="YOUR STACK" aside={stackScoreAside(log.stackScore)} style={styles.stackHead} />
        <ListCard style={styles.list}>
          {log.stack.map((e, i) => (
            <ProductRow
              key={e.key}
              first={i === 0}
              seed={e.row.brand ?? e.code}
              form={formOf(e)}
              title={e.title}
              detail={modeWord(e)}
              score={e.scores?.clean ?? null}
              onPress={() => openProduct(e)}
            />
          ))}
        </ListCard>
      </>
    );
  } else {
    body = (
      <>
        <Text kind="body" style={[type.secondary, styles.lede]}>For your stack, biggest gain first.</Text>
        {ranked.map((entry, i) => (
          <SwapCard key={entry.key} entry={entry} swap={entry.swap} index={i} onPress={() => openSwaps(entry)} />
        ))}
        {without.length ? <Text kind="body" style={[type.secondary, styles.footer]}>No swap to show for {orList(without)}.</Text> : null}
      </>
    );
  }

  return (
    <View style={styles.screen} testID="swaps-tab">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom }]}>
        <TabHeader date={dateLine(log.today)} title="Swaps" button={PROFILE_BUTTON} />
        {body}
      </ScrollView>
      <NavFade />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  flex: { flex: 1, minWidth: 0 },
  lede: { marginTop: 4, marginBottom: 2 },
  card: { marginTop: 10, paddingHorizontal: 14, paddingTop: 12, paddingBottom: 14, borderRadius: 18, backgroundColor: colors.surface },
  cardHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  gain: { fontFamily: fonts.manrope800, fontSize: 12, lineHeight: 16, letterSpacing: 1.68, color: colors.good },
  pair: { marginTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  arrow: { width: 40, alignItems: 'center', marginTop: 6, marginBottom: -4 },
  name: { fontFamily: fonts.manrope800, fontSize: 15, lineHeight: 20, color: colors.text },
  scoreLine: { fontFamily: fonts.manrope600, fontSize: 12, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] },
  footer: { marginTop: 14, paddingHorizontal: 4 },
  stackHead: { marginTop: 30 },
  list: { marginTop: 8, paddingVertical: 0 },
});
