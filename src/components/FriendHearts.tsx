import React from 'react';
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from './ScaledText';
import type { OwnedPet } from '../game/types';
import { friendOf, MAX_FRIEND } from '../game/friendship';
import { PixelHeart } from './PixelHeart';

export function Heart({ size = 13, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z" fill={filled ? '#F2557A' : '#E9D6DD'} />
    </Svg>
  );
}

/** A sprite's friendship: the pixel heart, "Friendship 3" and a small bar of hearts toward the next level. */
export function FriendHearts({ pet, size = 13, label = true }: { pet: Pick<OwnedPet, 'friendship'>; size?: number; label?: boolean }) {
  const f = friendOf(pet);
  const pct = f.max ? 100 : Math.round((f.into / Math.max(1, f.need)) * 100);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }} accessibilityLabel={`Friendship ${f.level} of ${MAX_FRIEND}${f.max ? ', best friends' : `, ${f.into} of ${f.need} hearts to the next level`}`}>
      <PixelHeart size={size + 3} />
      {label ? <Text style={{ fontSize: 11, fontWeight: '900', color: '#B0466A' }}>Friendship {f.level}</Text> : null}
      <View style={{ width: size * 3.5, height: Math.max(4, size * 0.4), borderRadius: 3, backgroundColor: '#F3DCE3', overflow: 'hidden' }}>
        <View style={{ width: `${pct}%`, height: '100%', backgroundColor: '#F2495F' }} />
      </View>
    </View>
  );
}
