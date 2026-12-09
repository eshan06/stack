/**
 * Onboarding, "What's in your stack?" (approved M6 boards 3a and 3b, onboarding v2 board 9),
 * asked last so it leads straight into the estimate. The kinds picked feed the estimate and
 * become Home's "Start your stack" list; "Nothing yet" skips both. The mascot reads down the
 * list, then raises a brow once something is picked.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { KINDS, type Kind } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { Frame, QuestionHeading } from '../../features/onboarding/Frame';
import { KIND_COPY, KindSwatch, PickTile } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { PillButton, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { colors } from '../../ui/theme';

export default function WhatYouTake() {
  const { kinds: saved, setKinds } = useAccess();
  const [kinds, setPicked] = useState<Kind[]>(saved);
  const [nothing, setNothing] = useState(false);

  const { progress, advance } = useStep('take');

  const toggle = (k: Kind) => {
    setNothing(false);
    setPicked((list) => (list.includes(k) ? list.filter((x) => x !== k) : [...list, k]));
  };
  const answered = kinds.length > 0 || nothing;

  return (
    <Frame
      testID="onboarding-take"
      back={{ label: 'Back', onPress: () => router.back() }}
      progress={progress}
      footer={
        <PillButton
          label={answered ? 'Next' : 'Pick one, or Nothing yet'}
          disabled={!answered}
          onPress={() => {
            setKinds(nothing ? [] : KINDS.filter((k) => kinds.includes(k)));
            advance();
            router.push('/onboarding/potential');
          }}
          testID="next"
        />
      }
    >
      <QuestionHeading
        title="What's in your stack?"
        body="Pick everything you take. I'll line up the swaps, biggest first."
        mascot={<Mascot width={70} face={kinds.length > 0 ? 'skeptical' : 'down'} />}
      />
      <View style={styles.tiles}>
        {KINDS.map((k) => (
          <PickTile
            key={k}
            lead={<KindSwatch kind={k} />}
            title={KIND_COPY[k].title}
            detail={KIND_COPY[k].detail}
            on={kinds.includes(k)}
            onPress={() => toggle(k)}
            testID={`kind-${k}`}
          />
        ))}
      </View>
      <View style={styles.nothing}>
        <PickTile
          lead={<TintIcon icon="barcode" color={colors.muted} alpha={0.12} size={40} iconSize={20} strokeWidth={2} />}
          title="Nothing yet"
          detail="I'll start with a scan"
          on={nothing}
          onPress={() => {
            setNothing((v) => !v);
            setPicked([]);
          }}
          testID="kind-none"
        />
      </View>
    </Frame>
  );
}

const styles = StyleSheet.create({
  tiles: { marginTop: 16, gap: 8 },
  nothing: { marginTop: 16 },
});
