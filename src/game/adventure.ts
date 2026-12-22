import type { ChestKind, GameState, Rarity } from './types';
import { HIDDEN } from './features';
import * as A from './actions';
import { SPECIES_BY_ID } from './species';
import { FOOD_BY_ID } from './food';
import { RARITY_INFO } from './rarity';
import type { WalkFind } from './walkFinds';

/**
 * The idle walking adventure: everything your sprite found today, told as little story moments
 * ("1,200 steps: dug up a Silver chest by the old oak"). The finds themselves are rolled in walkFinds.ts;
 * this file keeps today's log and writes the story lines.
 */

export type Moment =
  | { kind: 'chest'; at: number; chest: ChestKind }
  | { kind: 'egg'; at: number; rarity: Rarity }
  | { kind: 'food'; at: number; foodId: string }
  | { kind: 'potion'; at: number }
  | { kind: 'coins'; at: number; coins: number }
  | { kind: 'wild'; at: number; wildId: string; speciesId: string; rarity: Rarity }
  | { kind: 'snack'; at: number; item: string; buddy?: boolean }
  | { kind: 'stop'; at: number; n: number; coins?: number; chest?: ChestKind }
  | { kind: 'fight'; at: number; speciesId: string; name: string; won: boolean; hpAfter: number; coins: number; xp: number; fork?: number }
  | { kind: 'fork'; at: number; n: number; choice: 'safe' | 'risky'; coins?: number }
  | { kind: 'guardian'; at: number; speciesId: string; chest?: import('./types').ChestKind };

export const toMoment = (f: WalkFind): Moment =>
  f.kind === 'wild' ? { kind: 'wild', at: f.at, wildId: f.wild.id, speciesId: f.wild.speciesId, rarity: f.wild.rarity } : (f as Moment);

/** Today's moments, newest first. */
export function momentsToday(s: GameState): Moment[] {
  const w = s.walkFinds;
  if (!w || w.day !== A.todayKey(s)) return [];
  return [...(w.log ?? [])].sort((a, b) => b.at - a.at);
}

/** The step counts where the next finds can happen (every 1,000), for "Coming up". */
export function comingUp(s: GameState, n = 3): number[] {
  const steps = A.today(s).steps;
  const next = (Math.floor(steps / 1000) + 1) * 1000;
  return Array.from({ length: n }, (_, i) => next + i * 2000);
}

const PLACES = ['by the old oak', 'under a mossy log', 'near the pond', 'behind a hedge', 'in the tall grass', 'beside a sleepy fox den', 'under a park bench', 'at the bottom of a hill', 'next to a lamppost', 'in a pile of leaves'];
const CHEST_NAME: Record<ChestKind, string> = { bronze: 'Bronze chest', silver: 'Silver chest', gold: 'Gold chest', rainbow: 'Rainbow Chest' };

const pick = <T,>(list: T[], seed: number) => list[Math.abs(Math.floor(seed)) % list.length];

/** The story line for a moment. Always the same for the same moment. */
export function momentText(m: Moment, pet: string): string {
  const where = pick(PLACES, m.at / 1000 + m.kind.length);
  switch (m.kind) {
    case 'chest':
      return pick([`${pet} dug up a ${CHEST_NAME[m.chest]} ${where}`, `${pet} sniffed out a ${CHEST_NAME[m.chest]} ${where}`], m.at);
    case 'egg':
      return `${pet} found a ${RARITY_INFO[m.rarity].label} egg tucked ${where}`;
    case 'food': {
      const f = FOOD_BY_ID[m.foodId];
      return pick([`${pet} found ${f?.name ?? 'a snack'} ${where}`, `${pet} spotted ${f?.name ?? 'a snack'} on a picnic blanket`], m.at);
    }
    case 'potion':
      return `${pet} found a Small Potion ${where}`;
    case 'coins':
      return pick([`${pet} chased a butterfly and found coins under a leaf`, `${pet} found coins ${where}`, `A friendly squirrel shared some coins with ${pet}`], m.at);
    case 'snack':
      return m.buddy ? `${pet} sniffed out a ${m.item}, its favorite!` : `${pet} found a ${m.item} ${where}`;
    case 'stop':
      return m.chest ? `Trail stop ${m.n}: a ${CHEST_NAME[m.chest]} was waiting at the end of the trail` : `Trail stop ${m.n}: ${pet} found ${m.coins} coins at the signpost`;
    case 'fight':
      return m.won ? `${pet} beat a ${m.name}${m.fork ? ' on the risky path' : ''} (${m.hpAfter}% HP left)` : `${pet} was knocked out by a ${m.name} and is resting`;
    case 'fork':
      return m.choice === 'safe' ? `Stop ${m.n}: ${pet} took the safe path and found ${m.coins} coins` : `Stop ${m.n}: ${pet} took the risky path`;
    case 'guardian':
      return `You beat ${SPECIES_BY_ID[m.speciesId]?.name ?? 'the'} Guardian at the end of the trail!${m.chest ? ` A ${m.chest} chest was waiting behind it.` : ''}`;
    case 'wild':
      return pick([`A wild ${SPECIES_BY_ID[m.speciesId]?.name ?? 'sprite'} peeked out ${where} and followed you home`, `A wild ${SPECIES_BY_ID[m.speciesId]?.name ?? 'sprite'} followed ${pet} home`], m.at);
  }
}

/** Short reward label for a moment's row. */
export function momentReward(m: Moment): string {
  switch (m.kind) {
    case 'chest':
      return 'Chest';
    case 'egg':
      return 'Egg';
    case 'food':
      return '+1 snack';
    case 'potion':
      return '+1 potion';
    case 'coins':
      return `+${m.coins}`;
    case 'snack':
      return '+1 treat';
    case 'stop':
      return m.chest ? 'Chest' : `+${m.coins}`;
    case 'fight':
      return m.won ? `+${m.xp} XP` : 'Knocked out';
    case 'fork':
      return m.choice === 'safe' ? `+${m.coins}` : 'Risky';
    case 'guardian':
      return m.chest ? '2 chests' : 'Silver chest';
    case 'wild':
      return HIDDEN.catching ? 'Battle' : 'Befriend';
  }
}
