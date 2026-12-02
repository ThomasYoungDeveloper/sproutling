import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { play, type SoundName } from '../lib/sound';
import { shortNumber } from '../lib/shortNumber';
import Svg, { Circle, Defs, Path, RadialGradient, Stop } from 'react-native-svg';
import { ShinyStars } from './ShinyFx';

/** A short buzz. Works on phones, and on the web wherever the browser supports vibration. */
const DEFAULT_SOUND = { light: 'tap', medium: 'pop', heavy: 'thud', success: 'chime' } as const;

/** A little vibration plus a matching sound. Pass a sound name to use a special one, or 'none'. */
export function buzz(kind: 'light' | 'medium' | 'heavy' | 'success' = 'light', sound?: SoundName | 'none') {
  if (sound !== 'none') play(sound ?? DEFAULT_SOUND[kind]);
  try {
    const p =
      kind === 'success'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
        : Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
    p?.catch?.(() => {});
  } catch {}
}

const CONFETTI_COLORS = ['#FF9E7A', '#FFD25E', '#2FB58A', '#8FC9F0', '#B9AAF2', '#FF7EB6'];

/** A burst of falling confetti. `amount` scales with rarity. */
export function Confetti({ amount = 40, colors = CONFETTI_COLORS, width = 360, height = 640 }: { amount?: number; colors?: string[]; width?: number; height?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: amount }, (_, i) => ({
        x: Math.random() * width,
        drift: (Math.random() - 0.5) * 160,
        delay: Math.random() * 300,
        dur: 1400 + Math.random() * 1200,
        size: 6 + Math.random() * 7,
        color: colors[i % colors.length],
        spin: Math.random() > 0.5 ? 1 : -1,
        round: Math.random() > 0.6,
        v: new Animated.Value(0),
      })),
    [amount, width],
  );
  useEffect(() => {
    Animated.parallel(
      pieces.map((p) => Animated.timing(p.v, { toValue: 1, duration: p.dur, delay: p.delay, easing: Easing.out(Easing.quad), useNativeDriver: true })),
    ).start();
  }, [pieces]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {pieces.map((p, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: p.x,
            top: -20,
            width: p.size,
            height: p.round ? p.size : p.size * 0.5,
            borderRadius: p.round ? p.size : 2,
            backgroundColor: p.color,
            opacity: p.v.interpolate({ inputRange: [0, 0.8, 1], outputRange: [1, 1, 0] }),
            transform: [
              { translateY: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, height] }) },
              { translateX: p.v.interpolate({ inputRange: [0, 1], outputRange: [0, p.drift] }) },
              { rotate: p.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${p.spin * 540}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

/** Wedge-shaped beams from the center of a 100×100 box, angles in degrees. */
function beamPath(start: number, width: number, len = 50) {
  const a = (start * Math.PI) / 180;
  const b = ((start + width) * Math.PI) / 180;
  return `M50 50L${(50 + len * Math.cos(a)).toFixed(2)} ${(50 + len * Math.sin(a)).toFixed(2)}L${(50 + len * Math.cos(b)).toFixed(2)} ${(50 + len * Math.sin(b)).toFixed(2)}Z`;
}
/** God rays: thin shafts of different lengths, in 4 groups that shimmer at their own pace. */
const GOD_RAYS: string[][] = (() => {
  const groups: string[][] = [[], [], [], []];
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  for (let k = 0; k < 28; k++) groups[k % 4].push(beamPath(k * (360 / 28) + (rnd() - 0.5) * 8, 1.2 + rnd() * 2, 30 + rnd() * 20));
  return groups;
})();
const WIDE = Array.from({ length: 12 }, (_, k) => beamPath(k * 30, 9)).join('');
const THIN = Array.from({ length: 24 }, (_, k) => beamPath(k * 15 + 7, 3)).join('');

function useLoop(duration: number, delay = 0, pingPong = false) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = pingPong
      ? Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, { toValue: 1, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
          Animated.timing(v, { toValue: 0, duration, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        ])
      : Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true });
    const loop = Animated.loop(anim);
    loop.start();
    return () => loop.stop();
  }, [v, duration, delay, pingPong]);
  return v;
}

function Beams({ d, id, color, core, size, spin, reverse }: { d: string; id: string; color: string; core: number; size: number; spin: Animated.Value; reverse?: boolean }) {
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: reverse ? ['360deg', '0deg'] : ['0deg', '360deg'] }) }] }]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={id} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={color} stopOpacity={core} />
            <Stop offset="0.55" stopColor={color} stopOpacity={core * 0.45} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Path d={d} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

/**
 * Light behind a reveal: a sunburst of beams that fade out (two layers turning opposite ways), thin god rays that
 * shimmer, a soft glow that breathes, and twinkling stars. Tinted by rarity; the core stays white.
 */
export function Rays({ color, size = 340 }: { color: string; size?: number; count?: number }) {
  const grow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(grow, { toValue: 1, duration: 500, easing: Easing.out(Easing.back(1.5)), useNativeDriver: true }).start();
  }, [grow]);
  const slow = useLoop(18000);
  const fast = useLoop(12000);
  const drift = useLoop(30000);
  const glow = useLoop(1400, 0, true);
  const flick = [useLoop(900, 0, true), useLoop(1100, 300, true), useLoop(800, 600, true), useLoop(1300, 150, true)];
  const uid = useRef(`r${Math.random().toString(36).slice(2, 8)}`).current;
  const d = size * 1.5;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: d, height: d, alignItems: 'center', justifyContent: 'center', transform: [{ scale: grow }] }}>
      <Beams d={WIDE} id={`${uid}w`} color="#FFFFFF" core={0.55} size={d} spin={slow} />
      <Beams d={THIN} id={`${uid}t`} color={color} core={0.7} size={d} spin={fast} reverse />
      <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: drift.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
        {GOD_RAYS.map((g, i) => (
          <Animated.View key={i} style={[StyleSheet.absoluteFill, { opacity: flick[i].interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.9] }) }]}>
            <Svg width={d} height={d} viewBox="0 0 100 100">
              <Defs>
                <RadialGradient id={`${uid}g${i}`} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
                  <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.95} />
                  <Stop offset="0.6" stopColor="#FFFFFF" stopOpacity={0.35} />
                  <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Path d={g.join('')} fill={`url(#${uid}g${i})`} />
            </Svg>
          </Animated.View>
        ))}
      </Animated.View>
      <Animated.View style={{ position: 'absolute', width: size * 0.65, height: size * 0.65, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] }) }] }}>
        <Svg width={size * 0.65} height={size * 0.65} viewBox="0 0 100 100">
          <Defs>
            <RadialGradient id={`${uid}c`} cx="50" cy="50" r="50" gradientUnits="userSpaceOnUse">
              <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
              <Stop offset="0.45" stopColor={color} stopOpacity={0.4} />
              <Stop offset="1" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={50} cy={50} r={50} fill={`url(#${uid}c)`} />
        </Svg>
      </Animated.View>
      <View style={{ position: 'absolute', width: size, height: size }}>
        <ShinyStars size={size} />
      </View>
    </Animated.View>
  );
}

/** Pops children in with an overshoot, after an optional delay. */
export function PopIn({ children, delay = 0, from = 0.2 }: { children: React.ReactNode; delay?: number; from?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay, friction: 5, tension: 120, useNativeDriver: true }).start();
  }, []);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [from, 1] }) }] }}>
      {children}
    </Animated.View>
  );
}

/** Full-screen white flash used at the moment something cracks open. */
export function Flash({ onDone }: { onDone?: () => void }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 0, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => onDone?.());
  }, []);
  return <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: v }]} />;
}

/** Counts a number up (from 0, or from where it was when the target goes up) for a satisfying coin tally. */
export function useCountUp(target: number, duration = 900, start = true): number {
  const [n, setN] = React.useState(0);
  const cur = useRef(0);
  cur.current = n;
  useEffect(() => {
    if (!start) return;
    let raf: any;
    const t0 = Date.now();
    const from = cur.current;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / duration);
      setN(Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = setTimeout(tick, 16);
    };
    tick();
    return () => clearTimeout(raf);
  }, [target, start]);
  return n;
}

/** A shake animation driven by a key that changes on every tap. */
export function useShake(trigger: number, strength = 10) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!trigger) return;
    v.setValue(0);
    Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 50, useNativeDriver: true }),
      Animated.timing(v, { toValue: -1, duration: 70, useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
  }, [trigger]);
  return {
    transform: [
      { translateX: v.interpolate({ inputRange: [-1, 1], outputRange: [-strength, strength] }) },
      { rotate: v.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] }) },
    ],
  };
}

/** Gentle idle wobble so eggs and chests look alive before you tap them. */
export function useIdleWobble() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 120, useNativeDriver: true }),
        Animated.timing(v, { toValue: -1, duration: 160, useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 120, useNativeDriver: true }),
        Animated.delay(1200),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  return { transform: [{ rotate: v.interpolate({ inputRange: [-1, 1], outputRange: ['-5deg', '5deg'] }) }] };
}

/** Wraps children in the idle wobble (for eggs that are ready to hatch). */
export function Wobble({ children }: { children: React.ReactNode }) {
  const style = useIdleWobble();
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** A pill number that rolls from its old value to its new one and bumps when it goes up. */
export function RollingNumber({ value, style, prefix = '', short = false }: { value: number; style?: any; prefix?: string; /** 10K / 1.2M / 3B instead of the full number. */ short?: boolean }) {
  const [shown, setShown] = React.useState(value);
  const from = useRef(value);
  const bump = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const start = from.current;
    if (start === value) return;
    if (value > start) {
      play('coin');
      bump.setValue(0);
      Animated.sequence([
        Animated.timing(bump, { toValue: 1, duration: 140, useNativeDriver: true }),
        Animated.spring(bump, { toValue: 0, friction: 3, useNativeDriver: true }),
      ]).start();
    }
    const t0 = Date.now();
    let raf: any;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / 600);
      setShown(Math.round(start + (value - start) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = setTimeout(tick, 16);
      else from.current = value;
    };
    tick();
    return () => {
      clearTimeout(raf);
      from.current = value;
    };
  }, [value]);
  return (
    <Animated.Text style={[style, { transform: [{ scale: bump.interpolate({ inputRange: [0, 1], outputRange: [1, 1.25] }) }] }]}>
      {prefix}
      {short ? shortNumber(shown) : shown.toLocaleString()}
    </Animated.Text>
  );
}

/** Fades and slides its children in whenever `id` changes (used for switching tabs). */
export function FadeSwitch({ id, children }: { id: string; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [id]);
  return <Animated.View style={{ opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }}>{children}</Animated.View>;
}
