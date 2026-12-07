import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { colors } from '../theme';

/** The Eggs / Chests switch at the top of the Eggs tab (chests mostly give eggs, so they live together). */
export default function EggsChestsSwitch({ on, chests, readyEggs, onPick }: { on: 'eggs' | 'chests'; chests: number; readyEggs: number; onPick: (t: 'eggs' | 'chests') => void }) {
  const items = [
    { id: 'eggs' as const, label: readyEggs ? `Eggs · ${readyEggs} ready` : 'Eggs' },
    { id: 'chests' as const, label: chests ? `Chests · ${chests}` : 'Chests' },
  ];
  return (
    <View style={styles.wrap} accessibilityRole="tablist">
      {items.map((it) => (
        <Pressable key={it.id} onPress={() => onPick(it.id)} style={[styles.seg, on === it.id && styles.on]} accessibilityRole="tab" accessibilityState={{ selected: on === it.id }}>
          <Text style={[styles.text, on === it.id && { color: colors.ink }]} numberOfLines={1}>{it.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', gap: 2, backgroundColor: '#E2ECE7', borderRadius: 16, padding: 4, marginBottom: 12 },
  seg: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 40, borderRadius: 12 },
  on: { backgroundColor: '#FFFFFF' },
  text: { fontWeight: '800', fontSize: 14, color: colors.muted },
});
