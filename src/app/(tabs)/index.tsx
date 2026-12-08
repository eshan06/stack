/**
 * Home (handoff Home A; approved boards 1 and 7a): this week's number over the week strip,
 * which opens Progress, the stack card with the swap that helps most, the tiles and the last
 * three scans. Before anything is scanned it explains the stack instead.
 */
import { router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Card, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { useTabBarSpace } from '../../ui/TabBar';
import { colors, layout, type } from '../../ui/theme';
import { rankedSwaps } from '../../data/logView';
import { useLog } from '../../data/LogState';
import { EmptyStackCard, StackCard, ThisWeekRow, Tile, WeekStrip } from '../../features/home/HomeParts';
import { useSeedLink } from '../../features/home/useSeedLink';
import { useOpenProduct } from '../../features/stack/openProduct';
import { ListCard, NavFade, PROFILE_BUTTON, ProductRow, SectionHead, TabHeader, useHeaderTop } from '../../features/stack/parts';
import { dateLine, formOf, modeWord, products, stackLine, weekEmptyLine, whenLine } from '../../features/stack/stackCopy';

const HOW_IT_WORKS: { icon: IconName; title: string; detail: string }[] = [
  { icon: 'barcode', title: 'Scan what you take', detail: 'Bars, powders, shakes, pre-workouts' },
  { icon: 'plus', title: 'Add it to your stack', detail: 'One tap on any result' },
  { icon: 'stack', title: 'Get one number for the lot', detail: "Plus each week's scans, on Progress" },
];

export default function HomeScreen() {
  const top = useHeaderTop();
  const bottom = useTabBarSpace();
  const log = useLog();
  const seedLink = useSeedLink();
  const openProduct = useOpenProduct();
  const thisWeek = log.progress.weeks[log.progress.weeks.length - 1]?.average ?? null;
  const weekScanned = log.days.some((d) => d.scanned);
  const hasScans = log.scans.length > 0;
  const fix = rankedSwaps(log.stack)[0] ?? null;
  const recent = log.scans.slice(0, 3);
  const weekLabel =
    thisWeek && thisWeek.clean !== null
      ? `This week: ${products(thisWeek.n)} averaged Clean ${thisWeek.clean}. Opens Progress`
      : `This week: ${lowerFirst(weekEmptyLine(weekScanned))}. Opens Progress`;

  return (
    <View style={styles.screen} testID="home">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom }]}>
        <TabHeader date={dateLine(log.today)} title="Your stack" button={PROFILE_BUTTON} />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={weekLabel}
          onPress={() => router.push('/progress')}
          disabled={!hasScans}
          testID="open-progress"
          style={({ pressed }) => [styles.week, pressed && { opacity: 0.7 }]}
        >
          <ThisWeekRow average={thisWeek && thisWeek.n > 0 ? thisWeek : null} scanned={weekScanned} />
          <View style={styles.strip}>
            <WeekStrip days={log.days} today={log.today} />
          </View>
        </Pressable>

        <View style={styles.card}>
          {log.stack.length > 0 ? (
            <StackCard
              average={log.stackScore}
              size={log.stack.length}
              line={log.stackScore.clean === null ? null : stackLine(log.stackScore.clean, log.stack)}
              fix={fix}
              onSwap={() => router.navigate('/swaps')}
            />
          ) : (
            <EmptyStackCard hasScans={hasScans} onScan={() => router.push('/scan')} onPick={() => router.navigate('/stack')} />
          )}
        </View>

        {hasScans ? (
          <>
            <View style={styles.tiles}>
              <Tile value={log.history.scans.length} label="Scans" />
              <Tile value={log.swapsMade} label="Swaps made" />
              <Tile value={log.progress.weeks.length} label={log.progress.weeks.length === 1 ? 'Week' : 'Weeks'} />
            </View>
            <SectionHead
              label="RECENT SCANS"
              link={{ text: 'See all', onPress: () => router.push('/history'), testID: 'see-all-scans' }}
              style={styles.recentHead}
            />
            <ListCard style={styles.list}>
              {recent.map((scan, i) => {
                const product = log.products.get(`${scan.mode}:${scan.code}`);
                if (!product) return null;
                return (
                  <ProductRow
                    key={scan.id}
                    first={i === 0}
                    seed={product.row.brand ?? product.code}
                    form={formOf(product)}
                    title={product.title}
                    detail={`${modeWord(product)} · ${whenLine(scan.at, scan.offset, log.today)}`}
                    score={product.scores?.clean ?? null}
                    onPress={() => openProduct(product)}
                    testID={`recent-${i}`}
                  />
                );
              })}
            </ListCard>
          </>
        ) : (
          <>
            <Text style={[type.label, styles.recentHead]}>HOW IT WORKS</Text>
            <Card style={styles.list}>
              {HOW_IT_WORKS.map((row, i) => (
                <View key={row.title} style={[styles.howRow, i > 0 && styles.divider]}>
                  <TintIcon icon={row.icon} color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
                  <View style={styles.flex}>
                    <Text style={type.rowTitle}>{row.title}</Text>
                    <Text style={type.secondary}>{row.detail}</Text>
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}
      </ScrollView>
      <NavFade />
      {seedLink.seeding || seedLink.failed ? (
        // Development builds only: covers Home while a stack://seed link writes the scan log.
        <View style={styles.seeding} testID={seedLink.failed ? 'seed-failed' : 'seeding'}>
          {seedLink.failed ? <Text style={[type.secondary, styles.seedFailed]}>Seed failed: {seedLink.failed}</Text> : <ActivityIndicator color={colors.muted} />}
        </View>
      ) : null}
    </View>
  );
}

/** "No Clean score yet" as the middle of a sentence: "no Clean score yet". */
function lowerFirst(line: string): string {
  return line.charAt(0).toLowerCase() + line.slice(1);
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  flex: { flex: 1, minWidth: 0 },
  week: { marginTop: 9 },
  strip: { marginTop: 8 },
  card: { marginTop: 16 },
  tiles: { marginTop: 12, flexDirection: 'row', gap: 10 },
  recentHead: { marginTop: 20 },
  list: { marginTop: 8, paddingVertical: 0 },
  howRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  seeding: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  seedFailed: { padding: 24, textAlign: 'center' },
});
