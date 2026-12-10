import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { SIZE_INFO, sizeOf, type SpriteSize } from '../game/size';

/** A small size tag (XS, L, XL...). Medium sprites show nothing unless `always` is set. */
export function SizeBadge({ pet, size, always, long, big }: { pet?: { id?: string; size?: unknown }; size?: SpriteSize; always?: boolean; long?: boolean; big?: boolean }) {
  const z = size ?? sizeOf(pet ?? {});
  if (z === 'M' && !always) return null;
  const info = SIZE_INFO[z];
  return (
    <View style={[styles.badge, big && styles.big, { backgroundColor: info.color }]} accessibilityLabel={`Size: ${info.label}`}>
      <Text style={[styles.text, big && { fontSize: 15 }]}>{long ? `${z} · ${info.label}` : z}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, alignSelf: 'flex-start' },
  big: { paddingHorizontal: 12, paddingVertical: 5 },
  text: { color: '#fff', fontWeight: '700', fontSize: 11 },
});
