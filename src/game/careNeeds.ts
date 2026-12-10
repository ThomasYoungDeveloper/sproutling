import type { GameState } from './types';
import * as A from './actions';
import { addFriendship } from './friendship';

/**
 * Care needs: every so often a need pops up over your sprite (hungry, stinky, sleepy, bored,
 * wants a pet, wants a walk, sometimes sick). Filling one pays coins and friendship.
 * A sprite left alone never gets worse: a need just waits. After a few hours it shows "Mad",
 * which clears the moment you help.
 */

export type NeedKind = 'hungry' | 'stinky' | 'sleepy' | 'bored' | 'pet' | 'walk' | 'sick';
export type Status = NeedKind | 'mad' | 'napping' | 'happy' | 'loved' | 'proud';

export interface Need {
  kind: NeedKind;
  /** When it popped up. */
  at: number;
  /** Walk only: today's steps when it started. */
  base?: number;
}

export interface CareNeedState {
  needs: Need[];
  /** When the next need can pop up. */
  nextAt: number;
  /** Today's date key, and how many needs paid coins today. */
  day: string;
  paid: number;
  done: number;
  /** Coins earned from care today. */
  earned?: number;
  /** Napping until this time (cures Sleepy and Sick when it ends). */
  napUntil?: number;
  /** The last need filled, for the short Happy / Loved / Proud glow. */
  last?: { kind: NeedKind; at: number };
  /** Starter medicine has been handed out. */
  starter?: boolean;
  /** Poops in the yard, poops on the way after a meal, and poops popped for coins today. */
  poops?: Poop[];
  poopsDue?: number[];
  poopsPaid?: number;
}

export type PoopKind = 'plain' | 'gold' | 'diamond';
export interface Poop {
  id: string;
  kind: PoopKind;
  at: number;
  /** Where in the yard, 0..1 across and down the lawn. */
  x: number;
  y: number;
  /** Already made the sprite Sick once. */
  sickened?: boolean;
}

export const NEED_COINS = 5;
export const WALK_COINS = 15;
export const PAID_PER_DAY = 8;
export const MAX_NEEDS = 2;
export const WALK_STEPS = 500;
export const NAP_MS = 5 * 60_000;
export const MAD_MS = 3 * 60 * 60_000;
export const GLOW_MS = 10 * 60_000;
export const MEDICINE = 'medicine';
export const MEDICINE_PRICE = 15;
/** Needs only pop up while people are usually awake (local time). */
export const WAKE_HOUR = 8;
export const SLEEP_HOUR = 22;

export const MAX_POOPS = 8;
export const POOPS_PAID_PER_DAY = 12;
export const POOP_LIFE_MS = 24 * 60 * 60_000;
export const POOP_FLIES_MS = 3 * 60 * 60_000;
export const POOP_SICK_MS = 5 * 60 * 60_000;
export const GOLD_CHANCE = 1 / 50;
export const DIAMOND_CHANCE = 1 / 100;
const POOP_RANGE: Record<PoopKind, [number, number]> = { plain: [4, 9], gold: [250, 500], diamond: [500, 1000] };

const GAP_MIN = 30 * 60_000;
const GAP_MAX = 45 * 60_000;

export const NEED_INFO: Record<NeedKind, { label: string; fix: string; action: string }> = {
  hungry: { label: 'Hungry', fix: 'Feed', action: 'Feed' },
  stinky: { label: 'Stinky', fix: 'A bath', action: 'Bath time' },
  sleepy: { label: 'Sleepy', fix: 'A nap', action: 'Tuck in' },
  bored: { label: 'Bored', fix: 'Play ball', action: 'Play' },
  pet: { label: 'Wants a pet', fix: 'Pet', action: 'Pet' },
  walk: { label: 'Wants a walk', fix: `Walk ${WALK_STEPS} steps`, action: 'Walk' },
  sick: { label: 'Sick', fix: 'Medicine or a nap', action: 'Help' },
};

const WEIGHTS: [NeedKind, number][] = [['hungry', 5], ['stinky', 4], ['bored', 4], ['pet', 3], ['sleepy', 3], ['walk', 3], ['sick', 1]];

/** A small deterministic random number from a time and a salt, so tests can predict needs. */
function rand(seed: number): number {
  let x = Math.floor(seed) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export const awake = (now: number) => {
  const h = new Date(now).getHours();
  return h >= WAKE_HOUR && h < SLEEP_HOUR;
};

export function careOf(s: GameState): CareNeedState {
  const day = A.todayKey(s);
  const c = s.careNeeds;
  if (!c) return { needs: [], nextAt: 0, day, paid: 0, done: 0 };
  return c.day === day ? c : { ...c, day, paid: 0, done: 0, earned: 0, poopsPaid: 0 };
}

const put = (s: GameState, c: CareNeedState): GameState => ({ ...s, careNeeds: c });

function pick(c: CareNeedState, now: number): NeedKind {
  const taken = new Set(c.needs.map((n) => n.kind));
  const open = WEIGHTS.filter(([k]) => !taken.has(k));
  const total = open.reduce((a, [, w]) => a + w, 0);
  let r = rand(now) * total;
  for (const [k, w] of open) {
    if ((r -= w) < 0) return k;
  }
  return open[0][0];
}

/**
 * Bring care up to date: hand out starter medicine, finish a walk or a nap, and pop up a new
 * need when it's time (only while awake, at most two at once).
 */
export function tickNeeds(s: GameState, now = Date.now()): GameState {
  // Care needs and poops were retired with the garden update.
  if (true as boolean) return s.careNeeds ? { ...s, careNeeds: undefined } : s;
  let c = careOf(s);
  let next = s;
  if (!c.starter) {
    next = { ...next, items: { ...next.items, [MEDICINE]: (next.items[MEDICINE] ?? 0) + 2 } };
    c = { ...c, starter: true };
  }
  const steps = A.today(next).steps;
  const walk = c.needs.find((n) => n.kind === 'walk');
  if (walk && steps - (walk.base ?? steps) >= WALK_STEPS) {
    next = put(next, c);
    next = completeNeed(next, 'walk', now);
    c = careOf(next);
  }
  if (c.napUntil && now >= c.napUntil) {
    next = put(next, { ...c, napUntil: undefined });
    for (const k of ['sleepy', 'sick'] as const) if (careOf(next).needs.some((n) => n.kind === k)) next = completeNeed(next, k, now);
    c = careOf(next);
  }
  c = tickPoops(c, now);
  if (now >= c.nextAt && c.needs.length < MAX_NEEDS && awake(now) && !c.napUntil) {
    const kind = pick(c, now);
    const need: Need = kind === 'walk' ? { kind, at: now, base: steps } : { kind, at: now };
    c = { ...c, needs: [...c.needs, need], nextAt: now + GAP_MIN + rand(now + 7) * (GAP_MAX - GAP_MIN) };
  } else if (c.nextAt === 0) {
    c = { ...c, nextAt: now };
  }
  if (next === s && JSON.stringify(c) === JSON.stringify(s.careNeeds)) return s;
  return put(next, c);
}

/** Fill a need: coins (up to the daily limit), friendship, and the day's XP boost. */
export function completeNeed(s: GameState, kind: NeedKind, now = Date.now()): GameState {
  const c = careOf(s);
  if (!c.needs.some((n) => n.kind === kind)) return s;
  const pays = c.paid < PAID_PER_DAY;
  const coins = pays ? (kind === 'walk' ? WALK_COINS : NEED_COINS) : 0;
  let next = put({ ...s, coins: s.coins + coins }, {
    ...c,
    needs: c.needs.filter((n) => n.kind !== kind),
    paid: c.paid + (pays ? 1 : 0),
    earned: (c.earned ?? 0) + coins,
    done: c.done + 1,
    last: { kind, at: now },
    // A need just filled: the next one can come along a bit sooner if none are waiting.
    nextAt: c.needs.length <= 1 ? Math.min(c.nextAt, now + GAP_MIN) : c.nextAt,
  });
  next = A.updateToday(next, (d) => ({ ...d, care: { ...d.care, needs: (d.care?.needs ?? 0) + 1 } }));
  if (s.activePetId) next = addFriendship(next, s.activePetId, 1);
  return next;
}

export function hasNeed(s: GameState, kind: NeedKind) {
  return careOf(s).needs.some((n) => n.kind === kind);
}

/** Tuck in for a nap (Sleepy or Sick). */
export function startNap(s: GameState, now = Date.now()): GameState {
  const c = careOf(s);
  if (c.napUntil || !c.needs.some((n) => n.kind === 'sleepy' || n.kind === 'sick')) return s;
  return put(s, { ...c, napUntil: now + NAP_MS });
}

export function wakeUp(s: GameState): GameState {
  return put(s, { ...careOf(s), napUntil: undefined });
}

/** Medicine cures Sick right away. */
export function giveMedicine(s: GameState, now = Date.now()): GameState {
  if (!hasNeed(s, 'sick') || (s.items[MEDICINE] ?? 0) < 1) return s;
  return completeNeed({ ...s, items: { ...s.items, [MEDICINE]: s.items[MEDICINE] - 1 } }, 'sick', now);
}

export function buyMedicine(s: GameState): GameState {
  if (s.coins < MEDICINE_PRICE) return s;
  return { ...s, coins: s.coins - MEDICINE_PRICE, items: { ...s.items, [MEDICINE]: (s.items[MEDICINE] ?? 0) + 1 } };
}

/** Time a need has waited, counting only waking hours (so nobody wakes up to a Mad sprite). */
export function wokeWait(from: number, now: number): number {
  let t = from, total = 0;
  const step = 15 * 60_000;
  while (t < now) {
    const end = Math.min(now, t + step);
    if (awake(t)) total += end - t;
    t = end;
  }
  return total;
}

/** What the sprite is showing right now. */
export function statusOf(s: GameState, now = Date.now()): Status | null {
  const c = careOf(s);
  if (c.napUntil && now < c.napUntil) return 'napping';
  if (c.needs.length) {
    const oldest = c.needs.reduce((a, b) => (a.at <= b.at ? a : b));
    if (wokeWait(oldest.at, now) >= MAD_MS) return 'mad';
    return oldest.kind;
  }
  if (c.last && now - c.last.at < GLOW_MS) return c.last.kind === 'walk' ? 'proud' : c.last.kind === 'pet' ? 'loved' : 'happy';
  return null;
}

/** Steps toward an open walk need, or null. */
export function walkProgress(s: GameState): { done: number; goal: number } | null {
  const w = careOf(s).needs.find((n) => n.kind === 'walk');
  if (!w) return null;
  return { done: Math.max(0, Math.min(WALK_STEPS, A.today(s).steps - (w.base ?? 0))), goal: WALK_STEPS };
}

export const STATUS_LABEL: Record<Status, string> = {
  hungry: 'Hungry', stinky: 'Stinky', sleepy: 'Sleepy', bored: 'Bored', pet: 'Wants a pet', walk: 'Wants a walk', sick: 'Sick',
  mad: 'Mad', napping: 'Napping', happy: 'Happy', loved: 'Loved', proud: 'Proud',
};

/* ---------- Poops ---------- */

/** After a meal: 1 or 2 poops show up over the next couple of hours. */
export function afterMeal(s: GameState, now = Date.now()): GameState {
  const c = careOf(s);
  const n = rand(now + 11) < 0.5 ? 1 : 2;
  const due = Array.from({ length: n }, (_, i) => now + (30 + rand(now + 23 + i) * 120) * 60_000);
  return put(s, { ...c, poopsDue: [...(c.poopsDue ?? []), ...due].slice(-6) });
}

export function poopKindFor(seed: number): PoopKind {
  const r = rand(seed + 101);
  return r < DIAMOND_CHANCE ? 'diamond' : r < DIAMOND_CHANCE + GOLD_CHANCE ? 'gold' : 'plain';
}

/** How many coins a poop is worth (decided when it appears, so it can't be re-rolled). */
export function poopValue(p: Poop): number {
  const [lo, hi] = POOP_RANGE[p.kind];
  return lo + Math.floor(rand(p.at + Number(p.id.replace(/\D/g, '').slice(-6) || 0)) * (hi - lo + 1));
}

/** Drop due poops into the yard (oldest goes when full), fade ones older than a day, and make the sprite Sick from one left too long. */
export function tickPoops(c: CareNeedState, now: number): CareNeedState {
  let poops = (c.poops ?? []).filter((p) => now - p.at < POOP_LIFE_MS);
  const due = (c.poopsDue ?? []).filter((t) => t <= now).sort((a, b) => a - b);
  for (const t of due) {
    const id = `p${Math.floor(t)}`;
    poops = [...poops, { id, kind: poopKindFor(t), at: t, x: rand(t + 3), y: rand(t + 5) }];
    if (poops.length > MAX_POOPS) poops = poops.slice(poops.length - MAX_POOPS);
  }
  let needs = c.needs;
  const stale = poops.find((p) => !p.sickened && wokeWait(p.at, now) >= POOP_SICK_MS);
  if (stale && !needs.some((n) => n.kind === 'sick')) {
    needs = [...needs, { kind: 'sick', at: now }];
    poops = poops.map((p) => (p.id === stale.id ? { ...p, sickened: true } : p));
  }
  return { ...c, poops, needs, poopsDue: (c.poopsDue ?? []).filter((t) => t > now) };
}

/** Pop a poop: coins (up to the daily limit) and it's gone. */
export function popPoop(s: GameState, id: string): { state: GameState; coins: number } {
  const c = careOf(s);
  const p = (c.poops ?? []).find((q) => q.id === id);
  if (!p) return { state: s, coins: 0 };
  const paidSoFar = c.poopsPaid ?? 0;
  const coins = paidSoFar < POOPS_PAID_PER_DAY ? poopValue(p) : 0;
  const next = put({ ...s, coins: s.coins + coins }, { ...c, poops: (c.poops ?? []).filter((q) => q.id !== id), poopsPaid: paidSoFar + (coins ? 1 : 0) });
  return { state: next, coins };
}

/** Flies and stink once a poop has sat a few waking hours; faded near the end of its day. */
export const poopFlies = (p: Poop, now: number) => wokeWait(p.at, now) >= POOP_FLIES_MS;
export const poopFading = (p: Poop, now: number) => now - p.at >= POOP_LIFE_MS - 4 * 60 * 60_000;
