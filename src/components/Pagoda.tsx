import React from 'react';
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import type { Element } from '../game/types';

/**
 * The Sky Tower drawn as a Japanese pagoda, in the soft style of the trails: ten tiers with curved tile roofs,
 * little gold bells, white plaster walls, vermilion posts and paper (shoji) windows that glow once a floor is
 * cleared. Each week's theme dresses it (lanterns for Ember, snow for Frost, sakura for Bloom).
 */
type Pal = { roof: [string, string]; tip: string; wall: string; wood: string; woodd: string; glow: string };
const BASE: Pal = { roof: ['#4E4A6A', '#36324E'], tip: '#E7B84A', wall: '#F6EEE2', wood: '#D9493F', woodd: '#A8322E', glow: '#FFE3A0' };
const PALETTE: Partial<Record<Element, Partial<Pal>>> = {
  ember: { roof: ['#4A3848', '#33243A'], tip: '#E0574C', wall: '#F6E6D2', glow: '#FFC46B' },
  frost: { roof: ['#5D7FA0', '#3F5E7E'], tip: '#8FD8F2', wall: '#F7F4EE', wood: '#C8473F', woodd: '#982F2C', glow: '#FFF0BE' },
  flower: { roof: ['#5BA597', '#3F8075'], tip: '#F7B8CF', wall: '#FFF6EA', wood: '#E8665A', woodd: '#B84A44', glow: '#FFF0B8' },
  tide: { roof: ['#3E6E9E', '#2A4F78'], tip: '#8FD0F0' },
  moon: { roof: ['#4A3E7A', '#322A5A'], tip: '#C9B8FF', glow: '#F2E8FF' },
  stone: { roof: ['#6A5444', '#4A3A2E'], tip: '#C9A27A' },
  spark: { roof: ['#4A4270', '#302A52'], tip: '#FFD23F', glow: '#FFF2A8' },
  wind: { roof: ['#4E8A76', '#356656'], tip: '#BFF0D6' },
  toxic: { roof: ['#5A3A6E', '#3E264E'], tip: '#C77DDB' },
};

export const pagodaHalfWidth = (floor: number, floors: number) => 38 + (floors - floor) * 4;

export default function Pagoda({ width, height, cx, floors, yOf, cleared, current, element }: { width: number; height: number; cx: number; floors: number; yOf: (f: number) => number; cleared: number; current: number; element: Element }) {
  const p: Pal = { ...BASE, ...(PALETTE[element] ?? {}) } as Pal;
  const list = Array.from({ length: floors }, (_, i) => floors - i); // top to bottom
  const roof = (f: number) => {
    const hw = pagodaHalfWidth(f, floors) + 4;
    const yt = yOf(f) - 24;
    const ew = hw + (f === floors ? 34 : 26);
    const d = `M${cx - hw + 6} ${yt} L${cx + hw - 6} ${yt} Q${cx + ew - 18} ${yt + 16} ${cx + ew + 2} ${yt + 8} Q${cx + ew - 2} ${yt + 18} ${cx + ew - 10} ${yt + 21} Q${cx + hw + 6} ${yt + 23} ${cx + hw} ${yt + 24} L${cx - hw} ${yt + 24} Q${cx - hw - 6} ${yt + 23} ${cx - ew + 10} ${yt + 21} Q${cx - ew + 2} ${yt + 18} ${cx - ew - 2} ${yt + 8} Q${cx - ew + 18} ${yt + 16} ${cx - hw + 6} ${yt}z`;
    return (
      <G key={`r${f}`}>
        <Path d={d} fill="url(#pRoof)" />
        <Path d={`M${cx - ew + 10} ${yt + 21} Q${cx} ${yt + 30} ${cx + ew - 10} ${yt + 21} L${cx + hw} ${yt + 24} L${cx - hw} ${yt + 24}z`} fill={p.roof[1]} />
        <Path d={`M${cx - hw + 8} ${yt + 1.5} L${cx + hw - 8} ${yt + 1.5}`} stroke="#FFFFFF" strokeWidth={2} opacity={0.35} strokeLinecap="round" />
        {element === 'frost' ? <Path d={`M${cx - hw + 6} ${yt + 1} L${cx + hw - 6} ${yt + 1} Q${cx + ew - 18} ${yt + 15} ${cx + ew} ${yt + 9} Q${cx + hw} ${yt + 9} ${cx} ${yt + 11} Q${cx - hw} ${yt + 9} ${cx - ew} ${yt + 9} Q${cx - ew + 18} ${yt + 15} ${cx - hw + 6} ${yt + 1}z`} fill="#FFFFFF" /> : null}
        <Circle cx={cx - ew - 1} cy={yt + 9} r={3} fill={p.tip} />
        <Circle cx={cx + ew + 1} cy={yt + 9} r={3} fill={p.tip} />
        {[cx - ew - 1, cx + ew + 1].map((x) => (
          <G key={x}>
            <Path d={`M${x} ${yt + 12} v4`} stroke="#8C6B3E" strokeWidth={1.2} />
            <Path d={`M${x - 3.5} ${yt + 23} Q${x - 3.5} ${yt + 16} ${x} ${yt + 16} Q${x + 3.5} ${yt + 16} ${x + 3.5} ${yt + 23}z`} fill="#E7B84A" />
          </G>
        ))}
      </G>
    );
  };
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Defs>
        <LinearGradient id="pRoof" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={p.roof[0]} />
          <Stop offset="1" stopColor={p.roof[1]} />
        </LinearGradient>
        <LinearGradient id="pWall" x1="0" y1="0" x2="1" y2="0">
          <Stop offset="0" stopColor="#FFFFFF" />
          <Stop offset="0.35" stopColor={p.wall} />
          <Stop offset="1" stopColor={p.wall} />
        </LinearGradient>
        <LinearGradient id="pShoji" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF8E2" />
          <Stop offset="1" stopColor={p.glow} />
        </LinearGradient>
        <RadialGradient id="pWin" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor={p.glow} stopOpacity={0.9} />
          <Stop offset="1" stopColor={p.glow} stopOpacity={0} />
        </RadialGradient>
        <RadialGradient id="pLantern" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#FFB07A" stopOpacity={0.7} />
          <Stop offset="1" stopColor="#FFB07A" stopOpacity={0} />
        </RadialGradient>
      </Defs>
      {/* stone base under floor 1 */}
      <Path d={`M${cx - pagodaHalfWidth(1, floors) - 30} ${yOf(1) + 52} H${cx + pagodaHalfWidth(1, floors) + 30} L${cx + pagodaHalfWidth(1, floors) + 40} ${yOf(1) + 84} H${cx - pagodaHalfWidth(1, floors) - 40}z`} fill="#C9BFB2" />
      {/* walls and windows */}
      {list.map((f) => {
        const hw = pagodaHalfWidth(f, floors);
        const top = yOf(f) - 2;
        const h = 44;
        const lit = f <= cleared || f === current;
        const wy = yOf(f) + 6;
        return (
          <G key={`w${f}`}>
            <Rect x={cx - hw} y={top} width={hw * 2} height={h} fill="url(#pWall)" />
            <Rect x={cx - hw} y={top} width={hw * 2} height={5} fill={p.woodd} />
            <Rect x={cx - hw} y={top} width={8} height={h} fill={p.wood} />
            <Rect x={cx + hw - 8} y={top} width={8} height={h} fill={p.wood} />
            {lit ? <Circle cx={cx} cy={wy + 13} r={30} fill="url(#pWin)" /> : null}
            <Rect x={cx - 20} y={wy - 2} width={40} height={30} rx={3} fill={p.woodd} />
            <Rect x={cx - 18} y={wy} width={36} height={26} fill={lit ? 'url(#pShoji)' : '#3A3550'} opacity={lit ? 1 : 0.8} />
            <Path d={`M${cx - 6} ${wy} V${wy + 26} M${cx + 6} ${wy} V${wy + 26} M${cx - 18} ${wy + 8.7} H${cx + 18} M${cx - 18} ${wy + 17.4} H${cx + 18}`} stroke={lit ? p.woodd : '#2A2640'} strokeWidth={1.4} opacity={0.75} />
          </G>
        );
      })}
      {/* balconies */}
      {list.map((f) => {
        const hw = pagodaHalfWidth(f, floors);
        const dy = yOf(f) + 40;
        return (
          <G key={`d${f}`}>
            <Rect x={cx - hw - 12} y={dy} width={hw * 2 + 24} height={7} rx={2} fill="#B98A5E" />
            <Rect x={cx - hw - 12} y={dy} width={hw * 2 + 24} height={2.5} fill="#E2BC8E" />
            <Rect x={cx - hw - 12} y={dy + 9} width={hw * 2 + 24} height={3} rx={1.5} fill={p.wood} />
          </G>
        );
      })}
      {/* roofs over each tier */}
      {list.map(roof)}
      {/* the spire with rings */}
      <Rect x={cx - 3} y={yOf(floors) - 70} width={6} height={48} fill="#B5832F" />
      {[0, 1, 2, 3, 4].map((k) => <Ellipse key={k} cx={cx} cy={yOf(floors) - 32 - k * 7} rx={8 - k * 0.6} ry={2.4} fill="#E7B84A" />)}
      <Path d={`M${cx} ${yOf(floors) - 86} Q${cx + 7} ${yOf(floors) - 76} ${cx} ${yOf(floors) - 70} Q${cx - 7} ${yOf(floors) - 76} ${cx} ${yOf(floors) - 86}z`} fill="#FFD45E" />
      {/* theme touches */}
      {element === 'ember'
        ? [3, 6, 9].flatMap((f) =>
            [-1, 1].map((s) => {
              const x = cx + s * (pagodaHalfWidth(f, floors) + 22);
              const y = yOf(f) + 4;
              return (
                <G key={`l${f}${s}`}>
                  <Circle cx={x} cy={y + 9} r={14} fill="url(#pLantern)" />
                  <Ellipse cx={x} cy={y + 9} rx={6.5} ry={8} fill="#E2574C" />
                  <Ellipse cx={x + 1.6} cy={y + 9} rx={4.2} ry={8} fill="#C8443B" />
                  <Rect x={x - 3.5} y={y} width={7} height={2.5} rx={1} fill="#3A2A2A" />
                  <Rect x={x - 3.5} y={y + 16.5} width={7} height={2.5} rx={1} fill="#3A2A2A" />
                </G>
              );
            }),
          )
        : null}
      {element === 'flower'
        ? [0.12, 0.88].map((fx, i) => {
            const x = width * fx;
            const y = yOf(2);
            return (
              <G key={`t${i}`}>
                <Path d={`M${x} ${y + 90} C${x - 4} ${y + 60} ${x + 6} ${y + 40} ${x - 4} ${y + 14}`} stroke="#7A4E3A" strokeWidth={8} fill="none" strokeLinecap="round" />
                <Circle cx={x - 8} cy={y + 6} r={24} fill="#F4A7C2" />
                <Circle cx={x + 18} cy={y} r={20} fill="#F7B8CF" />
                <Circle cx={x + 4} cy={y + 22} r={18} fill="#F7B8CF" />
                <Circle cx={x - 4} cy={y - 6} r={10} fill="#FAC9DA" />
              </G>
            );
          })
        : null}
    </Svg>
  );
}
