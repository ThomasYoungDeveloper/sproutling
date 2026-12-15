/**
 * The two big boss moments, each played once per phone:
 *  - BossReveal: when the ice breaks, the blurry shape slowly sharpens into the real beast.
 *  - BossShift: when it loses another quarter of its health, it flashes, bursts and becomes a new beast.
 */
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, RadialGradient, Stop, Ellipse } from 'react-native-svg';
import { Text } from '../ScaledText';
import { buzz } from '../fx';
import { Button } from '../ui';
import { ELEMENT_COLOR, ELEMENT_LABEL } from '../../game/battle';
import { FORMS, formWeakTo, type FormId } from '../../game/raid';
import { ElementRain, beastImage } from './RaidArt';

const WIND_SHADOW = require('../../../assets/raid/wind_shadow.png');

/** Runs one timeline value from 0 to 1 over `ms`, and buzzes at the listed points (0..1). */
function useTimeline(ms: number, buzzAt: [number, 'light' | 'heavy'][] = []) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const anim = Animated.timing(t, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true });
    anim.start();
    const timers = buzzAt.map(([at, kind]) => setTimeout(() => buzz(kind), at * ms));
    return () => { anim.stop(); timers.forEach(clearTimeout); };
  }, [t]); // eslint-disable-line react-hooks/exhaustive-deps
  return t;
}
const seg = (t: Animated.Value, pts: number[], vals: number[]) => t.interpolate({ inputRange: pts, outputRange: vals, extrapolate: 'clamp' });

function NameCard({ form, line, opacity, lift, onGo, go }: { form: FormId; line: string; opacity: Animated.AnimatedInterpolation<number>; lift: Animated.AnimatedInterpolation<number>; onGo: () => void; go: string }) {
  const weak = formWeakTo(form);
  return (
    <Animated.View style={[styles.card, { opacity, transform: [{ translateY: lift }] }]}>
      <Text style={styles.cardName} numberOfLines={1} adjustsFontSizeToFit>{FORMS[form].name}</Text>
      <Text style={styles.cardLine}>{line}</Text>
      <View style={styles.chips}>
        {weak.map((e) => (
          <View key={e} style={[styles.chip, { backgroundColor: ELEMENT_COLOR[e] }]}><Text style={styles.chipText}>Weak to {ELEMENT_LABEL[e]}</Text></View>
        ))}
      </View>
      <Button primary label={go} onPress={onGo} style={{ alignSelf: 'stretch', marginTop: 10 }} />
    </Animated.View>
  );
}

/** The ice broke: a blurry shape with glowing eyes slowly comes into focus as the real beast. */
export function BossReveal({ form, onGo }: { form: FormId; onGo: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 1.25, height * 0.62, 620);
  const t = useTimeline(8000, [[0.74, 'heavy']]);
  const img = beastImage(form);
  const creep = seg(t, [0, 0.72, 0.75, 0.77, 0.79, 0.82], [0.86, 1, 1.08, 1.07, 1.06, 1.03]);
  const shake = seg(t, [0, 0.74, 0.755, 0.77, 0.785, 0.8, 1], [0, 0, -8, 8, -5, 0, 0]);
  return (
    <View style={styles.full}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#070D1F' }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: seg(t, [0, 0.72, 0.78], [0, 0, 1]) }]}>
        <Glow color={FORMS[form].color} />
      </Animated.View>
      <Animated.Text style={[styles.kicker, { opacity: seg(t, [0, 0.05, 0.55, 0.62], [0, 1, 1, 0]) }]}>Something is coming out of the storm...</Animated.Text>
      <Animated.View style={[styles.stage, { transform: [{ translateX: shake }, { scale: creep }] }]}>
        <Animated.Image source={WIND_SHADOW} resizeMode="contain" style={[styles.layer, { width: size * 0.9, height: size * 0.9, opacity: seg(t, [0, 0.12, 0.42, 0.6], [0, 1, 1, 0]) }]} />
        <Animated.Image source={img} blurRadius={14} tintColor="#101A36" resizeMode="contain" style={[styles.layer, { width: size, height: size, opacity: seg(t, [0, 0.2, 0.42, 0.6, 0.68], [0, 0, 0.9, 0.9, 0]) }]} />
        <Animated.Image source={img} blurRadius={6} resizeMode="contain" style={[styles.layer, { width: size, height: size, opacity: seg(t, [0, 0.45, 0.62, 0.72, 0.76], [0, 0, 0.55, 0.85, 0]) }]} />
        <Animated.Image source={img} resizeMode="contain" style={[styles.layer, { width: size, height: size, opacity: seg(t, [0, 0.66, 0.74], [0, 0, 1]) }]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: seg(t, [0, 0.72, 0.735, 0.8], [0, 0, 0.75, 0]) }]} />
      <NameCard form={form} line={FORMS.frost.line} go="Battle it" onGo={onGo}
        opacity={seg(t, [0, 0.82, 0.88], [0, 0, 1])} lift={seg(t, [0, 0.82, 0.88], [30, 30, 0])} />
    </View>
  );
}

/** It lost another quarter: the old beast flashes, the screen whites out, and the new one bursts in. */
export function BossShift({ from, to, onGo }: { from: FormId; to: FormId; onGo: () => void }) {
  const { width, height } = useWindowDimensions();
  const size = Math.min(width * 1.25, height * 0.62, 620);
  // 6 build-up flashes over ~3.2s (never faster than 3 a second), then the burst at 3.6s.
  const MS = 7000;
  const B = 3600 / MS;
  const flashes = [600, 1200, 1750, 2250, 2700, 3100].map((x) => x / MS);
  const t = useTimeline(MS, [...flashes.map((f) => [f, 'light'] as [number, 'light']), [B, 'heavy']]);
  const fIn: number[] = [0]; const fOut: number[] = [0];
  flashes.forEach((f, i) => { fIn.push(f - 0.012, f, f + 0.025); fOut.push(0, 0.35 + i * 0.1, 0); });
  fIn.push(B - 0.01, B, 1); fOut.push(0, 0, 0);
  const shake = seg(t, [0, B - 0.05, B - 0.03, B - 0.01, B + 0.02, B + 0.04, B + 0.06, B + 0.08, 1], [0, 0, -5, 5, -9, 8, -6, 0, 0]);
  return (
    <View style={styles.full}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B1430' }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: seg(t, [0, B, B + 0.04], [0, 0, 1]) }]}>
        <Glow color={FORMS[to].color} />
        <ElementRain form={to} width={width} height={height} count={26} />
      </Animated.View>
      <Animated.Text style={[styles.kicker, { opacity: seg(t, [0, 0.04, B - 0.03, B], [0, 1, 1, 0]) }]}>It’s changing...</Animated.Text>
      <Animated.View style={[styles.stage, { transform: [{ translateX: shake }] }]}>
        <Animated.View style={[styles.layerBox, { opacity: seg(t, [0, B - 0.005, B + 0.01], [1, 1, 0]), transform: [{ scale: seg(t, [0, B - 0.08, B], [1, 1.04, 1.1]) }] }]}>
          <Image source={beastImage(from)} resizeMode="contain" style={{ width: size, height: size }} />
          <Animated.Image source={beastImage(from)} tintColor="#FFFFFF" resizeMode="contain" style={[styles.layer, { width: size, height: size, opacity: t.interpolate({ inputRange: fIn, outputRange: fOut.map((o) => Math.min(1, o * 2)), extrapolate: 'clamp' }) }]} />
        </Animated.View>
        <Animated.Image source={beastImage(to)} resizeMode="contain" style={[styles.layer, { width: size, height: size,
          opacity: seg(t, [0, B, B + 0.01], [0, 0, 1]),
          transform: [{ scale: seg(t, [0, B, B + 0.06, B + 0.11, B + 0.15], [0.4, 0.4, 1.14, 0.97, 1]) }] }]} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: t.interpolate({ inputRange: [...fIn.slice(0, -3), B - 0.01, B, B + 0.04, B + 0.14], outputRange: [...fOut.slice(0, -3).map((o) => o * 0.35), 0, 1, 0.9, 0], extrapolate: 'clamp' }) }]} />
      <NameCard form={to} line={FORMS[to].line} go="Pick my team" onGo={onGo}
        opacity={seg(t, [0, B + 0.16, B + 0.22], [0, 0, 1])} lift={seg(t, [0, B + 0.16, B + 0.22], [30, 30, 0])} />
    </View>
  );
}

function Glow({ color }: { color: string }) {
  const { width, height } = useWindowDimensions();
  return (
    <Svg width={width} height={height}>
      <Defs>
        <RadialGradient id="bossGlow" cx="50%" cy="40%" r="55%">
          <Stop offset="0" stopColor={color} stopOpacity={0.55} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height * 0.4} rx={width * 0.9} ry={height * 0.5} fill="url(#bossGlow)" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  full: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', overflow: 'hidden' },
  kicker: { position: 'absolute', top: '9%', left: 20, right: 20, textAlign: 'center', color: '#DCEBFF', fontSize: 24, fontWeight: '900', zIndex: 2 },
  stage: { position: 'absolute', top: '10%', left: 0, right: 0, alignItems: 'center' },
  layer: { position: 'absolute', top: 0 },
  layerBox: { alignItems: 'center' },
  card: { position: 'absolute', left: 20, right: 20, bottom: '6%', maxWidth: 440, alignSelf: 'center', backgroundColor: 'rgba(22,16,64,0.9)', borderRadius: 22, padding: 16, zIndex: 3 },
  cardName: { fontSize: 24, fontWeight: '900', color: '#FFFFFF' },
  cardLine: { fontSize: 14, fontWeight: '800', color: '#E4DCFF', marginTop: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { fontSize: 12, fontWeight: '900', color: '#FFFFFF' },
});
