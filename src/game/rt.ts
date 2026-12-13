import type { Buff, MoveDef } from './stats';
import { MOVES, rtCost, rtPower, rtWindupMs } from './stats';
import { defaultRng, type Rng } from './random';
import {
  BUFF_INFO, STATUS_INFO, active, allMoves, alive, clone, effSpeed, effectiveness, faint, other, resolveMove, rtBuffMs, team,
  type Battle, type BattleEvent, type Side,
} from './battle';

/**
 * Real-time battles. No turns: each side has an energy bar (5 bolts) that keeps filling, faster for
 * faster pets. A move can be used as soon as there's enough energy for it. Big moves (4+ bolts) glow
 * for a moment before they land, so the other side can Block or Dodge.
 *
 * The battle uses the same fighters as turn battles, but timers are in milliseconds:
 * `buffs[x]` is ms left, and `status.turns` is ms left.
 */

export const RT_MAX = 5;
/** Bolts per second for an average pet (a full bar in about 10 seconds). */
export const RT_BASE_RATE = 0.62;
/** Quick 1-bolt hits knock this much energy off the foe. */
export const RT_CHIP = 0.35;
/** Real-time damage scale (keeps a 3 vs 3 fight around a minute). */
export const RT_DAMAGE = 1.05;
/** After any move, a short pause before that side can use another (no machine-gunning stored energy). */
export const RT_MOVE_COOLDOWN = 750;
export const RT_SWITCH_COOLDOWN = 2500;
export const RT_POTION_COOLDOWN = 3000;
const BURN_EVERY = 2500;
/** A battle that goes on this long ends on remaining health. */
export const RT_TIME_LIMIT = 180_000;
/** Each heal move a pet uses in one fight works this much as well as the last (stops endless healing). */
export const RT_HEAL_FADE = 0.6;
/** The battle clock shows for this last stretch. */
export const RT_CLOCK_SHOW = 30_000;

export interface RtState {
  b: Battle;
  /** Time since the fight started (ms). */
  t: number;
  /** Energy bolts for each side (0 to 5). */
  en: Record<Side, number>;
  /** A big move about to land. */
  windup?: { side: Side; moveId: string; at: number; from: number; key: string; reacted?: boolean };
  /** Full length of each running buff or status, for the timer rings: `${fighterKey}:${buff or status}`. */
  maxMs: Record<string, number>;
  /** When each fighter next takes burn or poison damage. */
  dot: Record<string, number>;
  /** Swaps and potions can't be spammed. */
  cool: Record<Side, number>;
  /** When each side can use its next move (a short pause after every move). */
  moveAt?: Record<Side, number>;
  ai: { plan?: string; nextAt: number };
  /** Average speed when the fight started: keeps the pace the same at every level. */
  spdRef: number;
  /** Two real players: each side picks its own next pet when one faints. */
  pvp?: boolean;
  /** Paused (a live battle waiting for the other player to come back). */
  hold?: boolean;
  /** Heal moves each pet has used this fight (each one heals less). */
  healed?: Record<string, number>;
  /** The fight ended on the clock, not a knockout. */
  timeUp?: boolean;
}

export function rtStart(b0: Battle): RtState {
  const b = clone(b0);
  const all = [...b.mine, ...b.theirs];
  const spdRef = Math.max(1, all.reduce((a, f) => a + f.stats.spd, 0) / Math.max(1, all.length));
  return {
    b,
    t: 0,
    en: { me: Math.max(0, Math.min(RT_MAX, (b.mine[b.mi]?.energy ?? 1) - 1)), them: Math.max(0, Math.min(RT_MAX, (b.theirs[b.ti]?.energy ?? 1) - 1)) },
    moveAt: { me: 0, them: 0 },
    maxMs: {},
    dot: {},
    cool: { me: 0, them: 0 },
    ai: { nextAt: 1200 },
    spdRef,
  };
}

/** Bolts per second for a side right now. */
export function fillRate(s: RtState, side: Side): number {
  const f = active(s.b, side);
  if (!f || !alive(f)) return 0;
  const st = f.status?.type;
  if (st === 'sleep' || st === 'stun') return 0;
  let r = RT_BASE_RATE * Math.pow(effSpeed(f) / s.spdRef, 0.6);
  if (st === 'drowsy') r *= 0.75;
  if (f.buffs.focus) r *= 1.6;
  return r;
}

/** Seconds per bolt (for the "1 bolt / 1.2s" label). */
export const secPerBolt = (s: RtState, side: Side) => {
  const r = fillRate(s, side);
  return r > 0 ? 1 / r : Infinity;
};

export const paused = (s: RtState) => !!s.b.over || !!s.hold || (s.pvp ? !!s.b.choose?.length : (s.b.choose ?? []).includes('me'));

export function moveCost(m: MoveDef) {
  return rtCost(m);
}

export function canRt(s: RtState, side: Side, m: MoveDef): boolean {
  const f = active(s.b, side);
  if (!f || !alive(f) || paused(s)) return false;
  if (s.windup && s.windup.side === side) return false;
  if (f.status?.type === 'sleep' || f.status?.type === 'stun') return false;
  if (m.signature && f.sigUsed) return false;
  if (s.t < (s.moveAt?.[side] ?? 0)) return false;
  return s.en[side] >= rtCost(m) - 1e-6;
}

type Push = (e: BattleEvent) => void;

function recordTimers(s: RtState) {
  for (const f of [...s.b.mine, ...s.b.theirs]) {
    for (const k of Object.keys(f.buffs) as Buff[]) {
      const id = `${f.key}:${k}`;
      const v = f.buffs[k] ?? 0;
      if (!s.maxMs[id] || v > s.maxMs[id]) s.maxMs[id] = v;
    }
    if (f.status) {
      const id = `${f.key}:${f.status.type}`;
      if (!s.maxMs[id] || f.status.turns > s.maxMs[id]) s.maxMs[id] = f.status.turns;
    }
  }
}

/** The opposing side picks its next pet on its own when one faints. */
function settleChoose(s: RtState) {
  if (s.pvp) return;
  if (s.b.choose?.includes('them')) s.b.choose = s.b.choose.filter((x) => x !== 'them');
  if (s.b.choose && !s.b.choose.length) s.b.choose = undefined;
}

function doMoveNow(s: RtState, side: Side, m: MoveDef, rng: Rng, push: Push) {
  const foeSide = other(side);
  const foeBefore = active(s.b, foeSide).key;
  if (m.kind === 'energy') {
    // Focus: the bar fills 60% faster for 5 seconds.
    const f = active(s.b, side);
    f.buffs.focus = 5000;
    push({ side, kind: 'buff', move: m, text: `${f.nickname} focuses. Energy fills faster!` });
  } else if (m.kind === 'heal') {
    // Each heal works less well than the last one this pet used.
    const f = active(s.b, side);
    const n = s.healed?.[f.key] ?? 0;
    s.healed = { ...(s.healed ?? {}), [f.key]: n + 1 };
    resolveMove(s.b, side, { ...m, heal: (m.heal ?? 0.3) * Math.pow(RT_HEAL_FADE, n) }, rng, push, { rt: true });
  } else {
    resolveMove(s.b, side, m, rng, push, { power: m.kind === 'attack' ? rtPower(m) * RT_DAMAGE : undefined, rt: true });
  }
  // Quick hits knock some energy off the foe (only if the same foe is still out).
  if (m.kind === 'attack' && rtCost(m) === 1 && active(s.b, foeSide).key === foeBefore) s.en[foeSide] = Math.max(0, s.en[foeSide] - RT_CHIP);
  settleChoose(s);
  recordTimers(s);
}

export type RtAction = { type: 'move'; moveId: string } | { type: 'switch'; index: number } | { type: 'potion'; heal: number; label: string };

/** One side acts right now. Returns what happened (empty if it couldn't). */
export function rtAct(s: RtState, side: Side, a: RtAction, rng: Rng = defaultRng): BattleEvent[] {
  const events: BattleEvent[] = [];
  const push: Push = (e) => events.push(e);
  if (s.b.over) return events;
  const f = active(s.b, side);
  if (a.type === 'move') {
    const m = allMoves(f).find((x) => x.id === a.moveId);
    if (!m || !canRt(s, side, m)) return events;
    s.en[side] -= rtCost(m);
    s.moveAt = { ...(s.moveAt ?? { me: 0, them: 0 }), [side]: s.t + RT_MOVE_COOLDOWN };
    const wind = rtWindupMs(m);
    if (wind > 0) {
      s.windup = { side, moveId: m.id, at: s.t + wind, from: s.t, key: f.key };
      if (m.signature) f.sigUsed = true;
      push({ side, kind: 'charge', move: m, text: `${f.nickname} is charging ${m.name}!` });
      return events;
    }
    doMoveNow(s, side, m, rng, push);
    return events;
  }
  if (paused(s) && (side === 'me' || s.pvp)) return events;
  if (s.t < s.cool[side]) return events;
  if (a.type === 'switch') {
    const t = team(s.b, side);
    const idx = side === 'me' ? s.b.mi : s.b.ti;
    if (!t[a.index] || !alive(t[a.index]) || a.index === idx) return events;
    if (s.windup?.side === side) s.windup = undefined;
    if (f.status?.type === 'poison') f.status = undefined;
    if (side === 'me') s.b.mi = a.index;
    else s.b.ti = a.index;
    s.cool[side] = s.t + RT_SWITCH_COOLDOWN;
    push({ side, kind: 'switch', text: `${f.nickname}, come back! Go, ${active(s.b, side).nickname}!` });
    return events;
  }
  if (a.type === 'potion') {
    if (!alive(f) || f.hp >= f.maxHp) return events;
    const before = f.hp;
    f.hp = Math.min(f.maxHp, f.hp + Math.round((f.maxHp * a.heal) / 100));
    s.cool[side] = s.t + RT_POTION_COOLDOWN;
    push({ side, kind: 'heal', healed: f.hp - before, text: `${f.nickname} drank a ${a.label} and healed ${f.hp - before} HP!` });
  }
  return events;
}

/** After one of your pets faints: send in the one you picked (the fight resumes). */
export function rtLead(s: RtState, index: number, side: Side = 'me'): BattleEvent[] {
  const t = team(s.b, side);
  if (!(s.b.choose ?? []).includes(side) || !t[index] || !alive(t[index])) return [];
  if (side === 'me') s.b.mi = index;
  else s.b.ti = index;
  s.b.choose = (s.b.choose ?? []).filter((x) => x !== side);
  if (!s.b.choose.length) s.b.choose = undefined;
  if (s.windup && s.windup.side !== side) s.windup.at = Math.max(s.windup.at, s.t + 600);
  return [{ side, kind: 'switch', text: `Go, ${t[index].nickname}!` }];
}

/* ---------------- Live real-time battles (two players) ---------------- */

/** What changes during a fight, small enough to send several times a second. */
export interface RtSnap {
  t: number;
  en: [number, number];
  mi: number;
  ti: number;
  choose?: Side[];
  over: Battle['over'];
  hold?: boolean;
  windup?: RtState['windup'];
  maxMs: Record<string, number>;
  cool: [number, number];
  healed?: Record<string, number>;
  timeUp?: boolean;
  f: { k: string; hp: number; st?: { type: NonNullable<Battle['mine'][number]['status']>['type']; turns: number }; bf: Record<string, number>; sig?: boolean; hang?: boolean }[];
}

export function rtSnap(s: RtState): RtSnap {
  const r = (n: number) => Math.round(n * 100) / 100;
  return {
    t: Math.round(s.t),
    en: [r(s.en.me), r(s.en.them)],
    mi: s.b.mi,
    ti: s.b.ti,
    ...(s.b.choose?.length ? { choose: s.b.choose } : {}),
    over: s.b.over,
    ...(s.hold ? { hold: true } : {}),
    ...(s.windup ? { windup: s.windup } : {}),
    maxMs: s.maxMs,
    cool: [s.cool.me, s.cool.them],
    ...(s.healed ? { healed: s.healed } : {}),
    ...(s.timeUp ? { timeUp: true } : {}),
    f: [...s.b.mine, ...s.b.theirs].map((f) => ({ k: f.key, hp: f.hp, ...(f.status ? { st: { type: f.status.type, turns: Math.round(f.status.turns) } } : {}), bf: Object.fromEntries(Object.entries(f.buffs).map(([k, v]) => [k, Math.round(v ?? 0)])), ...(f.sigUsed ? { sig: true } : {}), ...(f.hangOn ? { hang: true } : {}) })),
  };
}

/** Puts a snapshot onto a copy of the same battle (the other phone keeps the pets' fixed details). */
export function rtApply(s: RtState, n: RtSnap) {
  s.t = n.t;
  s.en = { me: n.en[0], them: n.en[1] };
  s.b.mi = n.mi;
  s.b.ti = n.ti;
  s.b.choose = n.choose?.length ? n.choose : undefined;
  s.b.over = n.over;
  s.hold = !!n.hold;
  s.windup = n.windup;
  s.maxMs = n.maxMs ?? {};
  s.cool = { me: n.cool?.[0] ?? 0, them: n.cool?.[1] ?? 0 };
  s.healed = n.healed;
  s.timeUp = !!n.timeUp;
  for (const x of n.f ?? []) {
    const f = [...s.b.mine, ...s.b.theirs].find((y) => y.key === x.k);
    if (!f) continue;
    f.hp = Math.max(0, Math.min(f.maxHp, Number(x.hp) || 0));
    f.status = x.st ? { type: x.st.type, turns: x.st.turns } : undefined;
    f.buffs = { ...(x.bf ?? {}) } as typeof f.buffs;
    f.sigUsed = !!x.sig;
    f.hangOn = !!x.hang;
  }
}

/** The same fight seen from the other side (for the opponent's phone). */
export function rtFlip(s: RtState): RtState {
  const sw = (x: Side): Side => (x === 'me' ? 'them' : 'me');
  return {
    ...s,
    b: { ...s.b, mine: s.b.theirs, theirs: s.b.mine, mi: s.b.ti, ti: s.b.mi, ...(s.b.choose ? { choose: s.b.choose.map(sw) } : {}), over: s.b.over === 'win' ? 'lose' : s.b.over === 'lose' ? 'win' : null },
    en: { me: s.en.them, them: s.en.me },
    windup: s.windup ? { ...s.windup, side: sw(s.windup.side) } : undefined,
    cool: { me: s.cool.them, them: s.cool.me },
  };
}
export const flipEvent = (e: BattleEvent): BattleEvent => ({ ...e, side: e.side === 'me' ? 'them' : 'me', ...(e.target ? { target: e.target === 'me' ? 'them' : 'me' } : {}) });

/** Moves time forward: energy, timers, burns, a big move landing, and the computer's choices. */
export function rtTick(s: RtState, dt: number, rng: Rng = defaultRng, ai = true): BattleEvent[] {
  const events: BattleEvent[] = [];
  const push: Push = (e) => events.push(e);
  if (paused(s)) return events;
  s.t += dt;
  const sec = dt / 1000;
  for (const side of ['me', 'them'] as Side[]) s.en[side] = Math.min(RT_MAX, s.en[side] + fillRate(s, side) * sec);

  // Timers on both active pets.
  for (const side of ['me', 'them'] as Side[]) {
    const f = active(s.b, side);
    if (!alive(f)) continue;
    for (const k of Object.keys(f.buffs) as Buff[]) {
      f.buffs[k] = (f.buffs[k] ?? 0) - dt;
      if ((f.buffs[k] ?? 0) <= 0) {
        delete f.buffs[k];
        delete s.maxMs[`${f.key}:${k}`];
        if (k !== 'focus') push({ side, kind: 'statusEnd', text: `${f.nickname}'s ${BUFF_INFO[k].label.toLowerCase()} wore off.` });
      }
    }
    if (f.status) {
      const st = f.status.type;
      if (st === 'burn' || st === 'poison') {
        const due = s.dot[f.key] ?? s.t + BURN_EVERY;
        if (s.dot[f.key] === undefined) s.dot[f.key] = due;
        if (s.t >= due) {
          s.dot[f.key] = s.t + BURN_EVERY;
          const dmg = Math.max(1, Math.round(f.maxHp * (st === 'poison' ? 0.04 : 0.05)));
          f.hp = Math.max(0, f.hp - dmg);
          push({ side, kind: 'burn', damage: dmg, target: side, text: st === 'poison' ? `${f.nickname} is hurt by poison!` : `${f.nickname} is hurt by its burn!` });
          if (!alive(f)) {
            faint(s.b, side, push);
            settleChoose(s);
            if (s.b.over) return events;
            continue;
          }
        }
      }
      f.status.turns -= dt;
      if (f.status.turns <= 0) {
        delete s.maxMs[`${f.key}:${st}`];
        delete s.dot[f.key];
        f.status = undefined;
        push({ side, kind: 'statusEnd', text: `${f.nickname} is no longer ${STATUS_INFO[st].label.toLowerCase()}.` });
      }
    }
  }

  // A big move lands (unless the pet that charged it is gone).
  if (s.windup && s.t >= s.windup.at) {
    const w = s.windup;
    s.windup = undefined;
    const f = active(s.b, w.side);
    const m = allMoves({ ...f, sigUsed: false }).find((x) => x.id === w.moveId) ?? MOVES[w.moveId];
    if (f.key === w.key && alive(f) && m && alive(active(s.b, other(w.side)))) doMoveNow(s, w.side, m, rng, push);
    if (s.b.over) return events;
  }

  if (ai && s.t >= s.ai.nextAt && !s.b.over) events.push(...aiThink(s, rng));

  if (!s.b.over && s.t >= RT_TIME_LIMIT) {
    const pct = (t: typeof s.b.mine) => t.reduce((a, f) => a + Math.max(0, f.hp) / f.maxHp, 0);
    s.b.over = pct(s.b.mine) >= pct(s.b.theirs) ? 'win' : 'lose';
    s.timeUp = true;
    push({ side: 'me', kind: 'statusEnd', text: 'Time! The battle ends on health left.' });
  }
  return events;
}

/* ---------------- The computer's side ---------------- */

/** How much a move is worth right now (ignoring cost). */
function worth(s: RtState, side: Side, m: MoveDef): number {
  const me = active(s.b, side);
  const foe = active(s.b, other(side));
  const hurt = me.hp / me.maxHp;
  if (m.kind === 'attack') {
    const eff = effectiveness(m.element, foe.element);
    return rtPower(m) * eff * (m.element === me.element ? 1.15 : 1) + (m.status && !foe.status ? 10 + 18 * m.status.chance : 0) + (m.signature ? 30 : 0);
  }
  if (m.kind === 'heal') return (hurt < 0.35 ? 200 : hurt < 0.6 ? 60 : 0) * Math.pow(RT_HEAL_FADE, s.healed?.[me.key] ?? 0);
  if (m.kind === 'energy') return me.buffs.focus ? 0 : 40;
  if (m.guardMove) return 0; // used as a reaction, below
  if (m.kind === 'buff') return me.buffs[m.buff!] ? 0 : hurt > 0.6 ? 70 : 25;
  return 0;
}

export function aiThink(s: RtState, rng: Rng = defaultRng, side: Side = 'them'): BattleEvent[] {
  s.ai.nextAt = s.t + 350 + rng() * 450;
  const me = active(s.b, side);
  if (!alive(me)) return [];
  const moves = allMoves(me);
  // React to a big move coming: Block, Dodge, Counter or Shield Wall, about half the time.
  const w = s.windup;
  if (w && w.side !== side && !w.reacted) {
    w.reacted = true;
    const guards = moves.filter((m) => m.guardMove && canRt(s, side, m));
    if (guards.length && rng() < 0.55) {
      const g = guards.sort((a, b) => rtCost(b) - rtCost(a))[0];
      s.ai.plan = undefined;
      return rtAct(s, side, { type: 'move', moveId: g.id }, rng);
    }
  }
  // Pick a goal: the best value for the energy, a little random so it isn't predictable.
  const planMove = s.ai.plan ? moves.find((m) => m.id === s.ai.plan) : undefined;
  if (!planMove || (planMove.signature && me.sigUsed) || worth(s, side, planMove) <= 0) {
    let best: MoveDef | undefined;
    let bestScore = 0;
    for (const m of moves) {
      if (m.signature && me.sigUsed) continue;
      const v = worth(s, side, m);
      if (v <= 0) continue;
      const score = (v / rtCost(m)) * (0.75 + rng() * 0.5);
      if (score > bestScore) {
        bestScore = score;
        best = m;
      }
    }
    s.ai.plan = best?.id;
  }
  const goal = moves.find((m) => m.id === s.ai.plan);
  if (goal && canRt(s, side, goal)) {
    s.ai.plan = undefined;
    return rtAct(s, side, { type: 'move', moveId: goal.id }, rng);
  }
  // Bar full but the goal still can't be used (asleep, or something odd): use the best thing it can.
  if (s.en[side] >= RT_MAX - 0.01) {
    const usable = moves.filter((m) => canRt(s, side, m) && worth(s, side, m) > 0).sort((a, b) => worth(s, side, b) - worth(s, side, a));
    if (usable[0]) return rtAct(s, side, { type: 'move', moveId: usable[0].id }, rng);
  }
  return [];
}

/** Plays a whole battle with the computer on both sides (balance tests). */
export function rtSimulate(b: Battle, rng: Rng = defaultRng): { state: RtState; seconds: number } {
  const s = rtStart(b);
  let meNext = 900;
  let n = 0;
  while (!s.b.over && n < 20000) {
    if ((s.b.choose ?? []).includes('me')) {
      const i = s.b.mine.findIndex((f) => alive(f));
      rtLead(s, i);
    }
    rtTick(s, 100, rng);
    if (s.t >= meNext && !s.b.over) {
      const save = s.ai;
      s.ai = (s as RtState & { aiMe?: RtState['ai'] }).aiMe ?? { nextAt: 0 };
      aiThink(s, rng, 'me');
      (s as RtState & { aiMe?: RtState['ai'] }).aiMe = s.ai;
      s.ai = save;
      meNext = s.t + 400;
    }
    n++;
  }
  return { state: s, seconds: s.t / 1000 };
}
