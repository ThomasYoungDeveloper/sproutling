import type { GameState } from './types';
import { COSMETIC_BY_ID, COSMETICS, owns } from './cosmetics';
import { lotCount, MAX_LOTS } from './garden';

/**
 * The home garden has five lots: one in each corner and one at the back in the middle.
 * Every decoration fits exactly one lot. Lot order: back left, back middle, back right, front left, front right.
 */
/** Lots now grow with your garden level (see garden.ts); this is the most there can be. */
export const LOT_COUNT = MAX_LOTS;
export const LOT_NAMES = Array.from({ length: MAX_LOTS }, (_, i) => `Lot ${i + 1}`);

/** New gardens start with the litter box on their first lot. */
const STARTER: (string | null)[] = ['litterbox'];

export function lotsOf(s: GameState): (string | null)[] {
  const base = s.yardLots ?? STARTER;
  return Array.from({ length: lotCount(s) }, (_, i) => {
    const id = base[i] ?? null;
    return id && COSMETIC_BY_ID[id]?.slot === 'decor' && owns(s, id) ? id : null;
  });
}

/** Puts a decoration on a lot (moving it if it was on another lot), or clears the lot with null. */
export function placeDecor(s: GameState, lot: number, id: string | null): GameState {
  if (lot < 0 || lot >= lotCount(s)) return s;
  if (id && (COSMETIC_BY_ID[id]?.slot !== 'decor' || !owns(s, id))) return s;
  const lots = lotsOf(s).map((x) => (id && x === id ? null : x));
  lots[lot] = id;
  return { ...s, yardLots: lots };
}

export const ownedDecor = (s: GameState) => COSMETICS.filter((c) => c.slot === 'decor' && owns(s, c.id));
