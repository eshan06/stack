/**
 * Home (approved M6 boards 8 and 8b, commit-version board 18): the stack score card with the swap
 * that helps most, whose score opens the score pane (board H08); this week's card (the labels read
 * toward the weekly target, the change from last week, the last eight weeks and the week strip),
 * which opens Progress, the count tiles and the last three scans. Before anything is scanned
 * (board 8) this week's card comes first, then the score card waiting for a first scan and Start
 * your stack.
 */
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';

import { Card, TintIcon } from '../../ui/components';
import type { IconName } from '../../ui/Icon';
import { useTabBarSpace } from '../../ui/TabBar';
import { colors, layout, type } from '../../ui/theme';
import { useAccess } from '../../data/Access';
import { rankedSwaps } from '../../data/logView';
import { useLog } from '../../data/LogState';
import { EmptyStackCard, StackCard, Tile, Tiles, WeekCard } from '../../features/home/HomeParts';
import { countLabel, weekDeltaSpoken, weekTarget } from '../../features/home/homeModel';
import { StartList, useStartList } from '../../features/home/StartList';
import { useSeedLink } from '../../features/home/useSeedLink';
import { useOpenProduct } from '../../features/stack/openProduct';
import { ListCard, NavFade, PROFILE_BUTTON, ProductRow, SectionHead, TabHeader, useHeaderTop } from '../../features/stack/parts';
import { dateLine, formOf, modeWord, products, stackLine, weekEmptyLine, whenLine } from '../../features/stack/stackCopy';
import { nav } from '../../ui/nav';
import { Text } from '../../ui/Text';

const HOW_IT_WORKS: { icon: IconName; title: string; detail: string }[] = [
  { icon: 'barcode', title: 'Scan what you take', detail: 'Bars, powders, shakes, pre-workouts' },
  { icon: 'plus', title: 'Add it to your stack', detail: 'One tap on any result' },
  { icon: 'stack', title: 'Get one number for the lot', detail: "Plus each week's scans, on Progress" },
];

export default function HomeScreen() {
  const top = useHeaderTop();
  const bottom = useTabBarSpace();
  const log = useLog();
  const { weekly } = useAccess();
  const seedLink = useSeedLink();
  const openProduct = useOpenProduct();
  const thisWeek = log.progress.weeks[log.progress.weeks.length - 1]?.average ?? null;
  const weekScanned = log.days.some((d) => d.scanned);
  const hasScans = log.scans.length > 0;
  const fix = rankedSwaps(log.stack)[0] ?? null;
  const recent = log.scans.slice(0, 3);
  const start = useStartList(log.stack);
  const target = weekTarget(log.labelsThisWeek, weekly);
  const weekLabel =
    thisWeek && thisWeek.clean !== null
      ? `This week: ${target ? `${target.spoken}, ` : ''}${products(thisWeek.n)} averaged Clean ${thisWeek.clean}${weekDeltaSpoken(log.progress)}. Opens Progress`
      : `This week: ${target ? `${target.spoken}, ` : ''}${lowerFirst(weekEmptyLine(weekScanned))}. Opens Progress`;
  const weeks = log.progress.weeks.length;

  const weekCard = (
    <WeekCard
      progress={log.progress}
      days={log.days}
      today={log.today}
      hasScans={hasScans}
      target={target}
      label={weekLabel}
      onPress={() => nav.push('/progress')}
    />
  );
  const scoreCard =
    log.stack.length > 0 ? (
      <StackCard
        average={log.stackScore}
        size={log.stack.length}
        line={log.stackScore.clean === null ? null : stackLine(log.stackScore.clean, log.stack)}
        fix={fix}
        onSwap={() => nav.navigate('/swaps')}
        onOpen={() => nav.push('/stack-score')}
      />
    ) : (
      <EmptyStackCard hasScans={hasScans} onScan={() => nav.push('/scan')} onPick={() => nav.navigate('/stack')} />
    );

  return (
    <View style={styles.screen} testID="home">
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, { paddingTop: top, paddingBottom: bottom }]}>
        <TabHeader date={dateLine(log.today)} title="Your stack" button={PROFILE_BUTTON} />

        {hasScans ? (
          <>
            <View style={styles.first}>{scoreCard}</View>
            <View style={styles.weekAfterScore}>{weekCard}</View>
            {start ? <StartList list={start} style={styles.section} /> : null}
            <View style={start ? styles.section : styles.tiles}>
              <Tiles>
                <Tile icon="barcode" color={colors.good} value={log.history.scans.length} label={countLabel(log.history.scans.length, 'Scan')} />
                <Tile icon="swaps" color={colors.caution} value={log.swapsMade} label={countLabel(log.swapsMade, 'Swap')} />
                <Tile icon="chart" color={colors.bad} value={weeks} label={countLabel(weeks, 'Week')} />
              </Tiles>
            </View>
            <SectionHead
              label="RECENT SCANS"
              link={{ text: 'See all', onPress: () => nav.push('/history'), testID: 'see-all-scans' }}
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
            <View style={styles.first}>{weekCard}</View>
            <View style={styles.scoreAfterWeek}>{scoreCard}</View>
            {start ? (
              <StartList list={start} style={styles.startHead} />
            ) : (
              <>
                <Text kind="label" style={[type.label, styles.startHead]}>HOW IT WORKS</Text>
                <Card style={styles.list}>
                  {HOW_IT_WORKS.map((row, i) => (
                    <View key={row.title} style={[styles.howRow, i > 0 && styles.divider]}>
                      <TintIcon icon={row.icon} color={colors.muted} alpha={0.12} size={36} iconSize={18} strokeWidth={2} />
                      <View style={styles.flex}>
                        <Text kind="body" style={type.rowTitle}>{row.title}</Text>
                        <Text kind="body" style={type.secondary}>{row.detail}</Text>
                      </View>
                    </View>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </ScrollView>
      <NavFade />
      {seedLink.seeding || seedLink.failed ? (
        // Development builds only: covers Home while a stack://seed link writes the scan log.
        <View style={styles.seeding} testID={seedLink.failed ? 'seed-failed' : 'seeding'}>
          {seedLink.failed ? <Text kind="body" style={[type.secondary, styles.seedFailed]}>Seed failed: {seedLink.failed}</Text> : <ActivityIndicator color={colors.muted} />}
        </View>
      ) : null}
    </View>
  );
}

/** "No Clean score yet" as the middle of a sentence: "no Clean score yet". */
function lowerFirst(line: string): string {
  return line.charAt(0).toLowerCase() + line.slice(1);
}

// Gaps as the boards set them: 8b puts 18 between the score and week cards and 12 above Recent
// scans; 8 puts 14 between its cards and above Start your stack. The board's 6 between the week
// card and the tiles reads as cramped, so the tiles keep their own 10 px gap there instead.
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  flex: { flex: 1, minWidth: 0 },
  first: { marginTop: 9 },
  weekAfterScore: { marginTop: 18 },
  scoreAfterWeek: { marginTop: 14 },
  tiles: { marginTop: 10 },
  section: { marginTop: 18 },
  recentHead: { marginTop: 12 },
  startHead: { marginTop: 14 },
  list: { marginTop: 8, paddingVertical: 0 },
  howRow: { minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 },
  divider: { borderTopWidth: 1, borderTopColor: colors.line },
  seeding: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  seedFailed: { padding: 24, textAlign: 'center' },
});
