import { useGame } from '../state/GameContext';
import * as Pk from '../game/perks';
import { COSMETIC_BY_ID } from '../game/cosmetics';
import { extrasOf } from './RevealOverlay';
import { SIZE_INFO, sizeOf } from '../game/size';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import EggSprite from './EggSprite';
import SkinLabel from './SkinLabel';
import { PopIn, buzz } from './fx';
import { Button } from './ui';
import { colors, space } from '../theme';
import { RARITIES, RARITY_INFO, SHINY_CHANCE } from '../game/rarity';
import { CHESTS, oddsFor } from '../game/loot';
import { BRED_SKIN_BOOST, SKIN_INFO } from '../game/skins';
import { SPECIES_BY_ID } from '../game/species';
import { FEATURED_BOOST, featuredDaysLeft, featuredFor, speciesOdds } from '../game/featured';
import type { ChestKind, OwnedPet, Rarity, Skin } from '../game/types';

const pct = (n: number) => `${+n.toFixed(1)}%`;
const BASIC_SKINS: Skin[] = ['mono', 'silver', 'gold', 'rainbow'];
const RARE_SKINS: Skin[] = ['pastel', 'retro', 'slime', 'sakura', 'ocean', 'ember', 'moonlit', 'crystal', 'shadow', 'galaxy', 'ancient'];
/** Walking finds: the same weights as walkFinds.ts. */
const WALK_ODDS: Record<Rarity, number> = { common: 60, uncommon: 30, rare: 9, epic: 1, legendary: 0 };
type Source = 'walk' | ChestKind;
const SOURCE_LABEL: Record<Source, string> = { walk: 'Walking finds', bronze: 'Bronze chest', silver: 'Silver chest', gold: 'Gold chest', rainbow: 'Rainbow Chest' };

function Bar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <View style={styles.barRow}>
      <Text style={[styles.barLabel, { color }]}>{label}</Text>
      <View style={styles.barTrack}><View style={[styles.barFill, { width: `${Math.min(100, Math.max(value > 0 ? 2 : 0, value))}%`, backgroundColor: color }]} /></View>
      <Text style={styles.barPct}>{pct(value)}</Text>
    </View>
  );
}

/** Every chance in the egg game, so players can see exactly what they can get. */
export function OddsSheet({ day, rarity, onClose }: { day: string; rarity?: Rarity; onClose: () => void }) {
  const [source, setSource] = useState<Source>('walk');
  const [eggRarity, setEggRarity] = useState<Rarity>(rarity ?? 'common');
  const table = source === 'walk' ? WALK_ODDS : oddsFor(source);
  const featured = featuredFor(day);
  const { state } = useGame();
  const perks = Pk.activePerkPieces(state).filter((id) => Pk.PERKS[id].perk !== 'bonus');
  const inside = speciesOdds(eggRarity, featured).sort((a, b) => b.chance - a.chance || a.species.name.localeCompare(b.species.name));
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={styles.title}>Odds</Text>
        <ScrollView style={{ maxHeight: 560 }} contentContainerStyle={{ gap: space.md, paddingBottom: 4 }}>
          {perks.length ? (
            <View style={styles.perkCard}>
              <Text style={styles.cardTitle}>Garden perks on</Text>
              {perks.map((id) => <Text key={id} style={styles.perkLine}>{COSMETIC_BY_ID[id]?.name}: {Pk.PERKS[id].name}, {Pk.PERKS[id].text}</Text>)}
              <Text style={styles.note}>Only while it stands in your garden. The numbers below are the base odds.</Text>
            </View>
          ) : null}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Egg rarity</Text>
            <View style={styles.chips}>
              {(['walk', 'bronze', 'silver', 'gold', 'rainbow'] as Source[]).map((k) => (
                <Pressable key={k} onPress={() => setSource(k)} style={[styles.chip, source === k && styles.chipOn]} accessibilityRole="button" accessibilityState={{ selected: source === k }}>
                  <Text style={[styles.chipText, source === k && styles.chipTextOn]}>{SOURCE_LABEL[k]}</Text>
                </Pressable>
              ))}
            </View>
            {source !== 'walk' && CHESTS[source].eggChance < 100 ? <Text style={styles.note}>{CHESTS[source].eggChance}% of these chests hold an egg.</Text> : null}
            {RARITIES.filter((r) => table[r] > 0).map((r) => <Bar key={r} label={RARITY_INFO[r].label} value={table[r]} color={RARITY_INFO[r].color} />)}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Inside any egg</Text>
            {BASIC_SKINS.map((k) => <Bar key={k} label={SKIN_INFO[k].label} value={SKIN_INFO[k].chance * 100} color={SKIN_INFO[k].color} />)}
            <Bar label="Shiny" value={SHINY_CHANCE * 100} color="#E0A100" />
            <Text style={[styles.cardTitle, { fontSize: 13, marginTop: 4 }]}>Rare skins</Text>
            <View style={styles.grid}>
              {RARE_SKINS.map((k) => (
                <View key={k} style={styles.gridCell}>
                  <SkinLabel skin={k} />
                  <Text style={styles.gridPct}>{pct(SKIN_INFO[k].chance * 100)}</Text>
                </View>
              ))}
            </View>
            <Text style={styles.note}>Harvest only comes from the Harvest Festival. Nursery eggs have {BRED_SKIN_BOOST}x these skin chances.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>Sprites in each egg</Text>
            <View style={styles.chips}>
              {RARITIES.map((r) => (
                <Pressable key={r} onPress={() => setEggRarity(r)} style={[styles.chip, eggRarity === r && { backgroundColor: RARITY_INFO[r].color, borderColor: RARITY_INFO[r].color }]} accessibilityRole="button" accessibilityState={{ selected: eggRarity === r }}>
                  <Text style={[styles.chipText, eggRarity === r && styles.chipTextOn]}>{RARITY_INFO[r].label}</Text>
                </Pressable>
              ))}
            </View>
            {inside.map((o) => (
              <View key={o.species.id} style={styles.spRow}>
                <Text style={[styles.spName, o.featured && { color: '#C26A00' }]}>{state.dex[o.species.id] ? o.species.name : '???'}{o.featured ? `  ·  Featured ${FEATURED_BOOST}x` : ''}</Text>
                <Text style={styles.barPct}>{pct(o.chance * 100)}</Text>
              </View>
            ))}
          </View>
          <Text style={styles.note}>These are the exact odds. Nursery eggs already know which sprite is inside.</Text>
        </ScrollView>
        <Button primary label="Got it" onPress={onClose} />
      </View>
    </View>
  );
}

/** This week's three featured sprites, shown on the Eggs tab. */
export function FeaturedCard({ day, onOdds }: { day: string; onOdds: () => void }) {
  const ids = featuredFor(day);
  const left = featuredDaysLeft(day);
  const { state } = useGame();
  return (
    <View style={styles.featured}>
      <View style={styles.featHead}>
        <Text style={styles.featLabel}>FEATURED THIS WEEK · {left === 1 ? 'LAST DAY' : `${left} DAYS LEFT`}</Text>
        <Pressable onPress={onOdds} hitSlop={8} accessibilityRole="button"><Text style={styles.oddsLink}>Odds</Text></Pressable>
      </View>
      <View style={styles.featRow}>
        {ids.map((id) => {
          const sp = SPECIES_BY_ID[id];
          // Ones you haven't found yet stay a mystery: just a shape and "???".
          const known = !!state.dex[id];
          return (
            <View key={id} style={styles.featCell}>
              <PetSprite species={sp} stage="adult" size={58} rays={false} noShadow silhouette={!known} />
              <Text style={styles.featName} numberOfLines={1}>{known ? sp.name : '???'}</Text>
              <Text style={[styles.featRarity, { color: RARITY_INFO[sp.rarity].color }]}>{RARITY_INFO[sp.rarity].label.toUpperCase()}</Text>
              <View style={styles.boost}><Text style={styles.boostText}>{FEATURED_BOOST}x chance</Text></View>
            </View>
          );
        })}
      </View>
      <Text style={styles.featSub}>These three are {FEATURED_BOOST} times as likely to hatch from eggs of their rarity. New picks every Monday.</Text>
    </View>
  );
}

/** In Hatch all, each sprite's extras (skin, shiny, size) still land one by one, just quicker: 0.3s apart. */
function HaulBeats({ pet }: { pet: OwnedPet }) {
  const extras = extrasOf(pet);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (n >= extras.length) return;
    const t = setTimeout(() => {
      setN((x) => x + 1);
      buzz('medium', extras[n] === 'skin' ? 'special' : extras[n] === 'shiny' ? 'chime' : 'pop');
    }, 300);
    return () => clearTimeout(t);
  }, [n, extras]);
  if (!extras.length) return null;
  const size = sizeOf(pet);
  return (
    <View style={{ alignItems: 'center', gap: 2, marginTop: 2 }}>
      {extras.slice(0, n).map((e) => (
        <PopIn key={e}>
          {e === 'skin' && pet.skin ? <SkinLabel skin={pet.skin} /> : e === 'shiny' ? <Text style={[styles.haulTag, { color: '#C9952B' }]}>SHINY</Text> : <Text style={[styles.haulTag, { color: SIZE_INFO[size].color }]}>{size} · {SIZE_INFO[size].label}</Text>}
        </PopIn>
      ))}
    </View>
  );
}

export interface HatchedItem { pet: OwnedPet; isNew: boolean; rarity: Rarity; eggId: string }

/** After Hatch all: each egg pops open one after another (tap to skip), then a summary. */
export function HatchAllSheet({ items, onClose }: { items: HatchedItem[]; onClose: () => void }) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (shown >= items.length) return;
    const t = setTimeout(() => {
      setShown((n) => n + 1);
      const it = items[shown];
      buzz(it.isNew || it.pet.skin || it.pet.shiny || it.rarity === 'epic' || it.rarity === 'legendary' ? 'success' : 'light', 'hatch');
    }, shown === 0 ? 450 : 600 + 300 * extrasOf(items[shown - 1].pet).length);
    return () => clearTimeout(t);
  }, [shown, items]);
  const done = shown >= items.length;
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => setShown(items.length)} accessibilityLabel="Show all" />
      <View style={styles.sheet} pointerEvents="box-none">
        <Text style={styles.kicker}>HATCHED {items.length} EGGS</Text>
        <Text style={styles.title}>{done ? 'Nice haul!' : 'Hatching...'}</Text>
        <ScrollView style={{ maxHeight: 520 }}>
          <Pressable onPress={() => setShown(items.length)} style={styles.haul} accessibilityLabel="Show all">
            {items.map((it, i) => {
              const sp = SPECIES_BY_ID[it.pet.speciesId];
              const big = it.isNew || it.rarity !== 'common' && it.rarity !== 'uncommon';
              const tag = [RARITY_INFO[it.rarity].label.toUpperCase(), it.isNew ? 'NEW' : null].filter(Boolean).join(' · ');
              return (
                <View key={it.pet.id} style={[styles.haulCell, big && i < shown && { borderColor: RARITY_INFO[it.rarity].color, backgroundColor: RARITY_INFO[it.rarity].soft }]}>
                  {i < shown ? (
                    <PopIn>
                      <View style={{ alignItems: 'center' }}>
                        <PetSprite species={sp} stage="baby" size={84} shiny={it.pet.shiny} skin={it.pet.skin} rays={false} noShadow />
                        <Text style={styles.haulName} numberOfLines={1}>{it.pet.nickname}</Text>
                        <Text style={[styles.haulTag, { color: RARITY_INFO[it.rarity].color }]}>{tag}</Text>
                        <HaulBeats pet={it.pet} />
                      </View>
                    </PopIn>
                  ) : (
                    <View style={{ height: 122, justifyContent: 'center' }}><EggSprite id={it.eggId} rarity={it.rarity} size={58} cracked /></View>
                  )}
                </View>
              );
            })}
          </Pressable>
        </ScrollView>
        {done ? <Button primary label="Done" onPress={onClose} /> : <Button label="Skip" onPress={() => setShown(items.length)} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(20,30,28,0.55)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: { backgroundColor: '#F4F7F5', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.lg, paddingBottom: 34, gap: space.md, width: '100%', maxWidth: 560, maxHeight: '92%' },
  title: { fontSize: 24, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  kicker: { fontSize: 12, fontWeight: '800', color: colors.muted, letterSpacing: 1, textAlign: 'center', marginBottom: -10 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, gap: 7 },
  cardTitle: { fontSize: 16, fontWeight: '900', color: colors.ink },
  note: { fontSize: 12, fontWeight: '700', color: colors.muted },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 2 },
  chip: { borderWidth: 2, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, backgroundColor: '#FFFFFF' },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontSize: 12, fontWeight: '800', color: colors.ink },
  chipTextOn: { color: '#FFFFFF' },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  barLabel: { width: 84, fontSize: 13, fontWeight: '800' },
  barTrack: { flex: 1, height: 10, borderRadius: 5, backgroundColor: '#EEF1F0', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  barPct: { width: 48, textAlign: 'right', fontSize: 13, fontWeight: '800', color: colors.ink },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 14, rowGap: 4 },
  gridCell: { width: '46%', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  gridPct: { fontSize: 12, fontWeight: '800', color: colors.ink },
  spRow: { flexDirection: 'row', justifyContent: 'space-between', borderTopWidth: 1, borderTopColor: '#F0F2F1', paddingTop: 4 },
  spName: { fontSize: 13, fontWeight: '700', color: colors.ink, flex: 1 },
  oddsLink: { fontSize: 13, fontWeight: '800', color: '#2E7FD0' },
  perkCard: { backgroundColor: '#FFF6D6', borderRadius: 18, borderWidth: 2, borderColor: '#E3A800', padding: 14, gap: 5 },
  perkLine: { fontSize: 12.5, fontWeight: '800', color: '#8A5A00' },
  featured: { backgroundColor: '#FFF6E2', borderRadius: 20, borderWidth: 2, borderColor: '#F5D9A0', padding: 14, gap: 8 },
  featHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  featLabel: { fontSize: 12, fontWeight: '800', color: '#9A5B12', letterSpacing: 0.5 },
  featRow: { flexDirection: 'row', gap: 8 },
  featCell: { flex: 1, alignItems: 'center', backgroundColor: '#FFFFFF', borderRadius: 16, paddingVertical: 8, gap: 1 },
  featName: { fontSize: 13, fontWeight: '800', color: colors.ink },
  featRarity: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
  boost: { backgroundColor: '#FFC93C', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, marginTop: 3 },
  boostText: { fontSize: 11, fontWeight: '900', color: '#6B3E00' },
  featSub: { fontSize: 12, fontWeight: '700', color: '#8A5A1E' },
  haul: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' },
  haulCell: { width: '46%', minHeight: 140, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF', borderRadius: 18, borderWidth: 2, borderColor: colors.line, padding: 8 },
  haulName: { fontSize: 15, fontWeight: '900', color: colors.ink },
  haulTag: { fontSize: 11, fontWeight: '800', letterSpacing: 0.4 },
});
