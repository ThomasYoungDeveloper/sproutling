import { useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import * as B from '../game/battle';
import * as RT from '../game/rt';
import type { LiveBattle } from '../state/LiveBattleContext';

/**
 * A real-time battle between two friends, over a private broadcast channel.
 * The challenger's phone runs the fight (the "host") and sends a snapshot several times a second;
 * the other phone sends its taps and draws the snapshots. If either player leaves, the fight
 * pauses until they're back.
 */

/** The host's fight, kept while the app is open so closing and reopening the screen picks it back up. */
const HOST = new Map<string, RT.RtState>();
const SNAP_EVERY = 150;
/** No word from the other phone for this long: pause and say they've gone. */
export const AWAY_MS = 4000;

type Msg = { type: 'broadcast'; event: string; payload: any };

export interface LiveRt {
  /** The fight from your side (null until both teams are in). */
  view: RT.RtState | null;
  host: boolean;
  /** Both phones are connected and the fight is running. */
  together: boolean;
  /** How long the other player has been away (ms; 0 if here). */
  awayMs: number;
  act: (a: RT.RtAction) => void;
  lead: (i: number) => void;
}

export function useLiveRt(lb: LiveBattle | undefined, enabled: boolean, onEvents: (evs: B.BattleEvent[], view: RT.RtState) => void): LiveRt {
  const id = lb?.id ?? '';
  const host = !!lb?.iChallenged;
  const st = useRef<RT.RtState | null>(null);
  const chan = useRef<RealtimeChannel | null>(null);
  const seen = useRef(0);
  const [, setTick] = useState(0);
  const evRef = useRef(onEvents);
  evRef.current = onEvents;

  // Both teams are known once the challenge is accepted.
  if (enabled && !st.current && lb?.opponentTeam && lb.challengerTeam) {
    const fresh = () => Object.assign(RT.rtStart(B.liveStart(lb.challengerTeam, lb.opponentTeam!)), { pvp: true, hold: true });
    if (host) {
      st.current = HOST.get(id) ?? fresh();
      HOST.set(id, st.current);
    } else st.current = fresh();
  }

  useEffect(() => {
    if (!enabled || !id || !st.current) return;
    let alive = true;
    let pending: B.BattleEvent[] = [];
    let lastSnap = 0;
    let last = Date.now();
    const send = (event: string, payload: unknown) => chan.current?.send({ type: 'broadcast', event, payload });
    const ch = supabase.channel(`livert:${id}`, { config: { private: true, broadcast: { self: false, ack: false } } });
    chan.current = ch;
    if (host) {
      ch.on('broadcast', { event: 'hello' }, () => (seen.current = Date.now()));
      ch.on('broadcast', { event: 'act' }, (m: Msg) => {
        seen.current = Date.now();
        const s = st.current;
        if (!s || s.hold) return;
        const evs = RT.rtAct(s, 'them', m.payload?.a as RT.RtAction);
        if (evs.length) {
          pending.push(...evs);
          evRef.current(evs, s);
        }
      });
      ch.on('broadcast', { event: 'lead' }, (m: Msg) => {
        seen.current = Date.now();
        const s = st.current;
        if (!s) return;
        const evs = RT.rtLead(s, Number(m.payload?.i), 'them');
        if (evs.length) {
          pending.push(...evs);
          evRef.current(evs, s);
        }
      });
    } else {
      ch.on('broadcast', { event: 'snap' }, (m: Msg) => {
        const s = st.current;
        if (!s || !m.payload?.s) return;
        seen.current = Date.now();
        RT.rtApply(s, m.payload.s as RT.RtSnap);
        const evs = (Array.isArray(m.payload.ev) ? m.payload.ev : []) as B.BattleEvent[];
        const view = RT.rtFlip(s);
        if (evs.length) evRef.current(evs.map(RT.flipEvent), view);
        setTick((n) => (n + 1) % 1_000_000);
      });
    }
    (async () => {
      try {
        await supabase.realtime.setAuth();
      } catch {
        // Older clients set the token on their own.
      }
      if (alive) ch.subscribe();
    })();

    const timer = setInterval(() => {
      const s = st.current;
      if (!s) return;
      const now = Date.now();
      const dt = Math.min(250, now - last);
      last = now;
      if (!host) {
        send('hello', {});
        setTick((n) => (n + 1) % 1_000_000);
        return;
      }
      // Host: run the fight while the other player is here; pause while they're gone.
      const here = now - seen.current < AWAY_MS;
      if (!s.b.over) s.hold = !here;
      if (!s.hold && !s.b.over) {
        const evs = RT.rtTick(s, dt, undefined, false);
        if (evs.length) {
          pending.push(...evs);
          evRef.current(evs, s);
        }
      }
      if (now - lastSnap >= SNAP_EVERY || pending.length) {
        lastSnap = now;
        send('snap', { s: RT.rtSnap(s), ev: pending });
        pending = [];
      }
      setTick((n) => (n + 1) % 1_000_000);
    }, host ? 100 : 1000);

    return () => {
      alive = false;
      clearInterval(timer);
      supabase.removeChannel(ch);
      chan.current = null;
    };
  }, [enabled, id, host, !!st.current]);

  const s = st.current;
  const view = s ? (host ? s : RT.rtFlip(s)) : null;
  const awayMs = seen.current ? Math.max(0, Date.now() - seen.current) : Infinity;
  return {
    view,
    host,
    together: !!s && !s.hold && awayMs < AWAY_MS,
    /** Infinity: never connected yet. */
    awayMs,
    act: (a) => {
      const cur = st.current;
      if (!cur) return;
      if (host) {
        const evs = RT.rtAct(cur, 'me', a);
        if (evs.length) evRef.current(evs, cur);
        // The next snapshot carries these to the other phone.
        chan.current?.send({ type: 'broadcast', event: 'snap', payload: { s: RT.rtSnap(cur), ev: evs } });
      } else chan.current?.send({ type: 'broadcast', event: 'act', payload: { a } });
    },
    lead: (i) => {
      const cur = st.current;
      if (!cur) return;
      if (host) {
        const evs = RT.rtLead(cur, i, 'me');
        if (evs.length) evRef.current(evs, cur);
        chan.current?.send({ type: 'broadcast', event: 'snap', payload: { s: RT.rtSnap(cur), ev: evs } });
      } else chan.current?.send({ type: 'broadcast', event: 'lead', payload: { i } });
    },
  };
}

/** Forget a finished fight. */
export const dropHostFight = (id: string) => HOST.delete(id);
