import type { GameState } from './types';
import { COSMETIC_BY_ID, COSMETICS, owns } from './cosmetics';

/**
 * The home garden has five lots: one in each corner and one at the back in the middle.
 * Every decoration fits exactly one lot. Lot order: back left, back middle, back right, front left, front right.
 */
export const LOT_COUNT = 5;
export const LOT_NAMES = ['Back left', 'Back middle', 'Back right', 'Front left', 'Front right'];

/** New gardens start with the litter box in the back middle lot. */
const STARTER: (string | null)[] = [null, 'litterbox', null, null, null];

export function lotsOf(s: GameState): (string | null)[] {
  const base = s.yardLots ?? STARTER;
  return Array.from({ length: LOT_COUNT }, (_, i) => {
    const id = base[i] ?? null;
    return id && COSMETIC_BY_ID[id]?.slot === 'decor' && owns(s, id) ? id : null;
  });
}

/** Puts a decoration on a lot (moving it if it was on another lot), or clears the lot with null. */
export function placeDecor(s: GameState, lot: number, id: string | null): GameState {
  if (lot < 0 || lot >= LOT_COUNT) return s;
  if (id && (COSMETIC_BY_ID[id]?.slot !== 'decor' || !owns(s, id))) return s;
  const lots = lotsOf(s).map((x) => (id && x === id ? null : x));
  lots[lot] = id;
  return { ...s, yardLots: lots };
}

export const ownedDecor = (s: GameState) => COSMETICS.filter((c) => c.slot === 'decor' && owns(s, c.id));
