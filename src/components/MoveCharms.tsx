import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Text } from './ScaledText';
import { Icon } from './Icon';
import { Button } from './ui';
import { PopIn, Rays, buzz } from './fx';
import PetSprite from './PetSprite';
import CharmIcon, { moveTint, moveTypeLabel } from './CharmIcon';
import { useGame } from '../state/GameContext';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { stageFor } from '../game/scoring';
import { ELEMENT_COLOR, ELEMENT_LABEL } from '../game/battle';
import { MOVES, SISTERS, equipMove, equippedMoves, learned, rtCost, rtPower, type MoveDef } from '../game/stats';
import { RT_DAMAGE } from '../game/rt';
import * as C from '../game/charms';
import type { OwnedPet } from '../game/types';

const bolts = (n: number, size = 11) => Array.from({ length: n }, (_, i) => <Icon key={i} name="bolt" size={size} color="#E5A800" filled strokeWidth={1.5} />);
export const moveWhat = (m: MoveDef) => (m.kind === 'attack' ? `${Math.round(rtPower(m) * RT_DAMAGE)} power` : m.kind === 'energy' ? 'Energy fills faster' : m.desc);

/** Which types can learn a move ("Frost, Tide and Moon sprites"). */
function whoCanLearn(m: MoveDef): string {
  if (m.element === 'normal') return 'Every sprite can learn this.';
  const types = (Object.keys(SISTERS) as (keyof typeof SISTERS)[]).filter((e) => e === m.element || SISTERS[e].includes(m.element as never));
  const names = [m.element, ...types.filter((t) => t !== m.element)].map((t) => ELEMENT_LABEL[t as keyof typeof ELEMENT_LABEL]);
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} sprites can learn this.`;
}

/** The Move Charms tab of the bag: a grid of charms. Tap one to teach it. */
export function CharmGrid({ onPick }: { onPick: (moveId: string) => void }) {
  const { state } = useGame();
  const list = C.charmsOf(state);
  if (!list.length) {
    return (
      <View style={{ gap: 8, alignItems: 'center', paddingVertical: space.lg }}>
        <CharmIcon size={56} color="#C9D3CF" />
        <Text style={[font.small, { textAlign: 'center' }]}>No Move Charms yet. Find them on Tower floors, from trail Guardians, on walks, and in the shop.</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 10 }}>
      <Text style={font.small}>Tap a charm to teach its move. Each charm is used up once learned, and the move stays with that sprite for good.</Text>
      <View style={styles.grid}>
        {list.map((c) => (
          <Pressable key={c.moveId} onPress={() => onPick(c.moveId)} style={[styles.cell, c.rare && styles.cellRare]} accessibilityRole="button" accessibilityLabel={`${c.move.name} charm, ${c.count}${c.rare ? ', rare' : ''}. Teach it`}>
            {c.rare ? <View style={styles.rareTag}><Text style={styles.rareText}>RARE</Text></View> : null}
            <View style={styles.countTag}><Text style={styles.countText}>×{c.count}</Text></View>
            <CharmIcon moveId={c.moveId} size={46} />
            <Text style={styles.cellName} numberOfLines={1}>{c.move.name}</Text>
            <View style={{ flexDirection: 'row' }}>{bolts(rtCost(c.move))}</View>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Pick who learns the charm (a grid: can-learn first), then the teach moment, then add it to their moves. */
export function TeachFlow({ moveId, onClose }: { moveId: string; onClose: () => void }) {
  const { state, apply } = useGame();
  const insets = useSafeAreaInsets();
  const m = MOVES[moveId];
  const [filter, setFilter] = useState<'all' | 'can'>('all');
  const [query, setQuery] = useState('');
  const [picked, setPicked] = useState<string | null>(null);
  const [taught, setTaught] = useState<{ pet: OwnedPet; slotFree: boolean } | null>(null);
  const [swap, setSwap] = useState(false);
  const list = useMemo(() => C.teachList(state, moveId), [state, moveId]);
  const shown = list.filter((x) => (filter === 'all' || x.check === 'can') && (!query || x.pet.nickname.toLowerCase().includes(query.toLowerCase())));
  const canCount = list.filter((x) => x.check === 'can').length;
  const tint = moveTint(m);
  const left = state.items[C.charmKey(moveId)] ?? 0;

  if (!m) return null;
  if (taught && !swap) {
    return (
      <TeachMoment
        pet={taught.pet}
        move={m}
        onAdd={() => {
          if (taught.slotFree) {
            apply((s) => ({ ...s, pets: s.pets.map((p) => (p.id === taught.pet.id ? equipMove(p, moveId) : p)) }));
            buzz('success', 'chime');
            onClose();
          } else setSwap(true);
        }}
        onLater={onClose}
      />
    );
  }
  if (taught && swap) {
    const pet = state.pets.find((p) => p.id === taught.pet.id) ?? taught.pet;
    return <SwapSheet pet={pet} move={m} onDone={onClose} />;
  }
  const pick = list.find((x) => x.pet.id === picked);
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <View style={styles.grab} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={[styles.charmHalo, { backgroundColor: `${tint}26` }]}><CharmIcon moveId={moveId} size={50} /></View>
          <View style={{ flex: 1 }}>
            <Text style={font.title}>{m.name} Charm</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexWrap: 'wrap' }}>
              <View style={[styles.type, { backgroundColor: tint }]}><Text style={styles.typeText}>{moveTypeLabel(m)}</Text></View>
              {bolts(rtCost(m))}
              <Text style={styles.what}>{moveWhat(m)}</Text>
            </View>
          </View>
          <Text style={styles.left}>×{left}</Text>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {(['all', 'can'] as const).map((k) => (
            <Pressable key={k} onPress={() => setFilter(k)} style={[styles.chip, filter === k && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: filter === k }}>
              <Text style={[styles.chipText, filter === k && { color: '#FFFFFF' }]}>{k === 'all' ? `All (${list.length})` : `Can learn (${canCount})`}</Text>
            </Pressable>
          ))}
          <View style={styles.search}>
            <Svg width={13} height={13} viewBox="0 0 24 24"><Path d="M10 4a6 6 0 1 0 0 12a6 6 0 1 0 0-12zM15 15l5 5" stroke={colors.muted} strokeWidth={2.6} fill="none" strokeLinecap="round" /></Svg>
            <TextInput value={query} onChangeText={setQuery} placeholder="Search" placeholderTextColor={colors.muted} style={styles.searchInput} />
          </View>
        </View>
        <Text style={styles.who}>{whoCanLearn(m)} Tap one to teach it.</Text>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.petGrid}>
          {shown.map(({ pet, check }) => {
            const sp = SPECIES_BY_ID[pet.speciesId];
            const on = picked === pet.id;
            return (
              <Pressable
                key={pet.id}
                onPress={() => {
                  if (check !== 'can') return buzz('light', 'tap');
                  setPicked(pet.id);
                  buzz('light', 'pop');
                }}
                style={[styles.petCell, check === 'can' ? styles.petCan : styles.petOff, on && { borderColor: colors.mintDark, borderWidth: 3 }]}
                accessibilityRole="button"
                accessibilityState={{ disabled: check !== 'can', selected: on }}
                accessibilityLabel={`${pet.nickname}, ${check === 'can' ? 'can learn' : check === 'knows' ? 'already knows it' : "can't learn"}`}
              >
                {check === 'no' ? <View style={styles.lock}><Icon name="lock" size={13} color="#8A9AA0" /></View> : null}
                {check === 'knows' ? <View style={styles.knows}><Icon name="check" size={11} color="#FFFFFF" /></View> : null}
                <View style={check !== 'can' ? { opacity: 0.35 } : undefined}>
                  <PetSprite species={sp} stage={stageFor(pet.xp)} size={50} skin={pet.skin} hat={pet.look?.hat} />
                </View>
                <Text style={[styles.petName, check !== 'can' && { color: '#8A9AA0' }]} numberOfLines={1}>{pet.nickname}</Text>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                  <View style={[styles.dot, { backgroundColor: ELEMENT_COLOR[sp.element] }]} />
                  <Text style={[styles.petTag, { color: check === 'can' ? '#1F8A64' : check === 'knows' ? '#6C8079' : '#B23B3B' }]}>{check === 'can' ? 'Can learn' : check === 'knows' ? 'Knows it' : "Can't learn"}</Text>
                </View>
              </Pressable>
            );
          })}
          {!shown.length ? <Text style={font.small}>No sprites here.</Text> : null}
        </ScrollView>
        <Button
          primary
          label={pick ? `Teach ${pick.pet.nickname}` : 'Pick a sprite to teach'}
          disabled={!pick}
          onPress={() => {
            if (!pick) return;
            const res = C.teachCharm(state, pick.pet.id, moveId);
            if (!res) return;
            apply(() => res.state);
            setTaught({ pet: res.pet, slotFree: res.slotFree });
          }}
        />
      </View>
    </View>
  );
}

/** The fun part: the charm floats over, pops, and the sprite glows in the move's color. */
export function TeachMoment({ pet, move, onAdd, onLater }: { pet: OwnedPet; move: MoveDef; onAdd: () => void; onLater: () => void }) {
  const { width, height } = useScreenSize();
  const tint = moveTint(move);
  const fly = useRef(new Animated.Value(0)).current;
  const burst = useRef(new Animated.Value(0)).current;
  const hop = useRef(new Animated.Value(0)).current;
  const [landed, setLanded] = useState(false);
  const sp = SPECIES_BY_ID[pet.speciesId];
  const cx = width / 2;
  const cy = height * 0.4;
  useEffect(() => {
    buzz('light', 'whoosh');
    Animated.timing(fly, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: true }).start(() => {
      setLanded(true);
      buzz('heavy', 'special');
      Animated.timing(burst, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      Animated.sequence([
        Animated.timing(hop, { toValue: 1, duration: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 260, easing: Easing.bounce, useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0.6, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(hop, { toValue: 0, duration: 220, easing: Easing.bounce, useNativeDriver: true }),
      ]).start();
      setTimeout(() => buzz('success', 'chime'), 350);
    });
  }, []);
  // The charm arcs in from the top right.
  const tx = fly.interpolate({ inputRange: [0, 1], outputRange: [width * 0.32, 0] });
  const ty = fly.interpolate({ inputRange: [0, 0.5, 1], outputRange: [-height * 0.3, -height * 0.24, 0] });
  const rot = fly.interpolate({ inputRange: [0, 1], outputRange: ['24deg', '-8deg'] });
  return (
    <View style={[StyleSheet.absoluteFill, styles.moment, { backgroundColor: '#F2FAFB' }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: `${tint}22` }]} />
      {landed ? <View style={{ position: 'absolute', left: cx - 200, top: cy - 200, width: 400, height: 400, alignItems: 'center', justifyContent: 'center' }} pointerEvents="none"><Rays color={tint} size={400} /></View> : null}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - 120, top: cy - 120, width: 240, height: 240, borderRadius: 120, backgroundColor: tint, opacity: burst.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 0.35, 0.18] }), transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] }) }] }} />
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - 135, top: cy - 135, width: 270, height: 270, borderRadius: 135, borderWidth: 5, borderColor: tint, opacity: burst.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 0.8, 0.45] }), transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }} />
      {landed ? <Sparkles cx={cx} cy={cy} color={tint} /> : null}
      <Animated.View style={{ position: 'absolute', left: cx - 85, top: cy - 85, width: 170, height: 170, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: hop.interpolate({ inputRange: [0, 1], outputRange: [0, -26] }) }] }}>
        <View>
          <PetSprite species={sp} stage={stageFor(pet.xp)} size={160} skin={pet.skin} hat={pet.look?.hat} shiny={pet.shiny} />
        </View>
      </Animated.View>
      {!landed ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', left: cx - 28, top: cy - 28, transform: [{ translateX: tx }, { translateY: ty }, { rotate: rot }, { scale: fly.interpolate({ inputRange: [0, 0.85, 1], outputRange: [1.1, 1, 0.6] }) }] }}>
          <CharmIcon moveId={move.id} size={56} />
        </Animated.View>
      ) : null}
      {landed ? (
        <View style={{ position: 'absolute', left: 0, right: 0, top: cy + 120, alignItems: 'center', gap: 6, paddingHorizontal: space.lg }}>
          <PopIn delay={250}><View style={[styles.newTag, { backgroundColor: tint }]}><Text style={styles.newTagText}>NEW MOVE</Text></View></PopIn>
          <PopIn delay={380}><Text style={styles.learnedText}>{pet.nickname} learned {move.name}!</Text></PopIn>
          <PopIn delay={480}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <View style={[styles.type, { backgroundColor: tint }]}><Text style={styles.typeText}>{moveTypeLabel(move)}</Text></View>
              {bolts(rtCost(move), 13)}
              <Text style={styles.what}>{moveWhat(move)}</Text>
            </View>
          </PopIn>
        </View>
      ) : null}
      {landed ? (
        <View style={{ position: 'absolute', left: space.lg, right: space.lg, bottom: 40, flexDirection: 'row', gap: 10 }}>
          <View style={{ flex: 1.5 }}><PopIn delay={650}><Button primary label="Add to my moves" onPress={onAdd} /></PopIn></View>
          <View style={{ flex: 1 }}><PopIn delay={700}><Button label="Later" onPress={onLater} /></PopIn></View>
        </View>
      ) : null}
    </View>
  );
}

/** Little stars that pop out around the sprite. */
function Sparkles({ cx, cy, color }: { cx: number; cy: number; color: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, []);
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return { dx: Math.cos(a) * (120 + (i % 3) * 22), dy: Math.sin(a) * (120 + (i % 2) * 26), c: i % 2 ? '#FFFFFF' : color };
  });
  return (
    <>
      {pts.map((p, i) => (
        <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', left: cx - 9, top: cy - 9, opacity: v.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0.6] }), transform: [{ translateX: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dx] }) }, { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, p.dy] }) }, { scale: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0.2, 1.3, 0.9] }) }] }}>
          <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M9 0l2.2 6.8L18 9l-6.8 2.2L9 18l-2.2-6.8L0 9l6.8-2.2z" fill={p.c} /></Svg>
        </Animated.View>
      ))}
    </>
  );
}

/** Four moves already: tap one to swap out (it stays under Also knows). */
export function SwapSheet({ pet, move, onDone }: { pet: OwnedPet; move: MoveDef; onDone: () => void }) {
  const { apply } = useGame();
  const insets = useSafeAreaInsets();
  const [out, setOut] = useState<string | null>(null);
  const current = equippedMoves(pet);
  const row = (m: MoveDef, kind: 'new' | 'pick' | 'on', onPress?: () => void) => (
    <Pressable key={m.id} onPress={onPress} disabled={!onPress} style={[styles.mrow, kind === 'new' && { borderStyle: 'dashed', borderColor: moveTint(m), backgroundColor: '#F2FBFC' }, kind === 'pick' && { borderColor: '#E5484D', backgroundColor: '#FDECEC' }]} accessibilityRole="button" accessibilityState={{ selected: kind === 'pick' }} accessibilityLabel={`${m.name}${kind === 'pick' ? ', swap out' : ''}`}>
      <View style={[styles.type, { backgroundColor: moveTint(m), width: 58, alignItems: 'center' }]}><Text style={styles.typeText}>{moveTypeLabel(m)}</Text></View>
      <Text style={styles.mname} numberOfLines={1}>{m.name}</Text>
      <View style={{ flexDirection: 'row' }}>{bolts(rtCost(m))}</View>
      {kind === 'pick' ? <Text style={styles.swapOut}>SWAP OUT</Text> : kind === 'new' ? <Text style={styles.newWord}>NEW</Text> : null}
    </Pressable>
  );
  return (
    <View style={styles.backdrop}>
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, space.lg) }]}>
        <View style={styles.grab} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PetSprite species={SPECIES_BY_ID[pet.speciesId]} stage={stageFor(pet.xp)} size={56} skin={pet.skin} hat={pet.look?.hat} />
          <View style={{ flex: 1 }}>
            <Text style={font.title}>Add {move.name}</Text>
            <Text style={font.small}>{pet.nickname} already has 4 moves. Tap one to swap out.</Text>
          </View>
        </View>
        <View style={{ gap: 6 }}>
          {row(move, 'new')}
          <View style={{ alignItems: 'center' }}><Svg width={18} height={18} viewBox="0 0 24 24"><Path d="M12 4v14M6 12l6 6 6-6" stroke={colors.muted} strokeWidth={2.6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg></View>
          {current.map((m) => row(m, out === m.id ? 'pick' : 'on', () => setOut(m.id)))}
        </View>
        <Text style={font.small}>{`The move you swap out isn’t lost: it stays under Also knows, and you can switch back any time from ${pet.nickname}’s page.`}</Text>
        <Button
          primary
          disabled={!out}
          label={out ? `Swap in ${move.name}` : 'Pick a move to swap out'}
          onPress={() => {
            if (!out) return;
            apply((s) => ({ ...s, pets: s.pets.map((p) => (p.id === pet.id ? equipMove(p, move.id, out) : p)) }));
            buzz('success', 'chime');
            onDone();
          }}
        />
        <Pressable onPress={onDone} accessibilityRole="button"><Text style={styles.keep}>Keep current moves</Text></Pressable>
      </View>
    </View>
  );
}

/** Taught moves a pet knows but isn't using (for its page). */
export const alsoKnows = (pet: OwnedPet) => {
  const on = new Set(equippedMoves(pet).map((m) => m.id));
  return learned(pet.speciesId, pet.xp, pet.learned).filter((m) => !on.has(m.id));
};

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.5)', justifyContent: 'flex-end', alignItems: 'center', zIndex: 70 },
  sheet: { backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.lg, paddingTop: 10, gap: 10, width: '100%', maxWidth: 560, maxHeight: '92%' },
  grab: { width: 44, height: 5, borderRadius: 999, backgroundColor: colors.line, alignSelf: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  cell: { width: '31.5%', backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 8, paddingHorizontal: 4, alignItems: 'center', gap: 2, borderWidth: 2.5, borderColor: '#EEF2F0' },
  cellRare: { borderColor: '#F2B233' },
  cellName: { fontSize: 12.5, fontWeight: '800', color: colors.ink },
  rareTag: { position: 'absolute', top: 5, left: 5, backgroundColor: '#F2B233', borderRadius: 8, paddingHorizontal: 5 },
  rareText: { fontSize: 9.5, fontWeight: '900', color: '#5A3A00' },
  countTag: { position: 'absolute', top: 5, right: 5, backgroundColor: colors.ink, borderRadius: 9, paddingHorizontal: 6 },
  countText: { fontSize: 10.5, fontWeight: '900', color: '#FFFFFF' },
  charmHalo: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
  type: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  typeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  what: { fontSize: 12.5, fontWeight: '700', color: colors.muted, marginLeft: 3 },
  left: { fontSize: 16, fontWeight: '800', color: colors.mintDark },
  chip: { paddingHorizontal: 11, paddingVertical: 6, borderRadius: 999, backgroundColor: '#F3F5F4' },
  chipOn: { backgroundColor: colors.ink },
  chipText: { fontSize: 12.5, fontWeight: '800', color: colors.muted },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#F3F5F4', borderRadius: 999, paddingHorizontal: 10, height: 32 },
  searchInput: { flex: 1, fontSize: 13, fontWeight: '700', color: colors.ink, paddingVertical: 0 },
  who: { fontSize: 12.5, fontWeight: '700', color: colors.muted },
  petGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, paddingBottom: 4 },
  petCell: { width: '23.5%', borderRadius: 16, paddingTop: 6, paddingBottom: 7, paddingHorizontal: 3, alignItems: 'center', borderWidth: 2 },
  petCan: { backgroundColor: '#FFFFFF', borderColor: '#CDEFDD' },
  petOff: { backgroundColor: '#F1F3F2', borderColor: 'transparent' },
  lock: { position: 'absolute', top: 5, right: 5, zIndex: 2 },
  knows: { position: 'absolute', top: 5, right: 5, zIndex: 2, width: 18, height: 18, borderRadius: 9, backgroundColor: '#8A9AA0', alignItems: 'center', justifyContent: 'center' },
  petName: { fontSize: 11.5, fontWeight: '800', color: colors.ink, maxWidth: '100%' },
  dot: { width: 8, height: 8, borderRadius: 4 },
  petTag: { fontSize: 10, fontWeight: '900' },
  moment: { zIndex: 80 },
  newTag: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 3 },
  newTagText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12, letterSpacing: 0.5 },
  learnedText: { fontSize: 25, fontWeight: '900', color: '#1C3A44', textAlign: 'center' },
  mrow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9, borderRadius: 14, borderWidth: 2.5, borderColor: '#E1E7E4', backgroundColor: '#FFFFFF' },
  mname: { flex: 1, fontSize: 14, fontWeight: '800', color: colors.ink },
  swapOut: { fontSize: 10.5, fontWeight: '900', color: '#E5484D', marginLeft: 4 },
  newWord: { fontSize: 10.5, fontWeight: '900', color: '#1F8A64', marginLeft: 4 },
  keep: { textAlign: 'center', fontWeight: '800', color: colors.muted, paddingVertical: 4 },
});
