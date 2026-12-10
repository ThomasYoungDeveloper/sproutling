import type { GameState, OwnedPet } from './types';
import { accountLevel } from './account';
import { partnerOf } from './friendship';

/**
 * The garden grows with your account level: more sprites can live there and more tiles open for decorations.
 * The garden is a square plot (n by n tiles) that always fits the screen; `lots` is how many of its tiles are open.
 */
export const GARDEN_LEVELS: { level: number; sprites: number; lots: number; n: number }[] = [
  { level: 1, sprites: 1, lots: 4, n: 3 },
  { level: 2, sprites: 2, lots: 5, n: 3 },
  { level: 3, sprites: 2, lots: 6, n: 3 },
  { level: 5, sprites: 3, lots: 9, n: 3 },
  { level: 8, sprites: 4, lots: 12, n: 4 },
  { level: 12, sprites: 5, lots: 14, n: 4 },
  { level: 16, sprites: 6, lots: 16, n: 4 },
  { level: 20, sprites: 8, lots: 20, n: 5 },
  { level: 25, sprites: 8, lots: 25, n: 5 },
];
export const MAX_LOTS = GARDEN_LEVELS[GARDEN_LEVELS.length - 1].lots;

export function gardenSize(level: number): { sprites: number; lots: number; n: number; next?: { level: number; sprites: number; lots: number; n: number } } {
  let cur = GARDEN_LEVELS[0];
  for (const g of GARDEN_LEVELS) if (level >= g.level) cur = g;
  const next = GARDEN_LEVELS.find((g) => g.level > level);
  return { sprites: cur.sprites, lots: cur.lots, n: cur.n, next };
}

/** Lots you have: your level's lots, and never fewer than you had before gardens grew with level. */
export const lotCount = (s: GameState) => Math.min(gridN(s) ** 2, Math.max(gardenSize(accountLevel(s)).lots, s.lotFloor ?? 0));
/** How many tiles across (and down) the square garden is. */
export const gridN = (s: GameState) => gardenSize(accountLevel(s)).n;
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
