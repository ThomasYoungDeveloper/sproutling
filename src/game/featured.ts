import type { Rarity, Species } from './types';
import { speciesOfRarity } from './species';
import { pickOne, seededRng, type Rng, defaultRng } from './random';

/**
 * Featured sprites: each week (Monday to Sunday) one Uncommon, one Rare and one Epic sprite
 * are three times as likely to hatch from eggs of their rarity. Everyone gets the same picks.
 * There is no hidden bad-luck help: the odds on the Odds sheet are the real odds.
 */
export const FEATURED_BOOST = 3;
const FEATURED_RARITIES: Rarity[] = ['uncommon', 'rare', 'epic'];

/** Monday of the week that holds a YYYY-MM-DD day. */
function mondayOf(day: string): string {
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** The three featured species ids for the week holding this day. */
export function featuredFor(day: string): string[] {
  const rng = seededRng('featured:' + mondayOf(day));
  return FEATURED_RARITIES.map((r) => pickOne(speciesOfRarity(r), rng).id);
}

/** Days until new picks, counting today (Monday 7 ... Sunday 1). */
export function featuredDaysLeft(day: string): number {
  return 7 - ((new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7);
}

/** Each sprite's chance (0 to 1) of hatching from an egg of this rarity. */
export function speciesOdds(rarity: Rarity, featured: string[]): { species: Species; chance: number; featured: boolean }[] {
  const pool = speciesOfRarity(rarity);
  const weight = (s: Species) => (featured.includes(s.id) ? FEATURED_BOOST : 1);
  const total = pool.reduce((n, s) => n + weight(s), 0);
  return pool.map((s) => ({ species: s, chance: weight(s) / total, featured: featured.includes(s.id) }));
}

/** Picks the sprite inside a wild egg, with featured sprites weighted up. */
export function pickHatchSpecies(rarity: Rarity, featured: string[], rng: Rng = defaultRng): Species {
  const odds = speciesOdds(rarity, featured);
  let r = rng();
  for (const o of odds) {
    r -= o.chance;
    if (r < 0) return o.species;
  }
  return odds[odds.length - 1].species;
}
