/**
 * Onboarding, "How many labels do you read a week?" (approved commit-version board 5, reworded on
 * onboarding v3 board 7): the commitment. One of
 * four weekly targets, asked by the mascot, which adds the pick up over its first four weeks and
 * says it will keep count on Home. The target comes back on Building, leads the plan, is counted
 * to the result's date, and Home counts this week's labels toward it. The button is the usual Next.
 */
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WEEKLY_TARGETS, type WeeklyTarget } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { everySaid, weeklySaid } from '../../features/onboarding/answers';
import { Frame, Says } from '../../features/onboarding/Frame';
import { PickTile, WEEKLY_COPY, WeeklyIcon } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { nav } from '../../ui/nav';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';

const ASKING = { head: 'How many labels do you read a week?', body: "I'll keep your new count on Home." };

export default function LabelsAWeek() {
  const { weekly: saved, setWeekly } = useAccess();
  const [weekly, setPicked] = useState<WeeklyTarget | null>(saved);
  // Today, as the screen first shows: what a target adds up to is counted from it.
  const [today] = useState(() => new Date());
  const every = useMemo(() => everySaid('weekly', today), [today]);
  const { progress, advance } = useStep('weekly');

  return (
    <Frame
      testID="onboarding-weekly"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={
        <PillButton
          label={weekly !== null ? 'Next' : 'Pick one'}
          disabled={weekly === null}
          onPress={() => {
            if (weekly === null) return;
            setWeekly(weekly);
            advance();
            nav.push('/onboarding/stopping');
          }}
          testID="next"
        />
      }
    >
      <Says
        asking={ASKING}
        said={weekly !== null ? weeklySaid(weekly, today) : null}
        every={every}
        mascot={<Mascot width={70} face="skeptical" pose="lean" />}
      />
      <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Labels a week">
        {WEEKLY_TARGETS.map((t) => {
          const c = WEEKLY_COPY[t];
          const on = weekly === t;
          return (
            <PickTile
              key={t}
              radio
              height={66}
              lead={<WeeklyIcon target={t} on={on} />}
              title={c.title}
              detail={c.detail}
              on={on}
              onPress={() => setPicked(t)}
              testID={`weekly-${t}`}
            />
          );
        })}
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // As on "How often do you train?": 24 under the bubble, 10 apart.
  tiles: { marginTop: 24, gap: 10 },
});
