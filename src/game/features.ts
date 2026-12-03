/**
 * Features switched off while the game focuses on walking, hatching, collecting and battling.
 * Hidden, not deleted: flip a flag back to bring a feature back, and nobody loses anything.
 */
export const HIDDEN = {
  plaza: true,
  fashionShow: true,
} as const;
