/**
 * Onboarding, "How often do you train?" (approved onboarding v2 board 3): one of three. The
 * answer sizes the plan's numbers to training days a year (2, 4 or 6 a week, 52 weeks).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WORKOUTS, type Workouts } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { Frame, QuestionHeading } from '../../features/onboarding/Frame';
import { DotsIcon, PickTile, WORKOUT_COPY } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';

export default function HowOftenYouTrain() {
  const { workouts: saved, setWorkouts } = useAccess();
  const [workouts, setPicked] = useState<Workouts | null>(saved);
  const { progress, advance } = useStep('workouts');

  return (
    <Frame
      testID="onboarding-workouts"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <PillButton
          label={workouts ? 'Next' : 'Pick one'}
          disabled={!workouts}
          onPress={() => {
            if (!workouts) return;
            setWorkouts(workouts);
            advance();
            router.push('/onboarding/goal');
          }}
          testID="next"
        />
      }
    >
      <QuestionHeading
        title="How often do you train?"
        body="Workouts a week. I'll size every number to your training days."
        mascot={<Mascot width={70} face="default" pose="tilt" />}
      />
      <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Workouts a week">
        {WORKOUTS.map((w) => {
          const c = WORKOUT_COPY[w];
          const on = workouts === w;
          return (
            <PickTile
              key={w}
              radio
              height={76}
              lead={<DotsIcon dots={c.dots} on={on} />}
              title={c.title}
              detail={c.detail}
              on={on}
              onPress={() => setPicked(w)}
              testID={`workouts-${w}`}
            />
          );
        })}
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's tiles start 262 down, 34 under the line above them, 10 apart.
  tiles: { marginTop: 34, gap: 10 },
});
