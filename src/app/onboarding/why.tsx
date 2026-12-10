/**
 * Onboarding, "Why does it matter to you?" (approved onboarding v3 board 11): right after "What
 * are you after?", one of five reasons, asked by the mascot, which says the pick back. It stays on
 * the phone, like the gender, and comes back on Building, the plan and the result.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { WHYS, type Why } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { everySaid, WHY_ASKING, whySaid } from '../../features/onboarding/answers';
import { Frame, Says } from '../../features/onboarding/Frame';
import { PickTile, WHY_COPY } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { colors } from '../../ui/theme';
import { nav } from '../../ui/nav';

const EVERY = everySaid('why', new Date());

export default function WhyItMatters() {
  const { why: saved, setWhy } = useAccess();
  const [why, setPicked] = useState<Why | null>(saved);
  const { progress, advance } = useStep('why');

  return (
    <Frame
      testID="onboarding-why"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={
        <PillButton
          label={why ? 'Next' : 'Pick one'}
          disabled={!why}
          onPress={() => {
            if (!why) return;
            setWhy(why);
            advance();
            nav.push('/onboarding/long-term');
          }}
          testID="next"
        />
      }
    >
      <Says asking={WHY_ASKING} said={why ? whySaid(why) : null} every={EVERY} mascot={<Mascot width={70} face="side-eye" />} />
      <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Why it matters">
        {WHYS.map((w) => {
          const c = WHY_COPY[w];
          return (
            <PickTile
              key={w}
              radio
              height={62}
              lead={<TintIcon icon={c.icon} color={c.color} alpha={c.color === colors.muted ? 0.12 : 0.16} size={40} iconSize={20} strokeWidth={2.2} />}
              title={c.title}
              detail={c.detail}
              on={why === w}
              onPress={() => setPicked(w)}
              testID={`why-${w}`}
            />
          );
        })}
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's tiles start 24 under the bubble, 8 apart, as on What are you after.
  tiles: { marginTop: 24, gap: 8 },
});
