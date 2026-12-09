/**
 * Onboarding, "What's stopping you?" (approved commit-version board 8), right after the weekly
 * target: any of five things that get in the way of buying cleaner supplements, asked by the
 * mascot, which says the picks back with what it does about them. Each one picked comes back on
 * the plan with what stack does about it.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { BLOCKERS, type Blocker } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { blockersSaid, everySaid } from '../../features/onboarding/answers';
import { Frame, Says } from '../../features/onboarding/Frame';
import { BLOCKER_COPY, BlockerIcon, PickTile } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';

const ASKING = { head: "What's stopping you?", body: "Pick any. No judgment, I'm a tub." };
const EVERY = everySaid('stopping', new Date());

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
            router.push('/onboarding/take');
          }}
          testID="next"
        />
      }
    >
      <Says asking={ASKING} said={blockersSaid(blockers)} every={EVERY} mascot={<Mascot width={70} face="side-eye" />} />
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
  // The board's tiles start 24 under the bubble, 8 apart.
  tiles: { marginTop: 24, gap: 8 },
});
