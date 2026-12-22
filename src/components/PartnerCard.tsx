import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { Button } from './ui';
import { buzz } from './fx';
import { useGame } from '../state/GameContext';
import { colors } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelProgress, stageFor } from '../game/scoring';
import { boostedTotal } from '../game/care';
import { xpMult } from '../game/raidDates';
import * as A from '../game/actions';
import * as Fr from '../game/friendship';
import type { GameState, OwnedPet } from '../game/types';
import { useYardTip } from './YardTips';

/** XP your Partner got from today's steps and goals. */
export function partnerXpToday(s: GameState): number {
  const key = A.todayKey(s);
  return Math.round(boostedTotal(A.today(s), A.activeElement(s)) * xpMult(key));
}

/** The garden's Partner card: who walks with you, their level, and the XP bar filling with today's steps. */
export function PartnerCard({ onOpen, width }: { onOpen: () => void; width: number }) {
  const { state } = useGame();
  const glow = useYardTip() === 'walk';
  const pet = Fr.partnerOf(state);
  const lp = levelProgress(pet?.xp ?? 0);
  const frac = lp.max ? 1 : lp.into / Math.max(1, lp.need);
  const w = useRef(new Animated.Value(frac)).current;
  useEffect(() => {
    Animated.timing(w, { toValue: frac, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
  }, [frac]);
  if (!pet) return null;
  const sp = SPECIES_BY_ID[pet.speciesId];
  const today = partnerXpToday(state);
  return (
    <Pressable onPress={() => { buzz('light'); onOpen(); }} style={({ pressed }) => [styles.card, { width }, glow && styles.glow, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel={`${pet.nickname}, your Partner, level ${lp.level}. ${today} XP today. Tap to change Partner`}>
      <View style={styles.art}>{sp ? <PetSprite species={sp} stage={stageFor(pet.xp)} size={52} shiny={pet.shiny} skin={pet.skin} rays={false} noShadow /> : null}</View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={styles.row}>
          <Text style={styles.name} numberOfLines={1}>{pet.nickname}</Text>
          <View style={styles.tag}><Text style={styles.tagText}>PARTNER</Text></View>
          <Text style={styles.lv}>Lv {lp.level}</Text>
        </View>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }]} />
        </View>
        <View style={styles.row}>
          <Text style={styles.meta} numberOfLines={1}>{lp.max ? 'Max level' : `${lp.into.toLocaleString()} / ${lp.need.toLocaleString()} XP`}</Text>
          <Text style={styles.today} numberOfLines={1}>{today > 0 ? `+${today.toLocaleString()} today` : 'Walk to grow'}</Text>
        </View>
      </View>
    </Pressable>
  );
}

/** Pick your Partner: the one sprite that gets your step XP, walks the trail and fights first. */
export function PartnerPicker({ onClose, onDetails }: { onClose: () => void; onDetails: (id: string) => void }) {
  const { state, apply } = useGame();
  const partner = Fr.partnerOf(state)?.id;
  const pets = [...state.pets].sort((a, b) => (a.id === partner ? -1 : b.id === partner ? 1 : b.xp - a.xp));
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <View style={styles.grab} />
        <Text style={styles.title}>Your Partner</Text>
        <Text style={styles.sub}>Your Partner gets your step XP, walks the trail and fights first.</Text>
        <ScrollView style={{ maxHeight: 420 }}>
          {pets.map((p: OwnedPet) => {
            const sp = SPECIES_BY_ID[p.speciesId];
            const on = p.id === partner;
            return (
              <View key={p.id} style={styles.item}>
                <Pressable onPress={() => onDetails(p.id)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }} accessibilityRole="button" accessibilityLabel={`${p.nickname}, details`}>
                  <View style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>{sp ? <PetSprite species={sp} stage={stageFor(p.xp)} size={46} shiny={p.shiny} skin={p.skin} rays={false} noShadow /> : null}</View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.itemName} numberOfLines={1}>{p.nickname}</Text>
                    <Text style={styles.meta}>Lv {levelProgress(p.xp).level}</Text>
                  </View>
                </Pressable>
                {on ? (
                  <View style={styles.onPill}><Text style={styles.onText}>PARTNER</Text></View>
                ) : (
                  <Pressable onPress={() => { buzz('success', 'chime'); apply((s) => Fr.setPartner(s, p.id)); }} style={styles.makePill} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Make ${p.nickname} your Partner`}>
                    <Text style={styles.makeText}>Make Partner</Text>
                  </Pressable>
                )}
              </View>
            );
          })}
        </ScrollView>
        <Button label="Done" onPress={onClose} />
      </View>
    </View>
  );
}

/** Celebrates each new Partner level once. */
export function PartnerLevelUp() {
  const { state, apply } = useGame();
  const pet = Fr.partnerOf(state);
  const level = pet ? levelProgress(pet.xp).level : 0;
  const seen = state.partnerLevelSeen;
  // A new Partner (or first run): remember where they are without a pop-up.
  useEffect(() => {
    if (pet && (!seen || seen.id !== pet.id || seen.level > level)) apply((s) => ({ ...s, partnerLevelSeen: { id: pet.id, level } }));
  }, [pet?.id, level, seen?.id]);
  const spin = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(0)).current;
  const show = !!pet && !!seen && seen.id === pet.id && level > seen.level;
  useEffect(() => {
    if (!show) return;
    buzz('success', 'chime');
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, useNativeDriver: true }).start();
    const l = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 10000, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [show]);
  if (!show || !pet) return null;
  const sp = SPECIES_BY_ID[pet.speciesId];
  const close = () => apply((s) => ({ ...s, partnerLevelSeen: { id: pet.id, level } }));
  return (
    <View style={[StyleSheet.absoluteFill, styles.dim]}>
      <Animated.View pointerEvents="none" style={[styles.rays, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
        {Array.from({ length: 12 }, (_, i) => <View key={i} style={[styles.ray, { transform: [{ rotate: `${i * 30}deg` }] }]} />)}
      </Animated.View>
      <Animated.View style={{ alignItems: 'center', paddingHorizontal: 24, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop }}>
        <Text style={styles.kicker}>LEVEL UP</Text>
        <View style={styles.halo}>{sp ? <PetSprite species={sp} stage={stageFor(pet.xp)} size={150} shiny={pet.shiny} skin={pet.skin} hat={pet.look?.hat} aura={pet.look?.aura} rays={false} noShadow /> : null}</View>
        <Text style={styles.big} numberOfLines={2} adjustsFontSizeToFit>{pet.nickname} is Lv {level}</Text>
        <Text style={styles.small}>Stronger for every walk.</Text>
        <View style={{ alignSelf: 'stretch', marginTop: 24 }}><Button primary label="Nice!" onPress={close} /></View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: 10, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(255,255,255,0.96)', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 12 },
  glow: { borderWidth: 3, borderColor: '#2EB88A' },
  art: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontSize: 16, fontWeight: '900', color: colors.ink },
  tag: { backgroundColor: '#2EB88A', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  tagText: { color: '#fff', fontSize: 10, fontWeight: '900', letterSpacing: 0.8 },
  lv: { marginLeft: 'auto', fontSize: 13, fontWeight: '900', color: colors.ink },
  track: { height: 9, backgroundColor: '#E6EEEA', borderRadius: 9, overflow: 'hidden', marginVertical: 5 },
  fill: { height: '100%', backgroundColor: '#2EB88A', borderRadius: 9 },
  meta: { flexShrink: 1, fontSize: 12, fontWeight: '800', color: colors.muted },
  today: { marginLeft: 'auto', fontSize: 12, fontWeight: '900', color: '#1E7A55' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.6)', justifyContent: 'flex-end', zIndex: 80 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 18, paddingBottom: 30, gap: 8 },
  grab: { width: 40, height: 5, borderRadius: 9, backgroundColor: '#DDE3E8', alignSelf: 'center', marginBottom: 4 },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink },
  sub: { fontSize: 14, fontWeight: '700', color: colors.muted },
  item: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#EEF1F6' },
  itemName: { fontSize: 16, fontWeight: '900', color: colors.ink },
  onPill: { backgroundColor: '#2EB88A', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 5 },
  onText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  makePill: { borderWidth: 2, borderColor: '#2EB88A', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  makeText: { color: '#1E7A55', fontSize: 12, fontWeight: '900' },
  dim: { backgroundColor: 'rgba(20,30,40,0.78)', alignItems: 'center', justifyContent: 'center', zIndex: 320 },
  rays: { position: 'absolute', width: 700, height: 700, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 60, height: 700, backgroundColor: 'rgba(255,226,122,0.16)' },
  kicker: { fontSize: 14, fontWeight: '900', letterSpacing: 2, color: '#FFE27A' },
  halo: { marginTop: 16, width: 200, height: 200, borderRadius: 100, backgroundColor: 'rgba(255,233,168,0.9)', alignItems: 'center', justifyContent: 'center' },
  big: { fontSize: 30, fontWeight: '900', color: '#fff', marginTop: 14, textAlign: 'center' },
  small: { fontSize: 15, fontWeight: '800', color: 'rgba(255,255,255,0.85)', marginTop: 4 },
});
