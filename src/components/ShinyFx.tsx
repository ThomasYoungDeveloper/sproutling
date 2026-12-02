import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, type ImageSourcePropType, StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

/** Rainbow colors the shiny outline fades through. */
const RAINBOW = ['#FF4D7A', '#FFC93D', '#3DE0A0', '#3DB8FF', '#B26BFF'];
const N = RAINBOW.length;

/** One shared clock (0 → N, looping) so every shiny on screen cycles in step. */
let clock: Animated.Value | null = null;
function useRainbowClock() {
  if (!clock) {
    clock = new Animated.Value(0);
    Animated.loop(Animated.timing(clock, { toValue: N, duration: 3600, easing: Easing.linear, useNativeDriver: true })).start();
  }
  return clock;
}

/** Opacity for color i: full at t = i, fading out by the neighbors (wraps around). */
function fade(t: Animated.Value, i: number) {
  if (i === 0) return t.interpolate({ inputRange: [0, 1, N - 1, N], outputRange: [1, 0, 0, 1] });
  return t.interpolate({ inputRange: [i - 1, i, i + 1], outputRange: [0, 1, 0], extrapolate: 'clamp' });
}

/**
 * The glow around a shiny pet: copies of its own picture filled with color, a little bigger, behind it,
 * so the glow only shows outside the outline. Big views also get turning light rays.
 */
export function ShinyOutline({ source, img, size }: { source: ImageSourcePropType; img: number; size: number }) {
  const t = useRainbowClock();
  // Tiny pets in lists: a still gold edge keeps them light.
  if (size < 60) {
    return <Image source={source} tintColor="#FFC93D" resizeMode="contain" style={[styles.layer, { width: img, height: img, opacity: 0.9, transform: [{ scale: 1.1 }] }]} />;
  }
  return (
    <>
      {RAINBOW.map((c, i) => (
        <Animated.View key={c} pointerEvents="none" style={[styles.layer, { width: img, height: img, opacity: fade(t, i) }]}>
          <Image source={source} tintColor={c} resizeMode="contain" style={{ position: 'absolute', width: img, height: img, opacity: 0.35, transform: [{ scale: 1.14 }] }} />
          <Image source={source} tintColor={c} resizeMode="contain" style={{ position: 'absolute', width: img, height: img, transform: [{ scale: 1.06 }] }} />
        </Animated.View>
      ))}
    </>
  );
}

/** Slow light rays behind big shiny pets, shifting through the rainbow. */
export function ShinyRays({ size }: { size: number }) {
  const t = useRainbowClock();
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 16000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const d = size * 1.9;
  const rays = Array.from({ length: 16 }, (_, k) => {
    const a = (k * 22.5 * Math.PI) / 180;
    const b = a + (7 * Math.PI) / 180;
    return `M50 50L${50 + 50 * Math.cos(a)} ${50 + 50 * Math.sin(a)}L${50 + 50 * Math.cos(b)} ${50 + 50 * Math.sin(b)}Z`;
  }).join('');
  return (
    <Animated.View pointerEvents="none" style={[styles.rays, { width: d, height: d, left: (size - d) / 2, top: (size - d) / 2, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
      {RAINBOW.map((c, i) => (
        <Animated.View key={c} style={[StyleSheet.absoluteFill, { opacity: fade(t, i) }]}>
          <Svg width={d} height={d} viewBox="0 0 100 100">
            <Path d={rays} fill={c} opacity={0.28} />
          </Svg>
        </Animated.View>
      ))}
    </Animated.View>
  );
}

const STAR = 'M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z';
const SPOTS: [number, number, number, number][] = [
  [0.08, 0.42, 0.13, 0],
  [0.84, 0.18, 0.1, 500],
  [0.82, 0.74, 0.14, 1000],
  [0.2, 0.86, 0.08, 300],
  [0.5, 0.02, 0.09, 800],
];

/** Little stars that twinkle around a shiny pet. */
export function ShinyStars({ size }: { size: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {SPOTS.map(([x, y, s, delay], i) => (
        <Twinkle key={i} x={x * size} y={y * size} s={Math.max(8, s * size)} delay={delay} />
      ))}
    </View>
  );
}

function Twinkle({ x, y, s, delay }: { x: number; y: number; s: number; delay: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(delay),
        Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 700, easing: Easing.in(Easing.quad), useNativeDriver: true }),
        Animated.delay(Math.max(0, 1200 - delay)),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v, delay]);
  return (
    <Animated.View style={{ position: 'absolute', left: x, top: y, width: s, height: s, opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '45deg'] }) }] }}>
      <Svg width={s} height={s} viewBox="0 0 24 24">
        <Path d={STAR} fill="#FFFFFF" />
      </Svg>
    </Animated.View>
  );
}

/** A gentle bob and breath, so a shiny never sits still. */
export function useShinyBob(on: boolean) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!on) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(v, { toValue: 0, duration: 1300, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [on, v]);
  return v;
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', bottom: 0 },
  rays: { position: 'absolute' },
});
