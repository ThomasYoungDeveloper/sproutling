import React, { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { TRAIL_ART } from './trailArt';

/**
 * The scenery behind a trail: soft layered SVG art, a little gentle motion (clouds, petals,
 * leaves, sparkles) and a tint that follows the time of day.
 */

export type TimeOfDay = 'morning' | 'day' | 'sunset' | 'night';

export function timeOfDay(d = new Date()): TimeOfDay {
  const h = d.getHours() + d.getMinutes() / 60;
  if (h >= 5 && h < 9) return 'morning';
  if (h >= 9 && h < 17) return 'day';
  if (h >= 17 && h < 19.5) return 'sunset';
  return 'night';
}

/** Underground and already-night trails keep their own light. */
const NO_TINT = new Set(['caves', 'mountain']);

function useLoop(duration: number, delay = 0) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true })]));
    a.start();
    return () => a.stop();
  }, [v, duration, delay]);
  return v;
}

export function Cloud({ top, width, dur, from }: { top: number; width: number; dur: number; from: number }) {
  const t = useLoop(dur);
  const x = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 18, 0] });
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top, left: `${from}%`, transform: [{ translateX: x }] }}>
      <View style={{ width, height: width * 0.32, borderRadius: width, backgroundColor: 'rgba(255,255,255,0.85)' }} />
      <View style={{ position: 'absolute', left: width * 0.22, top: -width * 0.14, width: width * 0.44, height: width * 0.36, borderRadius: width, backgroundColor: 'rgba(255,255,255,0.85)' }} />
    </Animated.View>
  );
}

/** Something that falls slowly and fades (petals, leaves). */
export function Faller({ left, color, dur, delay, h, w = 6 }: { left: number; color: string; dur: number; delay: number; h: number; w?: number }) {
  const t = useLoop(dur, delay);
  const y = t.interpolate({ inputRange: [0, 1], outputRange: [-10, h * 0.75] });
  const x = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 14, 4] });
  const r = t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '220deg'] });
  const o = t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] });
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', left: `${left}%`, top: 0, width: w, height: w * 0.6, borderRadius: w, backgroundColor: color, opacity: o, transform: [{ translateX: x }, { translateY: y }, { rotate: r }] }} />;
}

export function Twinkle({ left, top, color, dur, delay, size = 4 }: { left: number; top: number; color: string; dur: number; delay: number; size?: number }) {
  const t = useLoop(dur, delay);
  const o = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.15, 1, 0.15] });
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', left: `${left}%`, top: `${top}%`, width: size, height: size, borderRadius: size, backgroundColor: color, opacity: o }} />;
}

function Ambient({ trail, height }: { trail: string; height: number }) {
  const sky = height * 0.12;
  if (trail === 'meadow' || trail === 'beach') {
    return (<><Cloud top={sky} width={50} dur={22000} from={8} /><Cloud top={sky * 1.8} width={36} dur={30000} from={58} /></>);
  }
  if (trail === 'forest') {
    return (<><Faller left={40} color="#E8B14E" dur={7000} delay={0} h={height} /><Faller left={66} color="#D96F3F" dur={9000} delay={2500} h={height} /></>);
  }
  if (trail === 'shrine') {
    return (<>{[18, 36, 55, 72, 88].map((l, i) => <Faller key={l} left={l} color="#F7B8CF" dur={6500 + i * 900} delay={i * 1300} h={height} />)}</>);
  }
  if (trail === 'caves') {
    return (<>{[[20, 35], [48, 28], [70, 40], [88, 30]].map(([l, t], i) => <Twinkle key={l} left={l} top={t} color="#FFF4B0" dur={2200 + i * 600} delay={i * 400} />)}</>);
  }
  if (trail === 'mountain') {
    return (<>{[[12, 12], [32, 22], [55, 8], [74, 18]].map(([l, t], i) => <Twinkle key={l} left={l} top={t} color="#FFFFFF" dur={2600 + i * 500} delay={i * 500} size={3} />)}</>);
  }
  return null;
}

export function Tint({ tod }: { tod: TimeOfDay }) {
  if (tod === 'day') return null;
  if (tod === 'morning') return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFE3C2', opacity: 0.16 }]} />;
  if (tod === 'sunset') {
    return (
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <SvgXml width="100%" height="100%" xml={'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10" preserveAspectRatio="none"><defs><linearGradient id="tdsun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A6B" stop-opacity=".42"/><stop offset=".6" stop-color="#FFB37A" stop-opacity=".26"/><stop offset="1" stop-color="#8A5AA8" stop-opacity=".18"/></linearGradient></defs><rect width="10" height="10" fill="url(#tdsun)"/></svg>'} />
      </View>
    );
  }
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: '#1C2550', opacity: 0.55 }]} />
      {[[8, 10], [24, 22], [40, 8], [58, 26], [72, 12], [90, 30]].map(([l, t]) => <View key={l} style={{ position: 'absolute', left: `${l}%`, top: `${t}%`, width: 2.5, height: 2.5, borderRadius: 2, backgroundColor: '#FFFFFF', opacity: 0.85 }} />)}
    </View>
  );
}

export default function TrailBackdrop({ trail, width, height, tod }: { trail: string; width: number; height: number; tod?: TimeOfDay }) {
  const xml = TRAIL_ART[trail] ?? TRAIL_ART.meadow;
  const t = tod ?? timeOfDay();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {width > 0 ? <SvgXml xml={xml} width={width} height={height} /> : null}
      <Ambient trail={trail} height={height} />
      {NO_TINT.has(trail) ? null : <Tint tod={t} />}
    </View>
  );
}
