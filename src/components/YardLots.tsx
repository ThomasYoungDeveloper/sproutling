import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { Text } from './ScaledText';
import { Button } from './ui';
import { buzz } from './fx';
import { colors, font, space } from '../theme';
import { DECOR_ART } from './decorArt';
import { DecorView } from './DecorMotion';
import { DecorArt } from './Cosmetics';
import { COSMETIC_BY_ID } from '../game/cosmetics';
import * as Y from '../game/yard';
import type { GameState } from '../game/types';

/** Where each lot sits in the home scene, as fractions of the width; top and height in points. */
const BACK = { top: 220, h: 50, w: 0.25 };
const FRONT = { top: 290, h: 66, w: 0.27 };
export function lotBox(i: number, width: number) {
  const back = i < 3;
  const g = back ? BACK : FRONT;
  const xs = back ? [0.03, 0.375, 0.72] : [0.02, 0.71];
  const x = xs[back ? i : i - 3] * width;
  return { x, y: g.top, w: g.w * width, h: g.h, skew: back ? 8 : 11 };
}

/**
 * Every decoration is drawn to one shared scale, so a gnome stays smaller than a torii gate.
 * A few get a nudge, and nothing is wider than its lot or taller than about two lots.
 */
const UNIT = 0.82 / 97; // points per drawing unit, per point of lot width
const DECOR_NUDGE: Record<string, number> = { luckycat: 1.35, gnome: 1.2, daruma: 1.15, mailbox: 1.1, bonsai: 1.1 };

/** The decorations standing on the yard's lots (drawn behind the stations and the pet). */
export function YardDecor({ lots, width }: { lots: (string | null)[]; width: number }) {
  if (!width) return null;
  return (
    <>
      {lots.map((id, i) => {
        if (!id || !DECOR_ART[id]) return null;
        const b = lotBox(i, width);
        const d = DECOR_ART[id];
        const w = Math.min(d.vb[2] * UNIT * b.w * (DECOR_NUDGE[id] ?? 1), b.w * 1.02, (b.h * 2.2) / d.aspect);
        const h = w * d.aspect;
        const bottom = b.y + b.h * 0.86;
        return (
          <View key={`${i}-${id}`} pointerEvents="none" style={{ position: 'absolute', left: b.x + (b.w - w) / 2, top: bottom - h, width: w, height: h, zIndex: i < 3 ? 2 : 3 }}>
            <DecorView id={id} width={w} />
          </View>
        );
      })}
    </>
  );
}

/** Decorate mode: the five lots outlined, tap one to choose what goes there. */
export function LotOutlines({ lots, width, onLot }: { lots: (string | null)[]; width: number; onLot: (i: number) => void }) {
  if (!width) return null;
  return (
    <>
      {lots.map((id, i) => {
        const b = lotBox(i, width);
        const pts = `${b.skew},2 ${b.w - b.skew},2 ${b.w - 2},${b.h - 2} 2,${b.h - 2}`;
        return (
          <Pressable key={i} onPress={() => { buzz('light'); onLot(i); }} style={{ position: 'absolute', left: b.x, top: b.y, width: b.w, height: b.h, zIndex: 21 }} accessibilityRole="button" accessibilityLabel={`${Y.LOT_NAMES[i]} lot: ${id ? COSMETIC_BY_ID[id]?.name : 'empty'}. Change`}>
            <Svg width={b.w} height={b.h}>
              <Polygon points={pts} fill={id ? 'rgba(255,216,77,0.18)' : 'rgba(255,255,255,0.3)'} stroke={id ? '#FFC83D' : '#FFFFFF'} strokeWidth={2.5} strokeDasharray={id ? undefined : '7 6'} strokeLinejoin="round" />
              {id ? null : (
                <>
                  <Circle cx={b.w / 2} cy={b.h / 2} r={13} fill="#FFFFFF" />
                  <Path d={`M${b.w / 2 - 6} ${b.h / 2} h12 M${b.w / 2} ${b.h / 2 - 6} v12`} stroke={colors.mint} strokeWidth={3} strokeLinecap="round" />
                </>
              )}
            </Svg>
          </Pressable>
        );
      })}
    </>
  );
}

/** Pick what goes on one lot. */
export function LotSheet({ state, lot, onPick, onClose, onShop }: { state: GameState; lot: number; onPick: (id: string | null) => void; onClose: () => void; onShop?: () => void }) {
  const lots = Y.lotsOf(state);
  const here = lots[lot];
  const owned = Y.ownedDecor(state);
  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <Text style={font.title}>{Y.LOT_NAMES[lot]} lot</Text>
        <Text style={font.small}>Tap a decoration to place it here. Each one fits exactly one lot.</Text>
        <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={styles.grid}>
          {owned.map((c) => {
            const on = here === c.id;
            const elsewhere = !on && lots.includes(c.id) ? lots.indexOf(c.id) : -1;
            return (
              <Pressable key={c.id} onPress={() => { buzz('success'); onPick(c.id); }} style={[styles.tile, on && styles.tileOn]} accessibilityRole="button" accessibilityLabel={`${c.name}${elsewhere >= 0 ? `, now on the ${Y.LOT_NAMES[elsewhere].toLowerCase()} lot` : ''}`}>
                <View style={styles.art}><DecorArt id={c.id} size={58} /></View>
                <Text style={styles.name} numberOfLines={1}>{c.name}</Text>
                {elsewhere >= 0 ? <Text style={styles.where} numberOfLines={1}>On {Y.LOT_NAMES[elsewhere].toLowerCase()}</Text> : null}
              </Pressable>
            );
          })}
        </ScrollView>
        {owned.length < 3 ? <Text style={font.small}>Find more decorations in the General Store and in chests.</Text> : null}
        <View style={styles.row}>
          {here ? <Button label="Empty lot" onPress={() => { buzz('light'); onPick(null); }} /> : <Button label="Back" onPress={onClose} />}
          {onShop ? <Button primary label="Shop decor" onPress={onShop} style={{ flex: 1 }} /> : null}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.6)', justifyContent: 'flex-end', zIndex: 80 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: space.lg, paddingBottom: space.xl, gap: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { width: '31%', alignItems: 'center', gap: 2, padding: 6, borderRadius: 16, borderWidth: 2, borderColor: colors.line, backgroundColor: '#FAFCFB' },
  tileOn: { borderColor: colors.mint, backgroundColor: colors.mintSoft },
  art: { height: 66, alignItems: 'center', justifyContent: 'flex-end' },
  name: { fontWeight: '700', fontSize: 12, color: colors.ink },
  where: { fontSize: 11, fontWeight: '600', color: colors.muted },
  row: { flexDirection: 'row', gap: space.sm, marginTop: space.xs },
});
