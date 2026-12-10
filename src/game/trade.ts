import * as A from './actions';
import { accountLevel } from './account';
import { readSize, sizeOf, type SpriteSize } from './size';
import type { GameState, OwnedPet, Skin } from './types';
import { SKINS, noteSkin } from './skins';
import { makeId, type Rng, defaultRng } from './random';
import { SPECIES_BY_ID } from './species';
import { ivsOf, personalityOf, readIvs, PERSONALITIES, STATS, pointsEarned, learned, canLearnMove, MAX_MOVES, MOVES, type Ivs, type Personality, type Training } from './stats';
import { foodCapFor } from './food';

/** A pet as it travels in a trade. */
export interface TradePet {
  id: string;
  speciesId: string;
  nickname: string;
  xp: number;
  shiny: boolean;
  hatchedOn?: string;
  skin?: Skin;
  ivs?: Ivs;
  personality?: Personality;
  /** Training points spent, food boosts and chosen moves travel with the pet. */
  train?: Training;
  foodBoost?: Training;
  moves?: string[];
  /** Moves taught with Move Charms go with the pet. */
  learned?: string[];
  size?: SpriteSize;
}

export const toTradePet = (p: OwnedPet): TradePet => ({
  id: p.id,
  speciesId: p.speciesId,
  nickname: (p.nickname || SPECIES_BY_ID[p.speciesId]?.name || 'Pal').slice(0, 24),
  xp: Math.max(0, Math.floor(p.xp)),
  shiny: !!p.shiny,
  hatchedOn: p.hatchedOn,
  size: sizeOf(p),
  ...(p.skin ? { skin: p.skin } : {}),
  ivs: ivsOf(p),
  personality: personalityOf(p),
  ...(p.train && Object.keys(p.train).length ? { train: p.train } : {}),
  ...(p.foodBoost && Object.keys(p.foodBoost).length ? { foodBoost: p.foodBoost } : {}),
  ...(p.moves?.length ? { moves: p.moves.slice(0, MAX_MOVES) } : {}),
  ...(p.learned?.length ? { learned: p.learned.slice(0, 40) } : {}),
});

/** Training from a trade: whole points, and never more than the pet's level has earned. */
export function readTraining(t: unknown, xp: number): Training | undefined {
  if (!t || typeof t !== 'object') return undefined;
  const out: Training = {};
  let sum = 0;
  for (const k of STATS) {
    const v = (t as Record<string, unknown>)[k];
    if (typeof v === 'number' && Number.isInteger(v) && v > 0) {
      out[k] = v;
      sum += v;
    }
  }
  if (!sum || sum > pointsEarned(xp)) return undefined;
  return out;
}

/** Food boosts from a trade, each kept within that stat's food cap. */
export function readFoodBoost(b: unknown): Training | undefined {
  if (!b || typeof b !== 'object') return undefined;
  const out: Training = {};
  for (const k of STATS) {
    const v = (b as Record<string, unknown>)[k];
    if (typeof v === 'number' && v > 0) out[k] = Math.round(Math.min(v, foodCapFor(k)) * 10) / 10;
  }
  return Object.keys(out).length ? out : undefined;
}

export type OfferCheck = { ok: true } | { ok: false; reason: string };

/** Your active pet and your last pet can't be traded, and a pet can only be in one trade at a time. */
export function canOffer(s: GameState, petId: string, busy: Set<string>): OfferCheck {
  const pet = s.pets.find((p) => p.id === petId);
  if (!pet) return { ok: false, reason: 'That pet isn’t on your team anymore.' };
  if (s.pets.length <= 1) return { ok: false, reason: 'You can’t trade your only pet.' };
  if (pet.id === s.activePetId) return { ok: false, reason: 'Your active pet can’t be traded. Pick a different active pet first.' };
  if (s.expedition?.petId === pet.id) return { ok: false, reason: `${pet.nickname} is out on a trip.` };
  if (busy.has(pet.id)) return { ok: false, reason: 'That pet is already in another trade.' };
  if (pet.hatchedOn && pet.hatchedOn === A.todayKey(s) && !pet.fromTrade) return { ok: false, reason: `${pet.nickname} just hatched. It can be traded from tomorrow.` };
  return { ok: true };
}

export interface AppliedTrade {
  state: GameState;
  received: OwnedPet;
  isNew: boolean;
}

/**
 * Swaps the pets for a completed trade. Safe to call more than once: each trade is applied only once per save.
 * The received pet keeps its level and shine, and gets a fresh id so it can never clash with your own pets.
 */
export function applyTrade(s: GameState, tradeId: string, giveId: string, get: TradePet, rng: Rng = defaultRng): AppliedTrade | null {
  if (s.appliedTrades?.[tradeId]) return null;
  if (!SPECIES_BY_ID[get.speciesId]) return null;
  const received: OwnedPet = {
    // The same id on every device, so if two phones both apply this trade the copies merge into one.
    id: `tr_${tradeId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}`,
    fromTrade: tradeId,
    speciesId: get.speciesId,
    nickname: get.nickname.slice(0, 14) || SPECIES_BY_ID[get.speciesId].name,
    xp: Math.max(0, Math.floor(get.xp)),
    shiny: !!get.shiny,
    hatchedOn: get.hatchedOn ?? '',
    ...(readSize(get.size) ? { size: readSize(get.size) } : {}),
    ...(get.skin && SKINS.includes(get.skin) ? { skin: get.skin } : {}),
    ...(readIvs(get.ivs) ? { ivs: readIvs(get.ivs) } : {}),
    ...(get.personality && PERSONALITIES[get.personality] ? { personality: get.personality } : {}),
  };
  // The pet arrives as it was trained: same points, food boosts and moves (checked, so a bad copy can't add stats).
  const train = readTraining(get.train, received.xp);
  if (train) received.train = train;
  const foodBoost = readFoodBoost(get.foodBoost);
  if (foodBoost) received.foodBoost = foodBoost;
  // Charm-taught moves come along, as long as this kind of sprite could learn them.
  const taught = Array.isArray(get.learned) ? get.learned.filter((m) => typeof m === 'string' && canLearnMove(get.speciesId, m)).slice(0, 40) : [];
  if (taught.length) received.learned = Array.from(new Set(taught));
  const known = new Set(learned(get.speciesId, received.xp, received.learned).map((m) => m.id));
  const moves = Array.isArray(get.moves) ? get.moves.filter((m) => typeof m === 'string' && known.has(m)).slice(0, MAX_MOVES) : [];
  if (moves.length) received.moves = moves;
  const isNew = !s.dex[get.speciesId];
  const pets = [...s.pets.filter((p) => p.id !== giveId), received];
  const activePetId = s.activePetId === giveId || !pets.some((p) => p.id === s.activePetId) ? received.id : s.activePetId;
  return {
    state: noteSkin({ ...s, pets, activePetId, dex: { ...s.dex, [get.speciesId]: true }, appliedTrades: { ...s.appliedTrades, [tradeId]: true } }, received),
    received,
    isNew,
  };
}

/** The friend's pet being asked for, sent as a small snapshot taken from their public card. */
export function toWantPet(p: { id?: string; speciesId: string; nickname: string; xp: number; shiny: boolean; skin?: Skin }): TradePet | null {
  if (!p.id || !SPECIES_BY_ID[p.speciesId]) return null;
  return {
    id: p.id,
    speciesId: p.speciesId,
    nickname: (p.nickname || SPECIES_BY_ID[p.speciesId].name).slice(0, 24),
    xp: Math.max(0, Math.floor(p.xp)),
    shiny: !!p.shiny,
    ...(p.skin ? { skin: p.skin } : {}),
  };
}

/**
 * Can you give this pet to answer a friend's request? Like canOffer, except your active pet is allowed:
 * they asked for it by name, and the pet you get back becomes your active pet.
 */
export function canGive(s: GameState, petId: string, busy: Set<string>): OfferCheck {
  const pet = s.pets.find((p) => p.id === petId);
  if (!pet) return { ok: false, reason: 'You don’t have that pet anymore.' };
  if (s.pets.length <= 1) return { ok: false, reason: 'You can’t trade your only pet.' };
  if (s.expedition?.petId === pet.id) return { ok: false, reason: `${pet.nickname} is out on a trip. Try again when they’re back.` };
  if (busy.has(pet.id)) return { ok: false, reason: 'That pet is already in another trade.' };
  // New sprites can't be traded on the day they hatch (stops instant flipping).
  if (pet.hatchedOn && pet.hatchedOn === A.todayKey(s) && !pet.fromTrade) return { ok: false, reason: `${pet.nickname} just hatched. It can be traded from tomorrow.` };
  return { ok: true };
}

/** Up to this many pets on each side of a trade. */
export const MAX_TRADE_PETS = 3;

/** Can you offer this group of pets together? Each must be offerable, and you must keep at least one pet. */
export function canOfferGroup(s: GameState, petIds: string[], busy: Set<string>, opts: { allowActive?: string } = {}): OfferCheck {
  if (!petIds.length) return { ok: false, reason: 'Pick at least one pet.' };
  if (petIds.length > MAX_TRADE_PETS) return { ok: false, reason: `Up to ${MAX_TRADE_PETS} pets per trade.` };
  if (s.pets.length - petIds.length < 1) return { ok: false, reason: 'You need to keep at least one pet.' };
  for (const id of petIds) {
    const c = id === opts.allowActive ? canGive(s, id, busy) : canOffer(s, id, busy);
    if (!c.ok) return c;
  }
  return { ok: true };
}

/** A rough trade value for the fairness hint: rarity, then level, skin and grade. */
const RARITY_VALUE: Record<string, number> = { common: 1, uncommon: 2, rare: 4, epic: 8, legendary: 16 };
const SKIN_VALUE: Partial<Record<Skin, number>> = { mono: 1.2, silver: 1.4, gold: 2, rainbow: 3, galaxy: 3, ancient: 3 };
export function tradeValue(p: TradePet): number {
  const sp = SPECIES_BY_ID[p.speciesId];
  if (!sp) return 0;
  const lv = 1 + Math.sqrt(Math.max(0, p.xp) / 25) / 10;
  const skin = p.skin ? (SKIN_VALUE[p.skin] ?? 1.5) : 1;
  const ivSum = p.ivs ? STATS.reduce((a, k) => a + (p.ivs![k] ?? 0), 0) : 30;
  const grade = 0.85 + (ivSum / 60) * 0.3;
  return (RARITY_VALUE[sp.rarity] ?? 1) * lv * skin * grade * (p.shiny ? 1.5 : 1);
}
export const groupValue = (ps: TradePet[]) => ps.reduce((a, p) => a + tradeValue(p), 0);

export interface AppliedMultiTrade {
  coinsIn?: number;
  coinsOut?: number;
  charmsIn?: TradeCharm[];
  state: GameState;
  received: OwnedPet[];
  newSpecies: string[];
}

/**
 * Swaps every pet in a finished trade at once (all or nothing). Safe to call more than once per trade.
 * Received pets get ids from the trade, so applying the same trade on two devices can't make copies.
 */
export function applyTradeMulti(s: GameState, tradeId: string, giveIds: string[], gets: TradePet[], coins: { pay: number; get: number } = { pay: 0, get: 0 }, charms: { pay: TradeCharm[]; get: TradeCharm[] } = { pay: [], get: [] }): AppliedMultiTrade | null {
  if (s.appliedTrades?.[tradeId]) return null;
  if (!gets.length || gets.some((g) => !SPECIES_BY_ID[g.speciesId])) return null;
  let next = s;
  const received: OwnedPet[] = [];
  const newSpecies: string[] = [];
  gets.forEach((g, i) => {
    // The first pet goes through applyTrade (same id as single trades); the rest are added the same way.
    const r0 = applyTrade(next, i === 0 ? tradeId : `${tradeId}_${i}`, i === 0 ? (giveIds[0] ?? '') : '', g);
    if (!r0) return;
    // Ids are trimmed, so the extra pets get a suffix after trimming to stay unique.
    let r = r0;
    if (i > 0) {
      const fresh = { ...r0.received, id: `tr_${tradeId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)}_${i}` };
      r = { ...r0, received: fresh, state: { ...r0.state, pets: [...r0.state.pets.slice(0, -1), fresh], activePetId: r0.state.activePetId } };
    }
    if (r.isNew) newSpecies.push(g.speciesId);
    received.push(r.received);
    next = r.state;
  });
  if (received.length !== gets.length) return null;
  const gone = new Set(giveIds);
  const pets = next.pets.filter((p) => !gone.has(p.id));
  const activePetId = pets.some((p) => p.id === next.activePetId) ? next.activePetId : received[0].id;
  const applied: Record<string, true> = { ...(s.appliedTrades ?? {}), [tradeId]: true };
  // Coins: pay what you added (never below zero), receive what they added less the 10% fee.
  const coinsNow = Math.max(0, next.coins - Math.max(0, coins.pay)) + afterFee(Math.max(0, coins.get));
  // Move Charms: hand over what you added (only what you still have), get what they added.
  const items = { ...next.items };
  for (const c of readCharms(charms.pay)) {
    const k = `charm:${c.id}`;
    items[k] = Math.max(0, (items[k] ?? 0) - c.n);
    if (!items[k]) delete items[k];
  }
  for (const c of readCharms(charms.get)) items[`charm:${c.id}`] = (items[`charm:${c.id}`] ?? 0) + c.n;
  return { state: { ...next, pets, activePetId, appliedTrades: applied, coins: coinsNow, items }, received, newSpecies, coinsIn: afterFee(Math.max(0, coins.get)), coinsOut: Math.max(0, coins.pay), charmsIn: readCharms(charms.get) };
}

/** Move Charms in a trade: up to 5 kinds, up to 10 of each, only charms you have and haven't put in another open trade. */
export interface TradeCharm { id: string; n: number }
export const MAX_TRADE_CHARM_KINDS = 5;
export function readCharms(raw: unknown): TradeCharm[] {
  if (!Array.isArray(raw)) return [];
  const out: TradeCharm[] = [];
  for (const e of raw) {
    const id = typeof e?.id === 'string' ? e.id : '';
    const n = Math.floor(Number(e?.n));
    if (!MOVES[id] || MOVES[id].signature || !(n >= 1 && n <= 10) || out.some((x) => x.id === id)) continue;
    out.push({ id, n });
  }
  return out.slice(0, MAX_TRADE_CHARM_KINDS);
}
export function canAddCharms(s: GameState, charms: TradeCharm[], reserved: Record<string, number> = {}): OfferCheck {
  if (charms.length > MAX_TRADE_CHARM_KINDS) return { ok: false, reason: `Up to ${MAX_TRADE_CHARM_KINDS} kinds of charms in one trade.` };
  for (const c of charms) {
    const have = (s.items?.[`charm:${c.id}`] ?? 0) - (reserved[c.id] ?? 0);
    if (c.n > have) return { ok: false, reason: `You don't have ${c.n} ${MOVES[c.id]?.name ?? ''} charm${c.n === 1 ? '' : 's'} free to trade.` };
  }
  return { ok: true };
}

/** Coins in trades: a 10% fee on coins you receive, up to 2,000 a trade and 2,000 a day (checked by the server too), from account level 5. */
export const TRADE_FEE = 0.1;
export const MAX_TRADE_COINS = 2000;
export const COINS_FROM_LEVEL = 5;
export const afterFee = (n: number) => Math.floor(n * (1 - TRADE_FEE));
export function canAddCoins(s: GameState, coins: number): OfferCheck {
  if (!coins) return { ok: true };
  if (coins < 0 || coins > MAX_TRADE_COINS) return { ok: false, reason: `You can add up to ${MAX_TRADE_COINS.toLocaleString()} coins to a trade.` };
  if (accountLevel(s) < COINS_FROM_LEVEL) return { ok: false, reason: `Coins in trades open at level ${COINS_FROM_LEVEL}.` };
  if (s.coins < coins) return { ok: false, reason: `You have ${s.coins.toLocaleString()} coins.` };
  return { ok: true };
}
