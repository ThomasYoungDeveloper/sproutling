import type { GameState } from './types';
import { careFriendship } from './friendship';

/**
 * Sprites at play in the garden: what each decoration lets a sprite do, and sprites becoming friends.
 * The moments themselves are animation (GardenScene); this keeps the rules and the small rewards.
 */
export type Activity = 'sit' | 'splash' | 'nap' | 'petals' | 'warm' | 'wave' | 'snack' | 'run';

const USE: Record<string, Activity> = {
  bench: 'sit', swing: 'sit',
  koi: 'splash', fountain: 'splash', stonefountain: 'splash',
  picnic: 'nap', rug: 'nap', roundrug: 'nap', deck: 'nap', clover: 'nap', zengarden: 'nap',
  sakura_tree: 'petals', maple: 'petals', wishtree: 'petals', gumdroptree: 'petals', palm: 'petals', festivepine: 'petals',
  lantern: 'warm', snowlantern: 'warm', lamppost: 'warm',
};
/** What a sprite does with this decoration, if anything. */
export const activityFor = (decorId: string): Activity | undefined => USE[decorId];

/** Pair key for two sprites, the same whichever order. */
export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
export const FRIENDS_AFTER = 3;
export const areFriends = (s: GameState, a: string, b: string) => (s.spriteFriends?.[pairKey(a, b)] ?? 0) >= FRIENDS_AFTER;

/**
 * Two sprites played together: +1 friendship each (up to 5 a day each), and one step closer to being friends.
 * Returns whether they just became friends.
 */
export function playTogether(s: GameState, a: string, b: string): { state: GameState; newFriends: boolean } {
  if (a === b) return { state: s, newFriends: false };
  const key = pairKey(a, b);
  const before = s.spriteFriends?.[key] ?? 0;
  let next: GameState = { ...s, spriteFriends: { ...(s.spriteFriends ?? {}), [key]: before + 1 } };
  next = careFriendship(careFriendship(next, 'garden', a), 'garden', b);
  return { state: next, newFriends: before + 1 === FRIENDS_AFTER };
}

/** A sprite enjoyed a decoration on its own: +1 friendship (shares the same 5-a-day). */
export const enjoyDecor = (s: GameState, petId: string): GameState => careFriendship(s, 'garden', petId);
