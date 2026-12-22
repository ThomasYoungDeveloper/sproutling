import type { ChestKind, Element, GameState } from './types';
import * as A from './actions';
import { accountLevel } from './account';

/**
 * Trails: pick where today's walk goes. Each trail tilts what you find, has its own wild sprites
 * for your buddy to fight, and every 2,500 steps you reach a stop with a small reward (a Silver
 * chest at 10,000). You can switch trails until you reach the first stop.
 * Sakura Shrine and Moon Mountain (the old trip places) are the harder trails, opened by account level.
 */

export type TrailId = 'meadow' | 'beach' | 'forest' | 'caves' | 'shrine' | 'mountain';
export const TRAIL_IDS: TrailId[] = ['meadow', 'beach', 'forest', 'caves', 'shrine', 'mountain'];

export const TRAILS: Record<TrailId, { label: string; blurb: string; sky: string; ground: string; path: string; tint: string }> = {
  meadow: { label: 'Meadow', blurb: 'A gentle walk with coins along the way', sky: '#CDEBFA', ground: '#B5DDBE', path: '#E9D9B4', tint: '#E2F6E6' },
  beach: { label: 'Beach', blurb: 'Eggs wash up more often', sky: '#BFE6FF', ground: '#F4DDA6', path: '#FFF1CF', tint: '#D6EDF8' },
  forest: { label: 'Forest', blurb: 'Potions hide here', sky: '#CFE9D2', ground: '#7FBF7A', path: '#C9A777', tint: '#DDF2D2' },
  caves: { label: 'Caves', blurb: 'Coins and chests glitter in the dark', sky: '#5E5873', ground: '#8C7E73', path: '#B9A994', tint: '#EFE4D6' },
  shrine: { label: 'Sakura Shrine', blurb: 'Skins and outfits turn up at the stops', sky: '#F9C9D4', ground: '#B9DBA8', path: '#E9DCCB', tint: '#FCE4EC' },
  mountain: { label: 'Moon Mountain', blurb: 'Rare eggs and better chests, tough fights', sky: '#2B2F63', ground: '#8C94B8', path: '#C9CDE0', tint: '#E3E6F7' },
};

/** Account level needed for each trail. */
export const TRAIL_LEVEL: Record<TrailId, number> = { meadow: 1, beach: 1, forest: 1, caves: 1, shrine: 5, mountain: 8 };
export const trailOpen = (s: GameState, id: TrailId) => accountLevel(s) >= TRAIL_LEVEL[id];

/**
 * Wild fights on each trail. fights: how many your buddy meets in a day; level: how strong they start
 * (they never go above your buddy's level); elements: which wild sprites live there.
 */
export const TRAIL_FIGHTS: Record<TrailId, { fights: number; level: number; elements: Element[] }> = {
  meadow: { fights: 1, level: 1, elements: ['flower', 'wind'] },
  beach: { fights: 2, level: 2, elements: ['tide', 'spark'] },
  forest: { fights: 2, level: 3, elements: ['moon', 'flower', 'toxic'] },
  caves: { fights: 3, level: 4, elements: ['stone', 'toxic'] },
  shrine: { fights: 3, level: 6, elements: ['ember', 'wind', 'moon'] },
  mountain: { fights: 4, level: 9, elements: ['frost', 'moon', 'stone'] },
};

/** Extra find chances (percent points) or multipliers for each trail. */
export const TRAIL_MODS: Record<TrailId, { forage: number; egg: number; potion: number; snack: number; coin: number; chest: number }> = {
  meadow: { forage: 15, egg: 1, potion: 0, snack: 0, coin: 0, chest: 0 },
  beach: { forage: 0, egg: 2, potion: 0, snack: 0, coin: 0, chest: 0 },
  forest: { forage: 0, egg: 1, potion: 8, snack: 15, coin: 0, chest: 0 },
  caves: { forage: 0, egg: 1, potion: 0, snack: 0, coin: 15, chest: 5 },
  shrine: { forage: 0, egg: 1, potion: 5, snack: 0, coin: 10, chest: 5 },
  mountain: { forage: 0, egg: 2, potion: 0, snack: 0, coin: 10, chest: 10 },
};

/** Sakura Shrine: chance (percent) of an outfit at each stop. Moon Mountain: stop 4 pays double coins. */
export const SHRINE_COSMETIC_CHANCE = 25;

export const STOP_EVERY = 2500;
export const STOPS = 4;
export const STOP_REWARDS: { coins?: number; chest?: ChestKind }[] = [{ coins: 15 }, { coins: 20 }, { coins: 30 }, { coins: 60 }]; // Chest rework: the trail end pays coins; the Guardian pays the chest.

export function trailToday(s: GameState): TrailId {
  return s.trail?.day === A.todayKey(s) && TRAILS[s.trail.id] ? s.trail.id : 'meadow';
}

export const canChangeTrail = (s: GameState) => A.today(s).steps < STOP_EVERY;

export function setTrail(s: GameState, id: TrailId): GameState {
  if (!canChangeTrail(s) || !TRAILS[id] || !trailOpen(s, id)) return s;
  const seen = s.trailsSeen?.includes(id) ? s.trailsSeen : [...(s.trailsSeen ?? []), id];
  return { ...s, trail: { day: A.todayKey(s), id }, trailsSeen: seen };
}

/** Stops reached so far today (0 to 4). */
export const stopsReached = (steps: number) => Math.min(STOPS, Math.floor(steps / STOP_EVERY));
