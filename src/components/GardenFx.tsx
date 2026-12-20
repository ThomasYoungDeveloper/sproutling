import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { Text } from './ScaledText';
import { Snow } from './raid/RaidArt';
import { skyNow, type Sky } from './PetScene';
import { buzz } from './fx';

/** Small everyday effects: garden weather, the steps-arrived chip, eggs that wobble near hatching. */

/** True when the phone asks for less motion (ambient effects then stay off). */
export function useReduceMotion() {
  const [on, setOn] = useState(false);
  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setOn).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setOn);
    return () => sub.remove();
  }, []);
  return on;
}

type Season = 'winter' | 'spring' | 'summer' | 'fall';
const seasonNow = (d = new Date()): Season => {
  const m = d.getMonth();
  return m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : m <= 7 ? 'summer' : 'fall';
};

/** Things drifting down with a gentle sway: petals or leaves. */
function Drift({ width, height, count, colors }: { width: number; height: number; count: number; colors: string[] }) {
  const bits = useMemo(
    () => Array.from({ length: count }, (_, i) => ({ x: ((i * 61) % 97) / 97, delay: (i * 1700) % 9000, dur: 9000 + ((i * 1300) % 5000), size: 7 + (i % 3) * 2, color: colors[i % colors.length], sway: 14 + (i % 4) * 6 })),
    [count, colors],
  );
  const vals = useRef(bits.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const loops = vals.map((v, i) => Animated.loop(Animated.sequence([Animated.delay(bits[i].delay), Animated.timing(v, { toValue: 1, duration: bits[i].dur, easing: Easing.linear, useNativeDriver: true })])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: b.x * width,
            top: -20,
            width: b.size,
            height: b.size * 0.7,
            borderTopLeftRadius: b.size,
            borderBottomRightRadius: b.size,
            backgroundColor: b.color,
            opacity: vals[i].interpolate({ inputRange: [0, 0.08, 0.85, 1], outputRange: [0, 0.9, 0.9, 0] }),
            transform: [
              { translateY: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0, height + 40] }) },
              { translateX: vals[i].interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, b.sway, 0, -b.sway, 0] }) },
              { rotate: vals[i].interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${i % 2 ? 360 : -300}deg`] }) },
            ],
          }}
        />
      ))}
    </View>
  );
}

/** Fireflies blinking and drifting over the garden at night. */
function Fireflies({ width, height, top, count = 9 }: { width: number; height: number; top: number; count?: number }) {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => ({ x: ((i * 37) % 89) / 89, y: ((i * 53) % 83) / 83, dur: 3200 + ((i * 700) % 2400), delay: (i * 450) % 2600 })), [count]);
  const vals = useRef(bits.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    const loops = vals.map((v, i) => Animated.loop(Animated.sequence([Animated.delay(bits[i].delay), Animated.timing(v, { toValue: 1, duration: bits[i].dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: bits[i].dur, easing: Easing.inOut(Easing.sin), useNativeDriver: true })])));
    loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {bits.map((b, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: b.x * (width - 20) + 10,
            top: top + b.y * (height - top - 30),
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: '#FFF3A0',
            shadowColor: '#FFE27A',
            shadowOpacity: 1,
            shadowRadius: 6,
            opacity: vals[i].interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 1, 0.3] }),
            transform: [{ translateX: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0, 14] }) }, { translateY: vals[i].interpolate({ inputRange: [0, 1], outputRange: [0, -16] }) }],
          }}
        />
      ))}
    </View>
  );
}

/** Weather for the garden by season and time of day: snow in winter, petals in spring, leaves in fall, fireflies on other nights. */
export function GardenWeather({ width, height, top, scene }: { width: number; height: number; top: number; scene: string }) {
  const calm = useReduceMotion();
  const [sky, setSky] = useState<Sky>(skyNow);
  useEffect(() => {
    const t = setInterval(() => setSky(skyNow()), 60000);
    return () => clearInterval(t);
  }, []);
  // Themed backgrounds keep their own weather; the rest follow the season.
  const season: Season = scene === 'snow' || scene === 'winterfest' ? 'winter' : scene === 'sakura' ? 'spring' : scene === 'autumn' ? 'fall' : seasonNow();
  if (calm || !width || !height) return null;
  if (season === 'winter') return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.8 }]}><Snow width={width} height={height} count={14} onLight duration={18000} /></View>;
  if (sky === 'night') return <Fireflies width={width} height={height} top={top} />;
  if (season === 'spring') return <Drift width={width} height={height} count={7} colors={PETALS} />;
  if (season === 'fall') return <Drift width={width} height={height} count={7} colors={LEAVES} />;
  return null;
}
const PETALS = ['#FFC2D6', '#FFD9E6', '#F7A8C4'];
const LEAVES = ['#F0A21E', '#E8803C', '#D9612E', '#E5B84A'];

/** Remembers the last step count this app session saw, so a jump (a Health sync) can be shown. */
let lastSeenSteps: { day: string; steps: number } | null = null;

/** "+2,718 steps" that pops in and counts up when new steps arrive. */
export function StepsChip({ day, steps, top }: { day: string; steps: number; top: number }) {
  const [gain, setGain] = useState(0);
  const [shown, setShown] = useState(0);
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const prev = lastSeenSteps;
    lastSeenSteps = { day, steps };
    if (!prev || prev.day !== day) return;
    const diff = steps - prev.steps;
    if (diff < 25) return;
    setGain(diff);
    setShown(0);
    buzz('light', 'pop');
    v.setValue(0);
    Animated.sequence([
      Animated.spring(v, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }),
      Animated.delay(2400),
      Animated.timing(v, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]).start(() => setGain(0));
    const t0 = Date.now();
    let t: ReturnType<typeof setTimeout>;
    const tick = () => {
      const p = Math.min(1, (Date.now() - t0) / 900);
      setShown(Math.round(diff * (1 - Math.pow(1 - p, 3))));
      if (p < 1) t = setTimeout(tick, 30);
    };
    tick();
    return () => clearTimeout(t);
  }, [day, steps]);
  if (!gain) return null;
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.chip, { top, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}
      accessibilityLiveRegion="polite"
      accessibilityLabel={`${gain.toLocaleString()} new steps`}
    >
      <Text style={styles.chipText}>+{shown.toLocaleString()} steps</Text>
    </Animated.View>
  );
}

/**
 * An egg that's getting close: a wobble now and then (more often the closer it is), with a little sparkle.
 * It also wobbles right away whenever `kick` goes up (new steps walked into it).
 */
export function NearHatch({ progress, kick, size, children }: { progress: number; kick: number; size: number; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  const s = useRef(new Animated.Value(0)).current;
  const calm = useReduceMotion();
  const wobble = () => {
    v.setValue(0);
    s.setValue(0);
    Animated.parallel([
      Animated.timing(v, { toValue: 1, duration: 620, easing: Easing.linear, useNativeDriver: true }),
      Animated.timing(s, { toValue: 1, duration: 620, easing: Easing.out(Easing.quad), useNativeDriver: true }),
    ]).start();
  };
  const near = progress >= 0.7;
  useEffect(() => {
    if (!near || calm) return;
    // From every ~6s at 70% to every ~2s right before it hatches.
    const gap = 6000 - Math.min(1, (progress - 0.7) / 0.3) * 4000;
    const t = setInterval(wobble, gap);
    return () => clearInterval(t);
  }, [near, calm, Math.round(progress * 20)]);
  const lastKick = useRef(kick);
  useEffect(() => {
    if (kick > lastKick.current && !calm) wobble();
    lastKick.current = kick;
  }, [kick]);
  return (
    <View>
      <Animated.View style={{ transform: [{ translateY: size * 0.4 }, { rotate: v.interpolate({ inputRange: [0, 0.15, 0.35, 0.55, 0.75, 1], outputRange: ['0deg', '-12deg', '10deg', '-6deg', '3deg', '0deg'] }) }, { translateY: -size * 0.4 }] }}>
        {children}
      </Animated.View>
      {near ? (
        <Animated.View
          pointerEvents="none"
          style={{ position: 'absolute', right: -size * 0.12, top: -size * 0.08, opacity: s.interpolate({ inputRange: [0, 0.2, 0.7, 1], outputRange: [0, 1, 0.6, 0] }), transform: [{ scale: s.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0.3, 1.1, 0.7] }) }] }}
        >
          <Svg width={size * 0.3} height={size * 0.3} viewBox="0 0 30 30">
            <Path d="M15 2 L18 12 L28 15 L18 18 L15 28 L12 18 L2 15 L12 12 Z" fill="#FFE27A" stroke="#7A2A08" strokeWidth={1.5} />
          </Svg>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** A heart that floats up off a sprite you tapped. */
export function TapHeart({ size, onDone, children }: { size: number; onDone: () => void; children: React.ReactNode }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(onDone);
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute',
        top: -size * 0.05,
        alignSelf: 'center',
        zIndex: 3,
        opacity: v.interpolate({ inputRange: [0, 0.12, 0.7, 1], outputRange: [0, 1, 1, 0] }),
        transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -size * 0.45] }) }, { scale: v.interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0.4, 1.2, 1, 0.95] }) }],
      }}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chip: { position: 'absolute', left: 10, backgroundColor: '#2EB88A', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 6, elevation: 4, zIndex: 6 },
  chipText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900' },
});
