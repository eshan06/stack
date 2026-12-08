/**
 * Onboarding question 2, "Anything you avoid?" (approved M6 board 4, step 3 of 4). Each pick is
 * saved to the real avoid list as it is ticked, exactly as in Profile, Avoid list. The mascot is
 * unimpressed, as you would expect about seed oils.
 */
import { router } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import type { CleanRule } from '../../core/rules';
import { useAppState } from '../../data/AppState';
import { track } from '../../data/telemetry';
import { Frame, QuestionHeading } from '../../features/onboarding/Frame';
import { PickTile, STEPS } from '../../features/onboarding/parts';
import { PillButton, TintIcon } from '../../ui/components';
import { MINUS } from '../../ui/copy';
import { Mascot } from '../../ui/Mascot';
import { colors, type } from '../../ui/theme';

/** Shorter than the avoid list's own lines, so all four fit an SE's screen. */
const SHORT: Record<string, string> = {
  C10: 'Canola, soybean, sunflower, corn',
  C8: 'In many low-sugar bars',
};

function points(rule: CleanRule): number {
  return rule.kind === 'nutrient' ? rule.points.high : rule.points;
}

export default function AnythingYouAvoid() {
  const { rules, isAvoiding, setAvoid } = useAppState();
  const picks = rules.clean.rules.filter((r) => r.applies === 'opt-in');
  const switchable = rules.clean.rules.filter((r) => r.applies === 'switchable');
  const each = new Set(picks.map(points));
  const cost = each.size === 1 ? `${[...each][0]}` : 'points';
  const picked = picks.filter((r) => isAvoiding(r));
  const changed = picked.length > 0 || switchable.some((r) => !isAvoiding(r));

  useEffect(() => {
    track({ name: 'onboarding_step', props: { step: 'avoid' } });
  }, []);

  return (
    <Frame
      testID="onboarding-avoid"
      back={{ label: 'Back', onPress: () => router.back() }}
      step={{ at: 3, of: STEPS }}
      footer={<PillButton label={changed ? 'Next' : 'None of these'} onPress={() => router.push('/onboarding/goal')} testID="next" />}
    >
      <QuestionHeading
        title="Anything you avoid?"
        body={`Each pick takes ${cost} off your own Clean score, never the public one. Change it any time.`}
        mascot={<Mascot width={70} face="flat" />}
      />
      <View style={styles.tiles}>
        {picks.map((r) => {
          const on = isAvoiding(r);
          return (
            <PickTile
              key={r.id}
              lead={<TintIcon icon="ban" color={on ? colors.caution : colors.muted} alpha={on ? 0.16 : 0.12} size={40} iconSize={20} strokeWidth={2} />}
              title={r.avoid?.title ?? r.title}
              detail={SHORT[r.id] ?? r.avoid?.detail?.replace(/\.$/, '') ?? ''}
              on={on}
              onPress={() => setAvoid(r, !on)}
              testID={`avoid-${r.id}`}
            />
          );
        })}
      </View>
      {switchable.length > 0 ? (
        <>
          <Text style={[type.label, styles.section]}>IN THE STANDARD SCORE</Text>
          <View style={styles.sweet}>
            {switchable.map((r) => {
              const fine = !isAvoiding(r);
              return (
                <PickTile
                  key={r.id}
                  lead={<TintIcon icon="ban" color={colors.muted} alpha={0.12} size={40} iconSize={20} strokeWidth={2} />}
                  title={`I'm fine with ${(r.avoid?.title ?? r.title).toLowerCase()}`}
                  detail={`Drops the ${MINUS}${points(r)} on your own score`}
                  on={fine}
                  onPress={() => setAvoid(r, fine)}
                  testID={`fine-${r.id}`}
                />
              );
            })}
          </View>
        </>
      ) : null}
    </Frame>
  );
}

const styles = StyleSheet.create({
  tiles: { marginTop: 22, gap: 8 },
  section: { marginTop: 22 },
  sweet: { marginTop: 8, gap: 8 },
});
