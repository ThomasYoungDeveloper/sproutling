import type { GameState, OwnedPet } from './types';
import * as A from './actions';

/**
 * Friendship: hearts you earn with each sprite, levels 1 to 8. Your Partner earns hearts from all your steps;
 * finishing trails and beating Guardians add more, and a little comes from carrying or petting it in the garden.
 * Every level is a perk for that sprite (walk perks, plus "Hang in there!" which works in every battle).
 */

/** Hearts needed to reach each level (index 0 = level 1). */
export const FRIEND_POINTS = [0, 15, 40, 80, 140, 220, 320, 450];
export const MAX_FRIEND = FRIEND_POINTS.length;

export const FRIEND_PERKS: Record<number, { name: string; text: string }> = {
  2: { name: 'Lucky finder', text: 'trail loot +5% on its walks' },
  3: { name: 'Quick feet', text: 'dodges 1 in 10 attacks in auto battles' },
  4: { name: 'Tough', text: 'takes 10% less damage on walks' },
  5: { name: 'Hang in there!', text: 'once per battle, a hit that would knock it out leaves it at 1 HP' },
  6: { name: 'Second wind', text: 'heals 5% HP after every win on walks' },
  7: { name: 'Gift giver', text: 'brings home a bonus find from every trail' },
  8: { name: 'Best friends', text: 'a heart aura look, and rests back to full twice as fast' },
};
/** Old name, kept for screens that list rewards. */
export const FRIEND_UNLOCKS: Record<number, string> = Object.fromEntries(Object.entries(FRIEND_PERKS).map(([k, v]) => [k, `${v.name}: ${v.text}`]));
export const hasPerk = (p: Pick<OwnedPet, 'friendship'> | undefined, level: number) => !!p && friendLevel(p.friendship ?? 0) >= level;

/** Hearts from carrying or petting in the garden: 1 a day per sprite. Treats, feeding and play were retired. */
export const CARE_POINTS = { fed: { pts: 0, max: 0 }, played: { pts: 0, max: 0 }, treat: { pts: 0, max: 0 }, petted: { pts: 1, max: 1 } } as const;
export type CareKind = keyof typeof CARE_POINTS;
export const WISH_FRIEND = 0;
export const WALK_FRIEND = 1; // per 2,000 steps, for your Partner
export const TRAIL_FRIEND = 3;
export const GUARDIAN_FRIEND = 5;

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
      next = { ...next, friendUps: [...(next.friendUps ?? []), { petId: pet.id, level: lv }] };
    }
    next = { ...next, pets: next.pets.map((p) => (p.id === pet.id ? { ...p, friendRewarded: Math.max(after, rewarded) } : p)) };
  }
  return next;
}

/** Friendship from one bit of care for the active sprite, within today's limits. */
export function careFriendship(s: GameState, kind: CareKind, petId = s.activePetId): GameState {
  if (!petId) return s;
  if (kind === 'petted' && !A.today(s).gardenPet) s = A.updateToday(s, (d) => ({ ...d, gardenPet: true }));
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

/** Your Partner: your pick if you still have it, otherwise your active sprite. */
export function partnerOf(s: GameState): OwnedPet | undefined {
  return s.pets.find((p) => p.id === s.partnerId) ?? A.activePet(s) ?? s.pets[0];
}
export const setPartner = (s: GameState, petId: string): GameState => (s.pets.some((p) => p.id === petId) ? { ...s, partnerId: petId } : s);

/** The sprite you walk with: your pick if you still have it, otherwise your active sprite. */
export function buddyOf(s: GameState): OwnedPet | undefined {
  return s.pets.find((p) => p.id === s.buddyId) ?? A.activePet(s) ?? s.pets[0];
}
export const setBuddy = (s: GameState, petId: string): GameState => (s.pets.some((p) => p.id === petId) ? { ...s, buddyId: petId } : s);
