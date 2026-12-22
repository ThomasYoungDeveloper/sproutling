import { unlocked } from './unlocks';
import type { ChestKind, GameState, Rarity } from './types';
import * as A from './actions';
import { pickWeighted, seededRng, type Rng } from './random';
import { WALK_FOODS, addFood } from './food';
import { addPotions } from './hp';
import { SPECIES } from './species';
import { levelFor } from './scoring';
import { toMoment } from './adventure';
import { SPECIES_BY_ID } from './species';
import { TRAIL_MODS, STOP_EVERY, STOP_REWARDS, SHRINE_COSMETIC_CHANCE, stopsReached, trailToday } from './trails';
import { grantCosmetic, rollChestCosmetic } from './cosmetics';
import { autoForks, openMilestones, runTrailFights } from './trailFights';
import type { Moment } from './adventure';
import { addFriendship, buddyOf, friendLevel, partnerOf, WALK_FRIEND } from './friendship';
import { archiveDay } from './journal';
import { FAVORITE_TREAT } from './bond';

/**
 * Walking finds: every 1,000 steps you walk, your pet might sniff out a chest.
 * With verified steps from Apple Health it can also dig up an egg.
 * Capped per day so finds stay special (and so typed-in steps can't farm them).
 */

export const FIND_EVERY = 1000;
export const MAX_FINDS_PER_DAY = 3;
export const CHEST_CHANCE = 12; // % per 1,000 steps
export const EGG_CHANCE = 2; // % per 1,000 verified steps
export const MAX_EGGS_PER_DAY = 1;
/** Food found while walking: its own roll, so it never takes the place of a chest or egg. */
export const FORAGE_CHANCE = 35; // % per 1,000 steps
export const MAX_FORAGE_PER_DAY = 0; // food was retired
const FOOD_ODDS: Partial<Record<Rarity, number>> = { common: 70, uncommon: 22, rare: 7, epic: 1 };

/** A Small Potion now and then (at most one a day). */
export const POTION_CHANCE = 8; // % per 1,000 steps
/** Wild pets that appear on walks. They wait until you open the app. */
export const WILD_CHANCE = 16; // % per 1,000 steps
export const MAX_WILD_PER_DAY = 3;
/** Little coin finds that make walks feel busier. */
export const COIN_CHANCE = 30; // % per 1,000 steps
export const MAX_COIN_FINDS_PER_DAY = 6;
export const MAX_SNACKS_PER_DAY = 0; // snacks were retired
const WILD_ODDS: Partial<Record<Rarity, number>> = { common: 55, uncommon: 30, rare: 12, epic: 3 };

export interface WildEncounter {
  id: string;
  speciesId: string;
  level: number;
  rarity: Rarity;
  at: number;
  /** Befriending progress (see bond.ts). */
  bond?: import('./bond').BondState;
}

const CHEST_ODDS: Partial<Record<ChestKind, number>> = { bronze: 80, silver: 18, gold: 2 };
const EGG_ODDS: Partial<Record<Rarity, number>> = { common: 60, uncommon: 30, rare: 9, epic: 1 };

export type WalkFind =
  | { kind: 'chest'; chest: ChestKind; at: number }
  | { kind: 'egg'; rarity: Rarity; at: number }
  | { kind: 'food'; foodId: string; at: number }
  | { kind: 'potion'; at: number }
  | { kind: 'wild'; wild: WildEncounter; at: number }
  | { kind: 'coins'; coins: number; at: number }
  | { kind: 'snack'; item: string; at: number; buddy?: boolean }
  | { kind: 'stop'; n: number; at: number; coins?: number; chest?: ChestKind };

export function walkFindsToday(s: GameState): { checked: number; found: number; foraged: number; potions: number; wild: number; eggs: number; coins: number; snacks: number; stops: number } {
  const w = s.walkFinds;
  return w && w.day === A.todayKey(s)
    ? { checked: w.checked, found: w.found, foraged: w.foraged ?? 0, potions: w.potions ?? 0, wild: w.wild ?? 0, eggs: w.eggs ?? 0, coins: w.coins ?? 0, snacks: w.snacks ?? 0, stops: w.stops ?? 0 }
    : { checked: 0, found: 0, foraged: 0, potions: 0, wild: 0, eggs: 0, coins: 0, snacks: 0, stops: 0 };
}

/** Wild pets waiting for you (from today and earlier, up to 3). */
export const pendingWild = (s: GameState): WildEncounter[] => s.wildPending ?? [];

function makeWild(s: GameState, rng: Rng, at: number): WildEncounter {
  const rarity = pickWeighted(WILD_ODDS as Record<Rarity, number>, rng);
  const pool = SPECIES.filter((x) => x.rarity === rarity);
  const sp = pool[Math.floor(rng() * pool.length)] ?? SPECIES[0];
  // Around your active pet's level: a little below for common pets, about even for rarer ones.
  const mine = levelFor((s.pets.find((p) => p.id === s.activePetId) ?? s.pets[0])?.xp ?? 0);
  const level = Math.max(1, mine - 1 + Math.floor(rng() * 2) - (rarity === 'common' || rarity === 'uncommon' ? 1 : 0));
  return { id: `w${A.todayKey(s)}-${at}`, speciesId: sp.id, level, rarity, at };
}

/**
 * Rolls once for each new 1,000 steps walked today. Returns the new state and what was found.
 * Each 1,000-step mark has its own fixed roll, so re-running never re-rolls (no luck farming).
 */
export function rollWalkFinds(s: GameState, verified: boolean, rngFor?: (mark: number) => Rng): { state: GameState; finds: WalkFind[] } {
  const day = A.todayKey(s);
  const steps = A.today(s).steps;
  let { checked, found, foraged, potions, wild, eggs, coins, snacks, stops } = walkFindsToday(s);
  const target = Math.floor(steps / FIND_EVERY);
  if (target <= checked) return { state: s, finds: [] };
  // A new day: yesterday's walk becomes a journal page first.
  let next = s.walkFinds && s.walkFinds.day !== day ? archiveDay(s) : s;
  const mods = TRAIL_MODS[trailToday(s)];
  const buddy = buddyOf(s);
  const buddyLv = buddy ? friendLevel(buddy.friendship ?? 0) : 1;
  const fav = buddy ? FAVORITE_TREAT[SPECIES_BY_ID[buddy.speciesId]?.element ?? 'flower'] : undefined;
  const finds: WalkFind[] = [];
  for (let k = checked + 1; k <= target; k++) {
    if (foraged < MAX_FORAGE_PER_DAY) {
      const frng = rngFor ? rngFor(k + 100000) : seededRng(`food:${s.pets[0]?.id ?? 'me'}:${day}:${k}`);
      if (frng() * 100 < FORAGE_CHANCE + mods.forage) {
        const rarity = pickWeighted(FOOD_ODDS as Record<Rarity, number>, frng);
        const pool = WALK_FOODS.filter((f) => f.rarity === rarity);
        const food = pool[Math.floor(frng() * pool.length)] ?? WALK_FOODS[0];
        next = addFood(next, food.id);
        finds.push({ kind: 'food', foodId: food.id, at: k * FIND_EVERY });
        foraged++;
      }
    }
    const xrng = rngFor ? rngFor(k + 200000) : seededRng(`extra:${s.pets[0]?.id ?? 'me'}:${day}:${k}`);
    const crng = rngFor ? rngFor(k + 300000) : seededRng(`coins:${s.pets[0]?.id ?? 'me'}:${day}:${k}`);
    if (coins < MAX_COIN_FINDS_PER_DAY && crng() * 100 < COIN_CHANCE + mods.coin) {
      const amount = 5 + Math.floor(crng() * 16);
      next = { ...next, coins: next.coins + amount };
      finds.push({ kind: 'coins', coins: amount, at: k * FIND_EVERY });
      coins++;
    }
    if (potions < 1 && xrng() * 100 < POTION_CHANCE + mods.potion) {
      next = addPotions(next, 'small', 1);
      finds.push({ kind: 'potion', at: k * FIND_EVERY });
      potions++;
    }
    // Wild pets only show up once battles are open (level 3 for new players).
    if (unlocked(next, 'battles') && wild < MAX_WILD_PER_DAY && (next.wildPending ?? []).length < MAX_WILD_PER_DAY && next.pets.length && xrng() * 100 < WILD_CHANCE) {
      const w = makeWild(next, xrng, k * FIND_EVERY);
      next = { ...next, wildPending: [...(next.wildPending ?? []), w] };
      finds.push({ kind: 'wild', wild: w, at: k * FIND_EVERY });
      wild++;
    }
    // Walk buddy: friendship every 2,000 steps, and treats it sniffs out (more at higher friendship).
    const brng = rngFor ? rngFor(k + 400000) : seededRng(`buddy:${s.pets[0]?.id ?? 'me'}:${day}:${k}`);
    // Your Partner earns a heart every 2,000 steps you walk.
    const partner = partnerOf(next);
    if (partner && k % 2 === 0) next = addFriendship(next, partner.id, WALK_FRIEND);
    if (buddy && fav && snacks < MAX_SNACKS_PER_DAY) {
      const sure = buddyLv >= 2 && k === 2 && snacks === 0;
      const chance = (buddyLv >= 4 ? 20 : 10) + mods.snack;
      if (sure || brng() * 100 < chance) {
        next = { ...next, items: { ...next.items, [fav]: (next.items[fav] ?? 0) + 1 } };
        finds.push({ kind: 'snack', item: fav, at: k * FIND_EVERY, buddy: true });
        snacks++;
      }
    }
    // Trail stops every 2,500 steps.
    while (stops < stopsReached(k * FIND_EVERY)) {
      const base = STOP_REWARDS[stops];
      // Moon Mountain's last stop pays double.
      const r = trailToday(s) === 'mountain' && stops === 3 ? { ...base, coins: (base.coins ?? 0) * 2 } : base;
      stops++;
      if (r.chest) next = A.grantChest(next, r.chest, 'End of the trail', brng);
      // Reaching the end of a trail counts as finishing it (badges, achievements, guild quests).
      if (stops === 4) next = A.bump(next, 'expeditions');
      // Sakura Shrine: an outfit can be waiting at a stop.
      if (trailToday(s) === 'shrine' && brng() * 100 < SHRINE_COSMETIC_CHANCE) {
        const c = rollChestCosmetic(next, 'gold', () => 0);
        if (c) next = grantCosmetic(next, c);
      }
      if (r.coins) next = { ...next, coins: next.coins + r.coins };
      finds.push({ kind: 'stop', n: stops, at: stops * STOP_EVERY, ...(r.coins ? { coins: r.coins } : {}), ...(r.chest ? { chest: r.chest } : {}) });
    }
    if (found >= MAX_FINDS_PER_DAY) continue;
    const rng = rngFor ? rngFor(k) : seededRng(`${s.pets[0]?.id ?? 'me'}:${day}:${k}`);
    const r = rng() * 100;
    const eggChance = EGG_CHANCE * mods.egg;
    if (verified && r < eggChance && eggs < MAX_EGGS_PER_DAY && !A.basketFull(next)) {
      const rarity = pickWeighted(EGG_ODDS as Record<Rarity, number>, rng);
      next = A.addEgg(next, rarity, rng).state;
      finds.push({ kind: 'egg', rarity, at: k * FIND_EVERY });
      found++;
      eggs++;
    } else if (r >= (verified ? eggChance : 0) && r < (verified ? eggChance : 0) + CHEST_CHANCE + mods.chest) {
      // Chest rework: walks find coin piles; chests come from goals, the Guardian, streaks and guilds.
      const chest = pickWeighted(CHEST_ODDS as Record<ChestKind, number>, rng);
      const amount = chest === 'bronze' ? 30 : chest === 'silver' ? 60 : 120;
      next = { ...next, coins: next.coins + amount };
      finds.push({ kind: 'coins', coins: amount, at: k * FIND_EVERY });
      found++;
    }
  }
  const before = s.walkFinds?.day === day ? (s.walkFinds.log ?? []) : [];
  const log = [...before, ...finds.map(toMoment)];
  return { state: { ...next, walkFinds: { day, checked: target, found, foraged, potions, wild, eggs, coins, snacks, stops, log } }, finds };
}

/**
 * Everything a step update does: walking finds and stops (above), then forks, the Guardian and
 * your buddy's trail fights (trailFights.ts). Safe to call any time; nothing is rolled twice.
 */
export function advanceWalk(s: GameState, verified: boolean, now = Date.now()): { state: GameState; finds: WalkFind[]; fights: Moment[] } {
  const r = rollWalkFinds(s, verified);
  let next = r.state;
  if (!next.walkFinds || next.walkFinds.day !== A.todayKey(next)) return { state: next, finds: r.finds, fights: [] };
  next = openMilestones(next, next.walkFinds.stops ?? 0, now);
  next = autoForks(next, now);
  const f = runTrailFights(next);
  const changed = JSON.stringify(f.state.walkFinds) !== JSON.stringify(s.walkFinds) || f.state.coins !== s.coins;
  return { state: changed || r.finds.length ? f.state : s, finds: r.finds, fights: f.moments };
}
