import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import { buzz } from './fx';
import { SPECIES_BY_ID } from '../game/species';
import * as St from '../game/stats';
import * as Pw from '../game/powerups';
import type { OwnedPet } from '../game/types';
import CrystalIcon from './CrystalIcon';
import MergeScreen from './MergeScreen';

/**
 * Raise a pet's grade, like Pokémon GO's Power Up: two clear buttons that say what they cost
 * and what you get. Crystals raise the lowest stat; Merge opens a step-by-step screen.
 */
export default function PowerUps({ pet }: { pet: OwnedPet }) {
  const { state, apply } = useGame();
  const overlay = useOverlay();
  const [note, setNote] = useState<string | null>(null);
  const crystals = Pw.crystalsOf(state);
  const ivs = St.ivsOf(pet);
  const maxed = St.STATS.every((k) => ivs[k] >= St.IV_MAX);
  const grade = St.gradeOf(pet);
  const name = SPECIES_BY_ID[pet.speciesId]?.name ?? 'sprite';
  const dupes = Pw.sparesFor(state, pet);
  const k = Pw.crystalStat(pet);
  const crystalAfter = k ? St.gradeOf({ ivs: { ...ivs, [k]: ivs[k] + 1 } }) : grade;
  const bestMerge = dupes.filter((d) => !Pw.isProtected(d)).reduce((best, d) => Math.max(best, St.gradeOf({ ivs: Pw.combinePreview(pet, d).after })), grade);

  const openMerge = () => {
    buzz('light');
    overlay.setTop(<MergeScreen speciesId={pet.speciesId} mainId={pet.id} onClose={() => overlay.setTop(null)} />);
  };

  return (
    <View style={styles.wrap}>
      {maxed ? <Text style={styles.maxed}>Every stat is maxed. This is as good as it gets!</Text> : null}
      {!maxed ? (
        <Pressable
          disabled={crystals < 1}
          onPress={() => {
            buzz('success', 'levelup');
            apply((s) => Pw.spendCrystalLowest(s, pet.id));
            setNote(`${k ? St.STAT_INFO[k].label : 'A stat'} went up! Grade ${grade}% → ${crystalAfter}%.`);
          }}
          style={({ pressed }) => [styles.btn, styles.crystalBtn, crystals < 1 && styles.off, pressed && { opacity: 0.85 }]}
          accessibilityRole="button"
          accessibilityLabel={crystals < 1 ? 'Power up with Crystals. You have none yet' : `Power up with Crystals. Spend 1 crystal, grade ${grade} to ${crystalAfter} percent. You have ${crystals}`}
        >
          <View style={{ flex: 1 }}>
            <Text style={[styles.btnTitle, { color: '#FFFFFF' }]}>Power up with Crystals</Text>
            <Text style={[styles.btnSub, { color: '#FFFFFF' }]}>
              {crystals < 1 ? 'Get crystals from Silver and Gold chests and the shop' : `Spend 1 crystal: grade ${grade}% → ${crystalAfter}%`}
            </Text>
          </View>
          <View style={[styles.badge, { backgroundColor: 'rgba(255,255,255,0.22)' }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
              <CrystalIcon size={16} />
              <Text style={[styles.badgeNum, { color: '#FFFFFF' }]}>{crystals}</Text>
            </View>
            <Text style={[styles.badgeLbl, { color: '#FFFFFF' }]}>YOU HAVE</Text>
          </View>
        </Pressable>
      ) : null}
      <Pressable
        onPress={openMerge}
        style={({ pressed }) => [styles.btn, styles.mergeBtn, pressed && { opacity: 0.85 }]}
        accessibilityRole="button"
        accessibilityLabel={dupes.length ? `Merge with a duplicate. You have ${dupes.length}` : `Merge with a duplicate. You don't have another ${name} yet`}
      >
        <View style={{ flex: 1 }}>
          <Text style={styles.btnTitle}>Merge with a duplicate</Text>
          <Text style={styles.btnSub}>
            {dupes.length === 0
              ? `Hatch another ${name} to merge it into this one`
              : maxed || bestMerge <= grade
                ? `Merge another ${name} into this one`
                : `Merge another ${name} into this one: grade ${grade}% → ${bestMerge}%`}
          </Text>
          {dupes.length ? <Text style={styles.btnFine}>The duplicate goes away</Text> : null}
        </View>
        <View style={[styles.badge, { backgroundColor: '#FFFFFF' }]}>
          <Text style={styles.badgeNum}>{dupes.length}</Text>
          <Text style={styles.badgeLbl}>{dupes.length === 1 ? 'DUPLICATE' : 'DUPLICATES'}</Text>
        </View>
      </Pressable>
      {Pw.isSpecial(pet) ? (
        <Pressable
          onPress={() => {
            buzz('light');
            apply((s) => Pw.setMergeOk(s, pet.id, !pet.mergeOk));
          }}
          style={styles.lockRow}
          accessibilityRole="switch"
          accessibilityState={{ checked: !pet.mergeOk }}
          accessibilityLabel={`Protected from merging: ${pet.mergeOk ? 'off' : 'on'}`}
        >
          <View style={{ flex: 1 }}>
            <Text style={styles.lockTitle}>{pet.mergeOk ? 'Not protected' : 'Protected from merging'}</Text>
            <Text style={styles.lockSub}>
              {pet.mergeOk ? `${pet.nickname} can be merged away into another ${name}.` : `${pet.nickname} has a ${pet.skin ? 'skin' : 'shine'}, so it can't be merged away by accident.`}
            </Text>
          </View>
          <Text style={styles.lockBtn}>{pet.mergeOk ? 'Protect' : 'Unlock'}</Text>
        </Pressable>
      ) : null}
      {note ? <Text style={styles.note}>{note}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10, marginTop: 12 },
  btn: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, paddingVertical: 12, paddingHorizontal: 14 },
  crystalBtn: { backgroundColor: '#7C5CE0' },
  mergeBtn: { backgroundColor: '#F3EFFF' },
  off: { opacity: 0.55 },
  btnTitle: { fontSize: 16, fontWeight: '900', color: '#4B3A9A' },
  btnSub: { fontSize: 12, fontWeight: '700', color: '#4B3A9A', opacity: 0.9, marginTop: 1 },
  btnFine: { fontSize: 11, fontWeight: '700', color: '#4B3A9A', opacity: 0.7, marginTop: 2 },
  badge: { borderRadius: 12, paddingHorizontal: 9, paddingVertical: 5, alignItems: 'center', minWidth: 62 },
  badgeNum: { fontSize: 16, fontWeight: '900', color: '#4B3A9A' },
  badgeLbl: { fontSize: 8, fontWeight: '900', color: '#4B3A9A', opacity: 0.85, letterSpacing: 0.5 },
  lockRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFF7E0', borderRadius: 14, padding: 12 },
  lockTitle: { fontSize: 14, fontWeight: '900', color: '#7A5A00' },
  lockSub: { fontSize: 12, fontWeight: '700', color: '#7A5A00', opacity: 0.9 },
  lockBtn: { fontSize: 14, fontWeight: '900', color: '#7C5CE0' },
  maxed: { fontSize: 13, fontWeight: '800', color: '#1E9E5A', textAlign: 'center' },
  note: { fontSize: 13, fontWeight: '800', color: '#1E9E5A', textAlign: 'center' },
});
