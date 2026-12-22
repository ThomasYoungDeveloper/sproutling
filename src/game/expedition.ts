import { xpMult } from './raidDates';
import { MOVES } from './stats';
import { addCharm, rollCharm } from './charms';
import type { ChestKind, GameState, Rarity, Skin } from './types';
import { pickOne, pickWeighted, randInt, type Rng, defaultRng } from './random';
import { levelFor } from './scoring';
import { COLLECTIBLES, SNACK_SWAP } from './loot';
import { grantCosmetic, rollChestCosmetic } from './cosmetics';
import * as A from './actions';
import * as B from './battle';
import * as H from './hp';
import { addFriendship, hasPerk, TRAIL_FRIEND, GUARDIAN_FRIEND } from './friendship';
import { FOOD_BY_ID } from './food';
import { seededRng } from './random';
import { SPECIES_BY_ID } from './species';

/**
 * Expeditions: send a pet on an adventure. It comes back when the timer runs out,
 * or sooner if you walk: every step you take after it leaves brings it home faster.
 */

export interface Place {
  id: string;
  name: string;
  emoji: string;
  minLevel: number;
  /** How long it takes if you don't walk at all. */
  hours: number;
  /** Walking this many steps brings the pet home right away. */
  steps: number;
  coins: [number, number];
  chest?: { kind: ChestKind; chance: number };
  egg?: { chance: number; rarity: Partial<Record<Rarity, number>> };
  itemChance: number;
  cosmeticChance: number;
  events: string[];
  /** How many wild fights there can be on the way (picked at random each trip). */
  fights: [number, number];
  /** How risky the walk is: more and tougher auto battles, better rewards. */
  risk: 'calm' | 'steady' | 'wild';
}

export const RISK_INFO = { calm: { label: 'Calm', color: '#4FB985' }, steady: { label: 'Steady', color: '#2E9BD6' }, wild: { label: 'Wild', color: '#E5534B' } } as const;

export const PLACES: Place[] = [
  {
    id: 'meadow', risk: 'calm', fights: [0, 2], name: 'Mossy Meadow', emoji: '🌼', minLevel: 1, hours: 4, steps: 1500, coins: [15, 30], itemChance: 50, cosmeticChance: 0,
    events: ['chased a butterfly all the way across the meadow', 'made friends with a sleepy ladybug', 'rolled down the biggest hill (three times)', 'found a four-leaf clover'],
  },
  {
    id: 'caves', risk: 'steady', fights: [1, 3], name: 'Crystal Caves', emoji: '💎', minLevel: 3, hours: 6, steps: 4000, coins: [30, 60], chest: { kind: 'bronze', chance: 50 }, itemChance: 60, cosmeticChance: 5,
    events: ['followed glowing crystals deep underground', 'heard a mysterious echo singing back', 'slid down a sparkly crystal slide', 'woke up a very polite bat'],
  },
  {
    id: 'shrine', risk: 'steady', fights: [2, 4], name: 'Sakura Shrine', emoji: '⛩️', minLevel: 5, hours: 7, steps: 7000, coins: [50, 90], chest: { kind: 'bronze', chance: 70 }, egg: { chance: 10, rarity: { common: 60, uncommon: 35, rare: 5 } }, itemChance: 60, cosmeticChance: 15,
    events: ['rang the shrine bell for good luck', 'caught falling cherry blossoms', 'shared mochi with a friendly fox spirit', 'climbed a thousand stone steps'],
  },
  {
    id: 'mountain', risk: 'wild', fights: [3, 6], name: 'Moon Mountain', emoji: '🌙', minLevel: 8, hours: 8, steps: 12000, coins: [80, 150], chest: { kind: 'silver', chance: 45 }, egg: { chance: 10, rarity: { uncommon: 50, rare: 40, epic: 10 } }, itemChance: 70, cosmeticChance: 25,
    events: ['climbed above the clouds to touch the moon', 'counted shooting stars until sunrise', 'found a cave full of moonflowers', 'surfed down the mountain on a snow cloud'],
  },
];

export const PLACE_BY_ID: Record<string, Place> = Object.fromEntries(PLACES.map((p) => [p.id, p]));

/** "Now" in the game's clock (the demo skip-a-day button moves it forward too). */
export const gameNow = (s: GameState, now = Date.now()) => now + s.dayOffset * 86_400_000;
export const totalSteps = (s: GameState) => Object.values(s.days).reduce((a, d) => a + (d.steps || 0), 0);

export type StartCheck = { ok: true } | { ok: false; reason: string };

export function canStart(s: GameState, petId: string, placeId: string): StartCheck {
  const pet = s.pets.find((p) => p.id === petId);
  const place = PLACE_BY_ID[placeId];
  if (!pet || !place) return { ok: false, reason: 'Pick a pet and a place.' };
  if (s.expedition) return { ok: false, reason: 'Someone is already exploring. Wait for them to come home!' };
  if (levelFor(pet.xp) < place.minLevel) return { ok: false, reason: `${pet.nickname} needs to be level ${place.minLevel} to explore ${place.name}.` };
  if (H.isKnockedOut(pet)) return { ok: false, reason: `${pet.nickname} is knocked out and resting. Its HP starts coming back within a few minutes.` };
  return { ok: true };
}

/** Wild pets on trips start with this share of their HP. */
export const WILD_STRENGTH = 0.5;

export interface TripFight {
  speciesId: string;
  name: string;
  won: boolean;
  /** Your pet's HP (percent) after this fight. */
  hpAfter: number;
  /** Where on the route it happens (0–1). */
  at?: number;
  /** Auto-potion used right after this fight. */
  potion?: H.PotionKind;
}

/**
 * Works out the wild fights on the way when the pet leaves (one pet against one wild pet each).
 * HP carries from fight to fight. If the pet is knocked out, the trip ends there.
 */
/** Auto-potion uses a potion from your bag when HP drops under this (if it's switched on). */
export const AUTO_POTION_BELOW = 25;

export function planFights(s: GameState, petId: string, place: Place, seed: string, from?: { hp: number; spots: number[]; first: number }): TripFight[] {
  const auto = s.autoPotion ? { small: H.potionsOf(s, 'small'), full: H.potionsOf(s, 'full') } : null;
  const pet = s.pets.find((p) => p.id === petId);
  if (!pet) return [];
  const rng = seededRng(seed);
  const setup = B.myBattleSetup(s);
  const lv = levelFor(pet.xp);
  let hp = from ? from.hp : H.hpPct(pet);
  const out: TripFight[] = [];
  // A random number of fights at random spots along the way, so no two trips feel the same.
  const count = from ? from.spots.length : randInt(place.fights[0], place.fights[1], rng);
  const spots = from ? from.spots : Array.from({ length: count }, () => 0.12 + rng() * 0.76).sort((a, b) => a - b);
  for (let i = from?.first ?? 0; i < count; i++) {
    // Wild pets on the way are a little below your level, untrained, and not at full strength.
    // Foes match the place, not your pet: stronger pets breeze through easy places.
    const foeLevel = Math.max(1, Math.min(lv, place.minLevel + Math.floor(i / 2)) - 1);
    const foe = { ...B.wildTeam([foeLevel], rng)[0], train: {} };
    const b0 = B.startBattle([pet], [foe], setup.buffs, { care: setup.care, streak: setup.streak });
    const t = b0.theirs[0];
    const foeHp = Math.max(1, Math.round(t.maxHp * WILD_STRENGTH));
    // Friendship perks: Quick feet (level 3) dodges more, Tough (level 4) takes less damage.
    const mine0 = { ...H.atSavedHp(b0.mine[0], hp), ...(hasPerk(pet, 3) ? { perkDodge: 0.1 } : {}), ...(hasPerk(pet, 4) ? { perkTough: 0.9 } : {}) };
    const b = { ...b0, mine: [mine0], theirs: [{ ...t, maxHp: foeHp, hp: foeHp }] };
    const end = B.simulate(b, rng).battle;
    const f = end.mine[0];
    hp = f.maxHp ? Math.max(0, Math.round((Math.max(0, f.hp) / f.maxHp) * 100)) : 0;
    const won = end.over === 'win';
    if (!won) hp = 0;
    // Second wind (level 6): heals a little after every win.
    if (won && hasPerk(pet, 6)) hp = Math.min(100, hp + 5);
    // Auto-potion: if HP drops under 25% and you have a potion, it's used right there.
    let potion: H.PotionKind | undefined;
    if (won && auto && hp < AUTO_POTION_BELOW) {
      potion = auto.small > 0 ? 'small' : auto.full > 0 ? 'full' : undefined;
      if (potion) { auto[potion]--; hp = Math.min(100, hp + H.POTION_HEAL[potion]); }
    }
    out.push({ speciesId: foe.speciesId, name: foe.nickname, won, hpAfter: won ? Math.max(1, hp) : 0, at: Math.round(spots[i] * 1000) / 1000, ...(potion ? { potion } : {}) });
    if (!won) break;
  }
  return out;
}

export function start(s: GameState, petId: string, placeId: string, now = Date.now()): GameState {
  if (!canStart(s, petId, placeId).ok) return s;
  const place = PLACE_BY_ID[placeId];
  const startedAt = gameNow(s, now);
  const fights = planFights(s, petId, place, `${petId}:${placeId}:${startedAt}`);
  const lost = fights.findIndex((f) => !f.won);
  // The loot is rolled now too, so the Live Activity can show stops along the way.
  const rng = seededRng(`loot:${petId}:${placeId}:${startedAt}`);
  const wins = fights.filter((f) => f.won).length;
  const foods: string[] = [];
  // Food was retired: the rolls stay so the rest of the loot comes out the same.
  for (let i = 0; i < wins; i++) rng() < 0.75 && rng();
  const done = lost < 0;
  const planned: PlannedLoot = {
    foods,
    chest: done && place.chest && rng() * 100 < place.chest.chance ? place.chest.kind : null,
    egg: done && place.egg && rng() * 100 < place.egg.chance ? (pickWeighted(place.egg.rarity as Record<Rarity, number>, rng) as Rarity) : null,
    item: SNACK_SWAP(done && rng() * 100 < place.itemChance ? pickOne(COLLECTIBLES, rng) : null, 'crystal'),
  };
  return A.updateToday({
    ...s,
    expedition: { petId, placeId, startedAt, startSteps: totalSteps(s), fights, planned, ...(lost >= 0 ? { koAt: fights[lost].at ?? 0.5 } : {}) },
  }, (d) => ({ ...d, tripStarted: true }));
}

/** A trip's length on the clock (the same for every pet). */
export function tripMs(_s: GameState, hours: number): number {
  return hours * 3_600_000;
}

/** Where the pet is on its route (0–1 of the full route), the fights it has already had, and its HP right now. */
export function tripNow(s: GameState, now = Date.now()): { route: number; reached: TripFight[]; hp: number } | null {
  const e = s.expedition;
  const prog = progress(s, now);
  const pet = e && s.pets.find((p) => p.id === e.petId);
  if (!e || !prog || !pet) return null;
  const route = prog.pct * (e.koAt ?? 1);
  const fights = e.fights ?? [];
  const reached = fights.filter((f, i) => (f.at ?? (i + 1) / (fights.length + 1)) <= route + 1e-9);
  return { route, reached, hp: Math.round(reached.length ? reached[reached.length - 1].hpAfter : H.hpPct(pet)) };
}

/**
 * Gives the pet a potion while it's out. It heals now, and the fights still ahead are played again from
 * the new HP (a pet that would have been knocked out may now make it all the way, treasure and all).
 */
export function tripPotion(s: GameState, kind: H.PotionKind, now = Date.now()): { ok: true; state: GameState; healed: number } | { ok: false; reason: string } {
  const e = s.expedition;
  const place = e && PLACE_BY_ID[e.placeId];
  const t = tripNow(s, now);
  if (!e || !place || !t) return { ok: false, reason: 'No pet is out right now.' };
  if (t.reached.some((f) => !f.won)) return { ok: false, reason: 'Your pet is already on its way home.' };
  if (t.hp >= 100) return { ok: false, reason: 'HP is already full.' };
  const paid = H.takePotion(s, kind);
  if (!paid) return { ok: false, reason: `You don't have a ${H.POTION_ITEM[kind]}.` };
  const hp = Math.min(100, t.hp + H.POTION_HEAL[kind]);
  const fights = e.fights ?? [];
  const spots = fights.map((f, i) => f.at ?? (i + 1) / (fights.length + 1));
  // Keep the whole route's fight spots (even past a knock-out) so the rest of the trip can play out.
  const first = t.reached.length;
  const seed = `${e.petId}:${e.placeId}:${e.startedAt}:potion${first}:${now}`;
  let next: GameState = H.setHp(paid, e.petId, hp);
  const allSpots = [...spots];
  if (e.koAt) {
    // After a planned knock-out there were no more fights; fill in the rest of the route like a normal trip.
    const rng = seededRng(seed + ':spots');
    const extra = Math.max(0, randInt(place.fights[0], place.fights[1], rng) - allSpots.length);
    for (let k = 0; k < extra; k++) allSpots.push(Math.min(0.88, Math.max(allSpots[allSpots.length - 1] ?? 0.12, 0.12) + 0.05 + rng() * 0.2));
  }
  const ahead = planFights(next, e.petId, place, seed, { hp, spots: allSpots, first });
  const newFights = [...t.reached, ...ahead];
  const lost = newFights.findIndex((f) => !f.won);
  let planned = e.planned;
  if (lost < 0 && e.koAt) {
    // Now it makes it home: roll the treasure at the end, and food for the new wins.
    const rng = seededRng(`loot:${seed}`);
    const foods: string[] = [];
    const wins = newFights.filter((f) => f.won).length;
    for (let i = (planned?.foods ?? []).length; i < wins; i++) rng() < 0.75 && rng();
    planned = {
      foods,
      chest: place.chest && rng() * 100 < place.chest.chance ? place.chest.kind : null,
      egg: place.egg && rng() * 100 < place.egg.chance ? (pickWeighted(place.egg.rarity as Record<Rarity, number>, rng) as Rarity) : null,
      item: SNACK_SWAP(rng() * 100 < place.itemChance ? pickOne(COLLECTIBLES, rng) : null, 'crystal'),
    };
  }
  // The pet's spot on the route comes from time and steps, so it stays put when the trip's length changes.
  const newKo = lost >= 0 ? newFights[lost].at ?? 0.5 : undefined;
  const { koAt: _old, ...rest } = e;
  void _old;
  next = { ...next, expedition: { ...rest, fights: newFights, planned, ...(newKo !== undefined ? { koAt: newKo } : {}) } };
  return { ok: true, state: next, healed: hp - t.hp };
}

export interface PlannedLoot {
  foods: string[];
  chest: ChestKind | null;
  egg: Rarity | null;
  item: string | null;
}

/** Stops along the trip for the Live Activity: fights, food, and the treasure at the end. Times are fractions of the trip (0–1 of the full route). */
export function tripStops(s: GameState): { frac: number; kind: 'fight' | 'food' | 'end'; label: string; won?: boolean }[] {
  const e = s.expedition;
  const place = e && PLACE_BY_ID[e.placeId];
  if (!e || !place) return [];
  const out: { frac: number; kind: 'fight' | 'food' | 'end'; label: string; won?: boolean }[] = [];
  const fights = e.fights ?? [];
  let food = 0;
  fights.forEach((f, i) => {
    const frac = f.at ?? (i + 1) / (fights.length + 1);
    out.push({ frac, kind: 'fight', label: f.won ? 'Won' : 'Knocked out', won: f.won });
    if (f.won && e.planned?.foods[food]) out.push({ frac: frac + 0.04, kind: 'food', label: FOOD_NAME(e.planned.foods[food++]) });
  });
  if (!e.koAt) {
    const p = e.planned;
    out.push({ frac: 1, kind: 'end', label: p?.egg ? 'Egg' : p?.chest ? `${p.chest[0].toUpperCase() + p.chest.slice(1)} chest` : 'Treasure' });
  }
  return out;
}
const FOOD_NAME = (id: string) => FOOD_BY_ID[id]?.name ?? 'Food';

export interface Progress {
  place: Place;
  pct: number;
  done: boolean;
  msLeft: number;
  stepsLeft: number;
  stepsWalked: number;
}

/** Each step takes this much time off a walk (1,000 steps = 20 minutes). */
export const STEP_MS = 1_200;
/** Steps can make a walk at most this many times faster. */
export const MAX_SPEEDUP = 3;

export function progress(s: GameState, now = Date.now()): Progress | null {
  const e = s.expedition;
  if (!e) return null;
  const place = PLACE_BY_ID[e.placeId];
  if (!place) return null;
  const ms = tripMs(s, place.hours);
  const elapsed = Math.max(0, gameNow(s, now) - e.startedAt);
  const walked = Math.max(0, totalSteps(s) - e.startSteps);
  // A knocked-out pet comes home early: its trip ends at the fight it lost.
  const end = e.koAt ?? 1;
  // Time, sped up by steps: every 1,000 steps saves 20 minutes, up to 3 times faster than the clock alone.
  const timePart = elapsed / ms;
  const stepPart = (walked * STEP_MS) / ms;
  const raw = timePart + Math.min(stepPart, timePart * (MAX_SPEEDUP - 1));
  const pct = Math.min(1, raw / end);
  // Walking also shortens the timer: both kinds of progress count toward the same bar.
  const msLeft = pct >= 1 ? 0 : Math.round(ms * end * (1 - pct));
  const stepsLeft = pct >= 1 ? 0 : Math.ceil((ms * end * (1 - pct)) / STEP_MS);
  return { place, pct, done: pct >= 1, msLeft, stepsLeft, stepsWalked: walked };
}

export interface ExpeditionLoot {
  coins: number;
  xp: number;
  chest: ChestKind | null;
  egg: Rarity | null;
  item: string | null;
  cosmetic: string | null;
  story: string;
  petName: string;
  speciesId: string;
  fights: TripFight[];
  knockedOut: boolean;
  /** Food won in fights on the way (food was retired: always empty now). */
  foods: string[];
  /** Friendship hearts earned for finishing. */
  hearts?: number;
  /** Potions used automatically on the way. */
  potionsUsed?: H.PotionKind[];
  /** Gift giver's bonus find. */
  gift?: string | null;
  /** A Move Charm found on the way (its move id). */
  charm?: string | null;
  placeName: string;
  placeId: string;
  skin?: Skin;
  shiny?: boolean;
}

/** Brings the pet home with its loot and a little story. */
export function finish(s: GameState, rng: Rng = defaultRng, now = Date.now()): { state: GameState; loot: ExpeditionLoot } | null {
  const p = progress(s, now);
  if (!p || !p.done || !s.expedition) return null;
  const place = p.place;
  const fights = s.expedition.fights ?? [];
  const knockedOut = fights.some((f) => !f.won);
  const wins = fights.filter((f) => f.won).length;
  // Knocked out: keep a share of the coins and XP for each fight won before that, and nothing else.
  const share = knockedOut ? (s.expedition.koAt ?? 0.5) * 0.6 : 1;
  const pet = s.pets.find((x) => x.id === s.expedition!.petId);
  const name = pet?.nickname ?? 'Your pet';
  // Lucky finder (friendship 2): +5% loot.
  const coins = Math.round(randInt(place.coins[0], place.coins[1], rng) * share * (hasPerk(pet, 2) ? 1.05 : 1));
  const xp = Math.round((place.steps / 50) * share);
  const planned = s.expedition.planned;
  const chest = knockedOut ? null : planned ? planned.chest : place.chest && rng() * 100 < place.chest.chance ? place.chest.kind : null;
  const egg = knockedOut ? null : planned ? planned.egg : place.egg && rng() * 100 < place.egg.chance ? (pickWeighted(place.egg.rarity as Record<Rarity, number>, rng) as Rarity) : null;
  const item = knockedOut ? null : SNACK_SWAP(planned ? planned.item : rng() * 100 < place.itemChance ? pickOne(COLLECTIBLES, rng) : null, 'crystal');
  let next: GameState = A.bump({ ...s, expedition: undefined, coins: s.coins + coins }, 'expeditions');
  if (place.id !== 'meadow') next = A.updateToday(next, (d) => ({ ...d, bigTrip: true }));
  const cosmetic = !knockedOut && place.cosmeticChance && rng() * 100 < place.cosmeticChance ? rollChestCosmetic(next, 'gold', () => 0) : null;
  // Each wild pet beaten on the way drops a piece of food.
  const foods: string[] = [];
  if (!planned) for (let i = 0; i < wins; i++) rng() < 0.75 && rng();
  if (pet && fights.length) next = H.setHp(next, pet.id, fights[fights.length - 1].hpAfter);
  if (pet) next = { ...next, pets: next.pets.map((x) => (x.id === pet.id ? { ...x, xp: x.xp + xp * xpMult(A.todayKey(next)) } : x)) };
  if (chest) next = { ...next, coins: next.coins + (chest === 'bronze' ? 30 : chest === 'silver' ? 60 : 120) }; // Chest rework: trips find coins.
  let eggSkipped = false;
  if (egg) {
    const r = A.addEgg(next, egg, rng);
    next = r.state;
    eggSkipped = !!r.skipped;
  }
  if (item) next = { ...next, items: { ...next.items, [item]: (next.items[item] ?? 0) + 1 } };
  if (cosmetic) next = grantCosmetic(next, cosmetic);
  // Gift giver (friendship 7): a bonus find from every trail it finishes.
  const gift = !knockedOut && hasPerk(pet, 7) ? 'Small Potion' : null;
  if (gift) next = { ...next, items: { ...next.items, [gift]: (next.items[gift] ?? 0) + 1 } };
  // Auto-potions used on the way come out of the bag now.
  const potionsUsed = fights.filter((f) => f.potion).map((f) => f.potion!) as H.PotionKind[];
  for (const k of potionsUsed) next = H.takePotion(next, k) ?? next;
  // Hearts: finishing a trail together, more for beating a Wild trail.
  const hearts = knockedOut || !pet ? 0 : TRAIL_FRIEND + (place.risk === 'wild' ? GUARDIAN_FRIEND : 0);
  if (pet && hearts) next = addFriendship(next, pet.id, hearts);
  const event = pickOne(place.events, rng);
  // Sometimes a Move Charm turns up on the trail (more often on Wild walks).
  const charm = !knockedOut && pet && rng() < (place.risk === 'wild' ? 0.3 : place.risk === 'steady' ? 0.18 : 0.1) ? rollCharm(rng) : null;
  if (charm) next = addCharm(next, charm);
  const found = [item ? `a ${item}` : null, charm ? `a ${MOVES[charm].name} charm` : null, chest ? `a ${chest[0].toUpperCase() + chest.slice(1)} chest` : null, egg && !eggSkipped ? 'a mysterious egg' : null].filter(Boolean);
  const lostTo = fights.find((f) => !f.won);
  const story = knockedOut
    ? `${name} was knocked out by a ${lostTo?.name ?? 'wild pet'} and came home early.`
    : `${name} ${event}${found.length ? `, and came home with ${found.join(' and ')}` : ''}!`;
  return { state: next, loot: { coins, xp, chest, egg: eggSkipped ? null : egg, item, cosmetic, story, petName: name, speciesId: pet?.speciesId ?? 'p01', skin: pet?.skin, shiny: pet?.shiny, fights, knockedOut, foods, placeName: place.name, placeId: place.id, hearts, potionsUsed, gift, charm } };
}

/** Cancels an expedition early. The pet comes home with nothing, but nothing is lost either. */
export const recall = (s: GameState): GameState => ({ ...s, expedition: undefined });

export function formatLeft(ms: number): string {
  const m = Math.ceil(ms / 60_000);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}
