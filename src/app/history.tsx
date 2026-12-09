/**
 * Scan history (approved boards 3a, 3b and 8e). With no week, every scan grouped by day, newest
 * first. With ?week=<its Sunday>, the products that week's score averaged: each once, a repeat
 * marked "counted once", and one swapped away from shown with both scores.
 */
import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedScrollHandler, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { productKey } from '../core/stack';
import { clockTime, localDay, weekAt, weekRange, weekdayShort, type Day } from '../core/weeks';
import { Icon } from '../ui/Icon';
import { colors, fonts, layout, type, unbounded } from '../ui/theme';
import { useLog } from '../data/LogState';
import type { LoggedProduct } from '../data/logView';
import type { ScanRow } from '../data/scanLog';
import { useOpenProduct } from '../features/stack/openProduct';
import { EmptyState, ListCard, ProductRow, Score, scoreColor } from '../features/stack/parts';
import { dayHeading, formOf, modeWord, products } from '../features/stack/stackCopy';
import { SCRIM, SwapTopBar, useBarBottom } from '../features/swaps/SwapParts';
import { TopScrim } from '../ui/TopScrim';
import { nav } from '../ui/nav';
import { Text } from '../ui/Text';

export default function HistoryScreen() {
  const { week } = useLocalSearchParams<{ week?: string }>();
  const insets = useSafeAreaInsets();
  const barBottom = useBarBottom();
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const padding = { paddingTop: barBottom + 12, paddingBottom: Math.max(insets.bottom, 16) + 24 };
  return (
    <View style={styles.screen} testID={week ? 'history-week' : 'history'}>
      {week ? (
        <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false} contentContainerStyle={[styles.content, padding]}>
          <WeekList week={week as Day} />
        </Animated.ScrollView>
      ) : (
        <AllScans onScroll={onScroll} padding={padding} />
      )}
      <TopScrim scrollY={scrollY} height={barBottom + SCRIM.extra} solid={SCRIM.solid} fadeOver={SCRIM.fadeOver} />
      <SwapTopBar title={week ? weekRange(week as Day) : 'Scan history'} back="Back" />
    </View>
  );
}

type DayGroup = { day: Day; scans: ScanRow[] };

/** Every scan by day, newest first. A list that draws only the days on screen, for long logs. */
function AllScans({ onScroll, padding }: { onScroll: ReturnType<typeof useAnimatedScrollHandler>; padding: { paddingTop: number; paddingBottom: number } }) {
  const log = useLog();
  const open = useOpenProduct();
  const days = useMemo(() => {
    const out: DayGroup[] = [];
    for (const scan of log.scans) {
      const day = localDay(scan.at, scan.offset);
      const last = out[out.length - 1];
      if (last?.day === day) last.scans.push(scan);
      else out.push({ day, scans: [scan] });
    }
    return out;
  }, [log.scans]);

  return (
    <Animated.FlatList
      data={log.loaded ? days : []}
      keyExtractor={(d) => d.day}
      onScroll={onScroll}
      scrollEventThrottle={16}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.content, padding]}
      initialNumToRender={4}
      windowSize={7}
      ListEmptyComponent={
        log.loaded ? (
          <EmptyState
            testID="history-empty"
            title="Nothing scanned yet."
            body="Every scan lands here, newest first. It stays on this phone."
            primary={{ label: 'Scan something', onPress: () => nav.push('/scan'), testID: 'history-scan' }}
          />
        ) : undefined
      }
      renderItem={({ item: { day, scans }, index }) => (
        <View style={index > 0 && styles.dayGap}>
          <Text kind="label" style={type.label}>{dayHeading(day, log.today)}</Text>
          <ListCard style={styles.list}>
            {scans.map((scan, i) => {
              const product = log.products.get(productKey(scan));
              if (!product) return null;
              return (
                <ProductRow
                  key={scan.id}
                  first={i === 0}
                  seed={product.row.brand ?? product.code}
                  form={formOf(product)}
                  title={product.title}
                  detail={`${modeWord(product)} · ${clockTime(scan.at, scan.offset)}`}
                  score={product.scores?.clean ?? null}
                  onPress={() => open(product)}
                  testID={`history-row-${scan.id}`}
                />
              );
            })}
          </ListCard>
        </View>
      )}
    />
  );
}

function WeekList({ week }: { week: Day }) {
  const log = useLog();
  const open = useOpenProduct();
  const point = log.progress.weeks.find((w) => w.start === week);
  if (!log.loaded || !point) return null;
  const scans = log.history.scans.filter((s) => weekAt(s.at, s.offset) === week);
  /** The last scan of a product that week, and how many times it was scanned. */
  const lastScan = (code: string, mode: string) => {
    const mine = scans.filter((s) => s.code === code && s.mode === mode);
    return { scan: mine[mine.length - 1], count: mine.length };
  };
  const rows = point.products
    .map((p) => {
      const scanned = p.swappedFrom ?? p;
      return { counted: p, scanned, ...lastScan(scanned.code, scanned.mode) };
    })
    .filter((r) => r.scan)
    .sort((a, b) => b.scan.at - a.scan.at);
  const avg = point.average;

  return (
    <>
      <View style={styles.numberCard} testID="week-card">
        <View style={styles.numberLine}>
          {avg.clean !== null ? <Text kind="score" style={[styles.number, { color: scoreColor(avg.clean) }]}>{avg.clean}</Text> : null}
          <Text kind="body" style={styles.numberWord}>Clean</Text>
        </View>
        <Text kind="body" style={[type.secondary, styles.numberBody]}>
          <Text kind="body" style={styles.strong}>
            Your {products(avg.n)} averaged Clean {avg.clean}
            {point.current ? ' so far' : ''}.
          </Text>{' '}
          Each counts once.{point.products.some((p) => p.swappedFrom) ? ' One you swapped away from counts as the swap.' : ''}
        </Text>
      </View>
      <ListCard style={styles.weekList}>
        {rows.map(({ counted, scanned, scan, count }, i) => {
          const product: LoggedProduct | undefined = log.products.get(productKey(scanned));
          if (!product) return null;
          const when = `${weekdayShort(localDay(scan.at, scan.offset))} · ${clockTime(scan.at, scan.offset)}${count > 1 ? ' · counted once' : ''}`;
          const swapped = counted.swappedFrom !== null;
          const toTitle = swapped ? log.titleFor(counted) : null;
          return (
            <ProductRow
              key={productKey(counted)}
              first={i === 0}
              seed={product.row.brand ?? product.code}
              form={formOf(product)}
              title={product.title}
              detail={when}
              onPress={() => open(product)}
              testID={`week-row-${i}`}
              below={
                swapped && toTitle ? (
                  <View style={styles.swappedLine}>
                    <Icon name="swaps" size={12} color={colors.good} strokeWidth={2.4} />
                    <Text kind="body" style={styles.swappedText} lines={2}>
                      Swapped for {toTitle}
                    </Text>
                  </View>
                ) : null
              }
              right={
                <View style={styles.scores}>
                  {swapped && product.scores?.clean != null ? <Text kind="body" style={styles.struck}>{product.scores.clean}</Text> : null}
                  {counted.scores.clean !== null ? <Score value={counted.scores.clean} /> : null}
                </View>
              }
            />
          );
        })}
      </ListCard>
    </>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { paddingHorizontal: layout.side },
  list: { marginTop: 8, paddingVertical: 0 },
  dayGap: { marginTop: 22 },
  numberCard: { padding: 16, borderRadius: 24, backgroundColor: colors.surface },
  numberLine: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  number: { ...unbounded(44, 46, -1.76), fontVariant: ['tabular-nums'] },
  numberWord: { fontFamily: fonts.manrope800, fontSize: 14, color: colors.text },
  numberBody: { marginTop: 8, lineHeight: 19 },
  strong: { fontFamily: fonts.manrope800, color: colors.text },
  weekList: { marginTop: 10, paddingVertical: 0 },
  swappedLine: { marginTop: 4, flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  swappedText: { flex: 1, fontFamily: fonts.manrope700, fontSize: 12, lineHeight: 16, color: colors.text },
  scores: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  struck: { fontFamily: fonts.manrope700, fontSize: 12, color: colors.muted, textDecorationLine: 'line-through', fontVariant: ['tabular-nums'] },
});
