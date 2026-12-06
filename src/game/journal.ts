import type { GameState } from './types';
import type { Moment } from './adventure';
import type { TrailId } from './trails';
import { TRAIL_IDS } from './trails';
import { STEPS_PER_KM } from './rarity';
import { friendLevel } from './friendship';

/**
 * The walk journal: when a new day starts, yesterday's walk becomes a page
 * (steps, trail, buddy and the best things found). Stickers mark big milestones.
 */

export interface JournalPage {
  day: string;
  steps: number;
  trail: TrailId;
  buddy?: { name: string; speciesId: string };
  moments: Moment[];
}

export const MAX_PAGES = 60;

/** The highlights worth keeping on a page: chests, eggs, wild sprites, then the rest, up to 4. */
export function highlights(moments: Moment[]): Moment[] {
  const rank = (m: Moment) => (m.kind === 'chest' ? 0 : m.kind === 'egg' ? 1 : m.kind === 'wild' ? 2 : m.kind === 'stop' ? 3 : 4);
  return [...moments].sort((a, b) => rank(a) - rank(b) || a.at - b.at).slice(0, 4);
}

/** Turns the walk log of a finished day into a page (skipped if nothing happened). */
export function archiveDay(s: GameState): GameState {
  const w = s.walkFinds;
  if (!w || !w.log?.length) return s;
  if (s.journal?.some((p) => p.day === w.day)) return s;
  const steps = s.days[w.day]?.steps ?? 0;
  const trail = s.trail?.day === w.day ? s.trail.id : 'meadow';
  const buddy = s.pets.find((p) => p.id === s.buddyId) ?? s.pets.find((p) => p.id === s.activePetId);
  const page: JournalPage = { day: w.day, steps, trail, ...(buddy ? { buddy: { name: buddy.nickname, speciesId: buddy.speciesId } } : {}), moments: highlights(w.log) };
  return { ...s, journal: [page, ...(s.journal ?? [])].slice(0, MAX_PAGES) };
}

export interface Sticker {
  id: string;
  label: string;
  done: boolean;
  progress: string;
}

export function stickers(s: GameState): Sticker[] {
  const days = Object.values(s.days);
  const totalSteps = days.reduce((a, d) => a + (d.steps ?? 0), 0);
  const km = Math.floor(totalSteps / STEPS_PER_KM);
  const best = days.reduce((a, d) => Math.max(a, d.steps ?? 0), 0);
  const hatched = s.stats?.hatched ?? 0;
  const seen = s.trailsSeen?.length ?? 0;
  const besties = s.pets.filter((p) => friendLevel(p.friendship ?? 0) >= 5).length;
  const pages = s.journal?.length ?? 0;
  return [
    { id: 'tenk', label: 'A 10,000-step day', done: best >= 10000, progress: `Best: ${best.toLocaleString()}` },
    { id: 'km100', label: '100 km walked', done: km >= 100, progress: `${Math.min(km, 100)} / 100 km` },
    { id: 'hatch50', label: '50 eggs hatched', done: hatched >= 50, progress: `${Math.min(hatched, 50)} / 50` },
    { id: 'trails', label: 'Walk every trail', done: seen >= TRAIL_IDS.length, progress: `${seen} / ${TRAIL_IDS.length}` },
    { id: 'bestie', label: 'Best friends with a sprite', done: besties > 0, progress: besties ? 'Done' : 'Reach 5 hearts' },
    { id: 'pages30', label: '30 journal pages', done: pages >= 30, progress: `${Math.min(pages, 30)} / 30` },
  ];
}
