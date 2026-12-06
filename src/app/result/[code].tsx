/**
 * Result, milestone 1: the handoff's food result with the Gains score as the headline
 * (the Clean score and ingredient flags arrive in milestone 2), plus protein, calories,
 * protein per 100 kcal, the main protein source and the ingredient list.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { interpolate, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { offProductPageUrl } from '../../core/openFoodFacts';
import { getLastLookup } from '../../data/lastLookup';
import { Card, IconButton, PillButton, Row, RowText, SectionLabel } from '../../ui/components';
import { capFlag, comparedWith, grams, productName, qualityNote, sentenceCase, servingText, verdictLine } from '../../ui/copy';
import { Icon } from '../../ui/Icon';
import { Mascot } from '../../ui/Mascot';
import { bandColor, colors, fonts, layout, tint, type } from '../../ui/theme';

function Stat({ title, detail, value, first }: { title: string; detail?: string; value: string; first?: boolean }) {
  return (
    <Row first={first} height={detail ? 58 : 52}>
      <RowText title={title} detail={detail} />
      <Text style={styles.statValue}>{value}</Text>
    </Row>
  );
}

/** Dot color for the protein source: sage for complete protein, sand for partial, terracotta for none. */
function qualityColor(quality: number): string {
  if (quality >= 0.9) return colors.good;
  return quality >= 0.5 ? colors.caution : colors.bad;
}

export default function ResultScreen() {
  const insets = useSafeAreaInsets();
  // A scrim fades in behind the status bar and back button once the page scrolls under them.
  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y;
  });
  const scrimStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 48], [0, 1], 'clamp') }));
  const { code } = useLocalSearchParams<{ code: string }>();
  const lookup = getLastLookup(code);
  if (!lookup || lookup.outcome.kind !== 'scored') return <Redirect href="/" />;

  const { product, gains } = lookup.outcome;
  const color = bandColor[gains.band];
  const main = gains.sources[0];
  const blendedWith = gains.sources[1];
  const flag = capFlag(gains);
  const title = [product.brand, product.name && productName(product.name)].filter(Boolean).join(' ') || 'This product';
  const bottomPad = Math.max(insets.bottom - 4, 16);

  return (
    <View style={styles.screen} testID="result">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingTop: insets.top + 6, paddingBottom: bottomPad + layout.pillHeight + 32 }}
        showsVerticalScrollIndicator={false}
      >
        <LinearGradient
          pointerEvents="none"
          colors={[tint(color, 0.2), tint(color, 0.06), tint(colors.background, 0)]}
          locations={[0, 0.55, 1]}
          style={styles.wash}
        />
        <View style={styles.hero}>
          <View style={styles.mascot}>
            <Mascot width={112} face={gains.band === 'bad' ? 'side-eye' : 'default'} lid={color} />
          </View>
          <Text style={type.label}>GAINS SCORE</Text>
          <Text
            style={[type.score, styles.score, { color }]}
            testID="gains-score"
            accessibilityLabel={`Gains score ${gains.score} out of 100`}
          >
            {gains.score}
          </Text>
          <Text style={[type.verdict, styles.verdict]}>{verdictLine(gains, product.proteinG)}</Text>
          <Text style={[type.secondary, styles.product]} numberOfLines={2}>
            {title}
          </Text>
          <Text style={[type.secondary, styles.compared]}>{comparedWith(product.category)}</Text>
        </View>

        <View style={styles.body}>
          <SectionLabel>Per serving</SectionLabel>
          <Card style={styles.card}>
            <Stat first title="Protein" detail={product.servingLabel ? servingText(product.servingLabel) : undefined} value={grams(product.proteinG)} />
            <Stat title="Calories" value={`${Math.round(product.kcal)} kcal`} />
            <Stat title="Protein per 100 kcal" value={grams(gains.proteinPer100Kcal)} />
          </Card>

          <SectionLabel style={styles.section}>Main protein source</SectionLabel>
          <Card style={styles.card}>
            <Row first height={58}>
              <View style={[styles.dot, { backgroundColor: main ? qualityColor(gains.quality) : colors.muted }]} />
              <RowText
                title={main ? sentenceCase(main.text) : 'Not listed'}
                detail={
                  blendedWith
                    ? `With ${blendedWith.text}. ${qualityNote(gains.quality, true)}`
                    : qualityNote(gains.quality, !!main)
                }
              />
            </Row>
            {flag ? (
              <Row height={58}>
                <View style={[styles.dot, { backgroundColor: colors.caution }]} />
                <RowText title={flag.title} detail={flag.detail} />
              </Row>
            ) : null}
          </Card>

          <SectionLabel style={styles.section}>Ingredients</SectionLabel>
          <Card style={[styles.card, styles.ingredients]}>
            <Text style={styles.ingredientText}>
              {product.ingredients ?? 'Not listed in Open Food Facts yet.'}
            </Text>
          </Card>

          <Pressable
            accessibilityRole="link"
            onPress={() => void Linking.openURL(offProductPageUrl(product.code))}
            style={styles.attribution}
          >
            <Text style={[type.secondary, styles.attributionText]}>
              Product data from Open Food Facts, © its contributors, under the Open Database License.
            </Text>
            <View style={styles.attributionLink}>
              <Text style={styles.linkText}>View on Open Food Facts</Text>
              <Icon name="external" size={14} color={colors.text} />
            </View>
          </Pressable>
        </View>
      </Animated.ScrollView>

      <Animated.View pointerEvents="none" style={[styles.scrim, { height: insets.top + 6 + layout.iconButton + 20 }, scrimStyle]}>
        <LinearGradient
          colors={[colors.background, colors.background, tint(colors.background, 0)]}
          locations={[0, 0.6, 1]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <View style={[styles.topBar, { top: insets.top + 6 }]}>
        <IconButton icon="back" label="Back to scanner" strokeWidth={2.2} onPress={() => router.back()} />
      </View>

      <LinearGradient
        pointerEvents="box-none"
        colors={[tint(colors.background, 0), colors.background]}
        locations={[0, 0.35]}
        style={[styles.footer, { paddingBottom: bottomPad }]}
      >
        <PillButton label="Scan another" onPress={() => router.back()} testID="scan-another" />
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  wash: { position: 'absolute', left: 0, right: 0, top: -200, height: 620 },
  topBar: { position: 'absolute', left: layout.side },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0 },
  // Mockup: mascot 112 wide at top 66, label at 214, verdict line under the 84 px score.
  hero: { alignItems: 'center', paddingHorizontal: layout.side },
  mascot: { marginTop: 14, marginBottom: 12 },
  score: { marginTop: 4 },
  verdict: { marginTop: -2, textAlign: 'center' },
  product: { marginTop: 10, textAlign: 'center', color: colors.text },
  compared: { marginTop: 2, textAlign: 'center' },
  body: { marginTop: 24, paddingHorizontal: layout.side },
  section: { marginTop: 18 },
  card: { marginTop: 8 },
  statValue: { fontFamily: fonts.manrope800, fontSize: 15, color: colors.text, fontVariant: ['tabular-nums'] },
  dot: { width: 10, height: 10, borderRadius: 999 },
  ingredients: { paddingVertical: 14 },
  ingredientText: { fontFamily: fonts.manrope600, fontSize: 14, lineHeight: 21, color: colors.text },
  attribution: { marginTop: 18, paddingHorizontal: 4, gap: 6 },
  attributionText: { lineHeight: 18 },
  attributionLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkText: { fontFamily: fonts.manrope800, fontSize: 13, color: colors.text, textDecorationLine: 'underline' },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 28, paddingHorizontal: layout.side },
});
