import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import { useGame } from './GameContext';
import { readCard, type PublicCard } from '../game/card';
import * as A from '../game/actions';
import * as Team from '../game/team';
import { accountLevel } from '../game/account';

export interface TeamMember {
  id: string;
  username: string;
  role: 'leader' | 'member';
  steps: number;
  card: PublicCard | null;
  me: boolean;
  raid: number;
  level?: number;
}

export interface TeamInfo {
  id: string;
  name: string;
  emoji: string;
  code: string;
  week: string;
  members: TeamMember[];
  claimed: ('goal' | 'super' | 'raid')[];
  raid: { hp: number; damage: number; hits_left: number };
  /** Open guilds show up in Find a guild; spot guilds belong to a place with a QR code. */
  open?: boolean;
  city?: string | null;
  spot?: string | null;
  total: number;
  goal: number;
  crest?: unknown;
  vibe?: string | null;
  xp?: number;
  level?: number;
}

interface Ctx {
  team: TeamInfo | null;
  loading: boolean;
  refresh: () => Promise<void>;
  create: (name: string, emoji: string) => Promise<{ ok: boolean; text: string }>;
  /** Guild leader only. */
  rename: (name: string) => Promise<{ ok: boolean; text: string }>;
  join: (code: string) => Promise<{ ok: boolean; text: string }>;
  leave: () => Promise<void>;
  claim: (tier: 'goal' | 'super') => Promise<{ ok: boolean; text: string }>;
  raidHit: (amount: number) => Promise<'ok' | 'limit' | 'none'>;
  claimRaid: () => Promise<{ ok: boolean; text: string }>;
}

const TeamCtx = createContext<Ctx | null>(null);

const MESSAGES: Record<string, string> = {
  already_in_team: 'You’re already in a guild. Leave it first to start or join another.',
  level_low: 'Starting a guild opens at account level 5.',
  bad_name: 'Guild names are 3 to 16 characters.',
  bad_chars: 'Guild names can only use letters, numbers and spaces.',
  bad_word: 'That name isn’t allowed. Try another one.',
  name_taken: 'Another guild already has that name. Try another one.',
  not_found: 'No guild with that code. Check the letters?',
  full: 'That guild is full (20 players).',
  not_yet: 'Your guild hasn’t reached that goal yet. Keep walking!',
  already: 'You already opened this week’s chest.',
  signed_out: 'Sign in first.',
  not_leader: 'Only the guild leader can rename the guild.',
};

export function TeamProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { state, apply, loaded } = useGame();
  const [team, setTeam] = useState<TeamInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const steps = Team.guildWeekSteps(state);
  // Your own Monday: steps are filed under the week they were walked in, wherever you live.
  const week = Team.weekStart(A.todayKey(state));
  const lastReported = useRef('');

  const refresh = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase.rpc('team_status');
    setLoading(false);
    if (error) return;
    if (!data) {
      setTeam(null);
      return;
    }
    const raw = data as any;
    const members: TeamMember[] = (raw.members ?? []).map((m: any) => ({ ...m, card: readCard(m.card) }));
    const total = members.reduce((a, m) => a + (m.steps || 0), 0);
    setTeam({ ...raw, members, total, goal: Team.teamGoal(members.length), claimed: raw.claimed ?? [], raid: raw.raid ?? { hp: 5000, damage: 0, hits_left: 5 } });
  }, [user?.id]);

  // Today's numbers for guild quests: guild steps (typed-in capped), water, 7+ hours of sleep, lifetime hatches and trips,
  // steps before 9am, and your account level. Sent when they change.
  const today = A.today(state);
  const todayGuildSteps = Team.guildDaySteps(today);
  const dayKey = A.todayKey(state);
  const morning = new Date().getHours() < 9 ? todayGuildSteps : 0;
  const level = accountLevel(state);
  const dayReport = `${dayKey}:${todayGuildSteps}:${today.water}:${today.sleepHours >= 7}:${state.stats?.hatched ?? 0}:${state.stats?.expeditions ?? 0}:${morning}:${level}`;
  const lastDay = useRef('');
  useEffect(() => {
    if (!loaded || !team || dayReport === lastDay.current) return;
    const t = setTimeout(() => {
      lastDay.current = dayReport;
      supabase
        .rpc('report_team_day', {
          p_day: dayKey,
          p_steps: todayGuildSteps,
          p_water: today.water,
          p_slept7: today.sleepHours >= 7,
          p_hatched: state.stats?.hatched ?? 0,
          p_trips: state.stats?.expeditions ?? 0,
          p_morning: morning,
          p_level: level,
        })
        .then(() => {});
    }, 3000);
    return () => clearTimeout(t);
  }, [loaded, !!team, dayReport]);

  // Send your weekly steps to the team when they change (and you're on a team).
  useEffect(() => {
    const key = `${week}:${steps}`;
    if (!loaded || !team || key === lastReported.current) return;
    const t = setTimeout(async () => {
      lastReported.current = key;
      await supabase.rpc('report_team_steps', { week_steps: steps, p_week: week });
      refresh();
    }, 2500);
    return () => clearTimeout(t);
  }, [steps, week, loaded, !!team]);

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 60_000);
    return () => clearInterval(t);
  }, [refresh]);

  const rename = useCallback(
    async (name: string) => {
      const { data, error } = await supabase.rpc('rename_team', { team_name: name });
      if (error) return { ok: false, text: 'Couldn’t reach Sproutling. Try again in a moment.' };
      if (data !== 'ok') return { ok: false, text: MESSAGES[data as string] ?? 'Something went wrong.' };
      await refresh();
      return { ok: true, text: 'Guild renamed!' };
    },
    [refresh],
  );

  const create = useCallback(
    async (name: string, emoji: string) => {
      const { data, error } = await supabase.rpc('create_team', { team_name: name, team_emoji: emoji });
      if (error) return { ok: false, text: 'Couldn’t reach Sproutling. Try again in a moment.' };
      if (data !== 'ok') return { ok: false, text: MESSAGES[data as string] ?? 'Something went wrong.' };
      lastReported.current = '';
      await refresh();
      return { ok: true, text: 'Guild created! Share the code with friends.' };
    },
    [refresh],
  );

  const join = useCallback(
    async (code: string) => {
      const { data, error } = await supabase.rpc('join_team', { team_code: code });
      if (error) return { ok: false, text: 'Couldn’t reach Sproutling. Try again in a moment.' };
      if (data !== 'ok') return { ok: false, text: MESSAGES[data as string] ?? 'Something went wrong.' };
      lastReported.current = '';
      await refresh();
      return { ok: true, text: 'Welcome to the guild!' };
    },
    [refresh],
  );

  const leave = useCallback(async () => {
    await supabase.rpc('leave_team');
    setTeam(null);
    await refresh();
  }, [refresh]);

  const claim = useCallback(
    async (tier: 'goal' | 'super') => {
      const { data, error } = await supabase.rpc('claim_team_chest', { tier });
      if (error) return { ok: false, text: 'Couldn’t reach Sproutling. Try again in a moment.' };
      if (data !== 'ok') return { ok: false, text: MESSAGES[data as string] ?? 'Something went wrong.' };
      apply((s) => A.grantChest(s, tier === 'super' ? 'gold' : 'silver', tier === 'super' ? 'Guild super goal' : 'Guild weekly goal'));
      await refresh();
      return { ok: true, text: tier === 'super' ? 'Gold chest added! Open it under Eggs › Chests.' : 'Silver chest added! Open it under Eggs › Chests.' };
    },
    [refresh, apply],
  );

  const raidHit = useCallback(
    async (amount: number) => {
      if (!team || amount <= 0 || team.raid.damage >= team.raid.hp) return 'none' as const;
      const { data, error } = await supabase.rpc('raid_hit', { amount: Math.round(amount) });
      if (error || (data !== 'ok' && data !== 'limit')) return 'none' as const;
      refresh();
      return data as 'ok' | 'limit';
    },
    [team?.id, refresh],
  );

  const claimRaid = useCallback(async () => {
    const { data, error } = await supabase.rpc('claim_raid_chest');
    if (error) return { ok: false, text: 'Couldn’t reach Sproutling. Try again in a moment.' };
    if (data !== 'ok') return { ok: false, text: data === 'already' ? 'You already opened this week’s raid chest.' : MESSAGES[data as string] ?? 'Something went wrong.' };
    apply((s) => { const n = A.bumpStat(A.grantChest(s, 'gold', 'Guild boss raid'), 'bosses'); return { ...n, coins: n.coins + 150 }; });
    await refresh();
    return { ok: true, text: 'Boss defeated! A Gold chest and 150 coins are yours.' };
  }, [refresh, apply]);

  return <TeamCtx.Provider value={{ team, loading, refresh, create, rename, join, leave, claim, raidHit, claimRaid }}>{children}</TeamCtx.Provider>;
}

export function useTeam(): Ctx {
  const c = useContext(TeamCtx);
  if (!c) throw new Error('useTeam must be used inside <TeamProvider>');
  return c;
}
