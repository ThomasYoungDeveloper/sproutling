/**
 * The Big Freeze story moments, each played once per phone:
 *  - StormIntro: the countdown ends, a heavy blizzard hits, and the garden underneath freezes.
 *  - SpriteFreed: your own steps cracked one of your sprites out of its ice block.
 *  - IceShatter: everyone together broke the frost; every garden breaks free (then the boss reveal).
 */
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { Text } from '../ScaledText';
import { buzz } from '../fx';
import { Button } from '../ui';
import PetSprite from '../PetSprite';
import { SPECIES_BY_ID } from '../../game/species';
import { stageFor } from '../../game/scoring';
import type { OwnedPet } from '../../game/types';

function useTimeline(ms: number, buzzAt: [number, 'light' | 'medium' | 'heavy'][] = []) {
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
const rand = (i: number, k: number) => ((Math.sin((i + 1) * 12.9898 * k) * 43758.5453) % 1 + 1) % 1;

/** Snow driven sideways by a strong wind. */
function Blizzard({ width, height, count = 60 }: { width: number; height: number; count?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [v]);
  const streaks = useMemo(() => Array.from({ length: count }, (_, i) => ({ x: rand(i, 1) * (width + 200), y: rand(i, 2) * height, w: 14 + rand(i, 3) * 22, o: 0.45 + rand(i, 4) * 0.55 })), [count, width, height]);
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, -200] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [-height * 0.3, 0] }) }] }]}>
      {[0, 1].map((k) => streaks.map((s, i) => (
        <View key={`${k}-${i}`} style={{ position: 'absolute', left: s.x, top: s.y + k * height * 0.3 - height * 0.3 * (1 - k), width: s.w, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF', opacity: s.o, transform: [{ rotate: '28deg' }] }} />
      )))}
    </Animated.View>
  );
}

/** White frost creeping in from the edges of the screen. */
function FrostVignette({ width, height }: { width: number; height: number }) {
  return (
    <Svg width={width} height={height} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <RadialGradient id="frostV" cx="50%" cy="50%" rx="70%" ry="62%">
          <Stop offset="0.55" stopColor="#EAF7FF" stopOpacity={0} />
          <Stop offset="1" stopColor="#EAF7FF" stopOpacity={0.95} />
        </RadialGradient>
      </Defs>
      <Rect x={0} y={0} width={width} height={height} fill="url(#frostV)" />
    </Svg>
  );
}

export function StormIntro({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  const { width, height } = useWindowDimensions();
  const t = useTimeline(8000, [[0.18, 'light'], [0.4, 'medium'], [0.5, 'heavy'], [0.56, 'heavy']]);
  const shake = seg(t, [0, 0.46, 0.48, 0.5, 0.52, 0.54, 0.56, 1], [0, 0, -7, 7, -6, 5, 0, 0]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateX: shake }] }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#0B1430', opacity: seg(t, [0, 0.12, 0.32, 0.5, 0.58], [0, 0, 0.72, 0.72, 0]) }]} />
      <Animated.View style={[StyleSheet.absoluteFill, { opacity: seg(t, [0, 0.1, 0.2, 0.5, 0.56], [0, 0, 1, 1, 0]) }]}>
        <Blizzard width={width} height={height} />
      </Animated.View>
      <Animated.Text style={[styles.storm, { opacity: seg(t, [0, 0.2, 0.26, 0.44, 0.48], [0, 0, 1, 1, 0]) }]}>The storm is here...</Animated.Text>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: seg(t, [0, 0.52, 0.62, 1], [0, 0, 1, 1]) }]}>
        <FrostVignette width={width} height={height} />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: seg(t, [0, 0.46, 0.52, 0.56, 0.66], [0, 0, 1, 1, 0]) }]} />
      <Animated.View style={[styles.card, { opacity: seg(t, [0, 0.7, 0.76], [0, 0, 1]), transform: [{ translateY: seg(t, [0, 0.7, 0.76, 0.79], [40, 40, -4, 0]) }] }]}>
        <Text style={styles.cardKicker}>HOLIDAY EVENT · 2X XP</Text>
        <Text style={styles.cardTitle}>Your garden froze!</Text>
        <Text style={styles.cardBody}>Something came with the storm and froze everything. Your sprites are trapped in the ice.</Text>
        <Text style={styles.cardBody}>Walk with your team to break them free. Everyone together can break the whole frost.</Text>
        <Button primary label="Save my garden" onPress={onGo} style={{ alignSelf: 'stretch', marginTop: 8 }} />
        <Button label="Later" onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 6 }} />
      </Animated.View>
    </Animated.View>
  );
}

/** Ice shards flying out from the middle. */
function Shards({ size, t, from }: { size: number; t: Animated.Value; from: number }) {
  return (
    <>
      {Array.from({ length: 10 }, (_, i) => {
        const a = (i / 10) * Math.PI * 2 + rand(i, 5);
        const d = size * (0.55 + rand(i, 6) * 0.5);
        const s = 10 + rand(i, 7) * 14;
        return (
          <Animated.View key={i} style={{ position: 'absolute', width: s, height: s * 0.7, backgroundColor: '#CDEBFF', borderWidth: 1.5, borderColor: '#FFFFFF',
            opacity: seg(t, [0, from, from + 0.05, from + 0.45], [0, 0, 1, 0]),
            transform: [{ translateX: seg(t, [0, from, from + 0.4], [0, 0, Math.cos(a) * d]) }, { translateY: seg(t, [0, from, from + 0.4], [0, 0, Math.sin(a) * d + 20]) }, { rotate: `${Math.round(rand(i, 8) * 360)}deg` }] }} />
        );
      })}
    </>
  );
}

export function SpriteFreed({ pet, more, onClose }: { pet: OwnedPet; more: number; onClose: () => void }) {
  const t = useTimeline(3200, [[0.12, 'light'], [0.24, 'light'], [0.36, 'medium'], [0.42, 'heavy']]);
  const sp = SPECIES_BY_ID[pet.speciesId];
  const size = 150;
  const B = 0.42;
  const wobble = seg(t, [0, 0.1, 0.13, 0.16, 0.22, 0.25, 0.28, 0.34, 0.37, 0.4, B], [0, 0, -4, 4, 0, -6, 6, 0, -8, 8, 0]);
  return (
    <View style={styles.dim}>
      <View style={styles.freeCard}>
        <Text style={styles.freeKicker}>YOUR STEPS DID IT</Text>
        <View style={{ width: size * 1.4, height: size * 1.25, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={{ transform: [{ translateY: seg(t, [0, B, B + 0.1, B + 0.18, B + 0.24], [0, 0, -26, 0, -8]) }, { scale: seg(t, [0, B, B + 0.1], [0.92, 0.92, 1.08]) }] }}>
            <PetSprite species={sp} stage={stageFor(pet.xp)} size={size} shiny={pet.shiny} skin={pet.skin} rays={false} noShadow />
          </Animated.View>
          <Animated.View pointerEvents="none" style={[styles.block, { width: size * 1.05, height: size * 1.08, opacity: seg(t, [0, B - 0.01, B + 0.01], [1, 1, 0]), transform: [{ rotate: wobble.interpolate({ inputRange: [-8, 8], outputRange: ['-8deg', '8deg'] }) }] }]}>
            <Svg width={size * 1.05} height={size * 1.08}>
              <Path d={`M${size * 0.12},${size * 0.1} L${size * 0.36},${size * 0.1} L${size * 0.14},${size * 0.5} Z`} fill="#FFFFFF" fillOpacity={0.55} />
            </Svg>
            <Animated.View style={[StyleSheet.absoluteFill, { opacity: seg(t, [0, 0.22, 0.3, B], [0, 0, 1, 1]) }]}>
              <Svg width={size * 1.05} height={size * 1.08}>
                <Path d={`M${size * 0.5},0 l-10,40 l14,22 l-12,30 M${size * 0.2},${size * 0.7} l30,-10 l20,18`} stroke="#FFFFFF" strokeWidth={3} fill="none" />
              </Svg>
            </Animated.View>
          </Animated.View>
          <Shards size={size} t={t} from={B} />
        </View>
        <Animated.View style={{ alignItems: 'center', opacity: seg(t, [0, B + 0.06, B + 0.16], [0, 0, 1]) }}>
          <Text style={styles.freeName} numberOfLines={1} adjustsFontSizeToFit>{pet.nickname} broke free!</Text>
          <Text style={styles.freeBody}>{pet.nickname} is helping you chip away the ice now.{more > 0 ? ` And ${more} more of your sprites broke free too!` : ''}</Text>
          <Button primary label="Keep going!" onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 10 }} />
        </Animated.View>
      </View>
    </View>
  );
}

export function IceShatter({ onDone }: { onDone: () => void }) {
  const { width, height } = useWindowDimensions();
  const t = useTimeline(3600, [[0.15, 'light'], [0.3, 'medium'], [0.45, 'heavy'], [0.52, 'heavy']]);
  useEffect(() => { const x = setTimeout(onDone, 3700); return () => clearTimeout(x); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const cracks = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    let x = width / 2 + (rand(i, 1) - 0.5) * 60, y = height * 0.45 + (rand(i, 2) - 0.5) * 60, a = (i / 12) * Math.PI * 2;
    let d = `M${x.toFixed(0)},${y.toFixed(0)}`;
    for (let k = 0; k < 9; k++) { a += (rand(i * 9 + k, 3) - 0.5) * 0.9; x += Math.cos(a) * 34; y += Math.sin(a) * 34; d += ` L${x.toFixed(0)},${y.toFixed(0)}`; }
    return d;
  }), [width, height]);
  const shake = seg(t, [0, 0.44, 0.46, 0.48, 0.5, 0.52, 0.54, 1], [0, 0, -9, 8, -7, 6, 0, 0]);
  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(214,236,252,0.55)', transform: [{ translateX: shake }] }]}>
      {cracks.map((d, i) => (
        <Animated.View key={i} pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: seg(t, [0, 0.05 + i * 0.03, 0.1 + i * 0.03], [0, 0, 1]) }]}>
          <Svg width={width} height={height}>
            <Path d={d} stroke="#FFFFFF" strokeOpacity={0.6} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={d} stroke="#FFFFFF" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Animated.View>
      ))}
      <Animated.Text style={[styles.shatterTitle, { opacity: seg(t, [0, 0.08, 0.16, 0.48, 0.52], [0, 0, 1, 1, 0]) }]}>The ice is breaking!</Animated.Text>
      <Animated.Text style={[styles.shatterSub, { opacity: seg(t, [0, 0.14, 0.22, 0.48, 0.52], [0, 0, 1, 1, 0]) }]}>Everyone did it. Every garden is breaking free...</Animated.Text>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: seg(t, [0, 0.5, 0.56, 0.8, 1], [0, 0, 1, 1, 0.9]) }]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  storm: { position: 'absolute', top: '40%', left: 20, right: 20, textAlign: 'center', color: '#FFFFFF', fontSize: 28, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 12 },
  card: { position: 'absolute', left: 20, right: 20, top: '24%', maxWidth: 420, alignSelf: 'center', backgroundColor: 'rgba(14,26,58,0.95)', borderWidth: 2, borderColor: '#8FC8FF', borderRadius: 24, padding: 18 },
  cardKicker: { fontSize: 12, fontWeight: '900', color: '#FFD24A', letterSpacing: 1.5, textAlign: 'center' },
  cardTitle: { fontSize: 26, fontWeight: '900', color: '#FFFFFF', textAlign: 'center', marginTop: 4 },
  cardBody: { fontSize: 14.5, fontWeight: '800', color: '#CFE3FF', textAlign: 'center', marginTop: 6 },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(10,20,48,0.78)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  freeCard: { width: '100%', maxWidth: 380, backgroundColor: '#142342', borderWidth: 2, borderColor: '#FFD24A', borderRadius: 26, padding: 18, alignItems: 'center' },
  freeKicker: { fontSize: 12, fontWeight: '900', color: '#FFD24A', letterSpacing: 1.5 },
  freeName: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', textAlign: 'center' },
  freeBody: { fontSize: 14, fontWeight: '800', color: '#CFE3FF', textAlign: 'center', marginTop: 4 },
  block: { position: 'absolute', borderRadius: 22, backgroundColor: 'rgba(170,220,255,0.45)', borderWidth: 3, borderColor: 'rgba(255,255,255,0.95)', overflow: 'hidden' },
  shatterTitle: { position: 'absolute', top: '30%', left: 20, right: 20, textAlign: 'center', color: '#1B2E5A', fontSize: 30, fontWeight: '900' },
  shatterSub: { position: 'absolute', top: '37%', left: 20, right: 20, textAlign: 'center', color: '#2C4677', fontSize: 16, fontWeight: '800' },
});
