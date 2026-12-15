import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, RadialGradient, Path, Stop, ClipPath, G, Ellipse, Rect } from 'react-native-svg';

import type { FormId } from '../../game/raid';
const BEASTS: Record<FormId, number> = {
  frost: require('../../../assets/raid/beast_frost.png'),
  storm: require('../../../assets/raid/beast_storm.png'),
  toxic: require('../../../assets/raid/beast_toxic.png'),
  ember: require('../../../assets/raid/beast_ember.png'),
};
export const beastImage = (f: FormId) => BEASTS[f];
const WIND_SHADOW = require('../../../assets/raid/wind_shadow.png');

/** The boss, huge once it's free, in its current form. */
export function TitanArt({ size, shake = false, form = 'frost' }: { size: number; shake?: boolean; form?: FormId }) {
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [bob]);
  return (
    <Animated.View style={{ width: size, height: size, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.03] }) }, ...(shake ? [{ rotate: '2deg' }] : [])] }}>
      <Image source={BEASTS[form]} style={{ width: size, height: size }} resizeMode="contain" accessibilityLabel="The boss" />
    </Animated.View>
  );
}

/** The mystery: a huge glacier with a cold light pulsing somewhere deep inside. No shape is shown.
 *  `cracked` 0..1 adds cracks as the ice weakens. */
export function FrozenTitan({ size, cracked = 0 }: { size: number; cracked?: number }) {
  const w = size * 1.3;
  const h = size;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 1600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [glow]);
  return (
    <View style={{ width: w, height: h }} accessibilityLabel="A huge glacier. Something is inside.">
      <Glacier w={w} h={h} part="back" cracked={cracked} />
      <Glacier w={w} h={h} part="front" cracked={cracked} />
    </View>
  );
}

/** Before it arrives: a little blizzard scene. Snow blows sideways across a dark sky, and far behind it,
 *  barely visible, something huge with glowing eyes is waiting. */
export function ColdWind({ size }: { size: number }) {
  const w = Math.round(size * 1.3);
  const h = Math.round(size);
  const near = useRef(new Animated.Value(0)).current;
  const far = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(near, { toValue: 1, duration: 1900, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.timing(far, { toValue: 1, duration: 3600, easing: Easing.linear, useNativeDriver: true }));
    const c = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 2200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    a.start(); b.start(); c.start();
    return () => { a.stop(); b.stop(); c.stop(); };
  }, [near, far, glow]);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const flakes = React.useMemo(() => (n: number, seed: number, big: number) =>
    Array.from({ length: n }, (_, i) => {
      const r = (k: number) => ((Math.sin((i + 1) * 12.9898 * k + seed) * 43758.5453) % 1 + 1) % 1;
      return { x: r(1) * w, y: r(2) * h, s: Math.max(1.5, big * (0.6 + r(3) * 0.8)) };
    }), [w, h]);
  const layer = (v: Animated.Value, pts: { x: number; y: number; s: number }[], op: number) => (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, opacity: op,
      transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -w] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, h] }) }] }}>
      {[[0, 0], [w, 0], [0, -h], [w, -h]].map(([ox, oy], k) => pts.map((f, i) => (
        <View key={`${k}-${i}`} style={{ position: 'absolute', left: f.x + ox, top: f.y + oy, width: f.s * 1.8, height: f.s, borderRadius: f.s, backgroundColor: '#FFFFFF', transform: [{ rotate: '-38deg' }] }} />
      )))}
    </Animated.View>
  );
  const sil = h * 1.45;
  return (
    <View style={{ width: w, height: h, borderRadius: Math.max(10, h * 0.14), overflow: 'hidden' }} accessibilityLabel="A blizzard. Something huge is out there.">
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`sky${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#101B38" />
            <Stop offset="0.7" stopColor="#3A5A8E" />
            <Stop offset="1" stopColor="#7FA6D4" />
          </LinearGradient>
        </Defs>
        <Path d={`M0,0 H${w} V${h} H0 Z`} fill={`url(#sky${uid})`} />
      </Svg>
      {layer(far, flakes(14, 7, h * 0.018), 0.55)}
      {/* far away, behind the snow: very blurry, just a shape and two eyes */}
      <Animated.Image source={WIND_SHADOW} resizeMode="contain" style={{ position: 'absolute', width: sil, height: sil, left: (w - sil) / 2, top: h * 0.42 - sil * 0.406,
        opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.95] }) }} />
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`fog${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0.35" stopColor="#CFE3F7" stopOpacity={0} />
            <Stop offset="1" stopColor="#CFE3F7" stopOpacity={0.7} />
          </LinearGradient>
        </Defs>
        <Path d={`M0,0 H${w} V${h} H0 Z`} fill={`url(#fog${uid})`} />
        <Path d={`M0,${h * 0.8} C${w * 0.2},${h * 0.72} ${w * 0.38},${h * 0.84} ${w * 0.55},${h * 0.79} C${w * 0.72},${h * 0.74} ${w * 0.86},${h * 0.8} ${w},${h * 0.76} V${h} H0 Z`} fill="#EAF4FF" />
        <Path d={`M0,${h * 0.9} C${w * 0.3},${h * 0.85} ${w * 0.6},${h * 0.95} ${w},${h * 0.88} V${h} H0 Z`} fill="#FFFFFF" />
      </Svg>
      {layer(near, flakes(18, 3, h * 0.03), 0.95)}
    </View>
  );
}

/* A wide, flat-topped slab of ice: stepped ledges, a snow cap, blue faces and hanging icicles. */
const TOP: [number, number][] = [[0.05, 0.5], [0.11, 0.37], [0.27, 0.34], [0.33, 0.22], [0.64, 0.2], [0.7, 0.31], [0.87, 0.33], [0.94, 0.47]];
const pt = (w: number, h: number, [x, y]: [number, number]) => `${(x * w).toFixed(1)},${(y * h).toFixed(1)}`;
function glacierPath(w: number, h: number) {
  return `M${pt(w, h, [0.02, 0.9])} L${TOP.map((q) => pt(w, h, q)).join(' L')} L${pt(w, h, [0.98, 0.9])} Q${pt(w, h, [0.97, 0.99])} ${pt(w, h, [0.86, 0.99])} L${pt(w, h, [0.14, 0.99])} Q${pt(w, h, [0.03, 0.99])} ${pt(w, h, [0.02, 0.9])} Z`;
}
function snowPath(w: number, h: number) {
  // a cap that follows the top edge, with soft drips
  const drop = (x: number, y: number, d: number) => `L${pt(w, h, [x, y + d])} L${pt(w, h, [x + 0.03, y + 0.02])}`;
  return `M${pt(w, h, [0.05, 0.5])} L${pt(w, h, [0.11, 0.37])} L${pt(w, h, [0.27, 0.34])} L${pt(w, h, [0.33, 0.22])} L${pt(w, h, [0.64, 0.2])} L${pt(w, h, [0.7, 0.31])} L${pt(w, h, [0.87, 0.33])} L${pt(w, h, [0.94, 0.47])}
    L${pt(w, h, [0.9, 0.44])} ${drop(0.84, 0.39, 0.05)} L${pt(w, h, [0.72, 0.38])} L${pt(w, h, [0.66, 0.28])} ${drop(0.56, 0.27, 0.06)} L${pt(w, h, [0.44, 0.28])} ${drop(0.38, 0.28, 0.04)} L${pt(w, h, [0.32, 0.3])} L${pt(w, h, [0.27, 0.4])} ${drop(0.18, 0.4, 0.05)} L${pt(w, h, [0.12, 0.43])} Z`;
}

function CoreGlow({ w, h }: { w: number; h: number }) {
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={w} height={h}>
      <Defs>
        <RadialGradient id={`cg${uid}`} cx="50%" cy="62%" rx="34%" ry="30%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
          <Stop offset="0.35" stopColor="#9FE6FF" stopOpacity={0.7} />
          <Stop offset="1" stopColor="#4FA8E8" stopOpacity={0} />
        </RadialGradient>
        <ClipPath id={`cc${uid}`}><Path d={glacierPath(w, h)} /></ClipPath>
      </Defs>
      <G clipPath={`url(#cc${uid})`}><Ellipse cx={w * 0.5} cy={h * 0.62} rx={w * 0.34} ry={h * 0.3} fill={`url(#cg${uid})`} /></G>
    </Svg>
  );
}

function Glacier({ w, h, part, cracked }: { w: number; h: number; part: 'back' | 'front'; cracked: number }) {
  const d = glacierPath(w, h);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const X = (x: number) => x * w;
  const Y = (y: number) => y * h;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`gb${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#CDEBFF" />
          <Stop offset="0.55" stopColor="#7DBDEB" />
          <Stop offset="1" stopColor="#3F86C9" />
        </LinearGradient>
        <ClipPath id={`gc${uid}`}><Path d={d} /></ClipPath>
      </Defs>
      {part === 'back' ? (
        <G clipPath={`url(#gc${uid})`}>
          <Path d={d} fill={`url(#gb${uid})`} />
          {/* faces catching the light (left) and in shadow (right) */}
          <Path d={`M${X(0.02)},${Y(0.9)} L${X(0.05)},${Y(0.5)} L${X(0.11)},${Y(0.37)} L${X(0.2)},${Y(0.99)} Z`} fill="rgba(255,255,255,0.28)" />
          <Path d={`M${X(0.33)},${Y(0.22)} L${X(0.4)},${Y(0.99)} L${X(0.27)},${Y(0.99)} L${X(0.27)},${Y(0.34)} Z`} fill="rgba(255,255,255,0.16)" />
          <Path d={`M${X(0.64)},${Y(0.2)} L${X(0.7)},${Y(0.31)} L${X(0.74)},${Y(0.99)} L${X(0.6)},${Y(0.99)} Z`} fill="rgba(20,70,140,0.18)" />
          <Path d={`M${X(0.87)},${Y(0.33)} L${X(0.94)},${Y(0.47)} L${X(0.98)},${Y(0.9)} L${X(0.84)},${Y(0.99)} Z`} fill="rgba(20,70,140,0.28)" />
          {/* layered bands and deep crevasses */}
          {[0.55, 0.68, 0.8].map((y) => <Path key={y} d={`M0,${Y(y)} C${X(0.3)},${Y(y - 0.03)} ${X(0.6)},${Y(y + 0.03)} ${w},${Y(y - 0.01)}`} stroke="rgba(255,255,255,0.22)" strokeWidth={2} fill="none" />)}
          {[0.22, 0.46, 0.58, 0.8].map((x, i) => <Path key={x} d={`M${X(x)},${Y(0.4 + (i % 2) * 0.05)} l${i % 2 ? -4 : 3},${Y(0.25)} l${i % 2 ? 3 : -2},${Y(0.18)}`} stroke="rgba(25,80,150,0.35)" strokeWidth={2} fill="none" strokeLinecap="round" />)}
        </G>
      ) : (
        <>
          <G clipPath={`url(#gc${uid})`}>
            <Path d={snowPath(w, h)} fill="#FFFFFF" />
            <Path d={`M${X(0.12)},${Y(0.52)} L${X(0.17)},${Y(0.48)} L${X(0.15)},${Y(0.7)} Z`} fill="rgba(255,255,255,0.6)" />
            <Path d={`M0,${Y(0.9)} C${X(0.3)},${Y(0.86)} ${X(0.7)},${Y(0.95)} ${w},${Y(0.88)} L${w},${h} L0,${h} Z`} fill="rgba(255,255,255,0.85)" />
            {cracked > 0.2 ? <Path d={`M${X(0.4)},${Y(0.3)} l10,22 l-8,18 l14,22`} stroke="#FFFFFF" strokeWidth={3.5} fill="none" strokeLinecap="round" /> : null}
            {cracked > 0.45 ? <Path d={`M${X(0.62)},${Y(0.28)} l-9,26 l11,18 l-6,18`} stroke="#FFFFFF" strokeWidth={3.5} fill="none" strokeLinecap="round" /> : null}
            {cracked > 0.7 ? <Path d={`M${X(0.18)},${Y(0.56)} l22,8 l8,20 M${X(0.82)},${Y(0.56)} l-20,12 l-5,22`} stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" /> : null}
          </G>
          {/* icicles hanging off the upper ledges */}
          {[[0.15, 0.4, 0.07], [0.2, 0.36, 0.05], [0.45, 0.27, 0.06], [0.52, 0.27, 0.04], [0.78, 0.36, 0.06], [0.83, 0.37, 0.04]].map(([x, y, l], i) => (
            <Path key={i} d={`M${X(x - 0.012)},${Y(y)} L${X(x + 0.012)},${Y(y)} L${X(x)},${Y(y + l)} Z`} fill="rgba(240,250,255,0.95)" />
          ))}
          <Path d={d} fill="none" stroke="rgba(255,255,255,0.95)" strokeWidth={2.5} strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}

/** The garden sky during the event: a dark blizzard sky. While gardens are frozen, the thing that froze them
 *  stands far off in the storm, a blurry shape with two glowing eyes. Once the fight starts it's gone from the sky. */
export function BlizzardSky({ w, h, titan = true }: { w: number; h: number; titan?: boolean }) {
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0, duration: 2400, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [glow]);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const base = h - 34;
  const sil = Math.min(170, h * 0.95);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }}>
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`bs${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#0E1833" stopOpacity={0.96} />
            <Stop offset="0.65" stopColor="#2C4677" stopOpacity={0.93} />
            <Stop offset="1" stopColor="#9DB9DD" stopOpacity={0.9} />
          </LinearGradient>
        </Defs>
        <Path d={`M0,0 H${w} V${h} H0 Z`} fill={`url(#bs${uid})`} />
        <Path d={`M0,${base - 18} L${w * 0.12},${base - 40} L${w * 0.24},${base - 22} L${w * 0.34},${base - 46} L${w * 0.44},${base - 24} L${w},${base - 30} V${h} H0 Z`} fill="#4B6797" opacity={0.6} />
      </Svg>
      {titan ? (
        <Animated.Image source={WIND_SHADOW} resizeMode="contain" style={{ position: 'absolute', width: sil, height: sil, left: w * 0.66 - sil / 2, top: base - sil * 0.78,
          opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0.95] }) }} />
      ) : null}
      <Svg width={w} height={h} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id={`fg${uid}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#DCEBFA" stopOpacity={0} />
            <Stop offset="1" stopColor="#DCEBFA" stopOpacity={0.85} />
          </LinearGradient>
        </Defs>
        <Path d={`M0,${h * 0.5} H${w} V${h} H0 Z`} fill={`url(#fg${uid})`} />
      </Svg>
    </View>
  );
}

/** A frozen garden floor: thick ice in big plates, a few long shine streaks, and cracks that spread as
 *  `cracked` goes from 0 to 1 (your own steps). */
export function IceFloor({ w, h, cracked = 0 }: { w: number; h: number; cracked?: number }) {
  const cells = React.useMemo(() => {
    // A fixed, hand-made-looking web of ice plates (no randomness, so it never jumps).
    const out: string[] = [];
    const cols = Math.ceil(w / 96) + 1;
    const rows = Math.ceil(h / 84) + 1;
    const jit = (i: number, k: number) => ((Math.sin(i * 12.9898 + k * 78.233) * 43758.5453) % 1 + 1) % 1;
    const P = (c: number, r: number) => [c * 96 + (jit(c * 31 + r, 1) - 0.5) * 50, r * 84 + (jit(c + r * 17, 2) - 0.5) * 44];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const [x, y] = P(c, r); const [x2, y2] = P(c + 1, r); const [x3, y3] = P(c, r + 1);
      out.push(`M${x.toFixed(0)},${y.toFixed(0)} L${x2.toFixed(0)},${y2.toFixed(0)} M${x.toFixed(0)},${y.toFixed(0)} L${x3.toFixed(0)},${y3.toFixed(0)}`);
    }
    return out.join(' ');
  }, [w, h]);
  const cracks = React.useMemo(() => {
    const list: string[] = [];
    for (let i = 0; i < 10; i++) {
      const jit = (k: number) => ((Math.sin((i + 1) * 91.7 * k) * 43758.5453) % 1 + 1) % 1;
      let x = 30 + jit(1) * (w - 60), y = 20 + jit(2) * (h - 40), a = jit(3) * 6.28;
      let d = `M${x.toFixed(0)},${y.toFixed(0)}`;
      for (let k = 0; k < 7; k++) { a += (jit(4 + k) - 0.5) * 1.2; x += Math.cos(a) * 26; y += Math.sin(a) * 26; d += ` L${x.toFixed(0)},${y.toFixed(0)}`; }
      list.push(d);
    }
    return list;
  }, [w, h]);
  const shown = Math.round(Math.min(1, Math.max(0, cracked)) * cracks.length);
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Path d={cells} stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={1.6} fill="none" />
      {[0.08, 0.42, 0.74].map((k) => (
        <Path key={k} d={`M${w * k},${h} L${w * k + 50},${h} L${w * k + 50 + h * 0.8},0 L${w * k + h * 0.8},0 Z`} fill="#FFFFFF" fillOpacity={0.12} />
      ))}
      {cracks.slice(0, shown).map((d, i) => (
        <React.Fragment key={i}>
          <Path d={d} stroke="#FFFFFF" strokeOpacity={0.5} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          <Path d={d} stroke="#FFFFFF" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </React.Fragment>
      ))}
    </Svg>
  );
}

/** On a white, snowy garden plain white flakes vanish, so give them a soft blue edge. */
const FLAKE_ON_LIGHT = { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: 'rgba(110,160,205,0.45)' };

/** Falling snow for raid backgrounds. */
export function Snow({ width, height, count = 26, onLight = false, duration = 9000 }: { width: number; height: number; count?: number; onLight?: boolean; duration?: number }) {
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(fall, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [fall, duration]);
  const flakes = React.useMemo(() => Array.from({ length: count }, (_, i) => ({ x: (i * 53) % Math.max(1, width), y: (i * 97) % Math.max(1, height), s: 3 + (i % 3) * 2 })), [count, width, height]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.25, 0] }) }] }]}>
      {flakes.map((f, i) => (
        <View key={i} style={{ position: 'absolute', left: f.x, top: f.y, width: f.s, height: f.s, borderRadius: f.s, backgroundColor: 'rgba(255,255,255,0.85)', ...(onLight ? FLAKE_ON_LIGHT : null) }} />
      ))}
      {flakes.map((f, i) => (
        <View key={`b${i}`} style={{ position: 'absolute', left: f.x, top: f.y + height * 0.25, width: f.s, height: f.s, borderRadius: f.s, backgroundColor: 'rgba(255,255,255,0.85)', ...(onLight ? FLAKE_ON_LIGHT : null) }} />
      ))}
    </Animated.View>
  );
}

/** Frost creeping in from the screen edges (teaser days). strength 0..1. */
export function FrostEdges({ strength }: { strength: number }) {
  if (strength <= 0) return null;
  const a = Math.min(1, strength);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[styles.edge, { top: 0, left: 0, right: 0, height: 70 * a, opacity: 0.9 * a }]} />
      <View style={[styles.edge, { bottom: 0, left: 0, right: 0, height: 50 * a, opacity: 0.7 * a }]} />
      <View style={[styles.edge, { top: 0, bottom: 0, left: 0, width: 26 * a, opacity: 0.8 * a }]} />
      <View style={[styles.edge, { top: 0, bottom: 0, right: 0, width: 26 * a, opacity: 0.8 * a }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  edge: { position: 'absolute', backgroundColor: 'rgba(214,238,255,0.85)', shadowColor: '#BFE3FF', shadowOpacity: 1, shadowRadius: 20 },
});


/* ---------------- Element weather around the boss ---------------- */
const RAIN_COLORS: Record<FormId, string[]> = {
  frost: ['#FFFFFF', '#DDF3FF'],
  storm: ['#FFF7B0', '#FFE14A'],
  toxic: ['#B6FF3C', '#7ED321'],
  ember: ['#FFC24A', '#FF7A1A'],
};
/** The boss's element falling around it: snow, sparks, slime drips or embers. Storm adds lightning strikes. */
export function ElementRain({ form, width, height, count = 22 }: { form: FormId; width: number; height: number; count?: number }) {
  const fall = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fall.setValue(0);
    const a = Animated.loop(Animated.timing(fall, { toValue: 1, duration: form === 'storm' ? 2600 : form === 'frost' ? 7000 : 4200, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.sequence([
      Animated.delay(900),
      Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0.2, duration: 80, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 1, duration: 60, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 300, useNativeDriver: true }),
      Animated.delay(1300),
    ]));
    a.start(); if (form === 'storm') b.start();
    return () => { a.stop(); b.stop(); };
  }, [fall, flash, form]);
  const drops = React.useMemo(() => Array.from({ length: count }, (_, i) => {
    const r = (k: number) => ((Math.sin((i + 1) * 9.13 * k) * 43758.5453) % 1 + 1) % 1;
    return { x: r(1) * width, y: r(2) * height, s: 3 + r(3) * 5, c: RAIN_COLORS[form][i % 2] };
  }), [count, width, height, form]);
  const shape = (d: { x: number; y: number; s: number; c: string }, k: string, dy: number) => {
    const base = { position: 'absolute' as const, left: d.x, top: d.y + dy, backgroundColor: d.c };
    if (form === 'storm') return <View key={k} style={{ ...base, width: 2.5, height: d.s * 3, borderRadius: 2, shadowColor: d.c, shadowOpacity: 1, shadowRadius: 6 }} />;
    if (form === 'toxic') return <View key={k} style={{ ...base, width: d.s, height: d.s * 1.5, borderTopLeftRadius: d.s, borderTopRightRadius: d.s, borderBottomLeftRadius: d.s, borderBottomRightRadius: d.s, opacity: 0.85 }} />;
    if (form === 'ember') return <View key={k} style={{ ...base, width: d.s, height: d.s, borderRadius: d.s, shadowColor: '#FF6A00', shadowOpacity: 1, shadowRadius: 8 }} />;
    return <View key={k} style={{ ...base, width: d.s, height: d.s, borderRadius: d.s, opacity: 0.9 }} />;
  };
  const bolt = (x: number, y: number, sc: number, k: string) => (
    <Svg key={k} width={34 * sc} height={76 * sc} viewBox="0 0 34 76" style={{ position: 'absolute', left: x, top: y }}>
      <Path d="M20 0 L8 34 L18 34 L4 72 L30 26 L19 26 L28 0 Z" fill="#FFFFFF" stroke="#FFE14A" strokeWidth={2} />
    </Svg>
  );
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' }}>
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-height, 0] }) }] }]}>
        {drops.map((d, i) => shape(d, `a${i}`, 0))}
        {drops.map((d, i) => shape(d, `b${i}`, height))}
      </Animated.View>
      {form === 'storm' ? (
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: flash }]}>
          {bolt(width * 0.06, height * 0.12, 1.3, 'l1')}
          {bolt(width * 0.78, height * 0.3, 1.1, 'l2')}
          {bolt(width * 0.62, height * 0.02, 0.8, 'l3')}
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * Frost creeping in over the garden in the days before it arrives: soft white frost along the garden's own
 * edges with fern-like ice crystals growing from the corners and sides. Only covers the garden, never the
 * controls. `strength` 0..1 (more the closer it gets).
 */
export function GardenFrost({ w, h, strength }: { w: number; h: number; strength: number }) {
  const s = Math.max(0, Math.min(1, strength));
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  const edge = 22 + 46 * s;
  const ferns = React.useMemo(() => {
    const out: { d: string; o: number; w: number }[] = [];
    const rnd = (i: number) => ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
    let seed = 1;
    const grow = (x: number, y: number, a: number, len: number, depth: number) => {
      if (depth <= 0 || len < 4) return;
      const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len;
      out.push({ d: `M${x.toFixed(1)},${y.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}`, o: 0.35 + depth * 0.12, w: 0.6 + depth * 0.45 });
      // side needles all along the branch, like frost on a window
      const n = 3 + Math.floor(len / 14);
      for (let k = 1; k <= n; k++) {
        const t = k / (n + 1);
        const px = x + (x2 - x) * t, py = y + (y2 - y) * t;
        const nl = len * 0.32 * (1 - t * 0.5);
        for (const side of [-1, 1]) {
          const na = a + side * (0.95 + rnd(seed++) * 0.2);
          out.push({ d: `M${px.toFixed(1)},${py.toFixed(1)} L${(px + Math.cos(na) * nl).toFixed(1)},${(py + Math.sin(na) * nl).toFixed(1)}`, o: 0.3 + depth * 0.08, w: 0.5 + depth * 0.2 });
        }
      }
      grow(x2, y2, a + (rnd(seed++) - 0.5) * 0.5, len * 0.72, depth - 1);
      if (depth > 1) grow(x + (x2 - x) * 0.55, y + (y2 - y) * 0.55, a + (rnd(seed++) > 0.5 ? 0.7 : -0.7), len * 0.55, depth - 1);
    };
    const reach = 40 + 70 * s;
    // corners
    grow(0, 0, Math.PI * 0.25, reach, 3); grow(0, 0, Math.PI * 0.1, reach * 0.8, 3); grow(0, 0, Math.PI * 0.4, reach * 0.8, 3);
    grow(w, 0, Math.PI * 0.75, reach, 3); grow(w, 0, Math.PI * 0.9, reach * 0.8, 3); grow(w, 0, Math.PI * 0.6, reach * 0.8, 3);
    grow(0, h, -Math.PI * 0.25, reach, 3); grow(0, h, -Math.PI * 0.1, reach * 0.8, 3); grow(0, h, -Math.PI * 0.4, reach * 0.8, 3);
    grow(w, h, -Math.PI * 0.75, reach, 3); grow(w, h, -Math.PI * 0.9, reach * 0.8, 3); grow(w, h, -Math.PI * 0.6, reach * 0.8, 3);
    // a few shorter ones creeping in from the sides
    for (let i = 1; i <= 3; i++) {
      const y = (h * i) / 4 + (rnd(seed++) - 0.5) * 60;
      grow(0, y, (rnd(seed++) - 0.5) * 0.6, reach * 0.55, 2);
      grow(w, y + 30, Math.PI + (rnd(seed++) - 0.5) * 0.6, reach * 0.55, 2);
    }
    for (let i = 1; i <= 3; i++) grow((w * i) / 4, 0, Math.PI / 2 + (rnd(seed++) - 0.5) * 0.6, reach * 0.4, 2);
    return out;
  }, [w, h, s]);
  const sparkles = React.useMemo(() => {
    const r = (i: number) => ((Math.sin(i * 7.77) * 43758.5453) % 1 + 1) % 1;
    const out: [number, number, number][] = [];
    for (let i = 0; i < 14; i++) {
      const corner = i % 4;
      const dx = r(i * 3 + 1) * edge * 2.2, dy = r(i * 3 + 2) * edge * 2.2;
      out.push([corner % 2 ? w - dx : dx, corner > 1 ? h - dy : dy, 3 + r(i * 3 + 3) * 4]);
    }
    return out;
  }, [w, h, edge]);
  if (s <= 0) return null;
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`ft${uid}`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#F4FBFF" stopOpacity={0.85} /><Stop offset="1" stopColor="#F4FBFF" stopOpacity={0} /></LinearGradient>
        <LinearGradient id={`fb${uid}`} x1="0" y1="1" x2="0" y2="0"><Stop offset="0" stopColor="#F4FBFF" stopOpacity={0.85} /><Stop offset="1" stopColor="#F4FBFF" stopOpacity={0} /></LinearGradient>
        <LinearGradient id={`fl${uid}`} x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor="#F4FBFF" stopOpacity={0.8} /><Stop offset="1" stopColor="#F4FBFF" stopOpacity={0} /></LinearGradient>
        <LinearGradient id={`fr${uid}`} x1="1" y1="0" x2="0" y2="0"><Stop offset="0" stopColor="#F4FBFF" stopOpacity={0.8} /><Stop offset="1" stopColor="#F4FBFF" stopOpacity={0} /></LinearGradient>
        <RadialGradient id={`fc${uid}`} cx="50%" cy="50%" r="50%"><Stop offset="0" stopColor="#F6FCFF" stopOpacity={0.75} /><Stop offset="1" stopColor="#F6FCFF" stopOpacity={0} /></RadialGradient>
      </Defs>
      {[[0, 0], [w, 0], [0, h], [w, h]].map(([cx, cy], i) => <Ellipse key={`c${i}`} cx={cx} cy={cy} rx={edge * 2.6} ry={edge * 2.2} fill={`url(#fc${uid})`} />)}
      <Rect x={0} y={0} width={w} height={edge} fill={`url(#ft${uid})`} />
      <Rect x={0} y={h - edge} width={w} height={edge} fill={`url(#fb${uid})`} />
      <Rect x={0} y={0} width={edge * 0.8} height={h} fill={`url(#fl${uid})`} />
      <Rect x={w - edge * 0.8} y={0} width={edge * 0.8} height={h} fill={`url(#fr${uid})`} />
      {/* a soft frosted glow under the thicker branches, then the crisp crystal lines on top */}
      {ferns.filter((f) => f.w > 1.2).map((f, i) => <Path key={`g${i}`} d={f.d} stroke="#EAF6FF" strokeOpacity={0.35} strokeWidth={f.w * 3.2} strokeLinecap="round" />)}
      {ferns.map((f, i) => <Path key={i} d={f.d} stroke="#FFFFFF" strokeOpacity={Math.min(1, f.o)} strokeWidth={f.w} strokeLinecap="round" />)}
      {sparkles.map(([x, y, r], i) => <Path key={`s${i}`} d={`M${x},${y - r} L${x + r * 0.25},${y - r * 0.25} L${x + r},${y} L${x + r * 0.25},${y + r * 0.25} L${x},${y + r} L${x - r * 0.25},${y + r * 0.25} L${x - r},${y} L${x - r * 0.25},${y - r * 0.25} Z`} fill="#FFFFFF" fillOpacity={0.9} />)}
    </Svg>
  );
}
