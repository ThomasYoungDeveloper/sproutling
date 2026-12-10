import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { ELEMENT_COLOR, NORMAL_COLOR } from '../game/battle';
import { MOVES, type MoveDef } from '../game/stats';

/** The color a move shows in: its type's color, slate for defense moves, gray for normal ones. */
export const GUARD_COLOR = '#5B6B8C';
export const moveTint = (m?: MoveDef) => (!m ? NORMAL_COLOR : m.guardMove ? GUARD_COLOR : m.element === 'normal' ? NORMAL_COLOR : ELEMENT_COLOR[m.element]);
export const moveTypeLabel = (m: MoveDef) => (m.guardMove ? 'Guard' : m.element === 'normal' ? 'Normal' : m.element[0].toUpperCase() + m.element.slice(1));

/** A Move Charm: a little omamori pouch with a red knot and a lightning tag, tinted by the move's type. */
export default function CharmIcon({ moveId, size = 40, color }: { moveId?: string; size?: number; color?: string }) {
  const c = color ?? moveTint(moveId ? MOVES[moveId] : undefined);
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path d="M24 2c-3 0-4 3-2 5M24 2c3 0 4 3 2 5" stroke="#E5484D" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <Path d="M14 14c0-3 2-6 4-7h12c2 1 4 4 4 7v24c0 2-2 4-4 4H18c-2 0-4-2-4-4z" fill={c} stroke="#24323A" strokeWidth={2.4} strokeLinejoin="round" />
      <Path d="M14 15h20" stroke="#24323A" strokeWidth={2} />
      <Path d="M14 18h20" stroke="#FFFFFF" strokeWidth={1.6} opacity={0.6} />
      <Circle cx={24} cy={10.5} r={2.6} fill="#E5484D" stroke="#24323A" strokeWidth={1.6} />
      <Rect x={18.5} y={22} width={11} height={14} rx={2} fill="#FFF8E8" stroke="#24323A" strokeWidth={1.6} />
      <Path d="M24 25l-3 4.5h2.4l-.8 4 3.4-5h-2.4z" fill="#F2B233" stroke="#7A5200" strokeWidth={0.8} strokeLinejoin="round" />
      <Path d="M17 20c0 2 0 4 1 5" stroke="#FFFFFF" strokeWidth={2} fill="none" strokeLinecap="round" opacity={0.5} />
    </Svg>
  );
}
