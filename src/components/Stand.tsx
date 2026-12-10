import * as Ch from '../game/charms';
import CharmIcon from './CharmIcon';
import { MOVES } from '../game/stats';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { Button, Card } from './ui';
import { buzz } from './fx';
import { useGame } from '../state/GameContext';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { RARITY_INFO } from '../game/rarity';
import { STAND_SIZE, type CardPet, type PublicCard } from '../game/card';
import * as T from '../game/trade';

/** The striped awning across the top of a stand. */
function Awning({ w }: { w: number }) {
  const n = Math.ceil(w / 26);
  return (
    <Svg width={w} height={40}>
      {Array.from({ length: n }, (_, i) => <Rect key={`r${i}`} x={i * 26} y={0} width={26} height={26} fill={i % 2 ? '#FFFFFF' : '#E5534B'} />)}
      {Array.from({ length: n }, (_, i) => <Path key={`p${i}`} d={`M${i * 26} 26 a13 13 0 0 0 26 0z`} fill={i % 2 ? '#FFFFFF' : '#E5534B'} stroke="#2A2F3E" strokeWidth={2} />)}
      <Rect x={0} y={0} width={w} height={26} fill="none" stroke="#2A2F3E" strokeWidth={2} />
    </Svg>
  );
}

function Crate({ p, onPress }: { p: CardPet; onPress?: () => void }) {
  const sp = SPECIES_BY_ID[p.speciesId];
  if (!sp) return null;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.crate, p.away && { opacity: 0.5 }, pressed && { transform: [{ scale: 0.97 }] }]} accessibilityRole="button" accessibilityLabel={`${p.nickname}, ${RARITY_INFO[sp.rarity].label}, level ${levelFor(p.xp)}. Make an offer`}>
      <View style={styles.lv}><Text style={styles.lvText}>Lv {levelFor(p.xp)}</Text></View>
      <PetSprite species={sp} stage={stageFor(p.xp)} size={56} shiny={p.shiny} skin={p.skin} hat={p.hat} aura={p.aura} rays={false} noShadow />
      <View style={styles.box}>
        <Text style={styles.crateName} numberOfLines={1}>{p.nickname}</Text>
        <Text style={[styles.crateRarity, { color: RARITY_INFO[sp.rarity].color }]}>{RARITY_INFO[sp.rarity].label}</Text>
      </View>
    </Pressable>
  );
}

/** A friend's trading stand, like a little lemonade stand: their sprites on crates and a chalkboard of wants. */
/** name is the possessive, e.g. "Mia’s". */
export function StandView({ card, name, onPick }: { card: PublicCard; name: string; onPick: (p: CardPet) => void }) {
  const [w, setW] = useState(0);
  const stand = card.stand;
  const listed = (stand?.listed ?? []).map((id) => card.team.find((p) => p.id === id)).filter((p): p is CardPet => !!p);
  const charms = (Array.isArray(stand?.charms) ? stand!.charms : []).filter((c) => c && MOVES[c.id] && !MOVES[c.id].signature).slice(0, STAND_SIZE);
  if (!stand || (!listed.length && !stand.note && !charms.length)) return null;
  return (
    <View style={styles.stand} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      {w ? <Awning w={w} /> : null}
      <View style={styles.sign}><Text style={styles.signText}>{name} stand</Text></View>
      <View style={styles.shelf}>
        {listed.length ? listed.map((p) => <Crate key={p.id} p={p} onPress={() => onPick(p)} />) : charms.length ? null : <Text style={font.small}>Nothing up for trade right now.</Text>}
      </View>
      {charms.length ? (
        <View style={{ gap: 4 }}>
          <View style={styles.shelf}>
            {charms.map((c) => (
              <View key={c.id} style={styles.charmJar} accessibilityLabel={`${MOVES[c.id].name} charm, ${c.n}`}>
                <CharmIcon moveId={c.id} size={34} />
                <Text style={styles.charmJarName} numberOfLines={1}>{MOVES[c.id].name}</Text>
                <Text style={styles.charmJarN}>×{Math.max(1, Math.min(99, Math.floor(Number(c.n) || 1)))}</Text>
              </View>
            ))}
          </View>
          <Text style={[font.tiny, { textAlign: 'center' }]}>Charms for trade: send a sprite offer, and they can add a charm when they offer back.</Text>
        </View>
      ) : null}
      {stand.note ? (
        <View style={styles.chalk}>
          <Text style={styles.chalkTitle}>LOOKING FOR</Text>
          <Text style={styles.chalkText}>{stand.note}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** Your own stand: pick up to 6 sprites to put up for trade and write what you're looking for. */
export function MyStandCard({ onEdit }: { onEdit: () => void }) {
  const { state } = useGame();
  const n = state.stand?.listed.length ?? 0;
  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ flex: 1 }}>
          <Text style={styles.cardTitle}>Your trading stand</Text>
          <Text style={font.small}>{n ? `${n} sprite${n === 1 ? '' : 's'} up for trade. Friends see your stand on your profile.` : 'Put sprites up for trade and say what you’re looking for. Friends see it on your profile.'}</Text>
        </View>
        <Button small primary label={n ? 'Edit' : 'Set up'} onPress={onEdit} />
      </View>
    </Card>
  );
}

export function MyStandSheet({ onClose }: { onClose: () => void }) {
  const { state, apply } = useGame();
  const [listed, setListed] = useState<string[]>(state.stand?.listed ?? []);
  const [note, setNote] = useState(state.stand?.note ?? '');
  const [charmIds, setCharmIds] = useState<string[]>(state.stand?.charms ?? []);
  const owned = Ch.charmsOf(state);
  const toggle = (id: string) => {
    buzz('light');
    setListed((l) => (l.includes(id) ? l.filter((x) => x !== id) : l.length >= STAND_SIZE ? l : [...l, id]));
  };
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={font.title}>Your trading stand</Text>
        <Text style={font.small}>Pick up to {STAND_SIZE} sprites. Friends tap them to make an offer with sprites and coins; nothing trades until you say yes.</Text>
        <TextInput value={note} onChangeText={(t) => setNote(t.slice(0, 120))} placeholder="Looking for… (e.g. any Epic Moon sprite, a Koi Pond)" style={styles.noteInput} multiline accessibilityLabel="What you're looking for" />
        <Text style={styles.section}>Up for trade ({listed.length} of {STAND_SIZE})</Text>
        <ScrollView style={{ maxHeight: 280 }} contentContainerStyle={styles.grid}>
          {[...state.pets].sort((a, b) => b.xp - a.xp).map((p) => {
            const on = listed.includes(p.id);
            const ok = T.canOffer(state, p.id, new Set());
            return (
              <Pressable key={p.id} disabled={!ok.ok && !on} onPress={() => toggle(p.id)} style={[styles.tile, on && styles.tileOn, !ok.ok && !on && { opacity: 0.45 }]} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !ok.ok && !on }} accessibilityLabel={`${p.nickname}${!ok.ok ? `. ${ok.reason}` : ''}`}>
                <PetSprite species={SPECIES_BY_ID[p.speciesId]} stage={stageFor(p.xp)} size={50} shiny={p.shiny} skin={p.skin} rays={false} noShadow />
                <Text style={styles.tileName} numberOfLines={1}>{p.nickname}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
        {owned.length ? (
          <>
            <Text style={styles.section}>Move Charms on show ({charmIds.length} of {STAND_SIZE})</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {owned.map((c) => {
                const on = charmIds.includes(c.moveId);
                return (
                  <Pressable key={c.moveId} onPress={() => { buzz('light'); setCharmIds((l) => (l.includes(c.moveId) ? l.filter((x) => x !== c.moveId) : l.length >= STAND_SIZE ? l : [...l, c.moveId])); }} style={[styles.charmJar, on && styles.tileOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${c.move.name} charm`}>
                    <CharmIcon moveId={c.moveId} size={30} />
                    <Text style={styles.charmJarName} numberOfLines={1}>{c.move.name}</Text>
                    <Text style={styles.charmJarN}>×{c.count}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}
        <View style={{ flexDirection: 'row', gap: space.sm }}>
          <Button label="Cancel" onPress={onClose} />
          <Button primary label="Save stand" onPress={() => { buzz('success'); apply((s) => ({ ...s, stand: { listed, ...(note.trim() ? { note: note.trim() } : {}), ...(charmIds.length ? { charms: charmIds } : {}) } })); onClose(); }} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  charmJar: { width: 78, alignItems: 'center', gap: 1, padding: 6, borderRadius: 14, borderWidth: 2, borderColor: colors.line, backgroundColor: '#FFFFFF' },
  charmJarName: { fontSize: 11, fontWeight: '800', color: colors.ink },
  charmJarN: { fontSize: 10.5, fontWeight: '800', color: colors.mintDark },
  stand: { backgroundColor: '#F6E3C4', borderRadius: 18, overflow: 'hidden', borderWidth: 2.5, borderColor: '#2A2F3E', paddingBottom: 10 },
  sign: { alignSelf: 'center', marginTop: -6, backgroundColor: '#FFF6E0', borderWidth: 2.5, borderColor: '#2A2F3E', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3 },
  signText: { fontSize: 15, fontWeight: '900', color: '#4A2E14' },
  shelf: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, paddingHorizontal: 10, paddingTop: 10 },
  crate: { width: '30%', alignItems: 'center' },
  box: { alignSelf: 'stretch', marginTop: -4, backgroundColor: '#E2B57A', borderWidth: 2.5, borderColor: '#8A5A2B', borderRadius: 6, paddingVertical: 2, alignItems: 'center' },
  crateName: { fontSize: 11.5, fontWeight: '900', color: '#4A2E14' },
  crateRarity: { fontSize: 9.5, fontWeight: '900', backgroundColor: '#FFF7E8', borderRadius: 999, paddingHorizontal: 6, overflow: 'hidden' },
  lv: { position: 'absolute', left: 0, top: 0, zIndex: 2, backgroundColor: '#24323A', borderRadius: 7, paddingHorizontal: 5 },
  lvText: { color: '#FFFFFF', fontSize: 9.5, fontWeight: '800' },
  chalk: { marginHorizontal: 10, marginTop: 10, backgroundColor: '#2F4A3E', borderWidth: 4, borderColor: '#A86E3A', borderRadius: 10, padding: 8 },
  chalkTitle: { fontSize: 10.5, fontWeight: '900', color: '#F2C94C', letterSpacing: 0.4 },
  chalkText: { fontSize: 13, fontWeight: '800', color: '#F4F7F2', marginTop: 2 },
  cardTitle: { fontSize: 16, fontWeight: '900', color: colors.ink },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.6)', justifyContent: 'flex-end', zIndex: 80 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.lg, paddingBottom: space.xl, gap: space.sm },
  noteInput: { borderWidth: 1.5, borderColor: colors.line, borderRadius: 12, padding: 10, minHeight: 56, fontSize: 14, fontWeight: '700', color: colors.ink },
  section: { fontSize: 14, fontWeight: '900', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', alignItems: 'center', padding: 6, borderRadius: 16, borderWidth: 2, borderColor: colors.line, backgroundColor: '#FAFCFB' },
  tileOn: { borderColor: '#E5534B', backgroundColor: '#FDECEB' },
  tileName: { fontWeight: '700', fontSize: 12, color: colors.ink },
});
