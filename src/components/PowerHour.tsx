import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { Button } from './ui';
import { buzz, PopIn } from './fx';
import { supabase } from '../lib/supabase';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import * as A from '../game/actions';

/**
 * Power hour: once 3 of your guild (or all of it) walk in the same hour, everyone walking gets 2X XP for the rest of
 * that hour. If the WHOLE guild walks together, each walker also gets a Power Hour chest.
 * Watches the server every minute and shows a glowing pill on the garden while it's on.
 */
export function PowerHour({ top }: { top: number }) {
  const { state, apply } = useGame();
  const overlay = useOverlay();
  const [, tick] = useState(0);
  const shownChests = useRef(new Set<string>());

  const check = useCallback(async () => {
    const { data } = await supabase.rpc('power_status');
    if (!data) return;
    const until = (data as any).until ? new Date((data as any).until).getTime() : 0;
    apply((s) => ((s.powerUntil ?? 0) === until || (until === 0 && (s.powerUntil ?? 0) < Date.now()) ? s : { ...s, powerUntil: until }));
    for (const hour of ((data as any).chests ?? []) as string[]) {
      if (shownChests.current.has(hour)) continue;
      shownChests.current.add(hour);
      overlay.open(<PowerChest hour={hour} onClose={overlay.close} />);
      break;
    }
  }, []);

  useEffect(() => {
    check();
    const t = setInterval(() => { check(); tick((n) => n + 1); }, 60_000);
    const sub = AppState.addEventListener('change', (st) => st === 'active' && check());
    return () => { clearInterval(t); sub.remove(); };
  }, [check]);
  // Check again soon after new steps come in (that's when the server counts you as walking).
  const steps = A.today(state).steps;
  useEffect(() => {
    const t = setTimeout(check, 8000);
    return () => clearTimeout(t);
  }, [Math.floor(steps / 300)]);

  const glow = useRef(new Animated.Value(0)).current;
  const on = (state.powerUntil ?? 0) > Date.now();
  useEffect(() => {
    if (!on) return;
    const l = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 700, useNativeDriver: true })]));
    l.start();
    return () => l.stop();
  }, [on]);
  if (!on) return null;
  const mins = Math.max(1, Math.ceil(((state.powerUntil ?? 0) - Date.now()) / 60_000));
  return (
    <View pointerEvents="none" style={[styles.wrap, { top }]}>
      <Animated.View style={[styles.pill, { transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }]}>
        <Text style={styles.pillText} numberOfLines={1}>Power hour · 2X XP · {mins}m</Text>
      </Animated.View>
    </View>
  );
}

function PowerChest({ hour, onClose }: { hour: string; onClose: () => void }) {
  const { apply } = useGame();
  const [msg, setMsg] = useState<string | null>(null);
  const open = async () => {
    const { data } = await supabase.rpc('claim_power_chest', { p_hour: hour });
    if (data === 'silver') {
      apply((s) => ({ ...A.grantChest(s, 'silver', 'Power hour: the whole guild walked together'), coins: s.coins + 100 }));
      buzz('success', 'chest');
      setMsg('A Silver chest and 100 coins are yours. Open the chest from your Bag.');
    } else setMsg(data === 'already' ? 'You already opened this one.' : 'Couldn’t reach the server. Try again in a moment.');
  };
  return (
    <View style={styles.backdrop}>
      <PopIn>
        <View style={styles.card}>
          <Text style={styles.kicker}>POWER HOUR</Text>
          <Text style={styles.title}>Your whole guild walked together!</Text>
          {msg ? <Text style={styles.body}>{msg}</Text> : <Text style={styles.body}>Everyone gets a Power Hour chest.</Text>}
          {msg ? <Button primary label="Yay!" onPress={onClose} style={{ alignSelf: 'stretch' }} /> : <Button primary label="Open my chest" onPress={open} style={{ alignSelf: 'stretch' }} />}
        </View>
      </PopIn>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 10, right: 90, alignItems: 'flex-start', zIndex: 4 },
  pill: { backgroundColor: '#FFC93C', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, borderWidth: 2, borderColor: '#FFFFFF', shadowColor: '#FFD84D', shadowOpacity: 0.9, shadowRadius: 10, elevation: 4, maxWidth: '100%' },
  pillText: { color: '#4A3200', fontSize: 12.5, fontWeight: '900' },
  backdrop: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,24,48,0.7)', padding: 24 },
  card: { width: '100%', maxWidth: 380, backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, gap: 8, alignItems: 'center' },
  kicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1.5, color: '#B07A00' },
  title: { fontSize: 22, fontWeight: '900', color: '#1B2E5A', textAlign: 'center' },
  body: { fontSize: 14.5, fontWeight: '700', color: '#3C4A63', textAlign: 'center', marginBottom: 6 },
});
