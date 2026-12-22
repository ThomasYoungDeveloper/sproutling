import { accountLevel, accountXp, accountXpFor } from './account';
import type { GameState } from './types';
import { levelFor, xpForLevel } from './scoring';

/**
 * The unlock plan: the core game is open from level 1, and the rest opens one thing at a time
 * as your highest pet levels up, so new players aren't hit with everything at once.
 * Players who started before this keep everything open.
 */

export type Feature = 'shop' | 'wheel' | 'sprites' | 'trips' | 'battles' | 'social' | 'group' | 'guild' | 'tower' | 'breeding';

export interface FeatureInfo {
  id: Feature;
  level: number;
  name: string;
  /** Shown on the "now open" card. */
  title: string;
  /** A short, teasing line (not a list of rules). */
  text: string;
  /** The same tease using the pet's name, for the pop-up and notification. */
  tease: (pet: string) => string;
  /** One line for the "Coming up" teaser. */
  soon: string;
  /** The one-line pointer shown on the feature after Try it now. */
  hint?: string;
  /** Where to find it, for the card's button. */
  go: 'home' | 'friends' | 'battle' | 'dex' | 'shop';
}

export const FEATURES: FeatureInfo[] = [
  { id: 'shop', level: 2, name: 'Shops', title: 'The shops are open!', text: 'Two shops just opened their doors. Go see what’s on the shelves.', tease: () => 'Two shops just opened their doors. Go see what’s on the shelves.', soon: 'Spend your coins on new looks', go: 'shop' },
  { id: 'wheel', level: 2, name: 'Lucky Wheel', title: 'The Lucky Wheel is here!', text: 'Finish your daily goals to spin it.', tease: () => 'Finish your daily goals to spin it.', soon: 'Something lucky is coming', go: 'home' },
  { id: 'sprites', level: 2, name: 'Sprites', title: 'Your sprite book is open!', text: 'See every sprite you\'ve found, and the ones still out there.', tease: () => 'See every sprite you\'ve found, and the ones still out there.', soon: 'Your sprite book', go: 'dex' },
  { id: 'trips', hint: 'Tap here to pick today\'s trail', level: 3, name: 'Trails', title: 'Pick your trail!', text: 'Choose where today\'s walk goes. Each trail has its own finds, and wild sprites for your Partner to fight.', tease: (p) => `Choose where you and ${p} walk each day`, soon: 'Pick where your walk goes', go: 'home' },
  { id: 'battles', hint: 'Wild sprites, practice and friend battles live in the Battle tab', level: 3, name: 'Battles', title: 'Battles are open!', text: 'Something’s rustling out there. Is your pet ready?', tease: (p) => `Something’s rustling out there. Is ${p} ready?`, soon: 'Something’s rustling out there', go: 'battle' },
  { id: 'social', hint: 'Add a friend and send a gift each day', level: 4, name: 'Friends', title: 'Friends are here!', text: 'Add a friend and send each other a gift every day.', tease: (p) => `${p} wants to meet some friends`, soon: 'Walk with friends', go: 'friends' },
  { id: 'group', hint: 'Find or start a group under Chat', level: 4, name: 'Start a group', title: 'You can start a group!', text: 'Make a group for your walking club, coworkers or neighbors, and chat together.', tease: () => 'Make a group for your walking club, coworkers or neighbors, and chat together.', soon: 'Start your own group', go: 'friends' },
  { id: 'guild', hint: 'Start your own guild here', level: 5, name: 'Start a guild', title: 'You can start a guild!', text: 'Make your own guild with its own crest for 500 coins.', tease: () => 'Make your own guild with its own crest for 500 coins.', soon: 'Start your own guild', go: 'friends' },
  { id: 'tower', hint: 'Climb the Sky Tower here', level: 6, name: 'Sky Tower', title: 'The Sky Tower is open!', text: 'A tower has appeared in the clouds. How high can you climb?', tease: () => 'A tower has appeared in the clouds. How high can you climb?', soon: 'Something is up in the clouds', go: 'battle' },
  { id: 'breeding', hint: 'Pick two pets to make an egg', level: 8, name: 'The Nursery', title: 'The Nursery is open!', text: 'Two pets, one egg… what will hatch?', tease: () => 'Two pets, one egg… what will hatch?', soon: 'Breed stronger pets', go: 'dex' },
];
export const FEATURE_BY_ID = Object.fromEntries(FEATURES.map((f) => [f.id, f])) as Record<Feature, FeatureInfo>;

/** Your account level (see game/account.ts): unlocks follow it, not your pets. */
export const topLevel = (s: GameState) => accountLevel(s);
/** Account XP still needed to reach a level. */
export const xpToLevel = (s: GameState, level: number) => Math.max(0, accountXpFor(level) - accountXp(s));

/** Staged unlocks are for new players only (accounts made after Dec 21, 2026): everyone else keeps everything open. */
export const allOpen = (s: GameState) => !s.onboard?.staged;

export function unlocked(s: GameState, f: Feature): boolean {
  return allOpen(s) || topLevel(s) >= FEATURE_BY_ID[f].level;
}

/** The next thing that will open, if any. */
export function nextUnlock(s: GameState): FeatureInfo | undefined {
  if (allOpen(s)) return undefined;
  return FEATURES.find((f) => !unlocked(s, f.id));
}

/** A feature that just opened and hasn't had its card shown yet. */
export function newUnlock(s: GameState): FeatureInfo | undefined {
  if (allOpen(s)) return undefined;
  const seen = new Set(s.onboard?.seen ?? []);
  return FEATURES.find((f) => unlocked(s, f.id) && !seen.has(f.id));
}

export const markSeen = (s: GameState, f: Feature): GameState => ({
  ...s,
  onboard: { ...s.onboard, seen: [...new Set([...(s.onboard?.seen ?? []), f])] },
});

/** "Opens at level 3" for locked spots. */
export const lockedText = (f: Feature) => `Opens at account level ${FEATURE_BY_ID[f].level}`;

/** What the level-up pop-up should show: an account level you reached that hasn't had its pop-up yet. */
export interface LevelMoment {
  level: number;
  /** Everything that opened since the last pop-up (missed ones included). */
  unlocks: FeatureInfo[];
  /** The next thing to open, for plain level-ups. */
  next?: FeatureInfo;
}

export function levelMoment(s: GameState): LevelMoment | null {
  const shown = s.onboard?.levelShown;
  const top = topLevel(s);
  if (shown === undefined || top <= shown || !s.pets.length) return null;
  const seen = new Set(s.onboard?.seen ?? []);
  const unlocks = allOpen(s) ? [] : FEATURES.filter((f) => f.level <= top && !seen.has(f.id));
  return { level: top, unlocks, next: nextUnlock(s) };
}

/** Records that the pop-up for this level was shown (first run just records the current level, with no pop-up). */
export const markLevelShown = (s: GameState, level = topLevel(s)): GameState => ({
  ...s,
  onboard: { ...s.onboard, levelShown: Math.max(level, s.onboard?.levelShown ?? 0) },
});
