import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';

/**
 * Healing and hurting effects for battles (and the potion in the pet sheet).
 * Kept flat and rounded so they sit with the sprite art.
 */

export type Side = 'me' | 'them';
const MINT = '#7CF0B5';

/** Where each fighter's sprite sits in the arena (see BattleScreen's FighterSprite). */
const SPRITE = {
  them: { top: 78, right: 24, size: 128 },
  me: { bottom: 56, left: 20, size: 150 },
} as const;

/** A box of w×h centered on a fighter, nudged by dx (toward the other fighter) and dy (up). */
export function spot(side: Side, w: number, h: number, dx = 0, dy = 0): object {
  if (side === 'them') {
    const s = SPRITE.them;
    return { position: 'absolute', top: s.top + s.size / 2 - h / 2 - dy, right: s.right + s.size / 2 - w / 2 + dx, width: w, height: h };
  }
  const s = SPRITE.me;
  return { position: 'absolute', bottom: s.bottom + s.size / 2 - h / 2 + dy, left: s.left + s.size / 2 - w / 2 + dx, width: w, height: h };
}
/** A box at a fighter's feet. */
function feet(side: Side, w: number, h: number): object {
  if (side === 'them') {
    const s = SPRITE.them;
    return { position: 'absolute', top: s.top + s.size - h / 2 - 6, right: s.right + s.size / 2 - w / 2, width: w, height: h };
  }
  const s = SPRITE.me;
  return { position: 'absolute', bottom: s.bottom - h / 2 + 6, left: s.left + s.size / 2 - w / 2, width: w, height: h };
}

/** A soft, rounded plus sign. */
export function Plus({ size = 16, color = MINT }: { size?: number; color?: string }) {
  const bar = Math.max(3, Math.round(size / 4));
  return (
    <View style={{ width: size, height: size }}>
      <View style={{ position: 'absolute', left: (size - bar) / 2, top: 0, width: bar, height: size, borderRadius: bar / 2, backgroundColor: color }} />
      <View style={{ position: 'absolute', top: (size - bar) / 2, left: 0, height: bar, width: size, borderRadius: bar / 2, backgroundColor: color }} />
    </View>
  );
}

/** Pluses that float up and fade, scattered over a box (positions are fractions of the box). */
const PLUS_SPOTS: [number, number, number][] = [
  [0.12, 0.62, 0],
  [0.82, 0.55, 90],
  [0.34, 0.35, 180],
  [0.64, 0.28, 60],
  [0.5, 0.72, 260],
  [0.94, 0.78, 150],
  [0.02, 0.3, 230],
  [0.9, 0.2, 300],
];
export function RisingPluses({ width, height, count = 6, rise = 70, color = MINT }: { width: number; height: number; count?: number; rise?: number; color?: string }) {
  const vals = useRef(PLUS_SPOTS.slice(0, count).map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.parallel(
      vals.map((v, i) => Animated.sequence([Animated.delay(PLUS_SPOTS[i][2]), Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true })])),
    ).start();
  }, []);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {vals.map((v, i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: PLUS_SPOTS[i][0] * width - 8,
            top: PLUS_SPOTS[i][1] * height - 8,
            opacity: v.interpolate({ inputRange: [0, 0.15, 0.6, 1], outputRange: [0, 1, 0.8, 0] }),
            transform: [
              { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -rise] }) },
              { scale: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.4, 1, 0.85] }) },
            ],
          }}
        >
          <Plus color={color} />
        </Animated.View>
      ))}
    </View>
  );
}

/** A heal: glow, rings at the feet, rising pluses; a big heal (Full Potion) also drops a column of light. */
export function HealFx({ side, big, onDone }: { side: Side; big: boolean; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: big ? 1400 : 1150, easing: Easing.linear, useNativeDriver: true }).start(onDone);
  }, []);
  const size = SPRITE[side].size;
  const glow = size * 1.25;
  const ring = size * 1.1;
  const ringStyle = (delay: number, scaleTo: number) => ({
    opacity: v.interpolate({ inputRange: [0, delay, delay + 0.05, delay + 0.4, 1], outputRange: [0, 0, 0.9, 0, 0] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, delay, delay + 0.4, 1], outputRange: [0.2, 0.2, scaleTo, scaleTo] }) }],
  });
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {big ? (
        <Animated.View
          style={[
            spot(side, 90, size * 2.2, 0, size * 0.45),
            { opacity: v.interpolate({ inputRange: [0, 0.05, 0.3, 0.38, 1], outputRange: [0, 1, 0.8, 0, 0] }), transform: [{ scaleX: v.interpolate({ inputRange: [0, 0.06, 0.34, 1], outputRange: [1, 1, 0.04, 0.04] }) }] },
          ]}
        >
          <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 90 100">
            <Defs>
              <LinearGradient id="pillar" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.6" stopColor="#D6FFEA" stopOpacity="0.85" />
                <Stop offset="1" stopColor={MINT} stopOpacity="0.9" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="90" height="100" fill="url(#pillar)" />
          </Svg>
        </Animated.View>
      ) : null}
      <Animated.View
        style={[
          spot(side, glow, glow),
          { borderRadius: glow / 2, backgroundColor: 'rgba(124,240,181,0.35)', shadowColor: MINT, shadowOpacity: 1, shadowRadius: 24, opacity: v.interpolate({ inputRange: [0, 0.08, 0.45, 1], outputRange: [0, 1, 0, 0] }) },
        ]}
      />
      <Animated.View style={[feet(side, ring, ring * 0.28), { borderRadius: ring, borderWidth: 3, borderColor: MINT }, ringStyle(0, 1)]} />
      <Animated.View style={[feet(side, ring * 0.75, ring * 0.21), { borderRadius: ring, borderWidth: 2, borderColor: '#B8F7D6' }, ringStyle(0.08, 1)]} />
      <View style={spot(side, size, size)}>
        <RisingPluses width={size} height={size} count={big ? 8 : 6} rise={size * 0.55} />
      </View>
    </View>
  );
}

/** A star that flashes where a big hit lands, with lines bursting out. */
export function ImpactStar({ side, onDone }: { side: Side; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 420, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(onDone);
  }, []);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        spot(side, 96, 96, side === 'them' ? 36 : 36, side === 'them' ? -18 : 18),
        {
          opacity: v.interpolate({ inputRange: [0, 0.1, 0.55, 1], outputRange: [0, 1, 1, 0] }),
          transform: [{ scale: v.interpolate({ inputRange: [0, 0.15, 0.35, 1], outputRange: [0.3, 1.2, 1, 0.7] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '30deg'] }) }],
        },
      ]}
    >
      <Svg width={96} height={96} viewBox="0 0 90 90">
        <Path d="M45 12 L52 36 L76 30 L58 47 L74 66 L50 58 L44 80 L38 58 L14 66 L31 47 L12 30 L37 36 Z" fill="#FFE27A" stroke="#7A2A08" strokeWidth={3} strokeLinejoin="round" />
        <G stroke="#FFF6C8" strokeWidth={3} strokeLinecap="round">
          <Path d="M45 6 V0" />
          <Path d="M45 84 V90" />
          <Path d="M6 45 H0" />
          <Path d="M84 45 H90" />
          <Path d="M16 16 L11 11" />
          <Path d="M74 16 L79 11" />
          <Path d="M16 74 L11 79" />
          <Path d="M74 74 L79 79" />
        </G>
      </Svg>
    </Animated.View>
  );
}

/** Three drops flung off a fighter when a burn or poison stings. */
export function SweatDrops({ side, color, onDone }: { side: Side; color: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(onDone);
  }, []);
  const size = SPRITE[side].size;
  const drops = [
    [0.15, 0.18, -26],
    [0.5, 0.02, 4],
    [0.85, 0.18, 26],
  ];
  return (
    <View pointerEvents="none" style={spot(side, size, size)}>
      {drops.map(([x, y, dx], i) => (
        <Animated.View
          key={i}
          style={{
            position: 'absolute',
            left: x * size - 5,
            top: y * size,
            width: 10,
            height: 14,
            borderTopLeftRadius: 5,
            borderTopRightRadius: 5,
            borderBottomLeftRadius: 6,
            borderBottomRightRadius: 6,
            backgroundColor: color,
            opacity: v.interpolate({ inputRange: [0, 0.15, 0.7, 1], outputRange: [0, 1, 1, 0] }),
            transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, dx] }) }, { translateY: v.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, -8, 18] }) }],
          }}
        />
      ))}
    </View>
  );
}
