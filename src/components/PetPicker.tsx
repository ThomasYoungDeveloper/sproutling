import React, { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { Button, RarityBadge } from './ui';
import { buzz } from './fx';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { gradeOf, statsFor } from '../game/stats';
import { ELEMENT_COLOR, ELEMENT_LABEL } from '../game/battle';
import { RARITIES } from '../game/rarity';
import type { Element , OwnedPet } from '../game/types';
import { SizeBadge } from './SizeBadge';
import { HpBar, HP_COLOR, HP_LABEL } from './HpCard';
import { hpState, hpPct } from '../game/hp';

type SortKey = 'strong' | 'level' | 'rarity' | 'newest' | 'oldest' | 'name' | 'hp';
const SORTS: { key: SortKey; label: string; hint?: string }[] = [
  { key: 'strong', label: 'Strongest', hint: 'Best overall stats first' },
  { key: 'level', label: 'Highest level' },
  { key: 'rarity', label: 'Rarity', hint: 'Legendary first' },
  { key: 'newest', label: 'Newest', hint: 'Most recently hatched' },
  { key: 'oldest', label: 'Oldest', hint: 'Your first sprites first' },
  { key: 'name', label: 'Name A to Z' },
  { key: 'hp', label: 'Most HP', hint: 'Healthiest first' },
];
const SORT_KEY = 'sproutling/pickerSort';
const strength = (p: OwnedPet) => {
  const s = statsFor(p);
  return s.hp / 4 + s.atk + s.def + s.spd;
};

export interface PickerPet {
  pet: OwnedPet;
  /** Why this pet can't be picked, if it can't. */
  disabled?: string;
  /** Show this pet's HP bar (trips and wild fights). */
  showHp?: boolean;
}

/** A sheet for choosing one or more of your pets (for a trade or a battle team). */
export default function PetPicker({
  title,
  subtitle,
  pets,
  max = 1,
  initial = [],
  confirmLabel,
  onConfirm,
  onClose,
  busy,
  message,
  header,
}: {
  title: string;
  subtitle?: string;
  pets: PickerPet[];
  max?: number;
  initial?: string[];
  confirmLabel: (n: number) => string;
  onConfirm: (ids: string[]) => void;
  onClose: () => void;
  busy?: boolean;
  message?: { ok: boolean; text: string } | null;
  /** Shown above the grid, given the pets picked so far (e.g. a 'You get / You give' summary). */
  header?: (picked: string[]) => React.ReactNode;
}) {
  const [picked, setPicked] = useState<string[]>(initial);
  const [why, setWhy] = useState<string | null>(null);
  const [type, setType] = useState<Element | null>(null);
  const [sort, setSort] = useState<SortKey>('strong');
  const [sortOpen, setSortOpen] = useState(false);
  const hasHp = pets.some((p) => p.showHp);
  useEffect(() => {
    AsyncStorage.getItem(SORT_KEY)
      .then((v) => {
        if (v && SORTS.some((o) => o.key === v)) setSort(v as SortKey);
      })
      .catch(() => {});
  }, []);
  const chooseSort = (k: SortKey) => {
    setSort(k);
    setSortOpen(false);
    buzz('light');
    AsyncStorage.setItem(SORT_KEY, k).catch(() => {});
  };
  const sortOptions = SORTS.filter((o) => o.key !== 'hp' || hasHp);
  const activeSort = sort === 'hp' && !hasHp ? 'strong' : sort;
  /** Types you own, with how many, in a steady order. */
  const typeCounts = useMemo(() => {
    const m = new Map<Element, number>();
    for (const p of pets) {
      const el = SPECIES_BY_ID[p.pet.speciesId]?.element;
      if (el) m.set(el, (m.get(el) ?? 0) + 1);
    }
    return (Object.keys(ELEMENT_LABEL) as Element[]).filter((e) => m.has(e)).map((e) => ({ el: e, n: m.get(e)! }));
  }, [pets]);
  const shown = useMemo(() => {
    const idx = new Map(pets.map((p, i) => [p.pet.id, i]));
    const list = pets.filter((p) => !type || SPECIES_BY_ID[p.pet.speciesId]?.element === type);
    const rank = (p: PickerPet) => RARITIES.indexOf(SPECIES_BY_ID[p.pet.speciesId]?.rarity ?? 'common');
    const age = (p: PickerPet) => `${p.pet.hatchedOn ?? ''}|${String(idx.get(p.pet.id) ?? 0).padStart(6, '0')}`;
    const by: Record<SortKey, (a: PickerPet, b: PickerPet) => number> = {
      strong: (a, b) => strength(b.pet) - strength(a.pet),
      level: (a, b) => b.pet.xp - a.pet.xp,
      rarity: (a, b) => rank(b) - rank(a) || strength(b.pet) - strength(a.pet),
      newest: (a, b) => age(b).localeCompare(age(a)),
      oldest: (a, b) => age(a).localeCompare(age(b)),
      name: (a, b) => a.pet.nickname.localeCompare(b.pet.nickname),
      hp: (a, b) => hpPct(b.pet) - hpPct(a.pet) || strength(b.pet) - strength(a.pet),
    };
    // Pets that can't be picked go last whatever the sort.
    return [...list].sort((a, b) => Number(!!a.disabled) - Number(!!b.disabled) || by[activeSort](a, b));
  }, [pets, type, activeSort]);

  const toggle = (p: PickerPet) => {
    if (p.disabled) {
      setWhy(p.disabled);
      return;
    }
    setWhy(null);
    buzz('light');
    setPicked((list) => (list.includes(p.pet.id) ? list.filter((x) => x !== p.pet.id) : max === 1 ? [p.pet.id] : list.length >= max ? [...list.slice(1), p.pet.id] : [...list, p.pet.id]));
  };

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: space.sm }} showsVerticalScrollIndicator>
        <Text style={font.title}>{title}</Text>
        {subtitle ? <Text style={font.small}>{subtitle}</Text> : null}
        {header ? header(picked) : null}
        {pets.length > 3 ? (
          <View style={{ gap: space.xs }}>
            <View style={styles.sortRow}>
              <Pressable onPress={() => setSortOpen((v) => !v)} style={styles.sortBtn} accessibilityRole="button" accessibilityLabel={`Sort: ${SORTS.find((o) => o.key === activeSort)?.label}. Change`}>
                <Text style={styles.sortText}>Sort: {SORTS.find((o) => o.key === activeSort)?.label}</Text>
                <Text style={styles.sortCaret}>{sortOpen ? '▲' : '▼'}</Text>
              </Pressable>
              <View style={{ flex: 1 }} />
              <Text style={styles.count}>{shown.length} {shown.length === 1 ? 'pet' : 'pets'}</Text>
            </View>
            {sortOpen ? (
              <View style={styles.menu}>
                {sortOptions.map((o) => (
                  <Pressable key={o.key} onPress={() => chooseSort(o.key)} style={[styles.menuItem, o.key === activeSort && styles.menuOn]} accessibilityRole="button" accessibilityState={{ selected: o.key === activeSort }}>
                    <Text style={styles.menuLabel}>{o.label}</Text>
                    {o.hint ? <Text style={styles.menuHint}>{o.hint}</Text> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
            {typeCounts.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingRight: space.sm }}>
                <Pressable onPress={() => setType(null)} style={[styles.chip, !type && styles.chipAll]} accessibilityRole="button" accessibilityState={{ selected: !type }}>
                  <Text style={[styles.chipText, !type && { color: '#fff' }]}>All</Text>
                </Pressable>
                {typeCounts.map(({ el, n }) => {
                  const on = type === el;
                  return (
                    <Pressable key={el} onPress={() => { buzz('light'); setType(on ? null : el); }} style={[styles.chip, on && { backgroundColor: ELEMENT_COLOR[el], borderColor: ELEMENT_COLOR[el] }]} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${ELEMENT_LABEL[el]}, ${n}`}>
                      {on ? null : <View style={[styles.dot, { backgroundColor: ELEMENT_COLOR[el] }]} />}
                      <Text style={[styles.chipText, on && { color: '#fff' }]}>{ELEMENT_LABEL[el]}</Text>
                      <Text style={[styles.chipN, on && { color: '#fff' }]}>{n}</Text>
                    </Pressable>
                  );
                })}
              </ScrollView>
            ) : null}
          </View>
        ) : null}
        <View style={styles.grid}>
          {shown.map((p) => {
            const sp = SPECIES_BY_ID[p.pet.speciesId];
            const on = picked.includes(p.pet.id);
            const order = picked.indexOf(p.pet.id);
            return (
              <Pressable key={p.pet.id} onPress={() => toggle(p)} style={[styles.tile, on && styles.on, !!p.disabled && styles.off]} accessibilityRole="checkbox" accessibilityState={{ checked: on, disabled: !!p.disabled }} accessibilityLabel={`${p.pet.nickname}, level ${levelFor(p.pet.xp)}`}>
                <PetSprite species={sp} stage={stageFor(p.pet.xp)} size={70} shiny={p.pet.shiny} skin={p.pet.skin} hat={(p.pet as any).look?.hat ?? (p.pet as any).hat} aura={(p.pet as any).look?.aura ?? (p.pet as any).aura} />
                <View style={[styles.lv, on && { right: 30 }]} pointerEvents="none"><Text style={styles.lvText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>Lv {levelFor(p.pet.xp)} · {gradeOf(p.pet)}%</Text></View>
                {on && max > 1 ? <View style={styles.num}><Text style={styles.numText}>{order + 1}</Text></View> : null}
                {on && max === 1 ? <View style={styles.num}><Text style={styles.numText}>✓</Text></View> : null}
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, maxWidth: '100%' }}>
                  <Text style={styles.name} numberOfLines={1}>{p.pet.nickname}</Text>
                  <SizeBadge pet={p.pet} />
                </View>
                {p.showHp ? (
                  <View style={{ alignSelf: 'stretch', gap: 2 }}>
                    <HpBar pet={p.pet} height={6} />
                    <Text style={[styles.hpText, { color: HP_COLOR[hpState(p.pet)] }]}>{HP_LABEL[hpState(p.pet)]}</Text>
                  </View>
                ) : (
                  <RarityBadge rarity={sp.rarity} />
                )}
              </Pressable>
            );
          })}
        </View>
        </ScrollView>
        {why ? <Text style={styles.why}>{why}</Text> : null}
        {message ? <Text style={[styles.why, message.ok && { color: colors.mintDark }]}>{message.text}</Text> : null}
        <View style={styles.row}>
          <Button label="Back" onPress={onClose} />
          <Button primary label={busy ? 'One moment…' : confirmLabel(picked.length)} disabled={busy || picked.length === 0} onPress={() => onConfirm(picked)} style={{ flex: 1 }} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sortRow: { flexDirection: 'row', alignItems: 'center' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#F1F6F4', borderRadius: 12, paddingHorizontal: 12, minHeight: 36 },
  sortText: { fontWeight: '700', fontSize: 13, color: colors.ink },
  sortCaret: { fontSize: 9, color: colors.ink },
  count: { fontSize: 12, fontWeight: '600', color: colors.muted },
  menu: { borderWidth: 1, borderColor: colors.line, borderRadius: 14, padding: 4, backgroundColor: '#fff' },
  menuItem: { paddingVertical: 8, paddingHorizontal: 10, borderRadius: 10 },
  menuOn: { backgroundColor: colors.mintSoft },
  menuLabel: { fontWeight: '700', fontSize: 13, color: colors.ink },
  menuHint: { fontSize: 11, fontWeight: '600', color: colors.muted },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, borderWidth: 1.5, borderColor: colors.line, borderRadius: 999, paddingHorizontal: 11, minHeight: 34, backgroundColor: '#fff' },
  chipAll: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontWeight: '700', fontSize: 12, color: colors.ink },
  chipN: { fontWeight: '700', fontSize: 12, color: colors.muted },
  dot: { width: 9, height: 9, borderRadius: 5 },
  hpText: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.6)', justifyContent: 'center', alignItems: 'center', padding: space.lg, zIndex: 80 },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: space.lg, gap: space.sm, width: '100%', maxWidth: 440, maxHeight: '96%' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: '3.5%', rowGap: space.sm, paddingVertical: space.xs },
  tile: { width: '31%', alignItems: 'center', gap: 3, padding: space.xs, paddingTop: space.sm, borderRadius: 16, borderWidth: 2, borderColor: colors.line, backgroundColor: '#FAFCFB' },
  on: { borderColor: colors.mint, backgroundColor: colors.mintSoft },
  off: { opacity: 0.4 },
  lv: { position: 'absolute', top: 4, left: 4, right: 4, alignItems: 'flex-start' },
  lvText: { color: '#fff', fontWeight: '600', fontSize: 12, backgroundColor: colors.ink, borderRadius: 7, overflow: 'hidden', paddingHorizontal: 5, paddingVertical: 1 },
  num: { position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center' },
  numText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  name: { fontWeight: '600', fontSize: 12, color: colors.ink },
  why: { fontSize: 13, fontWeight: '600', color: '#C4562F' },
  row: { flexDirection: 'row', gap: space.sm, alignItems: 'center', marginTop: space.xs },
});
