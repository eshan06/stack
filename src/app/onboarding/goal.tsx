/**
 * Onboarding, "What are you after?" (approved M6 board 4b, onboarding v2 board 5). Any of four
 * goals, each saying what stack looks for on a label for it; "Just the scores" clears them. The
 * first goal picked, in list order, sets the result's headline, and every goal picked is said
 * back on the plan.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GOALS, type Goal } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { Frame, QuestionHeading } from '../../features/onboarding/Frame';
import { GOAL_COPY, PickTile } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { colors } from '../../ui/theme';

export default function WhatYouAreAfter() {
  const { goals: saved, setGoals } = useAccess();
  const [goals, setPicked] = useState<Goal[]>(saved);
  const [scoresOnly, setScoresOnly] = useState(false);
  const { progress, advance } = useStep('goal');

  const toggle = (g: Goal) => {
    setScoresOnly(false);
    setPicked((list) => (list.includes(g) ? list.filter((x) => x !== g) : [...list, g]));
  };

  return (
    <Frame
      testID="onboarding-goal"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <PillButton
          label="Next"
          onPress={() => {
            setGoals(scoresOnly ? [] : GOALS.filter((g) => goals.includes(g)));
            advance();
            router.push('/onboarding/long-term');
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
