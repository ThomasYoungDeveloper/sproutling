import type { GameState, OwnedPet } from './types';
import * as A from './actions';

/**
 * Friendship: 1 to 5 hearts per sprite, earned by caring for it and walking together.
 * Care counts a little each day (so it can't be farmed); granting a wish and walking add more.
 * Each new level gives one small thing.
 */

/** Points needed to reach each level (index 0 = level 1). */
export const FRIEND_POINTS = [0, 15, 40, 80, 140];
export const MAX_FRIEND = FRIEND_POINTS.length;

export const FRIEND_UNLOCKS: Record<number, string> = {
  2: 'Walk buddy finds +1 snack a day',
  3: '300 coins',
  4: 'Walk buddy finds its favorite treat more often',
  5: 'A Gold chest',
};

/** Points for each kind of care, and how many times a day it counts. */
export const CARE_POINTS = { fed: { pts: 2, max: 1 }, played: { pts: 1, max: 3 }, treat: { pts: 2, max: 1 }, petted: { pts: 1, max: 5 } } as const;
export type CareKind = keyof typeof CARE_POINTS;
export const WISH_FRIEND = 5;
export const WALK_FRIEND = 1; // per 2,000 steps as walk buddy

export function friendLevel(points: number): number {
  let lv = 1;
  FRIEND_POINTS.forEach((need, i) => {
    if (points >= need) lv = i + 1;
  });
  return lv;
}

export function friendOf(p: Pick<OwnedPet, 'friendship'>): { level: number; points: number; into: number; need: number; max: boolean } {
  const points = p.friendship ?? 0;
  const level = friendLevel(points);
  const max = level >= MAX_FRIEND;
  const from = FRIEND_POINTS[level - 1];
  const to = max ? from : FRIEND_POINTS[level];
  return { level, points, into: points - from, need: to - from, max };
}

/** Adds friendship to one sprite and hands out any level rewards it just reached. */
export function addFriendship(s: GameState, petId: string | undefined, n: number): GameState {
  const pet = petId ? s.pets.find((p) => p.id === petId) : undefined;
  if (!pet || n <= 0) return s;
  const before = friendLevel(pet.friendship ?? 0);
  const points = (pet.friendship ?? 0) + n;
  const after = friendLevel(points);
  let next: GameState = { ...s, pets: s.pets.map((p) => (p.id === pet.id ? { ...p, friendship: points } : p)) };
  if (after > before) {
    const rewarded = pet.friendRewarded ?? 1;
    for (let lv = Math.max(before, rewarded) + 1; lv <= after; lv++) {
      if (lv === 3) next = { ...next, coins: next.coins + 300 };
      if (lv === 5) next = A.grantChest(next, 'gold', `Best friends with ${pet.nickname}`);
      next = { ...next, friendUps: [...(next.friendUps ?? []), { petId: pet.id, level: lv }] };
    }
    next = { ...next, pets: next.pets.map((p) => (p.id === pet.id ? { ...p, friendRewarded: Math.max(after, rewarded) } : p)) };
  }
  return next;
}

/** Friendship from one bit of care for the active sprite, within today's limits. */
export function careFriendship(s: GameState, kind: CareKind, petId = s.activePetId): GameState {
  if (!petId) return s;
  const day = A.todayKey(s);
  const rec = s.friendDay?.day === day ? s.friendDay : { day, pets: {} };
  const mine = rec.pets[petId] ?? {};
  const used = mine[kind] ?? 0;
  if (used >= CARE_POINTS[kind].max) return s;
  const next = { ...s, friendDay: { day, pets: { ...rec.pets, [petId]: { ...mine, [kind]: used + 1 } } } };
  return addFriendship(next, petId, CARE_POINTS[kind].pts);
}

/** How many more pets count today (for the "rub your sprite" hint). */
export function pettingLeft(s: GameState, petId = s.activePetId): number {
  if (!petId) return 0;
  const rec = s.friendDay?.day === A.todayKey(s) ? s.friendDay : undefined;
  return CARE_POINTS.petted.max - (rec?.pets[petId]?.petted ?? 0);
}

export const petPet = (s: GameState) => careFriendship(s, 'petted');

/** Shows the oldest waiting level-up; call clearFriendUp once it's been celebrated. */
export const nextFriendUp = (s: GameState) => s.friendUps?.[0] ?? null;
export const clearFriendUp = (s: GameState): GameState => ({ ...s, friendUps: (s.friendUps ?? []).slice(1) });

/** The sprite you walk with: your pick if you still have it, otherwise your active sprite. */
export function buddyOf(s: GameState): OwnedPet | undefined {
  return s.pets.find((p) => p.id === s.buddyId) ?? A.activePet(s) ?? s.pets[0];
}
export const setBuddy = (s: GameState, petId: string): GameState => (s.pets.some((p) => p.id === petId) ? { ...s, buddyId: petId } : s);
