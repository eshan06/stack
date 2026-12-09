/**
 * Onboarding, "What's stopping you?" (approved onboarding v2 board 7): any of five things that
 * get in the way of buying cleaner supplements. Each one picked comes back on the plan with what
 * stack does about it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BLOCKERS, type Blocker } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { Frame, QuestionHeading } from '../../features/onboarding/Frame';
import { BLOCKER_COPY, BlockerIcon, PickTile } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';

export default function WhatsStoppingYou() {
  const { blockers: saved, setBlockers } = useAccess();
  const [blockers, setPicked] = useState<Blocker[]>(saved);
  const { progress, advance } = useStep('stopping');

  const toggle = (b: Blocker) => setPicked((list) => (list.includes(b) ? list.filter((x) => x !== b) : [...list, b]));
  const answered = blockers.length > 0;

  return (
    <Frame
      testID="onboarding-stopping"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <PillButton
          label={answered ? 'Next' : 'Pick at least one'}
          disabled={!answered}
          onPress={() => {
            setBlockers(BLOCKERS.filter((b) => blockers.includes(b)));
            advance();
            router.push('/onboarding/versus');
          }}
          testID="next"
        />
      }
    >
      <QuestionHeading title="What's stopping you?" body="Pick any. No judgment, I'm a tub." mascot={<Mascot width={70} face="flat" />} />
      <View style={styles.tiles}>
        {BLOCKERS.map((b) => {
          const c = BLOCKER_COPY[b];
          const on = blockers.includes(b);
          return (
            <PickTile
              key={b}
              height={62}
              lead={<BlockerIcon blocker={b} on={on} />}
              title={c.title}
              detail={c.detail}
              on={on}
              onPress={() => toggle(b)}
              testID={`blocker-${b}`}
            />
          );
        })}
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // As on "What are you after?": 250 down, 8 apart.
  tiles: { marginTop: 22, gap: 8 },
});
