import type { GameState } from './types';
import { FOOD_BY_ID } from './food';
import { MARKET_PRICE } from './market';
import { COSMETICS } from './cosmetics';
import { FAVORITE_TREAT, UNIVERSAL_TREAT } from './bond';

/**
 * Care, food, snacks, wishes and toys were retired when the garden became a place to rest.
 * Old items are traded in once for coins (half their value; players only see the coin total).
 */
export const TRADE_IN_RATE = 0.5;
/** Snacks and the medicine for the old Sick need. */
const SNACKS = new Set([...Object.values(FAVORITE_TREAT), UNIVERSAL_TREAT, 'medicine']);
const SNACK_VALUE: Record<string, number> = { medicine: 15 };
const snackValue = (k: string) => SNACK_VALUE[k] ?? 20;

export interface TradeIn {
  toys: string[];
  toyCoins: number;
  foods: number;
  foodCoins: number;
  snacks: number;
  snackCoins: number;
  total: number;
}

/** What a save would get back. Pure: nothing changes. */
export function tradeInFor(s: GameState): TradeIn {
  const toys = COSMETICS.filter((c) => c.slot === 'toy' && c.price > 0 && s.wardrobe?.[c.id]);
  const toyCoins = Math.round(toys.reduce((a, c) => a + c.price, 0) * TRADE_IN_RATE);
  let foods = 0;
  let foodValue = 0;
  for (const [id, n] of Object.entries(s.foods ?? {})) {
    const f = FOOD_BY_ID[id];
    if (!f || n <= 0) continue;
    foods += n;
    foodValue += n * MARKET_PRICE[f.rarity];
  }
  const foodCoins = Math.round(foodValue * TRADE_IN_RATE);
  let snacks = 0;
  let snackValueSum = 0;
  for (const [k, n] of Object.entries(s.items ?? {})) if (SNACKS.has(k) && n > 0) { snacks += n; snackValueSum += n * snackValue(k); }
  const snackCoins = Math.round(snackValueSum * TRADE_IN_RATE);
  return { toys: toys.map((c) => c.name), toyCoins, foods, foodCoins, snacks, snackCoins, total: toyCoins + foodCoins + snackCoins };
}

/** Runs once per save: trades in old care items and clears care state. Leaves a note to show the player. */
export function retireCare(s: GameState): GameState {
  if (s.careV2) return s;
  const t = tradeInFor(s);
  const wardrobe = { ...(s.wardrobe ?? {}) };
  for (const c of COSMETICS) if (c.slot === 'toy') delete wardrobe[c.id];
  const items = Object.fromEntries(Object.entries(s.items ?? {}).filter(([k]) => !SNACKS.has(k)));
  return {
    ...s,
    careV2: true,
    coins: s.coins + t.total,
    wardrobe,
    items,
    foods: {},
    careNeeds: undefined,
    partnerId: s.partnerId ?? s.activePetId ?? s.pets[0]?.id,
    // Gardens had 5 lots before they grew with level: nobody loses one.
    ...(s.pets.length ? { lotFloor: Math.max(s.lotFloor ?? 0, 5) } : {}),
    ...(s.pets.length ? { careNote: t } : {}),
  };
}
