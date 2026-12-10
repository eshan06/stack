/**
 * Onboarding, "Which fits you?" (approved onboarding v3 board 3): the first question, right after
 * Welcome, one easy tap. Male, female or prefer not to say, asked by the mascot, which says what
 * the answer is for and that it stays on the phone. It is never sent to the server, analytics or
 * the backup, and it only words the plan's training row.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { GENDERS, type Gender } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { everySaid, GENDER_ASKING, genderSaid } from '../../features/onboarding/answers';
import { Frame, Says } from '../../features/onboarding/Frame';
import { GENDER_COPY, GenderIcon, PickTile } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { nav } from '../../ui/nav';

const EVERY = everySaid('gender', new Date());

export default function WhichFitsYou() {
  const { gender: saved, setGender } = useAccess();
  const [gender, setPicked] = useState<Gender | null>(saved);
  const { progress, advance } = useStep('gender');

  return (
    <Frame
      testID="onboarding-gender"
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={
        <PillButton
          label={gender ? 'Next' : 'Pick one'}
          disabled={!gender}
          onPress={() => {
            if (!gender) return;
            setGender(gender);
            advance();
            nav.push('/onboarding/scan');
          }}
          testID="next"
        />
      }
    >
      <Says asking={GENDER_ASKING} said={gender ? genderSaid(gender) : null} every={EVERY} mascot={<Mascot width={70} face="huh" />} />
      <View style={styles.tiles} accessibilityRole="radiogroup" accessibilityLabel="Gender">
        {GENDERS.map((g) => {
          const c = GENDER_COPY[g];
          const on = gender === g;
          return (
            <PickTile
              key={g}
              radio
              height={64}
              lead={<GenderIcon gender={g} on={on} />}
              title={c.title}
              detail={c.detail}
              on={on}
              onPress={() => setPicked(g)}
              testID={`gender-${g}`}
            />
          );
        })}
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  // The board's tiles start 24 under the bubble, 10 apart, as on How often do you train.
  tiles: { marginTop: 24, gap: 10 },
});
