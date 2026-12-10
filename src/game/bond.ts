import { rollSize } from './size';
import type { Element, GameState, OwnedPet, Rarity } from './types';
import type { WildEncounter } from './walkFinds';
import { SPECIES_BY_ID } from './species';
import { xpForLevel } from './scoring';
import { randomPersonality, rollIvs } from './stats';
import { COLLECTIBLES } from './loot';
import { makeId, type Rng, defaultRng } from './random';
import * as A from './actions';

/**
 * Befriending wild sprites with the Bond climb.
 *
 * Tapping Befriend starts a color climb (teal, blue, purple, red, gold, rainbow). Each step up is a coin flip
 * weighted by trust; if the climb reaches the sprite's rarity color, it joins you. Treats raise trust, and each
 * type has a favorite treat that raises it a lot. Winning a battle first leaves the sprite impressed, so the climb
 * starts one color higher. Three tries; after a miss the sprite may wander off, rarer ones more often.
 */

export const BOND_TIERS = ['#3CC8B4', '#3D8FE0', '#9B5DE5', '#E5484D', '#F5B82E', 'rainbow'] as const;
/** The color (1–6) the climb has to reach for each rarity. */
export const BOND_TARGET: Record<Rarity, number> = { common: 2, uncommon: 3, rare: 4, epic: 5, legendary: 6 };
/** Chance the sprite wanders off after a missed try. */
export const FLEE_CHANCE: Record<Rarity, number> = { common: 0.1, uncommon: 0.15, rare: 0.25, epic: 0.35, legendary: 0.45 };
export const BOND_TRIES = 3;
export const MAX_TREATS = 3;

/** Each type's favorite snack. Starlight Drop is loved by every sprite. */
export const FAVORITE_TREAT: Record<Element, string> = {
  ember: 'Ember Cookie',
  tide: 'Tide Taffy',
  frost: 'Tide Taffy',
  spark: 'Star Candy',
  wind: 'Star Candy',
  flower: 'Acorn Biscuit',
  stone: 'Acorn Biscuit',
  moon: 'Moon Mochi',
  toxic: 'Moon Mochi',
};
export const UNIVERSAL_TREAT = 'Starlight Drop';
export const TRUST_FAVORITE = 35;
export const TRUST_UNIVERSAL = 40;
export const TRUST_OTHER = 12;

export interface BondState {
  trust: number;
  tries: number;
  treats: number;
  impressed?: boolean;
}

export const bondOf = (w: WildEncounter): BondState => w.bond ?? { trust: 0, tries: 0, treats: 0 };
export const favoriteOf = (w: WildEncounter): string | undefined => {
  const el = SPECIES_BY_ID[w.speciesId]?.element;
  return el ? FAVORITE_TREAT[el] : undefined;
};
/** Whether the player has already found out what this type loves. */
export const favoriteKnown = (s: GameState, w: WildEncounter) => {
  const el = SPECIES_BY_ID[w.speciesId]?.element;
  return !!el && !!s.favFound?.[el];
};

/** Chance each step of the climb goes up: 50% with no trust, up to 75% at full trust. */
export const stepChance = (trust: number) => 0.5 + Math.min(100, Math.max(0, trust)) / 400;
/** The color the climb starts on: 1, or 2 if the sprite was impressed by a battle. */
export const startTier = (b: BondState) => (b.impressed ? 2 : 1);

/** Rough chance one Befriend try succeeds, for the odds ring. */
export function tryChance(w: WildEncounter): number {
  const b = bondOf(w);
  const need = Math.max(0, BOND_TARGET[w.rarity] - startTier(b));
  return Math.pow(stepChance(b.trust), need);
}

const update = (s: GameState, id: string, f: (w: WildEncounter) => WildEncounter | null): GameState => ({
  ...s,
  wildPending: (s.wildPending ?? []).flatMap((w) => {
    if (w.id !== id) return [w];
    const n = f(w);
    return n ? [n] : [];
  }),
});

export type TreatResult = { state: GameState; gain: number; loved: boolean } | null;

/** Offers one snack from the bag. */
export function giveTreat(s: GameState, encounterId: string, treat: string): TreatResult {
  const w = (s.wildPending ?? []).find((x) => x.id === encounterId);
  if (!w || !COLLECTIBLES.includes(treat) || (s.items[treat] ?? 0) < 1) return null;
  const b = bondOf(w);
  if (b.treats >= MAX_TREATS || b.trust >= 100) return null;
  const fav = favoriteOf(w);
  const loved = treat === fav || treat === UNIVERSAL_TREAT;
  const gain = treat === UNIVERSAL_TREAT ? TRUST_UNIVERSAL : treat === fav ? TRUST_FAVORITE : TRUST_OTHER;
  const el = SPECIES_BY_ID[w.speciesId]?.element;
  let next = update(s, encounterId, (x) => ({ ...x, bond: { ...b, trust: Math.min(100, b.trust + gain), treats: b.treats + 1 } }));
  next = { ...next, items: { ...next.items, [treat]: (next.items[treat] ?? 0) - 1 } };
  if (treat === fav && el) next = { ...next, favFound: { ...next.favFound, [el]: true } };
  return { state: next, gain, loved };
}

/** A battle win leaves the wild sprite impressed (the climb starts one color higher). */
export const impress = (s: GameState, encounterId: string): GameState => update(s, encounterId, (w) => ({ ...w, bond: { ...bondOf(w), impressed: true } }));

export interface BondTry {
  state: GameState;
  /** Colors the climb reached, in order (starting color first). */
  climb: number[];
  target: number;
  joined: OwnedPet | null;
  /** Missed and wandered off (or out of tries). */
  fled: boolean;
  triesLeft: number;
}

/** One Befriend try. */
export function befriend(s: GameState, encounterId: string, rng: Rng = defaultRng): BondTry | null {
  const w = (s.wildPending ?? []).find((x) => x.id === encounterId);
  if (!w) return null;
  const b = bondOf(w);
  const target = BOND_TARGET[w.rarity];
  const p = stepChance(b.trust);
  const climb = [startTier(b)];
  while (climb[climb.length - 1] < BOND_TIERS.length && rng() < p) climb.push(climb[climb.length - 1] + 1);
  const top = climb[climb.length - 1];
  if (top >= target) {
    const sp = SPECIES_BY_ID[w.speciesId];
    const joined: OwnedPet = {
      id: makeId(rng),
      speciesId: w.speciesId,
      nickname: sp?.name ?? 'Sprite',
      xp: xpForLevel(Math.max(1, w.level - 1)),
      shiny: false,
      hatchedOn: A.todayKey(s),
      personality: randomPersonality(rng),
      ivs: rollIvs(rng),
      size: rollSize(rng),
    };
    let next = update(s, encounterId, () => null);
    next = { ...next, pets: [...next.pets, joined], dex: { ...next.dex, [w.speciesId]: true }, stats: { ...next.stats, befriended: (next.stats?.befriended ?? 0) + 1 } };
    return { state: next, climb, target, joined, fled: false, triesLeft: 0 };
  }
  const tries = b.tries + 1;
  const fled = tries >= BOND_TRIES || rng() < FLEE_CHANCE[w.rarity];
  const next = update(s, encounterId, (x) => (fled ? null : { ...x, bond: { ...b, tries } }));
  return { state: next, climb, target, joined: null, fled, triesLeft: fled ? 0 : BOND_TRIES - tries };
}
