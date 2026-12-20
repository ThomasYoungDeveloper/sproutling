/* Egg art from the bird pack, one pool per rarity (no element eggs, so the egg never gives away what's inside). */
/* eslint-disable @typescript-eslint/no-require-imports */
import type { Rarity } from '../game/types';

const ART: Record<number, number> = {
  2: require('../../assets/eggs/egg_2.png'),
  3: require('../../assets/eggs/egg_3.png'),
  5: require('../../assets/eggs/egg_5.png'),
  6: require('../../assets/eggs/egg_6.png'),
  9: require('../../assets/eggs/egg_9.png'),
  11: require('../../assets/eggs/egg_11.png'),
  13: require('../../assets/eggs/egg_13.png'),
  14: require('../../assets/eggs/egg_14.png'),
  15: require('../../assets/eggs/egg_15.png'),
  16: require('../../assets/eggs/egg_16.png'),
  17: require('../../assets/eggs/egg_17.png'),
  18: require('../../assets/eggs/egg_18.png'),
  20: require('../../assets/eggs/egg_20.png'),
  22: require('../../assets/eggs/egg_22.png'),
  26: require('../../assets/eggs/egg_26.png'),
  27: require('../../assets/eggs/egg_27.png'),
  30: require('../../assets/eggs/egg_30.png'),
  31: require('../../assets/eggs/egg_31.png'),
  33: require('../../assets/eggs/egg_33.png'),
  36: require('../../assets/eggs/egg_36.png'),
  37: require('../../assets/eggs/egg_37.png'),
  38: require('../../assets/eggs/egg_38.png'),
  39: require('../../assets/eggs/egg_39.png'),
  42: require('../../assets/eggs/egg_42.png'),
  43: require('../../assets/eggs/egg_43.png'),
  46: require('../../assets/eggs/egg_46.png'),
  50: require('../../assets/eggs/egg_50.png'),
  52: require('../../assets/eggs/egg_52.png'),
  54: require('../../assets/eggs/egg_54.png'),
  55: require('../../assets/eggs/egg_55.png'),
  56: require('../../assets/eggs/egg_56.png'),
  58: require('../../assets/eggs/egg_58.png'),
  60: require('../../assets/eggs/egg_60.png'),
  61: require('../../assets/eggs/egg_61.png'),
};
export const EGG_POOLS: Record<Rarity | 'special', number[]> = {
  common: [2, 61, 31, 17, 30, 11, 20, 14],
  uncommon: [52, 58, 15, 16, 54, 38, 18, 46],
  rare: [26, 42, 37, 13, 3, 33, 56, 27],
  epic: [55, 36, 39, 6, 60, 43],
  legendary: [50, 5, 9],
  special: [22],
};

/** Event Frost Eggs: icy crystal eggs with a bronze, silver or gold glow. */
export const FROST_EGG_ART: Record<string, number> = {
  bronze: require('../../assets/eggs/frost_bronze.png'),
  silver: require('../../assets/eggs/frost_silver.png'),
  gold: require('../../assets/eggs/frost_gold.png'),
};
/** Egg ids that are Frost Eggs (kept in step with the save by the game provider), so every egg view shows the frost art. */
const frostEggs = new Map<string, string>();
export function setFrostEggs(eggs: { id: string; titan?: string }[]) {
  frostEggs.clear();
  for (const e of eggs) if (e.titan) frostEggs.set(e.id, e.titan);
}

/** The same egg always gets the same art (picked from its id); without an id, the first of the pool. */
export function eggArt(rarity: Rarity | 'special', id?: string): number {
  const frost = id ? frostEggs.get(id) : undefined;
  if (frost) return FROST_EGG_ART[frost] ?? FROST_EGG_ART.bronze;
  const pool = EGG_POOLS[rarity] ?? EGG_POOLS.common;
  let h = 0;
  if (id) for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return ART[pool[id ? h % pool.length : 0]];
}
