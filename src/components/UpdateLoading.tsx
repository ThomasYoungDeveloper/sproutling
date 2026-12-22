import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Svg, { Ellipse, Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { SPECIES_BY_ID } from '../game/species';
import { useUpdateProgress } from '../lib/liveUpdates';

/** Tips while it loads, newest features first. */
const TIPS = [
  'Drop a sprite on a bench and it sits down. Try the pond too.',
  'Sprites who play together often become friends.',
  'Moon Mountain’s Trail Guardian guards rare Move Charms.',
  'Rugs, decks and picnic blankets can hold another decoration on top.',
  'Pinch your garden to look closer.',
  'Move Charms teach your sprites new moves.',
];

type Look = { speciesId: string; skin?: import('../game/types').Skin; shiny?: boolean };

/** Your Partner (or the sprite you play most), read from what's saved on this phone. */
async function savedPartner(): Promise<Look | null> {
  try {
    const keys = await AsyncStorage.getAllKeys();
    const key = keys.find((k) => k.startsWith('sproutling/game/v3/'));
    if (!key) return null;
    const s = JSON.parse((await AsyncStorage.getItem(key)) ?? 'null');
    const id = s?.partnerId ?? s?.activePetId;
    const p = (s?.pets ?? []).find((x: { id: string }) => x.id === id) ?? s?.pets?.[0];
    return p && SPECIES_BY_ID[p.speciesId] ? { speciesId: p.speciesId, skin: p.skin, shiny: p.shiny } : null;
  } catch {
    return null;
  }
}

function Sprout({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M32 58V30" stroke="#2E9E6B" strokeWidth={5} strokeLinecap="round" />
      <Path d="M32 34C20 34 12 26 12 14c12 0 20 8 20 20z" fill="#7FE0B0" stroke="#2E9E6B" strokeWidth={3} strokeLinejoin="round" />
      <Path d="M32 30c0-12 8-20 22-20 0 12-8 20-22 20z" fill="#A6ECC8" stroke="#2E9E6B" strokeWidth={3} strokeLinejoin="round" />
      <Ellipse cx={32} cy={58} rx={16} ry={4} fill="#C9A27A" />
    </Svg>
  );
}

/**
 * Shown for the few seconds the app takes to get the newest live update, before it restarts into it.
 * Your Partner hops, a sprout grows, the bar shows the real download, and after 8 seconds there's Play for now.
 */
export default function UpdateLoading({ onPlay }: { onPlay: () => void }) {
  const insets = useSafeAreaInsets();
  const progress = useUpdateProgress();
  const [look, setLook] = useState<Look | null>(null);
  const [slow, setSlow] = useState(false);
  const [tip] = useState(() => TIPS[Math.floor(Math.random() * TIPS.length)]);
  const [hop] = useState(() => new Animated.Value(0));
  const [grow] = useState(() => new Animated.Value(0));
  // Creeps forward on its own until the real numbers come in, so it never looks frozen.
  const [fake, setFake] = useState(0.06);
  useEffect(() => {
    savedPartner().then(setLook);
    const t = setTimeout(() => setSlow(true), 8000);
    const f = setInterval(() => setFake((x) => Math.min(0.9, x + (0.92 - x) * 0.08)), 400);
    const h = Animated.loop(Animated.sequence([
      Animated.timing(hop, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(hop, { toValue: 0, duration: 320, easing: Easing.in(Easing.quad), useNativeDriver: true }),
      Animated.delay(220),
    ]));
    h.start();
    Animated.loop(Animated.sequence([
      Animated.timing(grow, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(grow, { toValue: 0, duration: 1400, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ])).start();
    return () => { clearTimeout(t); clearInterval(f); h.stop(); };
  }, [hop, grow]);
  const pct = Math.round(Math.max(progress ?? 0, fake) * 100);
  const done = (progress ?? 0) >= 1;
  const sp = look ? SPECIES_BY_ID[look.speciesId] : null;
  return (
    <View style={[styles.full, { paddingTop: insets.top + 90, paddingBottom: insets.bottom + 28 }]}>
      <View style={styles.circle}>
        <Animated.View style={[styles.sprout, sp ? null : styles.sproutBig, { transform: [{ scale: grow.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1.06] }) }] }]}>
          <Sprout size={sp ? 56 : 96} />
        </Animated.View>
        {sp ? (
          <Animated.View style={{ transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -16] }) }] }}>
            <PetSprite species={sp} stage="adult" size={104} skin={look?.skin} shiny={look?.shiny} rays={false} noShadow />
          </Animated.View>
        ) : null}
        <View style={styles.shadow} />
      </View>
      <Text style={styles.title} numberOfLines={2}>{done ? 'All set!' : slow ? 'Still downloading…' : 'Getting the newest Sproutling'}</Text>
      <Text style={styles.sub}>{done ? 'Restarting into the new version…' : slow ? 'Slow connection? It keeps going in the background' : 'Your sprites and progress are saved'}</Text>
      <View style={styles.track} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: done ? 100 : pct }}>
        <View style={[styles.fill, { width: `${done ? 100 : pct}%` }]} />
      </View>
      <Text style={styles.pct}>{done ? 100 : pct}%</Text>
      <View style={styles.tip}>
        <Text style={styles.tipK}>DID YOU KNOW?</Text>
        <Text style={styles.tipText}>{tip}</Text>
      </View>
      {slow && !done ? (
        <Pressable onPress={onPlay} style={styles.later} accessibilityRole="button">
          <Text style={styles.laterText}>Play for now</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  full: { flex: 1, backgroundColor: '#ECF8F1', alignItems: 'center', paddingHorizontal: 28 },
  circle: { width: 150, height: 150, borderRadius: 75, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 18, shadowColor: '#2E9E6B', shadowOpacity: 0.18, shadowRadius: 0, shadowOffset: { width: 0, height: 8 } },
  sprout: { position: 'absolute', left: -14, top: 30 },
  sproutBig: { left: 27, top: 22 },
  shadow: { position: 'absolute', bottom: 8, width: 70, height: 10, borderRadius: 35, backgroundColor: 'rgba(0,0,0,0.08)' },
  title: { fontSize: 24, fontWeight: '900', color: '#1F3A33', marginTop: 26, textAlign: 'center' },
  sub: { fontSize: 14, fontWeight: '800', color: '#6C8079', marginTop: 6, textAlign: 'center' },
  track: { width: 240, maxWidth: '90%', height: 14, borderRadius: 7, backgroundColor: '#DDEFE5', overflow: 'hidden', marginTop: 26 },
  fill: { height: '100%', borderRadius: 7, backgroundColor: '#3FC98A' },
  pct: { fontSize: 13, fontWeight: '900', color: '#2E9E6B', marginTop: 8 },
  tip: { marginTop: 40, backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14, alignSelf: 'stretch', maxWidth: 420 },
  tipK: { fontSize: 11, fontWeight: '900', letterSpacing: 1, color: '#7B4FD0' },
  tipText: { fontSize: 13.5, fontWeight: '800', color: '#24323A', marginTop: 3 },
  later: { marginTop: 22, paddingVertical: 10, paddingHorizontal: 18 },
  laterText: { fontSize: 14, fontWeight: '800', color: '#8A9AA0', textDecorationLine: 'underline' },
});
