import { dexFound } from './species';
import { sizeOf, type SpriteSize } from './size';
import { hasRainbow, tiersEarned } from './badges';
import type { GameState, Skin } from './types';
import { equippedMoves, ivsOf, personalityOf, type Ivs, type Personality, type Training } from './stats';
import * as A from './actions';
import { gardenCard, lotsOf } from './yard';
import { gardenPets } from './garden';
import { partnerOf } from './friendship';
import { scoreDay } from './scoring';

/** A pet as friends see it. */
export interface CardPet {
  /** The owner's pet id, so friends can ask to trade for this exact pet. Missing on old cards. */
  id?: string;
  /** Out on a trip right now (can't be asked for). */
  away?: boolean;
  speciesId: string;
  nickname: string;
  xp: number;
  shiny: boolean;
  hat?: string;
  aura?: string;
  skin?: Skin;
  personality?: Personality;
  ivs?: Ivs;
  train?: Training;
  foodBoost?: Training;
  moves?: string[];
  learned?: string[];
  size?: SpriteSize;
}

/** The public snapshot of a player that friends can see. Never includes meals, sleep or other health details. */
export interface PublicCard {
  v: 1;
  active?: CardPet;
  team: CardPet[];
  streak: number;
  dex: number;
  pets: number;
  todayXp: number;
  day: string;
  scene?: string;
  badges?: number;
  /** Up to 3 badges shown on the profile, with their tier (1 Wooden … 5 Rainbow). */
  showcase?: { id: string; tier: number }[];
  /** A Rainbow badge tier earns a rainbow frame. */
  frame?: 'rainbow';
  /** Their garden, for visiting: decorations on each lot, who lives there (team ids) and their Partner. */
  garden?: { lots: (string | null)[]; pets: string[]; partner?: string; grid?: { n: number; open: number; items: { id: string; at: number; turn?: boolean }[] } };
  /** Their trading stand: sprites up for trade (team ids) and what they're looking for. */
  stand?: { note?: string; listed: string[]; charms?: { id: string; n: number }[] };
}

const toCardPet = (p: { id: string; speciesId: string; nickname: string; xp: number; shiny: boolean; skin?: Skin; look?: { hat?: string; aura?: string }; personality?: Personality; train?: Training; foodBoost?: Training; moves?: string[]; learned?: string[]; ivs?: Ivs; size?: SpriteSize }, away = false): CardPet => ({
  id: p.id,
  ...(away ? { away: true } : {}),
  speciesId: p.speciesId,
  nickname: p.nickname.slice(0, 24),
  xp: p.xp,
  shiny: p.shiny,
  ...(p.skin ? { skin: p.skin } : {}),
  personality: personalityOf(p),
  ivs: ivsOf(p),
  size: sizeOf(p),
  ...(p.train ? { train: p.train } : {}),
  ...(p.foodBoost ? { foodBoost: p.foodBoost } : {}),
  moves: equippedMoves(p).map((m) => m.id),
  ...(p.learned?.length ? { learned: p.learned.slice(0, 40) } : {}),
  ...(p.look?.hat ? { hat: p.look.hat } : {}),
  ...(p.look?.aura ? { aura: p.look.aura } : {}),
});

/** Friends see all your pets (up to 30), strongest first; battles use the first 3. */
export const TEAM_SIZE = 30;
/** Charms on your stand that you still have, with how many. */
const standCharms = (s: GameState) => (s.stand?.charms ?? []).map((id) => ({ id, n: s.items?.[`charm:${id}`] ?? 0 })).filter((c) => c.n > 0).slice(0, STAND_SIZE);

/** Up to this many sprites on a trading stand. */
export const STAND_SIZE = 6;

export function buildCard(s: GameState): PublicCard {
  const active = A.activePet(s);
  const team = [...s.pets]
    .sort((a, b) => Number(b.id === s.activePetId) - Number(a.id === s.activePetId) || b.xp - a.xp)
    .slice(0, TEAM_SIZE)
    .map((p) => toCardPet(p, s.expedition?.petId === p.id));
  return {
    v: 1,
    active: active ? toCardPet(active) : undefined,
    team,
    streak: A.streak(s),
    dex: dexFound(s.dex),
    pets: s.pets.length,
    todayXp: scoreDay(A.today(s)).total,
    day: A.todayKey(s),
    ...(s.scene ? { scene: s.scene } : {}),
    badges: tiersEarned(s),
    showcase: (s.showcase ?? []).map((id) => ({ id, tier: s.badgeTiers?.[id] ?? 0 })).filter((x) => x.tier > 0),
    ...(hasRainbow(s) ? { frame: 'rainbow' as const } : {}),
    ...(s.stand && (s.stand.listed.length || s.stand.note || s.stand.charms?.length) ? { stand: { ...(s.stand.note ? { note: s.stand.note.slice(0, 120) } : {}), listed: s.stand.listed.filter((id) => s.pets.some((p) => p.id === id)).slice(0, STAND_SIZE), ...(standCharms(s).length ? { charms: standCharms(s) } : {}) } } : {}),
    garden: { lots: lotsOf(s), grid: gardenCard(s), pets: gardenPets(s).map((p) => p.id), ...(partnerOf(s) ? { partner: partnerOf(s)!.id } : {}) },
  };
}

/** Reads a card that came from the database, tolerating old or empty ones. */
export function readCard(raw: unknown): PublicCard | null {
  const c = raw as Partial<PublicCard> | null;
  if (!c || c.v !== 1 || !Array.isArray(c.team)) return null;
  return c as PublicCard;
}

