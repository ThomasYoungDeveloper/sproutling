import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { useGame } from '../state/GameContext';
import * as A from '../game/actions';
import { healthProvider, isVerified } from './health';
import { RAID_ID, raidPhase, type RaidPhase, type RaidStatus, type EggTier } from '../game/raid';

/** What this phone remembers about the raid between opens. */
interface RaidLocal {
  /** When the raid screen was last looked at (for "while you were away"). */
  seenAt?: string;
  /** Steps and damage not shown yet (the "your strike" moment on the next open). */
  strikeSteps: number;
  strikeDmg: number;
  /** Day key the teaser window was last shown. */
  teaserDay?: string;
  /** The "it's here" news card was shown. */
  newsShown?: boolean;
  /** The "ice shattered" reveal was shown. */
  breakShown?: boolean;
  /** The boss form this phone has already seen (its change plays once). */
  formSeen?: 'frost' | 'storm' | 'toxic' | 'ember';
  /** How many of your garden sprites you'd already seen break free of the ice. */
  freedSeen?: number;
  /** Titan Egg added to this phone. */
  eggAdded?: boolean;
  /** Checked once after the event for a better egg tier (rewards were re-ranked by damage). */
  upgradeChecked?: boolean;
  /** Frostbitten sprites: pet id -> today's steps when it was knocked out. */
  frostbite: Record<string, { day: string; steps: number }>;
  /** Last struck time already shown. */
  struckSeen?: string;
  /** The first-battle guide was shown. */
  guideSeen?: boolean;
  /** The battle team you picked (pet ids, up to 3). Empty means saved garden sprites first. */
  team?: string[];
}
const KEY = `sproutling/raid/${RAID_ID}`;
const EMPTY: RaidLocal = { strikeSteps: 0, strikeDmg: 0, frostbite: {} };

interface RaidCtx {
  st: RaidStatus | null;
  phase: RaidPhase;
  local: RaidLocal;
  daySteps: number;
  setLocal: (f: (l: RaidLocal) => RaidLocal) => void;
  refresh: () => Promise<void>;
  /** Poll faster while the raid screen is open. */
  setLive: (on: boolean) => void;
  attack: (dmg: number) => Promise<{ ok: boolean; dmg?: number; why?: string }>;
  claimEgg: () => Promise<EggTier | 'none' | null>;
}
const Ctx = createContext<RaidCtx | null>(null);

export const useRaid = () => useContext(Ctx);

/** Steps that count for the raid: Apple Health's when it's connected, so typed-in steps don't count. */
export function raidSteps(d: { steps: number; healthSteps?: number }) {
  return isVerified(healthProvider()) ? d.healthSteps ?? d.steps : d.steps;
}

export function RaidProvider({ children }: { children: React.ReactNode }) {
  const { state } = useGame();
  const [st, setSt] = useState<RaidStatus | null>(null);
  const [local, setLocalState] = useState<RaidLocal>(EMPTY);
  const [live, setLive] = useState(false);
  const [now, setNow] = useState(Date.now());
  const loaded = useRef(false);
  const localRef = useRef(local);
  localRef.current = local;
  const dayKey = A.todayKey(state);
  const daySteps = raidSteps(A.today(state));
  const phase = raidPhase(st, now);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((v) => {
      if (v) try { setLocalState({ ...EMPTY, ...JSON.parse(v) }); } catch {}
      loaded.current = true;
    });
  }, []);
  const setLocal = useCallback((f: (l: RaidLocal) => RaidLocal) => {
    setLocalState((l) => {
      const n = f(l);
      AsyncStorage.setItem(KEY, JSON.stringify(n)).catch(() => {});
      return n;
    });
  }, []);

  const refresh = useCallback(async () => {
    const { data, error } = await supabase.rpc('raid_status', { p_event: RAID_ID, p_since: localRef.current.seenAt ?? null });
    if (!error && data) setSt(data as RaidStatus);
    setNow(Date.now());
  }, []);

  // Poll: every 15s while the raid screen is open, every 2 minutes otherwise, and on coming back to the app.
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, live ? 15_000 : 120_000);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => { clearInterval(t); sub.remove(); };
  }, [live, refresh]);

  // Report today's steps while the event runs; new steps become damage and wait to be shown as "your strike".
  const lastSent = useRef('');
  useEffect(() => {
    if (phase !== 'ice' && phase !== 'fight') return;
    const k = `${dayKey}:${daySteps}`;
    if (k === lastSent.current) return;
    const t = setTimeout(async () => {
      lastSent.current = k;
      const { data } = await supabase.rpc('raid_report_steps', { p_event: RAID_ID, p_day: dayKey, p_day_steps: Math.round(daySteps) });
      const r = data as { delta: number; dmg: number } | null;
      if (r && r.delta > 0) setLocal((l) => ({ ...l, strikeSteps: l.strikeSteps + r.delta, strikeDmg: l.strikeDmg + r.dmg }));
      refresh();
    }, 4000);
    return () => clearTimeout(t);
  }, [phase, dayKey, daySteps, refresh, setLocal]);

  const attack = useCallback(async (dmg: number) => {
    const { data, error } = await supabase.rpc('raid_attack', { p_event: RAID_ID, p_dmg: Math.round(dmg) });
    refresh();
    if (error || !data) return { ok: false, why: 'offline' };
    return data as { ok: boolean; dmg?: number; why?: string };
  }, [refresh]);

  const claimEgg = useCallback(async () => {
    const { data, error } = await supabase.rpc('raid_claim_egg', { p_event: RAID_ID });
    refresh();
    if (error) return null;
    return (data as EggTier | 'none' | null) ?? null;
  }, [refresh]);

  const value = useMemo<RaidCtx>(() => ({ st, phase, local, daySteps, setLocal, refresh, setLive, attack, claimEgg }), [st, phase, local, daySteps, setLocal, refresh, attack, claimEgg]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Sprites with Frostbite right now (knocked out in a raid and not walked off yet). */
export function frostbitten(local: RaidLocal, dayKey: string, daySteps: number): string[] {
  return Object.entries(local.frostbite)
    .filter(([, v]) => v.day === dayKey && daySteps - v.steps < 1000)
    .map(([id]) => id);
}
export function frostbiteLeft(local: RaidLocal, petId: string, dayKey: string, daySteps: number): number {
  const v = local.frostbite[petId];
  if (!v || v.day !== dayKey) return 0;
  return Math.max(0, 1000 - (daySteps - v.steps));
}
