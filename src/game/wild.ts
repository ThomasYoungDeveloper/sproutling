import type { GameState, OwnedPet, Rarity } from './types';
import type { PetLike } from './battle';
import type { WildEncounter } from './walkFinds';
import { SPECIES_BY_ID } from './species';
import { xpForLevel } from './scoring';
import { randomPersonality, rollIvs } from './stats';
import { WALK_FOODS, addFood } from './food';
import { makeId, randInt, type Rng, defaultRng } from './random';
import { impress } from './bond';
import { HIDDEN } from './features';

/**
 * Wild pets met on walks. You battle them with your pets' real HP (it stays down afterwards).
 * Winning gives coins and food and leaves the wild sprite impressed, so befriending it is easier (bond.ts).
 * Losing means it runs off.
 */

/** Old: a 10% chance to join after a win. Now winning makes it easier to befriend instead. */
export const JOIN_CHANCE = 0;
const COINS: Record<Rarity, [number, number]> = { common: [10, 20], uncommon: [15, 30], rare: [25, 45], epic: [40, 70], legendary: [60, 100] };
const FOOD_RARITY: Record<Rarity, Rarity> = { common: 'common', uncommon: 'uncommon', rare: 'rare', epic: 'rare', legendary: 'epic' };

export function wildOpponent(w: WildEncounter): PetLike {
  const sp = SPECIES_BY_ID[w.speciesId];
  return { id: w.id, speciesId: w.speciesId, nickname: `Wild ${sp?.name ?? 'pet'}`, xp: xpForLevel(w.level) + 5, shiny: false };
}

export interface WildReward {
  coins: number;
  foodId: string | null;
  joined: OwnedPet | null;
}

/** A win pays out and the sprite stays, impressed, so you can befriend it. A loss means it ran off. */
export function resolveWild(s: GameState, encounterId: string, won: boolean, rng: Rng = defaultRng): { state: GameState; reward: WildReward | null } {
  const w = (s.wildPending ?? []).find((x) => x.id === encounterId);
  if (!w || !won) return { state: { ...s, wildPending: (s.wildPending ?? []).filter((x) => x.id !== encounterId) }, reward: null };
  // With catching hidden, a wild sprite is a battle only: it heads home after the fight.
  let next: GameState = HIDDEN.catching ? { ...s, wildPending: (s.wildPending ?? []).filter((x) => x.id !== encounterId) } : impress(s, encounterId);
  const [lo, hi] = COINS[w.rarity] ?? COINS.common;
  const coins = randInt(lo, hi, rng);
  next = { ...next, coins: next.coins + coins };
  const pool = WALK_FOODS.filter((f) => f.rarity === FOOD_RARITY[w.rarity]);
  const food = null as (typeof pool)[number] | null; // food was retired
  void pool;
  if (food) next = addFood(next, food.id);
  const joined: OwnedPet | null = null;
  return { state: next, reward: { coins, foodId: food?.id ?? null, joined } };
}

/** Lets a wild pet go without a fight. */
export const letGo = (s: GameState, encounterId: string): GameState => ({ ...s, wildPending: (s.wildPending ?? []).filter((x) => x.id !== encounterId) });
