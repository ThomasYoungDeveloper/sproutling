import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import PetSprite from './PetSprite';
import SnackIcon from './SnackIcon';
import { Button } from './ui';
import { buzz, Confetti, Rays } from './fx';
import { colors, font } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { RARITY_INFO } from '../game/rarity';
import { COLLECTIBLES } from '../game/loot';
import * as Bd from '../game/bond';
import { postMoment } from '../lib/moments';
import type { WildEncounter } from '../game/walkFinds';

const BG: Record<string, [string, string]> = {
  common: ['#CFEFD4', '#8FD19B'],
  uncommon: ['#D3F1E1', '#7FCCA4'],
  rare: ['#D6E8FB', '#86BDEB'],
  epic: ['#E9DDFB', '#B497EA'],
  legendary: ['#FFF3CC', '#F5CC5C'],
};
const RAINBOW = ['#FF5A5F', '#FFB23F', '#FFE14A', '#4FD08A', '#3DA5FF', '#9B5DE5'];
const tierColor = (t: number, k = 0) => (Bd.BOND_TIERS[t - 1] === 'rainbow' ? RAINBOW[k % RAINBOW.length] : (Bd.BOND_TIERS[t - 1] as string) ?? '#FFFFFF');

type Phase = { kind: 'idle'; note?: string } | { kind: 'climbing' } | { kind: 'joined'; name: string } | { kind: 'fled' };

/**
 * Befriending a wild sprite: offer treats to raise its trust, then tap Befriend for the color climb.
 * If the climb reaches the sprite's rarity color, it joins you. Battling it first (and winning) leaves it impressed.
 */
export default function BefriendScreen({ encounterId, onBattle, onClose, canFight }: { encounterId: string; onBattle: () => void; onClose: () => void; canFight: boolean }) {
  const { state, apply } = useGame();
  const insets = useSafeAreaInsets();
  const live = (state.wildPending ?? []).find((w) => w.id === encounterId);
  // Keep showing the sprite after it joins or leaves.
  const last = useRef<WildEncounter | undefined>(live);
  if (live) last.current = live;
  const w = last.current;
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const [tier, setTier] = useState(0);
  const [spin, setSpin] = useState(0);
  const pulse = useRef(new Animated.Value(1)).current;
  const shake = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (Bd.BOND_TIERS[tier - 1] !== 'rainbow') return;
    const id = setInterval(() => setSpin((k) => k + 1), 120);
    return () => clearInterval(id);
  }, [tier]);

  if (!w) return null;
  const sp = SPECIES_BY_ID[w.speciesId];
  const r = RARITY_INFO[w.rarity];
  const b = Bd.bondOf(w);
  const target = Bd.BOND_TARGET[w.rarity];
  const chance = Bd.tryChance(w);
  const odds = chance >= 0.5 ? { color: '#2FB58A', label: 'Good odds' } : chance >= 0.2 ? { color: '#E5A800', label: 'Could go either way' } : { color: '#E5484D', label: 'Tough one' };
  const fav = Bd.favoriteOf(w);
  const knowsFav = Bd.favoriteKnown(state, w);
  const treats = COLLECTIBLES.filter((t) => (state.items[t] ?? 0) > 0);
  const canTreat = b.treats < Bd.MAX_TREATS && b.trust < 100;
  const busy = phase.kind === 'climbing';

  const bump = (big = false) => {
    pulse.setValue(big ? 1.25 : 1.12);
    Animated.spring(pulse, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  };
  const wobble = () => {
    shake.setValue(0);
    Animated.sequence([
      Animated.timing(shake, { toValue: 1, duration: 70, useNativeDriver: true }),
      Animated.timing(shake, { toValue: -1, duration: 90, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0.6, duration: 80, useNativeDriver: true }),
      Animated.timing(shake, { toValue: 0, duration: 80, useNativeDriver: true }),
    ]).start();
  };

  const giveTreat = (t: string) => {
    if (busy || !canTreat) return;
    let res: Bd.TreatResult = null;
    apply((s) => {
      res = Bd.giveTreat(s, w.id, t);
      return res ? res.state : s;
    });
    const got = res as Bd.TreatResult;
    if (!got) return;
    buzz(got.loved ? 'success' : 'light', got.loved ? 'chime' : 'pop');
    hop.setValue(0);
    Animated.sequence([
      Animated.timing(hop, { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(hop, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start();
    setPhase({ kind: 'idle', note: got.loved ? `It loves ${t}! Trust +${got.gain}` : `It nibbles the ${t}. Trust +${got.gain}` });
  };

  const tryBefriend = () => {
    if (busy) return;
    const res = Bd.befriend(state, w.id);
    if (!res) return;
    setPhase({ kind: 'climbing' });
    const STEP = 520;
    res.climb.forEach((t, i) => {
      timers.current.push(
        setTimeout(() => {
          setTier(t);
          bump(t >= res.target);
          buzz(t >= res.target ? 'medium' : 'light', 'none');
        }, 350 + i * STEP),
      );
    });
    timers.current.push(
      setTimeout(() => {
        apply(() => res.state);
        if (res.joined) {
          buzz('success', 'win');
          postMoment('catch', res.joined);
          setPhase({ kind: 'joined', name: res.joined.nickname });
        } else if (res.fled) {
          buzz('light', 'thud');
          setPhase({ kind: 'fled' });
        } else {
          wobble();
          buzz('light', 'thud');
          setTier(0);
          setPhase({ kind: 'idle', note: res.triesLeft === 1 ? 'So close! It’s getting restless. One try left.' : 'Not quite. It’s still curious about you.' });
        }
      }, 350 + res.climb.length * STEP + 250),
    );
  };

  const ring = tier ? tierColor(tier, spin) : odds.color;
  const tx = shake.interpolate({ inputRange: [-1, 1], outputRange: [-14, 14] });
  const ty = hop.interpolate({ inputRange: [0, 1], outputRange: [0, -22] });
  const [c1, c2] = BG[w.rarity] ?? BG.common;

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c2, zIndex: 500 }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: c1, bottom: '45%' }]} />
      <View style={[styles.hill, { backgroundColor: c2 }]} />
      {phase.kind === 'joined' ? <Confetti amount={70} width={400} height={800} /> : null}

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
          <Text style={styles.closeText}>×</Text>
        </Pressable>
        <Text style={styles.title} numberOfLines={1}>Wild {sp?.name ?? 'sprite'}</Text>
        <View style={styles.chips}>
          <View style={[styles.chip, { backgroundColor: r.color }]}><Text style={styles.chipText}>{r.label} · Lv {w.level}</Text></View>
          {b.impressed ? <View style={[styles.chip, { backgroundColor: '#1F2A2E' }]}><Text style={styles.chipText}>Impressed</Text></View> : null}
        </View>
        <View style={styles.paws} accessibilityLabel={`${Bd.BOND_TRIES - b.tries} tries left`}>
          {Array.from({ length: Bd.BOND_TRIES }, (_, i) => (
            <View key={i} style={[styles.paw, i < Bd.BOND_TRIES - b.tries ? styles.pawOn : styles.pawOff]} />
          ))}
        </View>
      </View>

      <View style={styles.stage}>
        {phase.kind === 'joined' ? <View style={StyleSheet.absoluteFill}><View style={styles.center}><Rays color="#FFD84D" size={340} /></View></View> : null}
        <Animated.View style={[styles.ring, { borderColor: ring, shadowColor: ring, transform: [{ scale: pulse }] }]} />
        <Animated.View style={{ transform: [{ translateX: tx }, { translateY: ty }], opacity: phase.kind === 'fled' ? 0.25 : 1 }}>
          {sp ? <PetSprite species={sp} stage="adult" size={170} mood={phase.kind === 'joined' ? 'joy' : undefined} /> : null}
        </Animated.View>
      </View>

      <View style={styles.ladder} accessibilityLabel={`The climb needs to reach color ${target} of 6`}>
        {Bd.BOND_TIERS.map((_, i) => {
          const t = i + 1;
          const reached = tier >= t;
          return (
            <View key={t} style={[styles.step, { backgroundColor: reached ? tierColor(t, spin + i) : 'rgba(255,255,255,0.55)' }, t === target && styles.stepTarget]}>
              {t === target ? <Text style={styles.stepMark}>★</Text> : null}
            </View>
          );
        })}
      </View>

      <View style={[styles.card, { paddingBottom: insets.bottom + 16 }]}>
        {phase.kind === 'joined' ? (
          <>
            <Text style={styles.big}>{phase.name} joined you!</Text>
            <Text style={styles.sub}>Find it with your other sprites.</Text>
            <Button primary label="Yay!" onPress={onClose} />
          </>
        ) : phase.kind === 'fled' ? (
          <>
            <Text style={styles.big}>It wandered off</Text>
            <Text style={styles.sub}>There will be others on your next walk.</Text>
            <Button primary label="OK" onPress={onClose} />
          </>
        ) : (
          <>
            <View style={styles.oddsRow}>
              <View style={[styles.dot, { backgroundColor: odds.color }]} />
              <Text style={styles.oddsText}>{busy ? 'Here goes…' : phase.note ?? odds.label}</Text>
            </View>
            <View style={styles.trust}>
              <Text style={styles.trustLabel}>Trust</Text>
              <View style={styles.bar}><View style={[styles.fill, { width: `${b.trust}%` }]} /></View>
              <Text style={styles.trustLabel}>{b.trust}</Text>
            </View>
            {treats.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 2 }}>
                {treats.map((t) => {
                  const loves = (knowsFav && t === fav) || t === Bd.UNIVERSAL_TREAT;
                  return (
                    <Pressable key={t} disabled={busy || !canTreat} onPress={() => giveTreat(t)} style={({ pressed }) => [styles.treat, loves && styles.treatLoved, (!canTreat || busy) && { opacity: 0.45 }, pressed && { transform: [{ scale: 0.95 }] }]} accessibilityRole="button" accessibilityLabel={`Give ${t}, ${state.items[t]} left${loves ? ', it loves this' : ''}`}>
                      <SnackIcon name={t} size={30} />
                      <Text style={styles.treatName} numberOfLines={1}>{t}</Text>
                      <Text style={styles.treatMeta}>{loves ? 'Loves it' : `x${state.items[t]}`}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : (
              <Text style={styles.sub}>No treats in your bag. Find them in chests and on walks.</Text>
            )}
            {!knowsFav ? <Text style={styles.hint}>Every type has a favorite treat. Try one to find out.</Text> : null}
            <Button primary label="Befriend" disabled={busy} onPress={tryBefriend} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {!b.impressed && canFight ? <Button label="Battle first" disabled={busy} onPress={onBattle} style={{ flex: 1 }} /> : null}
              <Button label="Let it go" disabled={busy} onPress={() => { apply((s) => ({ ...s, wildPending: (s.wildPending ?? []).filter((x) => x.id !== w.id) })); onClose(); }} style={{ flex: 1 }} />
            </View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  hill: { position: 'absolute', left: -60, right: -60, top: '40%', height: 220, borderRadius: 300 },
  top: { alignItems: 'center', paddingHorizontal: 20, gap: 6 },
  close: { position: 'absolute', left: 16, top: 12, width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center', zIndex: 2 },
  closeText: { fontSize: 24, fontWeight: '800', color: colors.ink, marginTop: -2 },
  title: { ...font.title, color: colors.ink },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  chipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  paws: { flexDirection: 'row', gap: 6, marginTop: 2 },
  paw: { width: 14, height: 14, borderRadius: 7 },
  pawOn: { backgroundColor: '#1F2A2E' },
  pawOff: { backgroundColor: 'rgba(31,42,46,0.2)' },
  stage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 230, height: 230, borderRadius: 115, borderWidth: 8, shadowOpacity: 0.8, shadowRadius: 16, shadowOffset: { width: 0, height: 0 }, backgroundColor: 'rgba(255,255,255,0.25)' },
  ladder: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 14 },
  step: { width: 34, height: 12, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  stepTarget: { height: 18, borderWidth: 2, borderColor: '#1F2A2E' },
  stepMark: { fontSize: 10, fontWeight: '900', color: '#1F2A2E', lineHeight: 12 },
  card: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, gap: 10 },
  big: { ...font.title, textAlign: 'center', color: colors.ink },
  sub: { ...font.small, textAlign: 'center' },
  hint: { ...font.tiny, color: colors.muted },
  oddsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 12, height: 12, borderRadius: 6 },
  oddsText: { ...font.body, fontWeight: '800', color: colors.ink, flex: 1 },
  trust: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  trustLabel: { fontSize: 12, fontWeight: '800', color: colors.muted, minWidth: 28 },
  bar: { flex: 1, height: 10, borderRadius: 5, backgroundColor: '#EEF2F0', overflow: 'hidden' },
  fill: { height: 10, borderRadius: 5, backgroundColor: '#E5609A' },
  treat: { width: 92, alignItems: 'center', gap: 2, paddingVertical: 8, borderRadius: 14, backgroundColor: '#F6F9F8', borderWidth: 2, borderColor: 'transparent' },
  treatLoved: { borderColor: '#E5609A', backgroundColor: '#FDEFF5' },
  treatName: { fontSize: 11, fontWeight: '800', color: colors.ink },
  treatMeta: { fontSize: 11, fontWeight: '700', color: colors.muted },
});
