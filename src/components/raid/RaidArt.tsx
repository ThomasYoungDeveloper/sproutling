import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Stop, ClipPath, G, Ellipse } from 'react-native-svg';

const TITAN = require('../../../assets/raid/titan.png');
const SHADOW = require('../../../assets/raid/titan_shadow.png');

/** The Glacier Oni, huge and glowing once it's free. */
export function TitanArt({ size, shake = false }: { size: number; shake?: boolean }) {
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
      <Image source={TITAN} style={{ width: size, height: size }} resizeMode="contain" accessibilityLabel="The Glacier Oni" />
    </Animated.View>
  );
}

/** The mystery: a dark shape with glowing eyes, frozen inside a glacier. `cracked` 0..1 adds cracks as the ice weakens. */
export function FrozenTitan({ size, cracked = 0 }: { size: number; cracked?: number }) {
  const w = size * 1.25;
  const h = size;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 1400, useNativeDriver: true }),
      Animated.timing(glow, { toValue: 0.4, duration: 1400, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [glow]);
  return (
    <View style={{ width: w, height: h, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Something huge, frozen in a glacier">
      <Glacier w={w} h={h} part="back" cracked={cracked} />
      <Animated.Image source={SHADOW} style={{ position: 'absolute', width: size * 0.72, height: size * 0.72, top: h * 0.16, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.75, 0.95] }) }} resizeMode="contain" />
      <Glacier w={w} h={h} part="front" cracked={cracked} />
    </View>
  );
}

const PEAKS: [number, number][] = [[0, 0.62], [0.07, 0.4], [0.16, 0.3], [0.24, 0.12], [0.33, 0.22], [0.42, 0.04], [0.52, 0.16], [0.6, 0.07], [0.7, 0.24], [0.79, 0.14], [0.88, 0.34], [0.95, 0.44], [1, 0.62]];

function glacierPath(w: number, h: number) {
  const top = PEAKS.slice(1).map(([x, y]) => `L${(x * w).toFixed(1)},${(y * h).toFixed(1)}`).join(' ');
  return `M0,${h * 0.62} ${top} C${w * 1.02},${h * 0.8} ${w * 0.96},${h * 0.97} ${w * 0.8},${h} L${w * 0.2},${h} C${w * 0.04},${h * 0.97} ${-w * 0.02},${h * 0.8} 0,${h * 0.62} Z`;
}

function Glacier({ w, h, part, cracked }: { w: number; h: number; part: 'back' | 'front'; cracked: number }) {
  const d = glacierPath(w, h);
  const uid = React.useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <Svg width={w} height={h} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <LinearGradient id={`gb${uid}`} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#E9F7FF" />
          <Stop offset="0.6" stopColor="#9ED2F7" />
          <Stop offset="1" stopColor="#6BAEE6" />
        </LinearGradient>
        <LinearGradient id={`gf${uid}`} x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.55} />
          <Stop offset="0.5" stopColor="#CFEBFF" stopOpacity={0.18} />
          <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0.4} />
        </LinearGradient>
        <ClipPath id={`gc${uid}`}><Path d={d} /></ClipPath>
      </Defs>
      {part === 'back' ? (
        <Path d={d} fill={`url(#gb${uid})`} />
      ) : (
        <>
          <G clipPath={`url(#gc${uid})`}>
            <Path d={d} fill={`url(#gf${uid})`} />
            <Ellipse cx={w * 0.28} cy={h * 0.34} rx={w * 0.1} ry={h * 0.05} fill="rgba(255,255,255,0.55)" />
            <Path d={`M0,${h * 0.86} C${w * 0.3},${h * 0.8} ${w * 0.7},${h * 0.92} ${w},${h * 0.84} L${w},${h} L0,${h} Z`} fill="rgba(255,255,255,0.75)" />
            {cracked > 0.2 ? <Path d={`M${w * 0.36},${h * 0.18} l14,30 l-10,22 l20,26`} stroke="#FFFFFF" strokeWidth={3.5} fill="none" strokeLinecap="round" /> : null}
            {cracked > 0.45 ? <Path d={`M${w * 0.66},${h * 0.14} l-12,34 l14,24 l-8,20`} stroke="#FFFFFF" strokeWidth={3.5} fill="none" strokeLinecap="round" /> : null}
            {cracked > 0.7 ? <Path d={`M${w * 0.18},${h * 0.5} l24,10 l10,24 M${w * 0.8},${h * 0.5} l-22,14 l-6,26`} stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" /> : null}
          </G>
          <Path d={d} fill="none" stroke="rgba(255,255,255,0.95)" strokeWidth={3} strokeLinejoin="round" />
        </>
      )}
    </Svg>
  );
}

/** Falling snow for raid backgrounds. */
export function Snow({ width, height, count = 26 }: { width: number; height: number; count?: number }) {
  const fall = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(fall, { toValue: 1, duration: 9000, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [fall]);
  const flakes = React.useMemo(() => Array.from({ length: count }, (_, i) => ({ x: (i * 53) % Math.max(1, width), y: (i * 97) % Math.max(1, height), s: 3 + (i % 3) * 2 })), [count, width, height]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateY: fall.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.25, 0] }) }] }]}>
      {flakes.map((f, i) => (
        <View key={i} style={{ position: 'absolute', left: f.x, top: f.y, width: f.s, height: f.s, borderRadius: f.s, backgroundColor: 'rgba(255,255,255,0.85)' }} />
      ))}
      {flakes.map((f, i) => (
        <View key={`b${i}`} style={{ position: 'absolute', left: f.x, top: f.y + height * 0.25, width: f.s, height: f.s, borderRadius: f.s, backgroundColor: 'rgba(255,255,255,0.85)' }} />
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
