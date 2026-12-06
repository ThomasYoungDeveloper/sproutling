/**
 * Features switched off while the game focuses on walking, hatching, collecting and battling.
 * Hidden, not deleted: flip a flag back to bring a feature back, and nobody loses anything.
 */
export const HIDDEN: { plaza: boolean; fashionShow: boolean; healthHabits: boolean; catching: boolean; gestures: boolean } = {
  plaza: true,
  fashionShow: true,
  /** Steps only: water, sleep, exercise, mindful minutes and activity rings are hidden. */
  healthHabits: true,
  /** Catching wild sprites is off until it's polished: collecting is hatching only. */
  catching: true,
  /** Gesture mini-games on attacks are off: tapping a move just uses it, like classic monster battles. */
  gestures: true,
};
