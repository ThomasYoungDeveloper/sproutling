import type { GameState, OwnedPet } from './types';
import { accountLevel } from './account';
import { partnerOf } from './friendship';

/**
 * The garden grows with your account level: more sprites can live there and more lots open for decorations.
 * Level 1 starts small and close; bigger gardens scroll sideways.
 */
export const GARDEN_LEVELS: { level: number; sprites: number; lots: number }[] = [
  { level: 1, sprites: 1, lots: 1 },
  { level: 2, sprites: 2, lots: 2 },
  { level: 3, sprites: 2, lots: 3 },
  { level: 5, sprites: 3, lots: 5 },
  { level: 8, sprites: 4, lots: 7 },
  { level: 12, sprites: 5, lots: 9 },
  { level: 16, sprites: 6, lots: 11 },
  { level: 20, sprites: 8, lots: 13 },
];
export const MAX_LOTS = GARDEN_LEVELS[GARDEN_LEVELS.length - 1].lots;

export function gardenSize(level: number): { sprites: number; lots: number; next?: { level: number; sprites: number; lots: number } } {
  let cur = GARDEN_LEVELS[0];
  for (const g of GARDEN_LEVELS) if (level >= g.level) cur = g;
  const next = GARDEN_LEVELS.find((g) => g.level > level);
  return { sprites: cur.sprites, lots: cur.lots, next };
}

/** Lots you have: your level's lots, and never fewer than you had before gardens grew with level. */
export const lotCount = (s: GameState) => Math.min(MAX_LOTS, Math.max(gardenSize(accountLevel(s)).lots, s.lotFloor ?? 0));
export const spriteRoom = (s: GameState) => Math.max(1, gardenSize(accountLevel(s)).sprites);

/** Who lives in the garden: your Partner first, then your picks, up to the room you have. */
export function gardenPets(s: GameState): OwnedPet[] {
  const partner = partnerOf(s);
  const ids = [partner?.id, ...(s.gardenPets ?? [])].filter((x, i, a): x is string => !!x && a.indexOf(x) === i);
  const out = ids.map((id) => s.pets.find((p) => p.id === id)).filter((p): p is OwnedPet => !!p);
  // Fill empty spots with your newest sprites so the garden never feels empty.
  for (const p of [...s.pets].reverse()) {
    if (out.length >= spriteRoom(s)) break;
    if (!out.includes(p) && !s.gardenPets) out.push(p);
  }
  return out.slice(0, spriteRoom(s));
}

export function setGardenPets(s: GameState, ids: string[]): GameState {
  const partner = partnerOf(s)?.id;
  const keep = ids.filter((id, i) => ids.indexOf(id) === i && id !== partner && s.pets.some((p) => p.id === id)).slice(0, spriteRoom(s) - 1);
  return { ...s, gardenPets: keep };
}

/** New lots or sprite spots since the garden was last looked at (for the level-up moment). */
export function gardenGrowth(s: GameState): { lots: number; sprites: number } | null {
  const seen = s.gardenSeen;
  const lots = lotCount(s);
  const sprites = spriteRoom(s);
  if (!seen) return null;
  if (lots <= seen.lots && sprites <= seen.sprites) return null;
  return { lots: Math.max(0, lots - seen.lots), sprites: Math.max(0, sprites - seen.sprites) };
}
export const markGardenSeen = (s: GameState): GameState => ({ ...s, gardenSeen: { lots: lotCount(s), sprites: spriteRoom(s) } });
