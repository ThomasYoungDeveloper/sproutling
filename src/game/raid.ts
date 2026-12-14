/**
 * The Frozen Titan: a legendary raid every player fights together (Wed Dec 16 to Sun Dec 20, 2026).
 * The shared health lives on the server (supabase raid_* functions). This file holds the rules the
 * phone needs: phases, attacks, the raid turn itself, egg tiers and the 2X XP window.
 */
import type { Element, GameState, OwnedPet, Rarity } from './types';
import { makeFighter, effectiveness } from './battle';
import { type MoveDef } from './stats';
import { SPECIES_BY_ID } from './species';
import { type Rng, defaultRng } from './random';

export const RAID_ID = 'frost26';
/** Used until the server answers (and offline). The server's times win. */
export const RAID_FALLBACK = {
  teaserAt: '2026-12-13T23:30:00Z',
  startsAt: '2026-12-16T13:00:00Z',
  endsAt: '2026-12-21T01:00:00Z',
};
export const BOSS_NAME = 'Glacier Oni';
export const RAID_TITLE = 'The Big Freeze';

export { DOUBLE_XP_DAYS, xpMult } from './raidDates';
import { localDayKey } from './raidDates';

export type RaidPhase = 'before' | 'teaser' | 'ice' | 'fight' | 'fallen' | 'over';

export interface RaidStatus {
  id: string;
  title: string;
  teaserAt: string;
  startsAt: string;
  endsAt: string;
  iceMax: number;
  iceDmg: number;
  bossMax: number;
  bossDmg: number;
  brokeAt: string | null;
  fellAt: string | null;
  stepsPerDmg: number;
  dailyGoal: number;
  todaySteps: number;
  weak: boolean;
  players: number;
  top: { name: string; dmg: number; me: boolean }[];
  feed: { name: string; dmg: number; kind: 'steps' | 'attack'; at: string; me: boolean }[];
  away: number;
  awayN: number;
  now: string;
  me: null | {
    steps: number;
    dmg: number;
    attacksUsed: number;
    bestHit: number;
    dayAttacks: number;
    daySteps: number;
    struckAt: string | null;
    eggTier: EggTier | 'none' | null;
  };
}

export function raidPhase(st: Pick<RaidStatus, 'teaserAt' | 'startsAt' | 'endsAt' | 'brokeAt' | 'fellAt'> | null, now = Date.now()): RaidPhase {
  const s = st ?? { ...RAID_FALLBACK, brokeAt: null, fellAt: null };
  if (now < Date.parse(s.teaserAt)) return 'before';
  if (now < Date.parse(s.startsAt)) return 'teaser';
  if (s.fellAt) return 'fallen';
  if (now >= Date.parse(s.endsAt)) return 'over';
  return s.brokeAt ? 'fight' : 'ice';
}

/** Days until the event starts (for the teaser), at least 1. */
export const daysUntil = (iso: string, now = Date.now()) => Math.max(1, Math.ceil((Date.parse(iso) - now) / 86_400_000));

/* ---------------- Attacks: you walk to earn them ---------------- */
export const STEPS_PER_ATTACK = 2000;
export const MAX_ATTACKS_PER_DAY = 8;
export const attacksEarned = (daySteps: number) => Math.min(MAX_ATTACKS_PER_DAY, 1 + Math.floor(Math.max(0, daySteps) / STEPS_PER_ATTACK));
export const attacksReady = (me: RaidStatus['me'], daySteps: number) =>
  Math.max(0, attacksEarned(Math.max(daySteps, me?.daySteps ?? 0)) - (me?.dayAttacks ?? 0));
/** Steps until the next attack (0 when you're at today's cap). */
export function stepsToNextAttack(daySteps: number) {
  if (attacksEarned(daySteps) >= MAX_ATTACKS_PER_DAY) return 0;
  return STEPS_PER_ATTACK - (Math.max(0, daySteps) % STEPS_PER_ATTACK);
}

/** Each day the Oni is weak to a different type, so players bring different sprites. */
const WEAK_BY_DAY: Element[] = ['ember', 'spark', 'stone', 'ember', 'toxic', 'spark'];
export function weakToday(startsAt: string, now = Date.now()): Element {
  const d = Math.max(0, Math.floor((now - Date.parse(startsAt)) / 86_400_000));
  return WEAK_BY_DAY[d % WEAK_BY_DAY.length];
}

/* ---------------- Titan Eggs ---------------- */
export type EggTier = 'bronze' | 'silver' | 'gold';
export const EGG_TIERS: { tier: EggTier; label: string; steps: number; attacks: number; prize: string }[] = [
  { tier: 'bronze', label: 'Bronze', steps: 10000, attacks: 0, prize: 'Common or Uncommon, small chance of a surprise' },
  { tier: 'silver', label: 'Silver', steps: 25000, attacks: 5, prize: 'Rare, or a surprise' },
  { tier: 'gold', label: 'Gold', steps: 50000, attacks: 15, prize: 'Epic, or a surprise' },
];
/** The tier you're on track for right now (what the server will give you). */
export function tierFor(steps: number, attacks: number): EggTier | null {
  let best: EggTier | null = null;
  for (const t of EGG_TIERS) if (steps >= t.steps && attacks >= t.attacks) best = t.tier;
  return best;
}
export const BABY_TITAN = 'p69';
/** Chance a Titan Egg hatches a Baby Titan instead, by tier. */
export const BABY_TITAN_CHANCE: Record<EggTier, number> = { bronze: 0.1, silver: 0.25, gold: 0.5 };

/** Adds a Titan Egg: it always hatches in the Glacier skin, and its tier sets how rare the sprite is. */
export function addTitanEgg(s: GameState, tier: EggTier, rng: Rng = defaultRng): GameState {
  const rarity: Rarity = tier === 'gold' ? 'epic' : tier === 'silver' ? 'rare' : rng() < 0.5 ? 'common' : 'uncommon';
  const species = rng() < BABY_TITAN_CHANCE[tier] ? BABY_TITAN : undefined;
  const egg = { id: 'titan-' + Math.floor(rng() * 1e9).toString(36) + Date.now().toString(36), rarity, stepsWalked: 0, incubating: false, foundOn: localDayKey(), skin: 'glacier' as const, titan: tier, ...(species ? { species } : {}) };
  return { ...s, eggs: [...s.eggs, egg] };
}

/* ---------------- The raid turn ---------------- */
/** Moves per raid turn. */
export const TURN_MOVES = 6;
/** The Oni acts after this many of your moves. */
export const CHARGE_EVERY = 3;
export type BossMove = 'slam' | 'blizzard' | 'roar' | 'freeze';
export const BOSS_MOVES: Record<BossMove, { name: string; text: string }> = {
  slam: { name: 'Glacier Slam', text: 'hit one sprite hard' },
  blizzard: { name: 'Blizzard Breath', text: 'hit your whole team' },
  roar: { name: 'Frozen Roar', text: 'your team hits softer' },
  freeze: { name: 'Deep Freeze', text: 'froze a sprite' },
};

export interface RaidSprite {
  key: string;
  petId: string;
  name: string;
  speciesId: string;
  shiny?: boolean;
  skin?: OwnedPet['skin'];
  element: Element;
  hp: number;
  maxHp: number;
  atk: number;
  moves: MoveDef[];
  frozen: boolean;
}
export interface RaidHit {
  dmg: number;
  crit: boolean;
  superEff: boolean;
  combo: number;
}
export interface RaidTurn {
  team: RaidSprite[];
  active: number;
  movesLeft: number;
  charge: number;
  shield: boolean;
  roar: number;
  rally: number;
  combo: number;
  lastHitElement: Element | 'normal' | null;
  total: number;
  best: number;
  weak: Element;
  log: string[];
  last?: { hit?: RaidHit; boss?: { move: BossMove; dmg: number; target?: string } };
  done: boolean;
  knocked: string[];
}

export function startTurn(pets: OwnedPet[], weak: Element, opts: { struck?: boolean; frostbitten?: string[] } = {}): RaidTurn {
  const team = pets
    .filter((p) => !(opts.frostbitten ?? []).includes(p.id))
    .slice(0, 3)
    .map((p, i) => {
      const f = makeFighter(p, `m${i}`);
      const maxHp = f.maxHp;
      return {
        key: f.key, petId: p.id, name: f.nickname, speciesId: p.speciesId, shiny: p.shiny, skin: p.skin, element: f.element,
        maxHp, hp: opts.struck ? Math.round(maxHp * 0.8) : maxHp, atk: f.stats.atk,
        moves: f.moves.filter((m) => m.kind === 'attack' || (m.power ?? 0) > 0).slice(0, 2),
        frozen: false,
      };
    });
  return { team, active: 0, movesLeft: TURN_MOVES, charge: 0, shield: false, roar: 0, rally: 0, combo: 0, lastHitElement: null, total: 0, best: 0, weak, log: [], done: team.length === 0, knocked: [] };
}

const BASIC: MoveDef = { id: 'raid-strike', name: 'Strike', emoji: '', element: 'normal', kind: 'attack', cost: 0, power: 40 } as MoveDef;
export const movesFor = (sp: RaidSprite): MoveDef[] => (sp.moves.length ? sp.moves : [BASIC]);

/** How strongly a move hits the Oni today. */
export function typeBonus(el: Element | 'normal', weak: Element): number {
  if (el === weak) return 1.6;
  if (el === 'normal') return 1;
  // The Oni is ice: whatever beats frost does well, frost itself does little.
  const e = effectiveness(el, 'frost');
  return e > 1 ? 1.3 : e < 1 ? 0.7 : 1;
}

export type TurnAction = { type: 'attack'; move: number } | { type: 'shield' } | { type: 'swap'; to: number } | { type: 'rally' };

/** One of your moves, then (every third move) the Oni's. Pure: returns the next turn state. */
export function act(t0: RaidTurn, a: TurnAction, rng: Rng = defaultRng): RaidTurn {
  if (t0.done) return t0;
  const t: RaidTurn = { ...t0, team: t0.team.map((x) => ({ ...x })), log: [...t0.log], last: {}, knocked: [...t0.knocked] };
  const me = t.team[t.active];
  if (a.type === 'swap') {
    if (a.to === t.active || !t.team[a.to] || t.team[a.to].hp <= 0) return t0;
    t.active = a.to;
    t.log.push(`${t.team[a.to].name} jumped in!`);
  } else if (a.type === 'shield') {
    t.shield = true;
    t.combo = 0;
    t.log.push(`${me.name} braced for its attack.`);
  } else if (a.type === 'rally') {
    t.rally = 2;
    t.combo = 0;
    t.log.push(`${me.name} rallied the team: harder hits for 2 moves!`);
  } else {
    if (me.frozen) {
      t.log.push(`${me.name} is frozen solid and can't move!`);
      me.frozen = false;
    } else {
      const mv = movesFor(me)[a.move] ?? movesFor(me)[0];
      const el = mv.element;
      const bonus = typeBonus(el, t.weak);
      const superEff = bonus > 1;
      t.combo = superEff && t.lastHitElement === el ? t.combo + 1 : superEff ? 1 : 0;
      t.lastHitElement = el;
      const crit = rng() < 0.15;
      const comboMult = 1 + Math.max(0, t.combo - 1) * 0.15;
      const raw = (mv.power ?? 40) * (0.6 + me.atk / 40) * bonus * (crit ? 1.5 : 1) * comboMult * (t.roar > 0 ? 0.7 : 1) * (t.rally > 0 ? 1.25 : 1) * (0.9 + rng() * 0.2);
      const dmg = Math.max(1, Math.round(raw));
      t.total += dmg;
      t.best = Math.max(t.best, dmg);
      t.last = { hit: { dmg, crit, superEff, combo: t.combo } };
      t.log.push(`${me.name} used ${mv.name}: -${dmg}${crit ? ' (critical!)' : superEff ? ' (super effective!)' : ''}`);
    }
    if (t.roar > 0) t.roar--;
    if (t.rally > 0) t.rally--;
  }
  t.movesLeft--;
  t.charge++;
  if (t.charge >= CHARGE_EVERY) {
    t.charge = 0;
    bossAct(t, rng);
  }
  if (t.movesLeft <= 0 || t.team.every((x) => x.hp <= 0)) t.done = true;
  return t;
}

function bossAct(t: RaidTurn, rng: Rng) {
  const alive = t.team.filter((x) => x.hp > 0);
  if (!alive.length) return;
  const r = rng();
  const move: BossMove = r < 0.38 ? 'slam' : r < 0.7 ? 'blizzard' : r < 0.85 ? 'roar' : 'freeze';
  const shield = t.shield;
  t.shield = false;
  if (move === 'slam') {
    const target = alive[Math.floor(rng() * alive.length)];
    const dmg = Math.round(target.maxHp * 0.55 * (shield ? 0.3 : 1));
    target.hp = Math.max(0, target.hp - dmg);
    t.last = { ...t.last, boss: { move, dmg, target: target.name } };
    t.log.push(`Glacier Slam! ${target.name} took ${dmg}${shield ? ' (blocked most of it)' : ''}.`);
  } else if (move === 'blizzard') {
    let dmg = 0;
    for (const x of alive) {
      dmg = Math.round(x.maxHp * 0.22 * (shield ? 0.5 : 1));
      x.hp = Math.max(0, x.hp - dmg);
    }
    t.last = { ...t.last, boss: { move, dmg } };
    t.log.push(`Blizzard Breath! Your whole team took ${dmg} each.`);
  } else if (move === 'roar') {
    t.roar = shield ? 1 : 2;
    t.last = { ...t.last, boss: { move, dmg: 0 } };
    t.log.push('Frozen Roar! Your team hits softer for a bit.');
  } else {
    const target = alive[Math.floor(rng() * alive.length)];
    if (!shield) target.frozen = true;
    t.last = { ...t.last, boss: { move, dmg: 0, target: target.name } };
    t.log.push(shield ? 'Deep Freeze! Your shield stopped it.' : `Deep Freeze! ${target.name} is frozen for a move.`);
  }
  for (const x of t.team) if (x.hp <= 0 && !t.knocked.includes(x.petId)) t.knocked.push(x.petId);
  if (t.team[t.active].hp <= 0) {
    const next = t.team.findIndex((x) => x.hp > 0);
    if (next >= 0) {
      t.log.push(`${t.team[t.active].name} is knocked out! ${t.team[next].name} jumps in.`);
      t.active = next;
    }
  }
}

/** Frostbite: a sprite knocked out in a raid sits out until you walk this many more steps. */
export const FROSTBITE_STEPS = 1000;

export const speciesName = (id: string) => SPECIES_BY_ID[id]?.name ?? 'Sprite';
