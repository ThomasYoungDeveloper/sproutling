import React from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Ellipse, Path } from 'react-native-svg';
import { eggArt } from './eggArt';
import type { Rarity } from '../game/types';
import { RARITY_INFO } from '../game/rarity';

/**
 * An egg. Normal eggs use the painted egg art for their rarity (the same egg keeps the same look, picked from `id`).
 * `spots` marks a special egg (nursery or the mystery starter); a custom `color` keeps the simple drawn egg
 * (event eggs and the intro's three egg looks).
 */
export default function EggSprite({ rarity, size = 80, cracked = false, color, spots, id }: { rarity: Rarity; size?: number; cracked?: boolean; color?: string; spots?: string[]; id?: string }) {
  if (!color) {
    const src = eggArt(spots && spots.length ? 'special' : rarity, id);
    return (
      <View style={{ width: size, height: size }}>
        <Image source={src} style={{ width: size, height: size }} resizeMode="contain" />
        {cracked ? (
          <Svg width={size} height={size} viewBox="0 0 100 100" style={{ position: 'absolute', left: 0, top: 0 }}>
            <Path d="M24 52 l8 -6 6 7 7 -8 7 8 6 -7 8 6" stroke="#1F2A2E" strokeWidth={3} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          </Svg>
        ) : null}
      </View>
    );
  }
  const c = color ?? RARITY_INFO[rarity].color;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Ellipse cx={50} cy={92} rx={24} ry={4} fill="rgba(36,50,58,0.12)" />
      <Ellipse cx={50} cy={56} rx={28} ry={36} fill="#FFF8EC" stroke="#1F2A2E" strokeWidth={2.5} />
      {spots && spots.length ? (
        <>
          <Circle cx={39} cy={42} r={6.5} fill={spots[0]} opacity={0.85} />
          <Circle cx={62} cy={47} r={5.5} fill={spots[1 % spots.length]} opacity={0.85} />
          <Circle cx={58} cy={70} r={7.5} fill={spots[2 % spots.length]} opacity={0.85} />
          <Circle cx={38} cy={68} r={5} fill={spots[3 % spots.length]} opacity={0.85} />
        </>
      ) : (
        <>
          <Circle cx={40} cy={44} r={6} fill={c} opacity={0.75} />
          <Circle cx={60} cy={60} r={8} fill={c} opacity={0.75} />
          <Circle cx={44} cy={74} r={4} fill={c} opacity={0.75} />
        </>
      )}
      {rarity === 'legendary' && <Path d="M50 26 l3 6 6.5 .8 -4.8 4.5 1.2 6.4 -5.9 -3.2 -5.9 3.2 1.2 -6.4 -4.8 -4.5 6.5 -.8z" fill="#FFD84D" />}
      {cracked && <Path d="M26 54 l8 -6 6 7 7 -8 7 8 6 -7 8 6" stroke="#1F2A2E" strokeWidth={2.5} fill="none" strokeLinejoin="round" />}
    </Svg>
  );
}
