/**
 * Onboarding, "What's in your stack?" (approved commit-version board 10), after the worries. The
 * kinds picked feed the estimate and become Home's "Start your stack" list; "Nothing yet" skips
 * both. The mascot asks, reading down the list, and says the kinds back as they are picked.
 */
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { KINDS, type Kind } from '../../core/onboarding';
import { useAccess } from '../../data/Access';
import { everySaid, kindsSaid } from '../../features/onboarding/answers';
import { Frame, Says } from '../../features/onboarding/Frame';
import { KIND_COPY, PickTile } from '../../features/onboarding/parts';
import { useStep } from '../../features/onboarding/useStep';
import { nav } from '../../ui/nav';
import { PillButton, TintIcon } from '../../ui/components';
import { Mascot } from '../../ui/Mascot';
import { ScoreTile } from '../../ui/ScoreTile';
import { colors } from '../../ui/theme';

const ASKING = { head: "What's in your stack?", body: "Pick everything you take. I'll line up the swaps, biggest first." };
const EVERY = everySaid('take', new Date());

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
      back={{ label: 'Back', onPress: () => nav.back() }}
      progress={progress}
      footer={
        <PillButton
          label={answered ? 'Next' : 'Pick one, or Nothing yet'}
          disabled={!answered}
          onPress={() => {
            setKinds(nothing ? [] : KINDS.filter((k) => kinds.includes(k)));
            advance();
            nav.push('/onboarding/goal');
          }}
          testID="next"
        />
      }
    >
      <Says asking={ASKING} said={kindsSaid(kinds, nothing)} every={EVERY} mascot={<Mascot width={70} face="down" />} />
      <View style={styles.tiles}>
        {KINDS.map((k) => (
          <PickTile
            key={k}
            // Nothing is scanned yet, so each kind's Clean score tile is empty.
            lead={<ScoreTile clean={null} size="small" />}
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
  // The board's tiles start 24 under the bubble, 8 apart; Nothing yet 16 under them.
  tiles: { marginTop: 24, gap: 8 },
  nothing: { marginTop: 16 },
});
