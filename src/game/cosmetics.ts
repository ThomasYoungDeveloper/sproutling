import type { GameState } from './types';
import { pickWeighted, type Rng, defaultRng } from './random';
import * as A from './actions';

/**
 * Dress-up: hats sit on a pet's head, auras float around it, and scenes change the world behind it.
 * Items are owned in your wardrobe and can be put on any of your pets. Trading a pet never trades its outfit.
 */

export type Slot = 'hat' | 'aura' | 'scene' | 'toy' | 'decor';

/** How a pet reacts when you drop a toy on it. */
export type ToyReaction = 'hop' | 'munch' | 'spin' | 'bubbles' | 'notes' | 'rocket';
export type ItemRarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';

export interface Cosmetic {
  id: string;
  name: string;
  slot: Slot;
  rarity: ItemRarity;
  price: number;
  /** Shown as a Premium perk; not sold for coins. */
  premium?: boolean;
  /** Can only come from contests or achievements, never the shop or chests. */
  special?: boolean;
  /** Limited item from a seasonal event (also special). */
  event?: string;
  /** Toys: the emoji drawn for it and how the pet reacts. */
  emoji?: string;
  reaction?: ToyReaction;
  line?: string;
}

export const COSMETICS: Cosmetic[] = [
  { id: 'party', name: 'Party Hat', slot: 'hat', rarity: 'common', price: 150 },
  { id: 'flower', name: 'Flower Crown', slot: 'hat', rarity: 'common', price: 150 },
  { id: 'beanie', name: 'Cozy Beanie', slot: 'hat', rarity: 'common', price: 150 },
  { id: 'bow', name: 'Big Bow', slot: 'hat', rarity: 'common', price: 150 },
  { id: 'bunny', name: 'Bunny Ears', slot: 'hat', rarity: 'rare', price: 400 },
  { id: 'cat', name: 'Cat Ears', slot: 'hat', rarity: 'rare', price: 400 },
  { id: 'chef', name: 'Chef Hat', slot: 'hat', rarity: 'rare', price: 400 },
  { id: 'wizard', name: 'Wizard Hat', slot: 'hat', rarity: 'rare', price: 400 },
  { id: 'tophat', name: 'Top Hat', slot: 'hat', rarity: 'rare', price: 400 },
  { id: 'crown', name: 'Royal Crown', slot: 'hat', rarity: 'epic', price: 900 },
  { id: 'halo', name: 'Halo', slot: 'hat', rarity: 'epic', price: 900 },
  { id: 'kabuto', name: 'Samurai Helmet', slot: 'hat', rarity: 'epic', price: 900 },
  { id: 'goldcrown', name: 'Golden Crown', slot: 'hat', rarity: 'epic', price: 0, premium: true },
  { id: 'trophy', name: 'Champion Laurel', slot: 'hat', rarity: 'epic', price: 0, special: true },
  { id: 'acorn', name: 'Acorn Cap', slot: 'hat', rarity: 'rare', price: 0, special: true, event: 'harvest' },
  { id: 'scarecrow', name: 'Scarecrow Hat', slot: 'hat', rarity: 'epic', price: 0, special: true, event: 'harvest' },
  { id: 'santa', name: 'Holiday Hat', slot: 'hat', rarity: 'rare', price: 0, special: true, event: 'winter' },

  { id: 'hearts', name: 'Floating Hearts', slot: 'aura', rarity: 'common', price: 150 },
  { id: 'bubbles', name: 'Bubbles', slot: 'aura', rarity: 'common', price: 150 },
  { id: 'snowfall', name: 'Snowfall', slot: 'aura', rarity: 'common', price: 150 },
  { id: 'sparkles', name: 'Sparkles', slot: 'aura', rarity: 'rare', price: 400 },
  { id: 'petals', name: 'Sakura Petals', slot: 'aura', rarity: 'rare', price: 400 },
  { id: 'fireflies', name: 'Fireflies', slot: 'aura', rarity: 'rare', price: 400 },
  { id: 'stars', name: 'Shooting Stars', slot: 'aura', rarity: 'epic', price: 900 },
  { id: 'galaxy', name: 'Galaxy Swirl', slot: 'aura', rarity: 'epic', price: 0, premium: true },
  { id: 'leaves', name: 'Autumn Leaves', slot: 'aura', rarity: 'rare', price: 0, special: true, event: 'harvest' },
  { id: 'lights', name: 'Twinkle Lights', slot: 'aura', rarity: 'epic', price: 0, special: true, event: 'winter' },

  { id: 'meadow', name: 'Home Meadow', slot: 'scene', rarity: 'common', price: 0 },
  { id: 'beach', name: 'Sunny Beach', slot: 'scene', rarity: 'common', price: 250 },
  { id: 'snow', name: 'Snowy Hills', slot: 'scene', rarity: 'common', price: 250 },
  { id: 'sakura', name: 'Sakura Garden', slot: 'scene', rarity: 'rare', price: 600 },
  { id: 'candy', name: 'Candy Land', slot: 'scene', rarity: 'rare', price: 600 },
  { id: 'space', name: 'Outer Space', slot: 'scene', rarity: 'epic', price: 1200 },
  { id: 'aurora', name: 'Northern Lights', slot: 'scene', rarity: 'epic', price: 0, premium: true },
  { id: 'autumn', name: 'Harvest Grove', slot: 'scene', rarity: 'epic', price: 0, special: true, event: 'harvest' },
  { id: 'winterfest', name: 'Winter Festival', slot: 'scene', rarity: 'epic', price: 0, special: true, event: 'winter' },

  // Garden decorations: each fills one of the yard's lots (see game/yard.ts). The Litter Box is everyone's free starter.
  { id: 'bonsai', name: 'Bonsai', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'lantern', name: 'Stone Lantern', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'azalea', name: 'Azalea Bush', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'teaset', name: 'Tea Set', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'luckycat', name: 'Lucky Cat', slot: 'decor', rarity: 'legendary', price: 4000 },
  { id: 'koi', name: 'Koi Pond', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'bridge', name: 'Red Bridge', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'maple', name: 'Maple Tree', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'sakura_tree', name: 'Sakura Tree', slot: 'decor', rarity: 'epic', price: 1500 },
  { id: 'fountain', name: 'Bamboo Fountain', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'litterbox', name: 'Litter Box', slot: 'decor', rarity: 'common', price: 0 },
  { id: 'torii', name: 'Torii Gate', slot: 'decor', rarity: 'legendary', price: 4000 },
  { id: 'daruma', name: 'Daruma Doll', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'windchime', name: 'Wind Chime', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'koinobori', name: 'Koinobori', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'wagasa', name: 'Wagasa Umbrella', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'taiko', name: 'Taiko Drum', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'zengarden', name: 'Zen Sand Garden', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'snowlantern', name: 'Snow Lantern', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'wishtree', name: 'Wish Tree', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'foxshrine', name: 'Fox Shrine', slot: 'decor', rarity: 'legendary', price: 4000 },
  { id: 'bench', name: 'Garden Bench', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'picnic', name: 'Picnic Blanket', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'rug', name: 'Cozy Rug', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'roundrug', name: 'Round Rug', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'stonepath', name: 'Stone Path', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'deck', name: 'Wooden Deck', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'clover', name: 'Flower Carpet', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'tulips', name: 'Tulip Bed', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'birdhouse', name: 'Birdhouse', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'mailbox', name: 'Mailbox', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'swing', name: 'Swing', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'sunflowers', name: 'Sunflowers', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'mushrooms', name: 'Mushroom Ring', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'stonefountain', name: 'Stone Fountain', slot: 'decor', rarity: 'epic', price: 1500 },
  { id: 'lamppost', name: 'Lamp Post', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'wheelbarrow', name: 'Flower Wheelbarrow', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'beehive', name: 'Beehive', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'gnome', name: 'Garden Gnome', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'beachumbrella', name: 'Beach Umbrella', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'sandcastle', name: 'Sandcastle', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'palm', name: 'Palm Tree', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'surfboard', name: 'Surfboard', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'igloo', name: 'Igloo', slot: 'decor', rarity: 'epic', price: 1500 },
  { id: 'sled', name: 'Wooden Sled', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'festivepine', name: 'Festive Pine', slot: 'decor', rarity: 'rare', price: 800 },
  { id: 'lollipop', name: 'Giant Lollipop', slot: 'decor', rarity: 'uncommon', price: 450 },
  { id: 'cupcakehouse', name: 'Cupcake House', slot: 'decor', rarity: 'epic', price: 1500 },
  { id: 'gumdroptree', name: 'Gumdrop Tree', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'toyrocket', name: 'Toy Rocket', slot: 'decor', rarity: 'epic', price: 1500 },
  { id: 'telescope', name: 'Telescope', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'crystals', name: 'Crystal Crater', slot: 'decor', rarity: 'legendary', price: 4000 },
  { id: 'satellite', name: 'Satellite Dish', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'pumpkins', name: 'Pumpkin Stack', slot: 'decor', rarity: 'common', price: 250 },
  { id: 'scarecrow', name: 'Scarecrow', slot: 'decor', rarity: 'uncommon', price: 450 },

  { id: 'ball', name: 'Bouncy Ball', slot: 'toy', rarity: 'common', price: 0, emoji: '⚽', reaction: 'hop', line: 'Bounce bounce! Again!' },
  { id: 'cookie', name: 'Cookie', slot: 'toy', rarity: 'common', price: 50, emoji: '🍪', reaction: 'munch', line: 'Nom nom nom!' },
  { id: 'strawberry', name: 'Strawberry', slot: 'toy', rarity: 'common', price: 50, emoji: '🍓', reaction: 'munch', line: 'So juicy!' },
  { id: 'fish', name: 'Fishy Snack', slot: 'toy', rarity: 'common', price: 50, emoji: '🐟', reaction: 'munch', line: 'Yum, fishy!' },
  { id: 'yarn', name: 'Yarn Ball', slot: 'toy', rarity: 'common', price: 80, emoji: '🧶', reaction: 'spin', line: 'Wheee!' },
  { id: 'duck', name: 'Squeaky Duck', slot: 'toy', rarity: 'common', price: 80, emoji: '🦆', reaction: 'hop', line: 'Squeak! Squeak!' },
  { id: 'bubblewand', name: 'Bubble Wand', slot: 'toy', rarity: 'rare', price: 120, emoji: '🫧', reaction: 'bubbles', line: 'Pop! Pop! Pop!' },
  { id: 'musicbox', name: 'Music Box', slot: 'toy', rarity: 'rare', price: 150, emoji: '🎵', reaction: 'notes', line: 'La la laaa!' },
  { id: 'kite', name: 'Kite', slot: 'toy', rarity: 'rare', price: 150, emoji: '🪁', reaction: 'spin', line: 'Look how high!' },
  { id: 'rocket', name: 'Toy Rocket', slot: 'toy', rarity: 'epic', price: 250, emoji: '🚀', reaction: 'rocket', line: 'To the moon!' },
  { id: 'pie', name: 'Pumpkin Pie', slot: 'toy', rarity: 'rare', price: 0, special: true, event: 'harvest', emoji: '🥧', reaction: 'munch', line: 'Warm and spicy!' },
  { id: 'snowman', name: 'Mini Snowman', slot: 'toy', rarity: 'rare', price: 0, special: true, event: 'winter', emoji: '⛄', reaction: 'hop', line: 'Brrr, so cool!' },
];

export const COSMETIC_BY_ID: Record<string, Cosmetic> = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
export const ITEM_RARITY_COLOR: Record<ItemRarity, string> = { common: '#6B9E86', uncommon: '#3FAE7A', rare: '#3D8FD6', epic: '#9C5FD8', legendary: '#E3A800' };

/** Everyone starts with the home meadow, a bouncy ball and a litter box for the garden. */
export const owns = (s: GameState, id: string) => id === 'meadow' || id === 'ball' || id === 'litterbox' || !!s.wardrobe?.[id];

/** Items that can come from the shop and chests. */
const SELLABLE = COSMETICS.filter((c) => c.price > 0 && !c.premium && !c.special && c.slot !== 'toy');
const DECOR_SELLABLE = SELLABLE.filter((c) => c.slot === 'decor');

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

export const SHOP_SIZE = 6;

/** Today's shop: the same items for everyone on a given day, always with hats, an aura, a scene and a garden decoration. Toys aren't sold (the free ball stays). */
export function shopToday(s: GameState): Cosmetic[] {
  const day = A.todayKey(s);
  const stall = new Set(decorToday(s).map((c) => c.id));
  const ranked = SELLABLE.filter((c) => !stall.has(c.id)).sort((a, b) => hash(day + a.id) - hash(day + b.id));
  const pick: Cosmetic[] = [];
  (['hat', 'hat', 'aura', 'scene', 'decor'] as Slot[]).forEach((slot) => {
    const c = ranked.find((x) => x.slot === slot && !pick.includes(x));
    if (c) pick.push(c);
  });
  for (const c of ranked) {
    if (pick.length >= SHOP_SIZE) break;
    if (!pick.includes(c)) pick.push(c);
  }
  const order: Slot[] = ['toy', 'hat', 'aura', 'scene', 'decor'];
  return pick.sort((a, b) => order.indexOf(a.slot) - order.indexOf(b.slot));
}

/** Today's decor stall (5 or 6 pieces, the same for everyone that day): 1 star piece (Rare most days, Epic about 1 in 4, Legendary about 1 day in 20), 2 Uncommon and 2 or 3 Common. */
export function decorToday(s: GameState): Cosmetic[] {
  const day = A.todayKey(s);
  const ranked = [...DECOR_SELLABLE].sort((a, b) => hash('decor' + day + a.id) - hash('decor' + day + b.id));
  const pick: Cosmetic[] = [];
  const take = (r: ItemRarity, n: number) => pick.push(...ranked.filter((c) => c.rarity === r && !pick.includes(c)).slice(0, n));
  const roll = hash('star' + day) % 100;
  take(roll < 5 ? 'legendary' : roll < 30 ? 'epic' : 'rare', 1);
  take('uncommon', 2);
  take('common', hash('commons' + day) % 2 ? 3 : 2);
  return pick;
}

/** Seconds until the shop changes (at local midnight). */
export function shopRefreshIn(now = new Date()): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return Math.max(0, Math.round((next.getTime() - now.getTime()) / 1000));
}

export const ownedToys = (s: GameState) => COSMETICS.filter((c) => c.slot === 'toy' && owns(s, c.id));

export type BuyResult = { ok: true; state: GameState } | { ok: false; reason: string };

export function buy(s: GameState, id: string): BuyResult {
  const c = COSMETIC_BY_ID[id];
  if (!c || c.premium || c.special || c.price <= 0) return { ok: false, reason: 'That item isn’t for sale.' };
  if (owns(s, id)) return { ok: false, reason: 'You already have it!' };
  if (!shopToday(s).some((x) => x.id === id) && !decorToday(s).some((x) => x.id === id)) return { ok: false, reason: 'That item isn’t in today’s shop.' };
  if (s.coins < c.price) return { ok: false, reason: `You need ${c.price - s.coins} more coins.` };
  return { ok: true, state: { ...s, coins: s.coins - c.price, wardrobe: { ...s.wardrobe, [id]: true } } };
}

export function grantCosmetic(s: GameState, id: string): GameState {
  return owns(s, id) ? s : { ...s, wardrobe: { ...s.wardrobe, [id]: true } };
}

/** Puts an item on a pet (hats and auras) or sets your scene. Pass null to take it off. */
export function equip(s: GameState, slot: Slot, id: string | null, petId?: string): GameState {
  if (id && (!owns(s, id) || COSMETIC_BY_ID[id]?.slot !== slot)) return s;
  if (slot === 'toy' || slot === 'decor') return s;
  if (slot === 'scene') return { ...s, scene: id && id !== 'meadow' ? id : undefined };
  const target = petId ?? s.activePetId;
  return { ...s, pets: s.pets.map((p) => (p.id === target ? { ...p, look: { ...p.look, [slot]: id ?? undefined } } : p)) };
}

/** Chance (percent) that a chest also holds a cosmetic you don't own yet. */
export const CHEST_COSMETIC_CHANCE = { bronze: 10, silver: 30, gold: 60, rainbow: 25 } as const;

export function rollChestCosmetic(s: GameState, kind: keyof typeof CHEST_COSMETIC_CHANCE, rng: Rng = defaultRng): string | null {
  if (rng() * 100 >= CHEST_COSMETIC_CHANCE[kind]) return null;
  // Legendary decorations (the ones with perks) only come from the decor stall.
  const pool = SELLABLE.filter((c) => !owns(s, c.id) && c.rarity !== 'legendary');
  if (!pool.length) return null;
  const rarity = (kind === 'rainbow' ? 'epic' : pickWeighted({ common: kind === 'gold' ? 30 : 60, rare: 30, epic: kind === 'bronze' ? 5 : 15 }, rng)) as ItemRarity;
  const inRarity = pool.filter((c) => c.rarity === rarity || (rarity === 'common' && c.rarity === 'uncommon'));
  const from = inRarity.length ? inRarity : pool;
  return from[Math.floor(rng() * from.length)].id;
}
