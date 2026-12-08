/**
 * Onboarding question 3, "What are you after?" (approved M6 board 4b, step 4 of 4). Any of four
 * goals, each saying what stack looks for on a label for it; "Just the scores" clears them. The
 * goals only choose which label facts the estimate puts first.
 */
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GOALS, type Goal } from '../../core/onboarding';
import { whenIdle } from '../../core/transitions';
import { useAccess } from '../../data/Access';
import { track } from '../../data/telemetry';
import { Frame, QuestionHeading } from '../../features/onboarding/Frame';
import { GOAL_COPY, PickTile, STEPS } from '../../features/onboarding/parts';
import { useWarmEstimate } from '../../features/onboarding/useEstimate';
import { PillButton, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { colors } from '../../ui/theme';

export default function WhatYouAreAfter() {
  const { goals: saved, setGoals } = useAccess();
  const [goals, setPicked] = useState<Goal[]>(saved);
  const [scoresOnly, setScoresOnly] = useState(false);
  const warm = useWarmEstimate();

  useEffect(() => {
    track({ name: 'onboarding_step', props: { step: 'goal' } });
    // The typical products take a moment to find; do it while the question is read.
    void whenIdle(warm);
    // Once, on arrival: the answers before this step are final.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggle = (g: Goal) => {
    setScoresOnly(false);
    setPicked((list) => (list.includes(g) ? list.filter((x) => x !== g) : [...list, g]));
  };

  return (
    <Frame
      testID="onboarding-goal"
      back={{ label: 'Back', onPress: () => router.back() }}
      step={{ at: 4, of: STEPS }}
      footer={
        <PillButton
          label="See my estimate"
          onPress={() => {
            setGoals(scoresOnly ? [] : GOALS.filter((g) => goals.includes(g)));
            router.push('/onboarding/estimate');
          }}
          testID="next"
        />
      }
    >
      <QuestionHeading
        title="What are you after?"
        body="Pick any. I'll point out what on each label helps, and what doesn't."
        mascot={<Mascot width={70} face="skeptical" pose="lean" />}
      />
      <View style={styles.tiles}>
        {GOALS.map((g) => {
          const c = GOAL_COPY[g];
          return (
            <PickTile
              key={g}
              height={62}
              lead={<TintIcon icon={c.icon} color={c.color} alpha={0.16} size={40} iconSize={20} strokeWidth={2.2} />}
              title={c.title}
              detail={c.detail}
              on={goals.includes(g)}
              onPress={() => toggle(g)}
              testID={`goal-${g}`}
            />
          );
        })}
      </View>
      <View style={styles.none}>
        <PickTile
          height={62}
          lead={<TintIcon icon="barcode" color={colors.muted} alpha={0.12} size={40} iconSize={20} strokeWidth={2} />}
          title="Just the scores"
          detail="No goal, show me everything"
          on={scoresOnly}
          onPress={() => {
            setScoresOnly((v) => !v);
            setPicked([]);
          }}
          testID="goal-none"
        />
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  tiles: { marginTop: 22, gap: 8 },
  none: { marginTop: 28 },
});
