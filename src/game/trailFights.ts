import { localDayKey, xpMult } from './raidDates';
import { addCharm, rollCharm } from './charms';
import type { ChestKind, GameState, Rarity } from './types';
import * as A from './actions';
import * as B from './battle';
import * as H from './hp';
import { levelFor } from './scoring';
import { SPECIES } from './species';
import { pickOne, seededRng, type Rng } from './random';
import { buddyOf } from './friendship';
import { STOP_EVERY, TRAIL_FIGHTS, trailToday, type TrailId } from './trails';
import { WILD_STRENGTH } from './expedition';
import type { Moment } from './adventure';
import { unlocked } from './unlocks';

/**
 * Adventure fights (trips merged into the daily walk).
 * - Your walk buddy meets the trail's wild sprites as your steps add up and fights them on its own,
 *   with its real HP. A knockout ends its fighting for the day (it still finds things).
 * - Forks at stops 1 to 3: safe (a sure +40 coins) or risky (two extra fights; win both for a
 *   chance at a Rare egg). No pick after an hour means safe.
 * - The Trail Guardian waits at 10,000 steps: the one fight you play yourself, for a Gold chest.
 */

export const FORK_SAFE_COINS = 40;
export const FORK_AUTO_MS = 60 * 60 * 1000;
export const FORK_RARE_EGG_CHANCE = 35;
export const FIGHT_COINS: [number, number] = [6, 14];
export const FIGHT_XP = 12;
export const GUARDIAN_AT = 10_000;

export type ForkChoice = 'safe' | 'risky';
export interface Fork { n: number; openedAt: number; choice?: ForkChoice; auto?: boolean }
export interface Guardian { trail: TrailId; speciesId: string; level: number; won?: boolean; chest?: ChestKind; helper?: string }

/** Harder trails have a tougher Guardian and better loot: 1 for the easy trails, 2 for Caves and the Shrine, 3 for Moon Mountain. */
export const GUARDIAN_TIER: Record<TrailId, 1 | 2 | 3> = { meadow: 1, beach: 1, forest: 1, caves: 2, shrine: 2, mountain: 3 };
export const GUARDIAN_LOOT: Record<1 | 2 | 3, { chest: ChestKind; coins: number; crystal: number; rareCharm: number; egg: number; behindChance: number; behind: [ChestKind, number][] }> = {
  // Chest rework (Dec 21): every Guardian pays one Silver chest; harder trails pay more coins, charms and eggs.
  1: { chest: 'silver', coins: 60, crystal: 0, rareCharm: 0, egg: 0, behindChance: 0, behind: [['silver', 100]] },
  2: { chest: 'silver', coins: 120, crystal: 1, rareCharm: 34, egg: 0, behindChance: 0, behind: [['silver', 100]] },
  3: { chest: 'silver', coins: 200, crystal: 1, rareCharm: 100, egg: 25, behindChance: 0, behind: [['silver', 100]] },
};
export const GUARDIAN_CHEST_CHANCE = GUARDIAN_LOOT[1].behindChance;
export const tierOf = (trail: TrailId) => GUARDIAN_TIER[trail] ?? 1;

/** Some days a chest waits on the far side of the Guardian: which one (if any) for this trail's tier. */
export function guardianChest(rng: Rng, tier: 1 | 2 | 3 = 1): ChestKind | undefined {
  const t = GUARDIAN_LOOT[tier];
  if (rng() * 100 >= t.behindChance) return undefined;
  let r = rng() * 100;
  for (const [k, w] of t.behind) { if (r < w) return k; r -= w; }
  return t.behind[t.behind.length - 1][0];
}

/** What beating today's Guardian pays, in words for the banner and the result screen. */
export function guardianRewards(trail: TrailId): string[] {
  const t = GUARDIAN_LOOT[tierOf(trail)];
  const out = [`${t.chest === 'rainbow' ? 'Rainbow' : t.chest === 'gold' ? 'Gold' : 'Silver'} chest`, t.rareCharm >= 100 ? 'Rare Move Charm' : t.rareCharm > 0 ? 'Move Charm (1 in 3 rare)' : 'Move Charm', `${t.coins} coins`];
  if (t.crystal) out.push('Training Crystal');
  if (t.egg) out.push(`${t.egg}% Rare egg`);
  return out;
}

export interface PlannedFight { id: string; at: number; fork?: number }

/** Today's fights on the trail: spread across the walk, plus two after each risky fork. */
export function planTrailFights(day: string, trail: TrailId, forks: Fork[]): PlannedFight[] {
  const rng = seededRng(`trailfights:${day}:${trail}`);
  const n = TRAIL_FIGHTS[trail].fights;
  const out: PlannedFight[] = [];
  for (let i = 0; i < n; i++) {
    // Each fight sits in its own slice of the walk (500 to 9,500 steps), at a random spot inside it.
    const lo = 500 + (9000 / n) * i;
    out.push({ id: `t${i}`, at: Math.round(lo + rng() * (9000 / n) * 0.8) });
  }
  for (const f of forks) {
    if (f.choice !== 'risky') continue;
    out.push({ id: `f${f.n}a`, at: f.n * STOP_EVERY + 700, fork: f.n }, { id: `f${f.n}b`, at: f.n * STOP_EVERY + 1700, fork: f.n });
  }
  return out.sort((a, b) => a.at - b.at);
}

function foeFor(trail: TrailId, buddyLv: number, i: number, rng: Rng) {
  const cfg = TRAIL_FIGHTS[trail];
  const pool = SPECIES.filter((x) => cfg.elements.includes(x.element) && (x.rarity === 'common' || x.rarity === 'uncommon' || (cfg.level >= 6 && x.rarity === 'rare')));
  const sp = pickOne(pool.length ? pool : SPECIES, rng);
  // Foes match the trail, a little below your buddy: strong buddies breeze through easy trails.
  const level = Math.max(1, Math.min(buddyLv, cfg.level + Math.floor(i / 2)) - 1);
  return { ...B.wildTeam([level], rng)[0], id: `tw${i}${sp.id}`, speciesId: sp.id, nickname: `Wild ${sp.name}`, train: {} } as B.PetLike;
}

/** One auto-fight: your buddy (at its saved HP) against a wild sprite at part strength. */
export function fightOnce(s: GameState, petId: string, foe: B.PetLike, rng: Rng): { won: boolean; hpAfter: number } {
  const pet = s.pets.find((p) => p.id === petId)!;
  const setup = B.myBattleSetup(s);
  const b0 = B.startBattle([pet], [foe], setup.buffs, { care: setup.care, streak: setup.streak });
  const t = b0.theirs[0];
  const foeHp = Math.max(1, Math.round(t.maxHp * WILD_STRENGTH));
  const b = { ...b0, mine: [H.atSavedHp(b0.mine[0], H.hpPct(pet))], theirs: [{ ...t, maxHp: foeHp, hp: foeHp }] };
  const end = B.simulate(b, rng).battle;
  const f = end.mine[0];
  const won = end.over === 'win';
  const hp = f.maxHp ? Math.round((Math.max(0, f.hp) / f.maxHp) * 100) : 0;
  return { won, hpAfter: won ? Math.max(1, hp) : 0 };
}

type WF = NonNullable<GameState['walkFinds']>;

/** Forks still waiting for a pick (the newest open one is the one to show). */
export const openFork = (s: GameState): Fork | undefined => (s.walkFinds?.day === A.todayKey(s) ? (s.walkFinds.forks ?? []).find((f) => !f.choice) : undefined);

/** Pick a fork. Safe pays right away; risky adds two fights after that stop. */
export function chooseFork(s: GameState, n: number, choice: ForkChoice, auto = false): GameState {
  const w = s.walkFinds;
  if (!w || w.day !== A.todayKey(s)) return s;
  const forks = w.forks ?? [];
  const f = forks.find((x) => x.n === n);
  if (!f || f.choice) return s;
  const nextForks = forks.map((x) => (x.n === n ? { ...x, choice, ...(auto ? { auto: true } : {}) } : x));
  const log = [...(w.log ?? [])];
  let coins = s.coins;
  if (choice === 'safe') {
    coins += FORK_SAFE_COINS;
    log.push({ kind: 'fork', at: n * STOP_EVERY, n, choice, coins: FORK_SAFE_COINS } as Moment);
  } else {
    log.push({ kind: 'fork', at: n * STOP_EVERY, n, choice } as Moment);
  }
  return { ...s, coins, walkFinds: { ...w, forks: nextForks, log } };
}

/** Opens forks for newly reached stops 1 to 3 and the Guardian at 10,000 steps. */
export function openMilestones(s: GameState, stops: number, now: number): GameState {
  const w = s.walkFinds;
  if (!w || w.day !== A.todayKey(s)) return s;
  let forks = w.forks ?? [];
  for (let n = 1; n <= Math.min(3, stops); n++) if (!forks.some((f) => f.n === n)) forks = [...forks, { n, openedAt: now }];
  let guardian = w.guardian;
  const steps = A.today(s).steps;
  if (!guardian && steps >= GUARDIAN_AT) {
    const trail = trailToday(s);
    const rng = seededRng(`guardian:${w.day}:${trail}`);
    const cfg = TRAIL_FIGHTS[trail];
    const pool = SPECIES.filter((x) => cfg.elements.includes(x.element) && (x.rarity === 'rare' || x.rarity === 'epic'));
    const buddy = buddyOf(s);
    const lv = levelFor(buddy?.xp ?? 0);
    const speciesId = pickOne(pool.length ? pool : SPECIES, rng).id;
    const chest = guardianChest(seededRng(`gchest:${w.day}:${trail}`), tierOf(trail));
    // On Moon Mountain the Guardian brings a helper: a 2 vs 2 boss fight.
    const others = (pool.length ? pool : SPECIES).filter((x) => x.id !== speciesId);
    const helper = tierOf(trail) === 3 && others.length ? pickOne(others, rng).id : undefined;
    guardian = { trail, speciesId, level: Math.max(cfg.level + 1, lv + 1), ...(chest ? { chest } : {}), ...(helper ? { helper } : {}) };
  }
  return { ...s, walkFinds: { ...w, forks, ...(guardian ? { guardian } : {}) } };
}

/** Auto-picks safe on forks left for an hour, or whose stretch you've already walked past. */
export function autoForks(s: GameState, now: number): GameState {
  let next = s;
  const steps = A.today(s).steps;
  for (const f of s.walkFinds?.forks ?? []) {
    if (!f.choice && (now - f.openedAt >= FORK_AUTO_MS || steps >= (f.n + 1) * STOP_EVERY)) next = chooseFork(next, f.n, 'safe', true);
  }
  return next;
}

/**
 * Runs every planned fight your steps have reached that hasn't happened yet.
 * Each fight has its own fixed roll, so re-running never changes a result.
 */
export function runTrailFights(s: GameState): { state: GameState; moments: Moment[] } {
  const w = s.walkFinds;
  // Trail fights start once battles open (account level 3).
  if (!w || w.day !== A.todayKey(s) || !unlocked(s, 'battles')) return { state: s, moments: [] };
  const steps = A.today(s).steps;
  const trail = trailToday(s);
  const done = new Set(w.fightsDone ?? []);
  const plan = planTrailFights(w.day, trail, w.forks ?? []).filter((f) => f.at <= steps && !done.has(f.id));
  if (!plan.length) return { state: s, moments: [] };
  let next = s;
  const moments: Moment[] = [];
  const buddy = buddyOf(s);
  for (const f of plan) {
    done.add(f.id);
    const pet = buddy ? next.pets.find((p) => p.id === buddy.id) : undefined;
    // No buddy, or it's resting after a knockout: the fight simply doesn't happen.
    if (!pet || H.isKnockedOut(pet)) continue;
    const rng = seededRng(`tf:${w.day}:${trail}:${f.id}:${pet.id}`);
    const foe = foeFor(trail, levelFor(pet.xp), (w.fightsDone?.length ?? 0) + moments.length, rng);
    const r = fightOnce(next, pet.id, foe, rng);
    next = H.setHp(next, pet.id, r.hpAfter);
    let coins = 0;
    let xp = 0;
    if (r.won) {
      coins = FIGHT_COINS[0] + Math.floor(rng() * (FIGHT_COINS[1] - FIGHT_COINS[0] + 1));
      xp = (FIGHT_XP + TRAIL_FIGHTS[trail].level * 2) * xpMult(localDayKey());
      next = { ...next, coins: next.coins + coins, pets: next.pets.map((p) => (p.id === pet.id ? { ...p, xp: p.xp + xp } : p)) };
    }
    moments.push({ kind: 'fight', at: f.at, speciesId: foe.speciesId, name: foe.nickname, won: r.won, hpAfter: r.hpAfter, coins, xp, ...(f.fork ? { fork: f.fork } : {}) } as Moment);
    // Won both risky-fork fights: a chance at a Rare egg.
    if (f.fork && r.won && f.id.endsWith('b')) {
      const first = [...(w.log ?? []), ...moments].find((m) => m.kind === 'fight' && (m as { fork?: number }).fork === f.fork && m !== moments[moments.length - 1]);
      if (first && (first as { won: boolean }).won && rng() * 100 < FORK_RARE_EGG_CHANCE && !A.basketFull(next)) {
        const rarity: Rarity = 'rare';
        next = A.addEgg(next, rarity, rng).state;
        moments.push({ kind: 'egg', at: f.at, rarity } as Moment);
      }
    }
  }
  const nw = next.walkFinds!;
  return { state: { ...next, walkFinds: { ...nw, fightsDone: [...done], log: [...(nw.log ?? []), ...moments] } }, moments };
}

/** The Guardian, as an opponent for the battle screen. */
export function guardianOpponent(g: Guardian): B.PetLike {
  const sp = SPECIES.find((x) => x.id === g.speciesId) ?? SPECIES[0];
  const t: Record<string, number> = {};
  // Trained like a real sprite of its level, so it's a proper fight.
  const rng = seededRng(`gtrain:${g.speciesId}:${g.level}`);
  const stats = ['hp', 'atk', 'def', 'spd'];
  for (let k = 1; k < g.level; k++) {
    const st = stats[Math.floor(rng() * 4)];
    t[st] = (t[st] ?? 0) + 1;
  }
  return { ...B.wildTeam([g.level], rng)[0], id: `guardian${sp.id}`, speciesId: sp.id, nickname: `${sp.name} the Guardian`, train: t } as B.PetLike;
}

/** The whole Guardian side: the Guardian, plus its helper on Moon Mountain (a level below it). */
export function guardianTeam(g: Guardian): B.PetLike[] {
  const boss = guardianOpponent(g);
  if (!g.helper) return [boss];
  const sp = SPECIES.find((x) => x.id === g.helper) ?? SPECIES[0];
  const rng = seededRng(`ghelp:${g.helper}:${g.level}`);
  const lv = Math.max(1, g.level - 1);
  const t: Record<string, number> = {};
  const stats = ['hp', 'atk', 'def', 'spd'];
  for (let k = 1; k < lv; k++) { const st = stats[Math.floor(rng() * 4)]; t[st] = (t[st] ?? 0) + 1; }
  return [boss, { ...B.wildTeam([lv], rng)[0], id: `ghelper${sp.id}`, speciesId: sp.id, nickname: `${sp.name} the Helper`, train: t } as B.PetLike];
}

/** The chest behind today's Guardian, known from the start of the day (it only depends on the day and trail). */
export function guardianChestToday(s: GameState): ChestKind | undefined {
  const g = guardianToday(s);
  if (g) return g.chest;
  return guardianChest(seededRng(`gchest:${A.todayKey(s)}:${trailToday(s)}`), tierOf(trailToday(s)));
}

export const guardianToday = (s: GameState): Guardian | undefined => (s.walkFinds?.day === A.todayKey(s) ? s.walkFinds.guardian : undefined);

/** Beat the Guardian: its tier's loot once a day, plus the chest behind it on some days. */
export function winGuardian(s: GameState, rng: Rng = Math.random): GameState {
  const w = s.walkFinds;
  if (!w?.guardian || w.guardian.won || w.day !== A.todayKey(s)) return s;
  const t = GUARDIAN_LOOT[tierOf(w.guardian.trail)];
  let next = A.grantChest(s, t.chest, 'Beat the Trail Guardian', rng);
  next = addCharm(next, rollCharm(rng, { rare: rng() * 100 < t.rareCharm }));
  next = { ...next, coins: next.coins + t.coins };
  if (t.crystal) next = { ...next, items: { ...(next.items ?? {}), 'Training Crystal': (next.items?.['Training Crystal'] ?? 0) + t.crystal } };
  let egg = false;
  if (t.egg && rng() * 100 < t.egg && !A.basketFull(next)) { next = A.addEgg(next, 'rare', rng).state; egg = true; }
  // Chest rework: no second chest behind the Guardian any more.
  const nw = next.walkFinds ?? w;
  return { ...next, walkFinds: { ...nw, guardian: { ...w.guardian, won: true }, log: [...(nw.log ?? []), { kind: 'guardian', at: GUARDIAN_AT, speciesId: w.guardian.speciesId, ...(egg ? { egg: true } : {}) } as Moment] } };
}

export type { WF };
