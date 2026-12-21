import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { Button } from './ui';
import { buzz, PopIn } from './fx';
import { supabase } from '../lib/supabase';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import * as A from '../game/actions';
import { localDayKey } from '../game/raidDates';

const TIER_TEXT = ['', '2X XP', '2X XP + coins', '2X XP + coins + chest'];

/**
 * Power hour, tiered by how many of your guild's active members walk in the same hour:
 * 3 walking = 2X step XP, 5 = plus coins, everyone active = plus a Silver chest.
 * The garden shows a glowing pill while it's on; the server works out the rewards after the hour, and this pays them.
 */
export function PowerHour({ top }: { top: number }) {
  const { state, apply } = useGame();
  const overlay = useOverlay();
  const [, tick] = useState(0);
  const paying = useRef(false);

  const check = useCallback(async () => {
    const { data } = await supabase.rpc('power_status');
    if (data) {
      const until = (data as any).until ? new Date((data as any).until).getTime() : 0;
      const tier = until ? Number((data as any).tier ?? 1) : 0;
      apply((s) => ((s.powerUntil ?? 0) === until && (s.powerTier ?? 0) === tier ? s : { ...s, powerUntil: until, powerTier: tier }));
    }
    // Pay out finished power hours (including ones walked before this version of the app).
    if (paying.current) return;
    paying.current = true;
    try {
      const { data: list } = await supabase.rpc('power_rewards');
      let xp = 0, coins = 0, chests = 0, hours = 0;
      for (const r of ((list ?? []) as { hour: string; tier: number; steps: number }[])) {
        const { data: got } = await supabase.rpc('claim_power_reward', { p_hour: r.hour });
        if (!got || (got as any).error) continue;
        const day = localDayKey(new Date(r.hour));
        apply((s) => A.payPowerHour(s, r.tier, r.steps, day));
        hours++;
        xp += A.powerXp(r.steps, day);
        if (r.tier >= 2) coins += 100;
        if (r.tier >= 3) chests++;
      }
      if (hours > 0) {
        buzz('success', chests ? 'chest' : 'coin');
        overlay.open(<PowerPaid hours={hours} xp={xp} coins={coins} chests={chests} onClose={overlay.close} />);
      }
    } finally {
      paying.current = false;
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
        <Text style={styles.pillText} numberOfLines={1}>Power hour · {TIER_TEXT[state.powerTier ?? 1] || '2X XP'} · {mins}m</Text>
      </Animated.View>
    </View>
  );
}

function PowerPaid({ hours, xp, coins, chests, onClose }: { hours: number; xp: number; coins: number; chests: number; onClose: () => void }) {
  const parts = [xp > 0 ? `+${xp} XP` : null, coins > 0 ? `+${coins} coins` : null, chests > 0 ? `${chests === 1 ? 'a Silver chest' : `${chests} Silver chests`}` : null].filter(Boolean);
  return (
    <View style={styles.backdrop}>
      <PopIn>
        <View style={styles.card}>
          <Text style={styles.kicker}>POWER HOUR</Text>
          <Text style={styles.title}>{hours === 1 ? 'You walked together!' : `${hours} power hours walked together!`}</Text>
          <Text style={styles.big}>{parts.join('  ·  ') || 'Thanks for walking!'}</Text>
          {chests > 0 ? <Text style={styles.body}>Your whole guild was out. Open it on the Eggs tab, under Chests.</Text> : null}
          <Button primary label="Yay!" onPress={onClose} style={{ alignSelf: 'stretch' }} />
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
  big: { fontSize: 18, fontWeight: '900', color: '#2EB88A', textAlign: 'center' },
  body: { fontSize: 14.5, fontWeight: '700', color: '#3C4A63', textAlign: 'center', marginBottom: 6 },
});
