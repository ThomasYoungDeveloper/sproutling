import type { ChestKind, GameState } from './types';
import * as A from './actions';

/**
 * Trails: pick where today's walk goes. Each trail tilts what you find, and every 2,500 steps
 * you reach a stop with a small reward (a Silver chest at 10,000). You can switch trails until
 * you reach the first stop.
 */

export type TrailId = 'meadow' | 'beach' | 'forest' | 'caves';
export const TRAIL_IDS: TrailId[] = ['meadow', 'beach', 'forest', 'caves'];

export const TRAILS: Record<TrailId, { label: string; blurb: string; sky: string; ground: string; path: string; tint: string }> = {
  meadow: { label: 'Meadow', blurb: 'More food to forage', sky: '#CDEBFA', ground: '#B5DDBE', path: '#E9D9B4', tint: '#E2F6E6' },
  beach: { label: 'Beach', blurb: 'Eggs wash up more often', sky: '#BFE6FF', ground: '#F4DDA6', path: '#FFF1CF', tint: '#D6EDF8' },
  forest: { label: 'Forest', blurb: 'Treats and potions hide here', sky: '#CFE9D2', ground: '#7FBF7A', path: '#C9A777', tint: '#DDF2D2' },
  caves: { label: 'Caves', blurb: 'Coins and chests glitter in the dark', sky: '#5E5873', ground: '#8C7E73', path: '#B9A994', tint: '#EFE4D6' },
};

/** Extra find chances (percent points) or multipliers for each trail. */
export const TRAIL_MODS: Record<TrailId, { forage: number; egg: number; potion: number; snack: number; coin: number; chest: number }> = {
  meadow: { forage: 15, egg: 1, potion: 0, snack: 0, coin: 0, chest: 0 },
  beach: { forage: 0, egg: 2, potion: 0, snack: 0, coin: 0, chest: 0 },
  forest: { forage: 0, egg: 1, potion: 8, snack: 15, coin: 0, chest: 0 },
  caves: { forage: 0, egg: 1, potion: 0, snack: 0, coin: 15, chest: 5 },
};

export const STOP_EVERY = 2500;
export const STOPS = 4;
export const STOP_REWARDS: { coins?: number; chest?: ChestKind }[] = [{ coins: 15 }, { coins: 20 }, { coins: 30 }, { chest: 'silver' }];

export function trailToday(s: GameState): TrailId {
  return s.trail?.day === A.todayKey(s) ? s.trail.id : 'meadow';
}

export const canChangeTrail = (s: GameState) => A.today(s).steps < STOP_EVERY;

export function setTrail(s: GameState, id: TrailId): GameState {
  if (!canChangeTrail(s) || !TRAILS[id]) return s;
  const seen = s.trailsSeen?.includes(id) ? s.trailsSeen : [...(s.trailsSeen ?? []), id];
  return { ...s, trail: { day: A.todayKey(s), id }, trailsSeen: seen };
}

/** Stops reached so far today (0 to 4). */
export const stopsReached = (steps: number) => Math.min(STOPS, Math.floor(steps / STOP_EVERY));
