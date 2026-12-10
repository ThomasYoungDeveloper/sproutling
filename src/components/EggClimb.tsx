import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import Svg, { ClipPath, Defs, G, Image as SvgImage, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { eggArt } from './eggArt';
import { Text } from './ScaledText';
import EggSprite from './EggSprite';
import { Rays, buzz } from './fx';
import { ShinyRays } from './ShinyFx';
import type { Rarity } from '../game/types';

/** Screen colors the egg climbs through. They hint how good the pet is; the words come on the reveal card. */
const TIER = ['#4E8A72', '#2F78C4', '#7E45C2', '#D23A42', '#E3A81E'];
const START = '#2E3542';
const RAINBOW = 'rainbow';

/** Okay 0, Good 1, Great 2, Amazing 3, Perfect 4 (same cutoffs as the grade labels). */
export function gradeTier(g: number) {
  return g >= 100 ? 4 : g >= 82 ? 3 : g >= 67 ? 2 : g >= 51 ? 1 : 0;
}

/** Cracks in the egg's 100×100 drawing, one more with each tap. */
/** The line the egg splits along, and the two halves either side of it. */
const SPLIT = 'M21 50 L28 56 L35 47 L43 55 L51 46 L59 55 L66 47 L73 55 L79 50';
const TOP_HALF = 'M0 0 H100 V50 L79 50 L73 55 L66 47 L59 55 L51 46 L43 55 L35 47 L28 56 L21 50 L0 50 Z';
const BOTTOM_HALF = 'M0 50 L21 50 L28 56 L35 47 L43 55 L51 46 L59 55 L66 47 L73 55 L79 50 L100 50 V100 H0 Z';

const CRACKS = [
  'M50 22 L46 36 L54 44 L47 56',
  'M46 36 L37 41 L32 52 M54 44 L64 50 L69 61',
  'M47 56 L41 66 L49 74 L44 84 M69 61 L65 72 L73 78',
  'M32 52 L26 63 L30 74 M44 84 L52 90 M73 78 L69 87',
];

function Background({ color }: { color: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [color, v]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: v }]}>
      {color === RAINBOW ? (
        <Svg width="100%" height="100%" preserveAspectRatio="none" viewBox="0 0 100 100">
          <Defs>
            <LinearGradient id="rb" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FF8FC8" />
              <Stop offset="0.5" stopColor="#B98CFF" />
              <Stop offset="1" stopColor="#7FD3FF" />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100" height="100" fill="url(#rb)" />
        </Svg>
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: color }]} />
      )}
    </Animated.View>
  );
}

function Ring({ id }: { id: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!id) return;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [id, v]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[styles.ring, { opacity: v.interpolate({ inputRange: [0, 0.1, 1], outputRange: [0, 0.9, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 2.4] }) }] }]}
    />
  );
}

/**
 * The egg opening: each tap shakes it harder, cracks it more and may flood the screen with the next color.
 * When the climbing is done, the next tap opens it. The player can't tell which tap that will be.
 */
export default function EggClimb({ rarity, grade, bonus, title, color, spots, onOpen, eggId }: { rarity: Rarity; grade: number; bonus: boolean; title?: string; color?: string; spots?: string[]; onOpen: () => void; eggId?: string }) {
  const { width } = useScreenSize();
  const climbs = gradeTier(grade) + 1 + (bonus ? 1 : 0);
  const [taps, setTaps] = useState(0);
  const [opening, setOpening] = useState(false);
  const [splitting, setSplitting] = useState(false);
  const split = useRef(new Animated.Value(0)).current;
  // The egg art picture, so it can split in two (eggs drawn in code just swell open instead).
  const art = color ? null : eggArt(spots && spots.length ? 'special' : rarity, eggId);
  const shake = useRef(new Animated.Value(0)).current;
  const swell = useRef(new Animated.Value(1)).current;
  const idle = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(idle, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(idle, { toValue: -1, duration: 1200, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(idle, { toValue: 0, duration: 600, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.delay(700),
    ]));
    loop.start();
    return () => loop.stop();
  }, [idle]);

  const step = Math.min(taps, climbs);
  const bg = step === 0 ? START : bonus && step === climbs ? RAINBOW : TIER[Math.min(step - 1, 4)];
  const power = 6 + step * 3;

  const tap = () => {
    if (opening) return;
    const n = taps + 1;
    setTaps(n);
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 45, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0.6, duration: 60, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 50, useNativeDriver: true }),
    ]).start();
    if (n > climbs) {
      // Open: swell, then the white flash and the pet.
      setOpening(true);
      buzz('heavy', 'special');
      if (art) {
        // The top pops off and light pours out, then the flash and the pet.
        setSplitting(true);
        Animated.timing(split, { toValue: 1, duration: 620, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => onOpen());
      } else {
        Animated.timing(swell, { toValue: 1.45, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }).start(() => onOpen());
      }
      return;
    }
    buzz(n >= 4 ? 'heavy' : n >= 2 ? 'medium' : 'light', n === 1 ? 'crack' : 'whoosh');
  };

  const eggSize = Math.min(220, width * 0.55);
  const beams = step === 0 ? 0 : Math.min(1, 0.25 + step * 0.18);

  return (
    <View style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: START }]} />
      <Background key={bg} color={bg} />
      <View style={styles.center} pointerEvents="box-none">
        {bonus && step === climbs ? <View style={styles.abs}><ShinyRays size={eggSize * 1.4} /></View> : null}
        {beams ? <View style={[styles.abs, { opacity: beams }]}><Rays key={step} color="#FFFFFF" size={eggSize * 2.2} count={14} /></View> : null}
        <Ring id={taps} />
        <Text style={styles.kicker}>{title ?? 'Your egg is hatching!'}</Text>
        <Pressable onPress={tap} accessibilityRole="button" accessibilityLabel="Tap the egg">
          <Animated.View
            style={{
              transform: [
                { translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-power, power] }) },
                { rotate: Animated.add(shake.interpolate({ inputRange: [-1, 1], outputRange: [-(4 + step * 2), 4 + step * 2] }), taps ? 0 : idle.interpolate({ inputRange: [-1, 1], outputRange: [-4, 4] })).interpolate({ inputRange: [-20, 20], outputRange: ['-20deg', '20deg'] }) },
                { scale: Animated.multiply(swell, 1 + step * 0.03) },
              ],
            }}
          >
            {splitting && art ? (
              <View style={{ width: eggSize, height: eggSize }}>
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.abs, { opacity: split.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ translateY: -eggSize * 0.05 }, { scale: split.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1.5] }) }] }]}>
                  <View style={{ width: eggSize * 0.5, height: eggSize * 0.5, borderRadius: eggSize * 0.25, backgroundColor: 'rgba(255,246,200,0.85)', shadowColor: '#FFE27A', shadowOpacity: 0.9, shadowRadius: 24 }} />
                </Animated.View>
                <Svg style={StyleSheet.absoluteFill} width={eggSize} height={eggSize} viewBox="0 0 100 100">
                  <Defs>
                    <ClipPath id="eggBottom"><Path d={BOTTOM_HALF} /></ClipPath>
                  </Defs>
                  <G clipPath="url(#eggBottom)"><SvgImage href={art} x={0} y={0} width={100} height={100} preserveAspectRatio="xMidYMid meet" /></G>
                  <Path d={SPLIT} stroke="#2A1E14" strokeWidth={2} fill="none" strokeLinejoin="round" />
                </Svg>
                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY: split.interpolate({ inputRange: [0, 1], outputRange: [0, -eggSize * 0.55] }) }, { translateX: split.interpolate({ inputRange: [0, 1], outputRange: [0, eggSize * 0.18] }) }, { rotate: split.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '28deg'] }) }] }]}>
                  <Svg width={eggSize} height={eggSize} viewBox="0 0 100 100">
                    <Defs>
                      <ClipPath id="eggTop"><Path d={TOP_HALF} /></ClipPath>
                    </Defs>
                    <G clipPath="url(#eggTop)"><SvgImage href={art} x={0} y={0} width={100} height={100} preserveAspectRatio="xMidYMid meet" /></G>
                    <Path d={SPLIT} stroke="#2A1E14" strokeWidth={2} fill="none" strokeLinejoin="round" />
                  </Svg>
                </Animated.View>
              </View>
            ) : (
            <EggSprite id={eggId} rarity={rarity} color={color} spots={spots} size={eggSize} />
            )}
            {splitting && art ? null : <Svg style={StyleSheet.absoluteFill} width={eggSize} height={eggSize} viewBox="0 0 100 100" pointerEvents="none">
              {[...CRACKS.slice(0, Math.min(taps, 4)), ...(taps >= climbs ? [SPLIT] : [])].map((d, i) => (
                <React.Fragment key={i}>
                  <Path d={d} stroke="#FFF2A8" strokeWidth={4.5} strokeOpacity={0.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  <Path d={d} stroke="#2A1E14" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </React.Fragment>
              ))}
            </Svg>}
          </Animated.View>
        </Pressable>
        <Text style={styles.hint}>{opening ? '' : taps === 0 ? 'Tap to crack it!' : 'Tap!'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 18 },
  abs: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 220, height: 220, borderRadius: 110, borderWidth: 6, borderColor: 'rgba(255,255,255,0.9)' },
  kicker: { color: '#FFFFFF', fontSize: 22, fontWeight: '800', textAlign: 'center' },
  hint: { color: '#FFFFFF', fontSize: 18, fontWeight: '800', minHeight: 24, opacity: 0.9 },
});
