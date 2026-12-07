import { useEffect, useState } from 'react';
import { useGame } from '../state/GameContext';
import { healthProvider, isVerified } from './health';
import * as A from '../game/actions';
import { advanceWalk, type WalkFind } from '../game/walkFinds';
import { RARITY_INFO } from '../game/rarity';
import { FOOD_BY_ID } from '../game/food';
import { SPECIES_BY_ID } from '../game/species';
import { play } from './sound';
import { toMoment, type Moment } from '../game/adventure';

const CHEST_LABEL = { bronze: 'Bronze chest', silver: 'Silver chest', gold: 'Gold chest', rainbow: 'Rainbow Chest' } as const;
// Bright versions of the rarity colors, readable on the dark notice.
const ON_DARK = { common: '#C9D3D6', uncommon: '#62D99C', rare: '#62B6F5', epic: '#C9A2F7', legendary: '#FFCF4D' } as const;
const CHEST_COLOR = { bronze: '#E8A066', silver: '#D6DEE3', gold: '#FFD24D', rainbow: '#E0B8FF' } as const;

/** One line in the "Found on your walk" list. */
export type FindRow = { key: string; icon: string; label: string; count: number; color: string };

/** Groups finds into rows like "🥕 Carrot ×2", colored by rarity. */
export function findRows(finds: WalkFind[]): FindRow[] {
  const rows = new Map<string, FindRow>();
  for (const f of finds) {
    const row: Omit<FindRow, 'count'> =
      f.kind === 'food'
        ? { key: `food:${f.foodId}`, icon: FOOD_BY_ID[f.foodId]?.emoji ?? '🍽️', label: FOOD_BY_ID[f.foodId]?.name ?? 'Food', color: ON_DARK[FOOD_BY_ID[f.foodId]?.rarity ?? 'common'] }
        : f.kind === 'chest'
          ? { key: `chest:${f.chest}`, icon: '🎁', label: CHEST_LABEL[f.chest], color: CHEST_COLOR[f.chest] }
          : f.kind === 'potion'
            ? { key: 'potion', icon: '🧪', label: 'Small Potion', color: '#FF8FB4' }
            : f.kind === 'coins'
              ? { key: 'coins', icon: '🪙', label: `${f.coins} coins`, color: '#FFD24D' }
            : f.kind === 'wild'
              ? { key: `wild:${f.wild.id}`, icon: '⚔️', label: `Wild ${SPECIES_BY_ID[f.wild.speciesId]?.name ?? 'pet'} appeared`, color: ON_DARK[f.wild.rarity] }
              : f.kind === 'snack'
                ? { key: `snack:${f.item}`, icon: '🍪', label: f.item, color: '#FFB86B' }
                : f.kind === 'stop'
                  ? { key: `stop:${f.n}`, icon: '🚩', label: f.chest ? `Trail stop ${f.n}: chest` : `Trail stop ${f.n}`, color: '#8BE3B0' }
                  : { key: `egg:${f.rarity}`, icon: '🥚', label: `${RARITY_INFO[f.rarity].label} egg`, color: ON_DARK[f.rarity] };
    const had = rows.get(row.key);
    rows.set(row.key, { ...row, count: (had?.count ?? 0) + 1 });
  }
  return [...rows.values()];
}

export type WalkRecapData = { moments: Moment[]; steps: number };

/** Rolls walking finds whenever today's steps cross a new 1,000, and returns the walk recap to show. */
export function useWalkFinds(ready: boolean): [WalkRecapData | null, () => void] {
  const { state, apply } = useGame();
  const [note, setNote] = useState<WalkRecapData | null>(null);
  const steps = A.today(state).steps;

  useEffect(() => {
    if (!ready || !state.activePetId) return;
    const verified = isVerified(healthProvider());
    const now = Date.now();
    const r = advanceWalk(state, verified, now);
    if (r.state === state) return;
    const checkedBefore = state.walkFinds?.day === A.todayKey(state) ? state.walkFinds.checked : -1;
    apply((s) => advanceWalk(s, verified, now).state);
    const moments = [...r.finds.map(toMoment), ...r.fights];
    if (!moments.length) return;
    const walked = Math.max(0, (Math.floor(steps / 1000) - Math.max(0, checkedBefore)) * 1000);
    // Several syncs in a row add up into one recap.
    setNote((prev) => ({ moments: [...(prev?.moments ?? []), ...moments].sort((a, b) => a.at - b.at), steps: (prev?.steps ?? 0) + walked }));
    play(r.finds.some((f) => f.kind === 'egg') ? 'crack' : 'chest');
  }, [ready, steps, state.activePetId, state.walkFinds?.forks]);

  return [note, () => setNote(null)];
}
