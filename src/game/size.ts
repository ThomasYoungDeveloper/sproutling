/**
 * Sprite sizes: every new sprite rolls one when it hatches. Sprites owned before sizes existed are all Medium.
 * Purely for looks, like skins: stats never change, and battles show everyone at normal size.
 */
export type SpriteSize = 'XS' | 'S' | 'M' | 'L' | 'XL' | 'XXL';

export const SIZES: SpriteSize[] = ['XS', 'S', 'M', 'L', 'XL', 'XXL'];

export const SIZE_INFO: Record<SpriteSize, { label: string; scale: number; chance: number; color: string; top?: string }> = {
  XS: { label: 'Tiny', scale: 0.6, chance: 3, color: '#5FA9D6', top: 'Top 3%' },
  S: { label: 'Small', scale: 0.8, chance: 17, color: '#4FB985' },
  M: { label: 'Medium', scale: 1, chance: 55, color: '#8A9AA0' },
  L: { label: 'Large', scale: 1.2, chance: 20, color: '#D99A00' },
  XL: { label: 'Extra large', scale: 1.5, chance: 4, color: '#E8823E', top: 'Top 4%' },
  XXL: { label: 'Jumbo', scale: 2, chance: 1, color: '#D9502F', top: 'Top 1%' },
};

/** Sizes worth a big call-out at hatch and a badge everywhere. */
export const isSpecialSize = (z: SpriteSize) => z === 'XS' || z === 'XL' || z === 'XXL';

function fromRoll(r: number): SpriteSize {
  let acc = 0;
  for (const z of SIZES) {
    acc += SIZE_INFO[z].chance / 100;
    if (r < acc) return z;
  }
  return 'M';
}

export const rollSize = (rng: () => number = Math.random): SpriteSize => fromRoll(rng());

export const readSize = (v: unknown): SpriteSize | undefined => (typeof v === 'string' && (SIZES as string[]).includes(v) ? (v as SpriteSize) : undefined);

/** A sprite's size: the one it hatched with, or Medium for sprites from before sizes. */
export const sizeOf = (p: { id?: string; size?: unknown }): SpriteSize => readSize(p.size) ?? 'M';
