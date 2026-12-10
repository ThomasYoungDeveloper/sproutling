import type { GameState, OwnedPet } from './types';
import { MOVES, canLearnMove, equippedMoves, learned, rtCost, teachCheck, type MoveDef } from './stats';
import { seededRng, defaultRng, type Rng } from './random';

/**
 * Move Charms: small omamori-style charms that teach a sprite a move. A sprite can learn moves of its
 * own type, its two sister types, and normal and defense moves. The charm is used up and the move
 * stays with the sprite forever (and goes with it in a trade). Charms live in your bag as items.
 */

const PREFIX = 'charm:';
export const charmKey = (moveId: string) => `${PREFIX}${moveId}`;
export const isCharmKey = (k: string) => k.startsWith(PREFIX);
export const charmMove = (k: string): MoveDef | undefined => MOVES[k.slice(PREFIX.length)];

/** Moves a charm can hold (never signatures, never Focus). */
export const CHARMABLE = Object.values(MOVES).filter((m) => !m.signature && m.id !== 'focus' && m.id !== 'tackle').map((m) => m.id);
/** Rare charms: big 4-bolt moves and the stronger defense moves. */
export const isRareCharm = (moveId: string) => {
  const m = MOVES[moveId];
  return !!m && (rtCost(m) >= 4 || moveId === 'counter' || moveId === 'shieldwall');
};

export interface CharmStack { moveId: string; move: MoveDef; count: number; rare: boolean }

export function charmsOf(s: GameState): CharmStack[] {
  return Object.entries(s.items ?? {})
    .filter(([k, n]) => isCharmKey(k) && n > 0 && charmMove(k))
    .map(([k, n]) => {
      const m = charmMove(k)!;
      return { moveId: m.id, move: m, count: n, rare: isRareCharm(m.id) };
    })
    .sort((a, b) => Number(b.rare) - Number(a.rare) || rtCost(a.move) - rtCost(b.move) || a.move.name.localeCompare(b.move.name));
}

export const charmCount = (s: GameState) => charmsOf(s).reduce((a, c) => a + c.count, 0);

export function addCharm(s: GameState, moveId: string, n = 1): GameState {
  if (!MOVES[moveId]) return s;
  const k = charmKey(moveId);
  return { ...s, items: { ...s.items, [k]: Math.max(0, (s.items?.[k] ?? 0) + n) } };
}

/** Teaches a move with a charm. Returns null if it can't (no charm, can't learn, already knows). */
export function teachCharm(s: GameState, petId: string, moveId: string): { state: GameState; pet: OwnedPet; slotFree: boolean } | null {
  const k = charmKey(moveId);
  if ((s.items?.[k] ?? 0) <= 0) return null;
  const pet = s.pets.find((p) => p.id === petId);
  if (!pet || teachCheck(pet, moveId) !== 'can') return null;
  const nextPet: OwnedPet = { ...pet, learned: [...(pet.learned ?? []), moveId] };
  const items = { ...s.items, [k]: s.items[k] - 1 };
  if (items[k] <= 0) delete items[k];
  const equipped = equippedMoves(pet).length;
  return { state: { ...s, items, pets: s.pets.map((p) => (p.id === petId ? nextPet : p)) }, pet: nextPet, slotFree: equipped < 4 };
}

/** A random charm: rare ones are about 1 in 6 unless `rare` is asked for. */
export function rollCharm(rng: Rng = defaultRng, opts: { rare?: boolean } = {}): string {
  const rarePool = CHARMABLE.filter(isRareCharm);
  const commonPool = CHARMABLE.filter((id) => !isRareCharm(id));
  const pool = opts.rare || rng() < 0.16 ? rarePool : commonPool;
  return pool[Math.floor(rng() * pool.length)];
}

/* ---------------- Shop: three charms a day ---------------- */

export const charmPrice = (moveId: string) => {
  const m = MOVES[moveId];
  if (!m) return 0;
  const c = rtCost(m);
  return isRareCharm(moveId) ? (c >= 4 ? 900 : 700) : c <= 1 ? 200 : c === 2 ? 300 : 450;
};

/** Today's charms in the shop: two common and one rare, the same for everyone that day. */
export function charmStock(day: string): string[] {
  const rng = seededRng(`charms:${day}`);
  const commons = CHARMABLE.filter((id) => !isRareCharm(id));
  const list: string[] = [];
  while (list.length < 2) {
    const id = commons[Math.floor(rng() * commons.length)];
    if (!list.includes(id)) list.push(id);
  }
  list.push(rollCharm(rng, { rare: true }));
  return list;
}

export function buyCharm(s: GameState, moveId: string, day: string): GameState | null {
  if (!charmStock(day).includes(moveId)) return null;
  const bought = s.charmShop?.day === day ? s.charmShop.bought : [];
  if (bought.includes(moveId)) return null;
  const price = charmPrice(moveId);
  if (s.coins < price) return null;
  return { ...addCharm(s, moveId), coins: s.coins - price, charmShop: { day, bought: [...bought, moveId] } };
}

export const boughtToday = (s: GameState, day: string, moveId: string) => s.charmShop?.day === day && s.charmShop.bought.includes(moveId);

/** Who can learn a charm, for the teach grid: can-learn first, then already-knows, then can't. */
export function teachList(s: GameState, moveId: string) {
  const order = { can: 0, knows: 1, no: 2 } as const;
  return s.pets
    .map((p) => ({ pet: p, check: teachCheck(p, moveId) }))
    .sort((a, b) => order[a.check] - order[b.check] || b.pet.xp - a.pet.xp);
}

export { canLearnMove, learned };
