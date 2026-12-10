import type { GameState } from './types';
import { lotsOf } from './yard';

/**
 * Garden perks: the four Legendary decorations each give one perk while they stand on a lot.
 * Place as many as you like for looks; up to 3 perks work at a time (you choose which).
 */
export type PerkId = 'bonus' | 'skin' | 'egg' | 'shiny';
export const PERK_CAP = 3;
export const PERKS: Record<string, { perk: PerkId; name: string; text: string }> = {
  luckycat: { perk: 'bonus', name: 'Bonus prizes', text: '+10% chance of a bonus prize from chests and the daily wheel' },
  foxshrine: { perk: 'skin', name: 'Skin luck', text: 'skins hatch about 25% more often (1 in 200 becomes 1 in 160)' },
  torii: { perk: 'egg', name: 'Egg luck', text: 'eggs are about 25% more likely to be Rare or better' },
  crystals: { perk: 'shiny', name: 'Shiny luck', text: 'shinies hatch about 25% more often (1 in 100 becomes 1 in 80)' },
};
export const PERK_BOOST = 1.25;
export const BONUS_PRIZE_CHANCE = 0.1;
/** Common and Uncommon eggs that turn Rare with Egg luck (about +25% Rare or better from walks and chests). */
export const EGG_UPGRADE_CHANCE = 0.03;

/** Legendary pieces standing on a lot (each could give its perk). */
export const placedPerkPieces = (s: GameState) => lotsOf(s).filter((id): id is string => !!id && !!PERKS[id]);

/** The pieces whose perks are working now: your picks among the placed ones (or the first 3 placed). */
export function activePerkPieces(s: GameState): string[] {
  const placed = placedPerkPieces(s);
  const chosen = s.perksOn ? s.perksOn.filter((id) => placed.includes(id)) : placed;
  return chosen.slice(0, PERK_CAP);
}
export const perkOn = (s: GameState, perk: PerkId) => activePerkPieces(s).some((id) => PERKS[id].perk === perk);

/** Turn one piece's perk on or off (never more than 3 on). */
export function togglePerk(s: GameState, id: string): GameState {
  const on = activePerkPieces(s);
  if (on.includes(id)) return { ...s, perksOn: on.filter((x) => x !== id) };
  if (!placedPerkPieces(s).includes(id) || on.length >= PERK_CAP) return s;
  return { ...s, perksOn: [...on, id] };
}
