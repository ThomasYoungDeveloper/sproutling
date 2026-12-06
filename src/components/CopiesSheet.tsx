import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import PetSprite from './PetSprite';
import SkinLabel from './SkinLabel';
import PetSheet from './PetSheet';
import MergeScreen from './MergeScreen';
import { buzz } from './fx';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { gradeOf } from '../game/stats';

/** Every copy of one sprite, from a stacked card on the Pets tab: open any of them, or start a merge. */
export default function CopiesSheet({ speciesId, onClose }: { speciesId: string; onClose: () => void }) {
  const { state } = useGame();
  const overlay = useOverlay();
  const sp = SPECIES_BY_ID[speciesId];
  const copies = state.pets.filter((p) => p.speciesId === speciesId);
  if (!sp) return null;
  return (
    <View style={styles.backdrop}>
      <View style={styles.sheet}>
        <View style={styles.top}>
          <Text style={font.title} numberOfLines={1}>{sp.name} · {copies.length} {copies.length === 1 ? 'copy' : 'copies'}</Text>
          <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        {copies.length > 1 ? (
          <Pressable
            onPress={() => {
              buzz('light');
              overlay.setTop(<MergeScreen speciesId={speciesId} mainId={null} onClose={() => overlay.setTop(null)} />);
            }}
            style={({ pressed }) => [styles.merge, pressed && { opacity: 0.85 }]}
            accessibilityRole="button"
            accessibilityLabel="Merge copies. You choose which one stays"
          >
            <Text style={styles.mergeTitle}>Merge copies</Text>
            <Text style={styles.mergeSub}>Raise one copy&apos;s grade with another. You choose which one stays.</Text>
          </Pressable>
        ) : null}
        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 6 }}>
          {copies.map((p) => (
            <Pressable
              key={p.id}
              onPress={() => overlay.open(<PetSheet petId={p.id} onClose={overlay.close} />)}
              style={({ pressed }) => [styles.row, pressed && { opacity: 0.8 }]}
              accessibilityRole="button"
              accessibilityLabel={`Open ${p.nickname}, grade ${gradeOf(p)} percent`}
            >
              <View style={styles.art}>
                <PetSprite species={sp} stage={stageFor(p.xp)} size={52} skin={p.skin} shiny={p.shiny} noShadow rays={false} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <Text style={styles.name} numberOfLines={1}>{p.nickname}</Text>
                  {p.skin ? <SkinLabel skin={p.skin} /> : null}
                  {p.shiny ? <Text style={styles.shiny}>SHINY</Text> : null}
                </View>
                <Text style={styles.sub}>Grade {gradeOf(p)}% · Lv {levelFor(p.xp)}{p.id === state.activePetId ? ' · Active' : ''}</Text>
              </View>
              <Text style={styles.go}>Open ›</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.6)', justifyContent: 'center', alignItems: 'center', padding: space.md },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: space.lg, width: '100%', maxWidth: 460, maxHeight: '90%', gap: space.sm },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  close: { fontSize: 15, fontWeight: '800', color: colors.mintDark },
  merge: { backgroundColor: '#7C5CE0', borderRadius: 16, padding: 12 },
  mergeTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '900' },
  mergeSub: { color: '#FFFFFF', fontSize: 12, fontWeight: '700', opacity: 0.9 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#F4F8F6', borderRadius: 16, padding: 10 },
  art: { width: 58, height: 58, borderRadius: 14, backgroundColor: '#E6F2FF', alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 16, fontWeight: '900', color: colors.ink, flexShrink: 1 },
  sub: { fontSize: 12, fontWeight: '700', color: colors.muted },
  shiny: { fontSize: 10, fontWeight: '900', color: '#9A6F00', backgroundColor: '#FFF1C2', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  go: { fontSize: 14, fontWeight: '800', color: colors.mintDark },
});
