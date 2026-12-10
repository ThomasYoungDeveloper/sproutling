import type { GameState } from './types';
import { COSMETIC_BY_ID, COSMETICS, owns } from './cosmetics';
import { gridN, lotCount, MAX_LOTS } from './garden';

/**
 * The garden is a square plot of tiles. Cells are numbered on a fixed 6-wide board (row * 6 + col), so a
 * decoration keeps its spot when the garden grows from 3x3 to 4x4 and beyond. Of the n-by-n plot, the first
 * `lotCount` tiles in reading order are open; the rest open as you level up.
 *
 * Decorations have sizes (a lantern is 1x1, a bench 2x1, a koi pond 2x2) and can be turned. Ground pieces
 * (a picnic blanket, a zen sand garden) lie flat, and one other decoration can stand on top of them.
 */
export const BOARD = 6;
export const LOT_COUNT = MAX_LOTS;

export type YardItem = { id: string; at: number; turn?: boolean };

/** Sizes that aren't 1x1, as [wide, deep] before turning. */
const SIZES: Record<string, [number, number]> = {
  koi: [2, 2], zengarden: [2, 2], igloo: [2, 2],
  bridge: [2, 1], bench: [2, 1], swing: [2, 1], torii: [2, 1], picnic: [2, 1], sled: [2, 1], rug: [2, 1], deck: [2, 2],
};
/** Flat pieces you can put something on. */
const GROUND = new Set(['picnic', 'zengarden', 'rug', 'roundrug', 'stonepath', 'deck', 'clover']);

export const isGround = (id: string) => GROUND.has(id);
export function sizeOf(id: string, turn?: boolean): [number, number] {
  const [w, h] = SIZES[id] ?? [1, 1];
  return turn ? [h, w] : [w, h];
}
export const canTurn = (id: string) => { const [w, h] = sizeOf(id); return w !== h; };
export const sizeLabel = (id: string) => { const [w, h] = sizeOf(id); return `${w}x${h}`; };

export const cellRC = (cell: number) => ({ r: Math.floor(cell / BOARD), c: cell % BOARD });
export const cellAt = (r: number, c: number) => r * BOARD + c;

/** The open tiles, in reading order inside the n-by-n plot. */
export function openCells(n: number, open: number): number[] {
  const out: number[] = [];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (out.length < open) out.push(cellAt(r, c));
  return out;
}
export const gridOf = (s: GameState) => {
  const n = gridN(s);
  const cells = openCells(n, lotCount(s));
  return { n, cells, open: new Set(cells) };
};

/** Every cell an item covers, or null if it would hang off the plot. */
export function coverOf(item: YardItem, n: number): number[] | null {
  const [w, h] = sizeOf(item.id, item.turn);
  const { r, c } = cellRC(item.at);
  if (r + h > n || c + w > n) return null;
  const out: number[] = [];
  for (let dr = 0; dr < h; dr++) for (let dc = 0; dc < w; dc++) out.push(cellAt(r + dr, c + dc));
  return out;
}

const valid = (s: GameState, id: string) => COSMETIC_BY_ID[id]?.slot === 'decor' && owns(s, id);

/** Whether an item can sit there, next to the others (each layer has one thing per tile). */
function fitsAmong(items: YardItem[], item: YardItem, n: number, open: Set<number>): boolean {
  const cover = coverOf(item, n);
  if (!cover || cover.some((c) => !open.has(c))) return false;
  const layer = isGround(item.id);
  for (const o of items) {
    if (o.id === item.id || isGround(o.id) !== layer) continue;
    const oc = coverOf(o, n) ?? [];
    if (oc.some((c) => cover.includes(c))) return false;
  }
  return true;
}

/** Lays decorations out in order, each on the first tiles where it fits (turned if that's what fits). */
export function autoPlace(ids: string[], n: number, cells: number[] = openCells(n, n * n)): YardItem[] {
  const open = new Set(cells);
  const out: YardItem[] = [];
  for (const id of ids) {
    if (out.some((o) => o.id === id)) continue;
    let placed: YardItem | null = null;
    for (const at of cells) {
      for (const turn of [false, true]) {
        const it: YardItem = turn ? { id, at, turn } : { id, at };
        if (fitsAmong(out, it, n, open)) { placed = it; break; }
      }
      if (placed) break;
    }
    if (placed) out.push(placed);
  }
  return out;
}

/** Older saves kept one decoration per lot: those move onto tiles in the same order. */
function fromLots(s: GameState, n: number, cells: number[]): YardItem[] {
  const ids = (s.yardLots ?? ['litterbox']).filter((id): id is string => !!id && valid(s, id));
  return autoPlace(ids, n, cells);
}

/** The decorations in the garden right now (owned, on open tiles, not overlapping). */
export function itemsOf(s: GameState): YardItem[] {
  const { n, cells, open } = gridOf(s);
  if (!s.yardItems) return fromLots(s, n, cells);
  const out: YardItem[] = [];
  const homeless: string[] = [];
  for (const it of s.yardItems) {
    if (!valid(s, it.id) || out.some((o) => o.id === it.id)) continue;
    if (fitsAmong(out, it, n, open)) out.push(it);
    else homeless.push(it.id);
  }
  // Pieces that no longer fit where they were (the garden layout changed) move to the first open spot.
  for (const id of homeless) {
    for (const at of cells) {
      const it = [{ id, at }, { id, at, turn: true }].find((x) => fitsAmong(out, x, n, open));
      if (it) { out.push(it); break; }
    }
  }
  return out;
}

/** Can this decoration go there (ignoring where it is now)? */
export function canPlace(s: GameState, id: string, at: number, turn?: boolean): boolean {
  const { n, open } = gridOf(s);
  return fitsAmong(itemsOf(s).filter((o) => o.id !== id), turn ? { id, at, turn } : { id, at }, n, open);
}

/** Puts a decoration on a tile (moving it if it's already out). Unchanged if it doesn't fit. */
export function placeItem(s: GameState, id: string, at: number, turn?: boolean): GameState {
  if (!valid(s, id) || !canPlace(s, id, at, turn)) return s;
  const rest = itemsOf(s).filter((o) => o.id !== id);
  return { ...s, yardItems: [...rest, turn ? { id, at, turn } : { id, at }] };
}

/** Places it at the tile, or the nearest spot where it fits (turned if that's what fits). */
export function placeNear(s: GameState, id: string, at: number): { state: GameState; ok: boolean } {
  const cur = itemsOf(s).find((o) => o.id === id);
  const turns = cur?.turn ? [true, false] : [false, true];
  for (const t of turns) if (canPlace(s, id, at, t)) return { state: placeItem(s, id, at, t), ok: true };
  // Shift up and left so a big piece can start a tile or two back.
  const { r, c } = cellRC(at);
  for (const [dr, dc] of [[0, -1], [-1, 0], [-1, -1]]) {
    if (r + dr < 0 || c + dc < 0) continue;
    for (const t of turns) if (canPlace(s, id, cellAt(r + dr, c + dc), t)) return { state: placeItem(s, id, cellAt(r + dr, c + dc), t), ok: true };
  }
  return { state: s, ok: false };
}

export const removeItem = (s: GameState, id: string): GameState => ({ ...s, yardItems: itemsOf(s).filter((o) => o.id !== id) });

/** Turns a 2x1 piece a quarter (it stays put if there isn't room). */
export function turnItem(s: GameState, id: string): { state: GameState; ok: boolean } {
  const it = itemsOf(s).find((o) => o.id === id);
  if (!it || !canTurn(id)) return { state: s, ok: false };
  if (!canPlace(s, id, it.at, !it.turn)) return { state: s, ok: false };
  return { state: placeItem(s, id, it.at, !it.turn), ok: true };
}

/** The decoration on top at a tile (or the ground piece if that's all there is). */
export function itemAt(s: GameState, cell: number): YardItem | undefined {
  const { n } = gridOf(s);
  const here = itemsOf(s).filter((o) => (coverOf(o, n) ?? []).includes(cell));
  return here.find((o) => !isGround(o.id)) ?? here[0];
}
/** Whether something could still stand on this tile. */
export function topFree(s: GameState, cell: number): boolean {
  const { n, open } = gridOf(s);
  if (!open.has(cell)) return false;
  return !itemsOf(s).some((o) => !isGround(o.id) && (coverOf(o, n) ?? []).includes(cell));
}

/** Decoration ids in the garden, for friends' views and perks. */
export const lotsOf = (s: GameState): (string | null)[] => itemsOf(s).map((o) => o.id);
/** The garden as friends see it: how big it is and where everything stands. */
export const gardenCard = (s: GameState) => ({ n: gridN(s), open: lotCount(s), items: itemsOf(s) });

/** Older screens place by "lot number": that's the nth open tile. */
export function placeDecor(s: GameState, lot: number, id: string | null): GameState {
  const { cells } = gridOf(s);
  const at = cells[lot];
  if (at === undefined) return s;
  const cur = itemAt(s, at);
  let next = cur && cur.id !== id ? removeItem(s, cur.id) : s;
  if (id) next = placeNear(next, id, at).state;
  return next;
}

export const ownedDecor = (s: GameState) => COSMETICS.filter((c) => c.slot === 'decor' && owns(s, c.id));
