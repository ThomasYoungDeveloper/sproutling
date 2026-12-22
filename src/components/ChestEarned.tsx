import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import ChestIcon from './ChestIcon';
import { Button } from './ui';
import { buzz } from './fx';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import { CHESTS } from '../game/loot';
import type { ChestKind } from '../game/types';

/** Chests that already get their own moment elsewhere (day complete, welcome tips, login, power hour). */
const HAS_MOMENT = [/^Finished all daily quests/, /^Welcome gift/, /login reward/, /^Power hour/, /^Guild /];
const RANK: Record<ChestKind, number> = { bronze: 0, silver: 1, gold: 2, rainbow: 3 };

/** "Chest earned!": pops when a new chest arrives, saying why you got it. */
export function ChestEarned({ ready, onOpen }: { ready: boolean; onOpen: () => void }) {
  const { state } = useGame();
  const overlay = useOverlay();
  const known = useRef<Set<string> | null>(null);
  const [queue, setQueue] = useState<{ kind: ChestKind; reason: string; more: number } | null>(null);
  useEffect(() => {
    const ids = state.chests.map((c) => c.id);
    if (!known.current) { known.current = new Set(ids); return; }
    const fresh = state.chests.filter((c) => !known.current!.has(c.id));
    ids.forEach((id) => known.current!.add(id));
    const show = fresh.filter((c) => !HAS_MOMENT.some((r) => r.test(c.reason)));
    if (!show.length) return;
    const best = show.reduce((a, b) => (RANK[b.kind] > RANK[a.kind] ? b : a));
    setQueue((q) => ({ kind: q && RANK[q.kind] > RANK[best.kind] ? q.kind : best.kind, reason: q && RANK[q.kind] > RANK[best.kind] ? q.reason : best.reason, more: (q ? q.more + 1 : 0) + show.length - 1 }));
  }, [state.chests]);

  const bob = useRef(new Animated.Value(0)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const visible = !!queue && ready && !overlay.busy;
  useEffect(() => {
    if (!visible) return;
    buzz('success', 'chest');
    const a = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 560, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 840, easing: Easing.bounce, useNativeDriver: true }),
    ]));
    const r = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 10000, easing: Easing.linear, useNativeDriver: true }));
    a.start(); r.start();
    return () => { a.stop(); r.stop(); };
  }, [visible]);
  if (!visible || !queue) return null;
  const close = () => setQueue(null);
  return (
    <View style={[StyleSheet.absoluteFill, styles.dim]}>
      <Animated.View pointerEvents="none" style={[styles.rays, { transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }]}>
        {Array.from({ length: 12 }, (_, i) => <View key={i} style={[styles.ray, { transform: [{ rotate: `${i * 30}deg` }] }]} />)}
      </Animated.View>
      <View style={{ alignItems: 'center', paddingHorizontal: 32, alignSelf: 'stretch' }}>
        <Text style={styles.kicker}>CHEST EARNED</Text>
        <Animated.View style={{ marginTop: 18, transform: [{ translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -14] }) }] }}>
          <ChestIcon kind={queue.kind} size={170} />
        </Animated.View>
        <Text style={styles.big}>{CHESTS[queue.kind].label.replace(/chest/i, 'Chest')}</Text>
        <Text style={styles.small} numberOfLines={2}>{queue.reason}</Text>
        {queue.more > 0 ? <Text style={styles.more}>+{queue.more} more waiting</Text> : null}
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 26 }}>
          <Button primary label="Open it" onPress={() => { close(); onOpen(); }} />
          <Button label="Save for later" onPress={close} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(20,30,40,0.78)', alignItems: 'center', justifyContent: 'center', zIndex: 310 },
  rays: { position: 'absolute', width: 700, height: 700, alignItems: 'center', justifyContent: 'center' },
  ray: { position: 'absolute', width: 60, height: 700, backgroundColor: 'rgba(255,226,122,0.16)' },
  kicker: { fontSize: 14, fontWeight: '900', letterSpacing: 2, color: '#FFE27A' },
  big: { fontSize: 26, fontWeight: '900', color: '#fff', marginTop: 8, textAlign: 'center' },
  small: { fontSize: 15, fontWeight: '800', color: 'rgba(255,255,255,0.85)', marginTop: 4, textAlign: 'center' },
  more: { fontSize: 13, fontWeight: '900', color: '#FFE27A', marginTop: 8 },
});
