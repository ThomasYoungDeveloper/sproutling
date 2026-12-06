import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from './ScaledText';
import type { OwnedPet } from '../game/types';
import { friendOf, MAX_FRIEND } from '../game/friendship';

export function Heart({ size = 13, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z" fill={filled ? '#F2557A' : '#E9D6DD'} />
    </Svg>
  );
}

/** Five little hearts for a sprite's friendship, with an optional "Friendship 3" label. */
export function FriendHearts({ pet, size = 13, label = true }: { pet: Pick<OwnedPet, 'friendship'>; size?: number; label?: boolean }) {
  const f = friendOf(pet);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }} accessibilityLabel={`Friendship ${f.level} of ${MAX_FRIEND}`}>
      {Array.from({ length: MAX_FRIEND }, (_, i) => <Heart key={i} size={size} filled={i < f.level} />)}
      {label ? <Text style={{ fontSize: 11, fontWeight: '900', color: '#B0466A', marginLeft: 4 }}>Friendship {f.level}</Text> : null}
    </View>
  );
}
