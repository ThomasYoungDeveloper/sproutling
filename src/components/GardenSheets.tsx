import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { PixelHeart } from './PixelHeart';
import { SizeBadge } from './SizeBadge';
import { Button } from './ui';
import { buzz } from './fx';
import { useGame } from '../state/GameContext';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { RARITY_INFO } from '../game/rarity';
import { accountLevel } from '../game/account';
import * as Fr from '../game/friendship';
import * as G from '../game/garden';
import * as H from '../game/hp';
import type { TradeIn } from '../game/careRetire';
import * as Pk from '../game/perks';
import { COSMETIC_BY_ID } from '../game/cosmetics';
import { DecorArt } from './Cosmetics';

function Sheet({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>{children}</View>
    </View>
  );
}

/** Tap a sprite in the garden: its card with stats, friendship and a Partner switch. */
export function GardenCard({ petId, onClose, onDetails }: { petId: string; onClose: () => void; onDetails: () => void }) {
  const { state, apply } = useGame();
  const pet = state.pets.find((p) => p.id === petId);
  if (!pet) return null;
  const sp = SPECIES_BY_ID[pet.speciesId];
  const fr = Fr.friendOf(pet);
  const isPartner = Fr.partnerOf(state)?.id === pet.id;
  const hp = H.hpPct(pet);
  const perk = Fr.FRIEND_PERKS[fr.level + 1];
  return (
    <Sheet onClose={onClose}>
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'center' }}>
        <View style={styles.art}><PetSprite species={sp} stage={stageFor(pet.xp)} size={86} shiny={pet.shiny} skin={pet.skin} hat={pet.look?.hat} aura={pet.look?.aura} rays={false} noShadow /></View>
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Text style={font.title}>{pet.nickname}</Text>
            {isPartner ? <View style={styles.partner}><Text style={styles.partnerText}>PARTNER</Text></View> : null}
          </View>
          <Text style={[styles.sub, { color: RARITY_INFO[sp.rarity].color }]}>{RARITY_INFO[sp.rarity].label} · Lv {levelFor(pet.xp)}</Text>
          <SizeBadge pet={pet} long />
        </View>
      </View>
      <View style={styles.box}>
        <View style={styles.row}>
          <PixelHeart size={16} />
          <Text style={styles.label}>Friendship {fr.level}</Text>
          <Text style={styles.meta}>{fr.max ? 'Best friends!' : `${fr.into} of ${fr.need} hearts`}</Text>
        </View>
        <View style={styles.track}><View style={[styles.fill, { width: `${fr.max ? 100 : Math.round((fr.into / Math.max(1, fr.need)) * 100)}%`, backgroundColor: '#F2495F' }]} /></View>
        {perk ? <Text style={styles.next}>Next: <Text style={{ fontWeight: '900' }}>{perk.name}</Text>, {perk.text}</Text> : null}
      </View>
      <View style={styles.box}>
        <View style={styles.row}>
          <Text style={styles.label}>HP</Text>
          <Text style={styles.meta}>{hp >= 100 ? 'Full' : H.isKnockedOut(pet) ? 'Napping in the garden' : `${Math.round(hp)}%, resting`}</Text>
        </View>
        <View style={styles.track}><View style={[styles.fill, { width: `${hp}%`, backgroundColor: hp > 50 ? '#2FB58A' : hp > 30 ? '#F2B233' : '#E5534B' }]} /></View>
      </View>
      {isPartner ? (
        <Text style={styles.note}>Your Partner earns a heart every 2,000 steps you walk, even while it rests here.</Text>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {!isPartner ? <Button label="Make Partner" onPress={() => { buzz('success', 'chime'); apply((s) => Fr.setPartner(s, pet.id)); }} style={{ flex: 1 }} /> : null}
        <Button primary label="Details" onPress={onDetails} style={{ flex: 1 }} />
      </View>
    </Sheet>
  );
}

/** The Garden button: decorate, or pick who lives here. */
export function GardenPicker({ onClose, onDecorate }: { onClose: () => void; onDecorate: () => void }) {
  const { state, apply } = useGame();
  const room = G.spriteRoom(state);
  const living = G.gardenPets(state).map((p) => p.id);
  const partner = Fr.partnerOf(state)?.id;
  const size = G.gardenSize(accountLevel(state));
  const toggle = (id: string) => {
    if (id === partner) return;
    const on = living.includes(id);
    const next = on ? living.filter((x) => x !== id) : [...living, id];
    if (!on && next.length > room) return;
    buzz('light');
    apply((s) => G.setGardenPets(s, next));
  };
  return (
    <Sheet onClose={onClose}>
      <Text style={font.title}>Your garden</Text>
      <Text style={font.small}>
        Room for <Text style={{ fontWeight: '900' }}>{room} sprite{room === 1 ? '' : 's'}</Text> and {G.lotCount(state)} open tile{G.lotCount(state) === 1 ? '' : 's'} on a {G.gridN(state)}x{G.gridN(state)} plot.
        {size.next ? ` Level ${size.next.level} makes room for ${size.next.sprites} sprites and ${size.next.lots} tiles${size.next.n > G.gridN(state) ? ` (${size.next.n}x${size.next.n})` : ''}.` : ''}
      </Text>
      <Button primary label="Decorate" onPress={onDecorate} />
      <PerksPanel />
      <Text style={styles.section}>Who lives here ({living.length} of {room})</Text>
      <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={styles.grid}>
        {[...state.pets].sort((a, b) => (a.id === partner ? -1 : b.id === partner ? 1 : 0)).map((p) => {
          const on = living.includes(p.id);
          return (
            <Pressable key={p.id} onPress={() => toggle(p.id)} style={[styles.tile, on && styles.tileOn]} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${p.nickname}${p.id === partner ? ', your Partner, always here' : ''}`}>
              {p.id === partner ? <View style={{ position: 'absolute', top: 4, right: 4 }}><PixelHeart size={14} /></View> : null}
              <PetSprite species={SPECIES_BY_ID[p.speciesId]} stage={stageFor(p.xp)} size={52} shiny={p.shiny} skin={p.skin} rays={false} noShadow />
              <Text style={styles.tileName} numberOfLines={1}>{p.nickname}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Button label="Close" onPress={onClose} />
    </Sheet>
  );
}

/** Garden perks: Legendary decorations on a lot each give one perk; up to 3 work at a time. */
function PerksPanel() {
  const { state, apply } = useGame();
  const placed = Pk.placedPerkPieces(state);
  const on = Pk.activePerkPieces(state);
  if (!placed.length) return null;
  return (
    <View style={styles.box}>
      <View style={styles.row}>
        <Text style={styles.label}>Garden perks</Text>
        <Text style={styles.meta}>{on.length} of {Pk.PERK_CAP} on</Text>
      </View>
      <Text style={styles.next}>Place as many special pieces as you like for looks. Up to 3 perks work at a time: you choose which.</Text>
      {placed.map((id) => {
        const p = Pk.PERKS[id];
        const active = on.includes(id);
        const full = !active && on.length >= Pk.PERK_CAP;
        return (
          <Pressable key={id} onPress={() => { buzz('light'); apply((s) => Pk.togglePerk(s, id)); }} style={[styles.perk, active && styles.perkOn]} accessibilityRole="switch" accessibilityState={{ checked: active, disabled: full }} accessibilityLabel={`${COSMETIC_BY_ID[id]?.name}: ${p.name}, ${p.text}`}>
            <DecorArt id={id} size={40} />
            <View style={{ flex: 1 }}>
              <Text style={styles.label}>{COSMETIC_BY_ID[id]?.name} <Text style={{ color: active ? '#B5830B' : colors.muted }}>· {p.name}</Text></Text>
              <Text style={styles.next}>{full ? 'Turn another perk off to use this one' : p.text}</Text>
            </View>
            <View style={[styles.switch, active && styles.switchOn]}><View style={[styles.knob, active && { alignSelf: 'flex-end' }]} /></View>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Shown once after the update: chores are gone, and what old care items turned into. */
export function NoChoresNote({ note, onClose }: { note: TradeIn; onClose: () => void }) {
  const rows: { title: string; body: string }[] = [];
  if (note.toys.length) rows.push({ title: 'Toys: traded in', body: `${note.toys.join(', ')}: ${note.toyCoins.toLocaleString()} coins added to your balance` });
  if (note.foods || note.snacks) rows.push({ title: 'Food and snacks: traded in', body: `${note.foods + note.snacks} item${note.foods + note.snacks === 1 ? '' : 's'}: ${(note.foodCoins + note.snackCoins).toLocaleString()} coins added to your balance. Stat boosts you already got stay` });
  rows.push({ title: 'Quests', body: 'Wishes are retired. Daily quests now ask for walks and garden goals' });
  rows.push({ title: 'Your Partner', body: 'The sprite with the heart over it earns hearts from every step you walk. Tap any sprite to change it' });
  return (
    <Sheet onClose={onClose}>
      <Text style={styles.kicker}>UPDATE</Text>
      <Text style={font.title}>No more chores!</Text>
      <Text style={font.small}>Feeding, snacks, baths, cleanup, wishes and the care meter are gone. Your garden is now where sprites rest and hang out. Hold a sprite to pick it up and move it.</Text>
      {rows.map((r) => (
        <View key={r.title} style={styles.noteRow}>
          <Text style={styles.label}>{r.title}</Text>
          <Text style={[styles.meta, { textAlign: 'left' }]}>{r.body}</Text>
        </View>
      ))}
      <Button primary label="Got it" onPress={onClose} />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.6)', justifyContent: 'flex-end', zIndex: 80 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.lg, paddingBottom: space.xl, gap: space.sm },
  art: { width: 96, height: 96, borderRadius: 20, backgroundColor: colors.mintSoft, alignItems: 'center', justifyContent: 'center' },
  partner: { backgroundColor: '#2FB58A', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  partnerText: { color: '#FFFFFF', fontSize: 11, fontWeight: '900' },
  sub: { fontSize: 13, fontWeight: '800' },
  box: { backgroundColor: '#F6F9F7', borderRadius: 14, padding: 10, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { fontSize: 14, fontWeight: '900', color: colors.ink },
  meta: { flex: 1, textAlign: 'right', fontSize: 12, fontWeight: '800', color: colors.muted },
  track: { height: 8, borderRadius: 4, backgroundColor: '#E6ECE9', overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 4 },
  next: { fontSize: 12, fontWeight: '700', color: colors.muted },
  note: { fontSize: 12, fontWeight: '800', color: '#1F8A64' },
  section: { fontSize: 15, fontWeight: '900', color: colors.ink, marginTop: 4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', alignItems: 'center', padding: 6, borderRadius: 16, borderWidth: 2, borderColor: colors.line, backgroundColor: '#FAFCFB' },
  tileOn: { borderColor: colors.mint, backgroundColor: colors.mintSoft },
  tileName: { fontWeight: '700', fontSize: 12, color: colors.ink },
  kicker: { fontSize: 11, fontWeight: '900', color: '#2FB58A', letterSpacing: 0.3 },
  perk: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, borderWidth: 2, borderColor: '#E2E8E5', backgroundColor: '#FFFFFF', padding: 6 },
  perkOn: { borderColor: '#E3A800', backgroundColor: '#FFF6D6' },
  switch: { width: 40, height: 24, borderRadius: 12, backgroundColor: '#CFD8D4', padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: '#2FB58A' },
  knob: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF' },
  noteRow: { borderTopWidth: 1, borderTopColor: '#EEF2F0', paddingTop: 8, gap: 2 },
});
