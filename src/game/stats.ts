import type { Element, OwnedPet, Rarity } from './types';
import { SPECIES_BY_ID } from './species';
import { levelFor } from './scoring';

/**
 * Battle stats. Every pet has HP, Attack, Defense and Speed from its species, rarity and element.
 * Each level gives one stat point to train, and a personality nudges one stat.
 */

export type Stat = 'hp' | 'atk' | 'def' | 'spd';
export const STATS: Stat[] = ['hp', 'atk', 'def', 'spd'];
export const STAT_INFO: Record<Stat, { label: string; short: string; emoji: string; color: string; perPoint: number }> = {
  hp: { label: 'Health', short: 'HP', emoji: '❤️', color: '#2FB58A', perPoint: 10 },
  atk: { label: 'Attack', short: 'ATK', emoji: '⚔️', color: '#E5484D', perPoint: 3 },
  def: { label: 'Defense', short: 'DEF', emoji: '🛡️', color: '#3D8FD6', perPoint: 3 },
  spd: { label: 'Speed', short: 'SPD', emoji: '💨', color: '#E5A800', perPoint: 3 },
};

export type Personality = 'brave' | 'sturdy' | 'swift' | 'hardy' | 'lucky' | 'gentle';
export const PERSONALITIES: Record<Personality, { label: string; emoji: string; text: string }> = {
  brave: { label: 'Brave', emoji: '🦁', text: 'Attack grows faster' },
  sturdy: { label: 'Sturdy', emoji: '🪨', text: 'Defense grows faster' },
  swift: { label: 'Swift', emoji: '⚡', text: 'Speed grows faster' },
  hardy: { label: 'Hardy', emoji: '💪', text: 'Health grows faster' },
  lucky: { label: 'Lucky', emoji: '🍀', text: 'More critical hits' },
  gentle: { label: 'Gentle', emoji: '🌷', text: 'Heals 25% more' },
};
/** The stat each nature favors: it grows faster every level (on top of training points) and gets +10% at the end. */
export const NATURE_STAT: Partial<Record<Personality, Stat>> = { brave: 'atk', sturdy: 'def', swift: 'spd', hardy: 'hp' };
/** Normal growth per level, and the extra the favored stat gets each level. */
export const LEVEL_GROWTH: Record<Stat, number> = { hp: 8, atk: 2, def: 1.5, spd: 1.5 };
export const NATURE_GROWTH: Record<Stat, number> = { hp: 4, atk: 1, def: 1, spd: 1 };

const PERSONALITY_IDS = Object.keys(PERSONALITIES) as Personality[];

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** A pet's personality: stored when hatched, or worked out from its id for older pets so it never changes. */
export function personalityOf(p: Pick<OwnedPet, 'id' | 'personality'> & { speciesId?: string; nickname?: string }): Personality {
  if (p.personality && PERSONALITIES[p.personality]) return p.personality;
  return PERSONALITY_IDS[hash(p.id || `${p.speciesId}${p.nickname}`) % PERSONALITY_IDS.length];
}

export const randomPersonality = (rng: () => number): Personality => PERSONALITY_IDS[Math.floor(rng() * PERSONALITY_IDS.length)];

export type Training = Partial<Record<Stat, number>>;

/* ====================== Grade (hidden quality) ====================== */

/** Hidden quality values from 0 to 15 for each stat, rolled when a pet hatches (like Pokémon GO). */
export type Ivs = Record<Stat, number>;
export const IV_MAX = 15;
const clampIv = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(0, Math.min(IV_MAX, Math.round(n))) : null);

export function rollIvs(rng: () => number, floor = 0): Ivs {
  const one = () => floor + Math.floor(rng() * (IV_MAX - floor + 1));
  return { hp: one(), atk: one(), def: one(), spd: one() };
}

/** Nursery babies: each stat comes from a random parent half the time, otherwise a fresh roll of at least 5. */
/** Breeding odds for each stat: copy the stronger parent, copy the other parent, or a fresh roll. */
export const INHERIT_BETTER = 0.6;
export const INHERIT_OTHER = 0.25;
/** Chance a bred egg is a Lucky egg, and what it adds to every stat. */
export const LUCKY_CHANCE = 0.15;

/**
 * A bred baby's quality values. Each stat leans toward the stronger parent (60%), sometimes copies the
 * other parent (25%), and otherwise rolls fresh (5–15). A Lucky egg adds +1 or +2 to every stat.
 */
export function inheritIvs(rng: () => number, a: Ivs, b: Ivs, lucky = 0): Ivs {
  const out = {} as Ivs;
  for (const k of ['hp', 'atk', 'def', 'spd'] as Stat[]) {
    const hi = Math.max(a[k], b[k]);
    const lo = Math.min(a[k], b[k]);
    const r = rng();
    const v = r < INHERIT_BETTER ? hi : r < INHERIT_BETTER + INHERIT_OTHER ? lo : 5 + Math.floor(rng() * (IV_MAX - 4));
    out[k] = Math.min(IV_MAX, v + lucky);
  }
  return out;
}

/** The likely grade range (10th to 90th percentile) of a baby from these parents, without luck. */
export function likelyGrade(a: Ivs, b: Ivs): { low: number; high: number } {
  // A fixed seed keeps the numbers steady while the player looks at them.
  let seed = 12345;
  const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
  const grades: number[] = [];
  for (let i = 0; i < 400; i++) {
    const v = inheritIvs(rng, a, b);
    grades.push(Math.round(((v.hp + v.atk + v.def + v.spd) / (IV_MAX * 4)) * 100));
  }
  grades.sort((x, y) => x - y);
  return { low: grades[40], high: grades[359] };
}

/** Cleans up values that came from a trade or a friend's card. */
export function readIvs(v: unknown): Ivs | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const r = { hp: clampIv(o.hp), atk: clampIv(o.atk), def: clampIv(o.def), spd: clampIv(o.spd) };
  return r.hp === null || r.atk === null || r.def === null || r.spd === null ? undefined : (r as Ivs);
}

/** A pet's quality values: stored when hatched, or worked out from its id for older pets so they never change. */
export function ivsOf(p: { ivs?: Ivs; id?: string; speciesId?: string; nickname?: string }): Ivs {
  const own = readIvs(p.ivs);
  if (own) return own;
  const h = hash(`iv:${p.id || `${p.speciesId}${p.nickname}`}`);
  return { hp: h & 15, atk: (h >>> 4) & 15, def: (h >>> 8) & 15, spd: (h >>> 12) & 15 };
}

/** 0 to 100. 100% means every stat is perfect. */
export function gradeOf(p: { ivs?: Ivs; id?: string; speciesId?: string; nickname?: string }): number {
  const v = ivsOf(p);
  return Math.round(((v.hp + v.atk + v.def + v.spd) / (IV_MAX * 4)) * 100);
}

export function gradeInfo(g: number): { label: string; stars: number; color: string } {
  if (g >= 100) return { label: 'Perfect', stars: 4, color: '#E3A81E' };
  if (g >= 82) return { label: 'Amazing', stars: 3, color: '#E5484D' };
  if (g >= 67) return { label: 'Great', stars: 2, color: '#9C5FD8' };
  if (g >= 51) return { label: 'Good', stars: 1, color: '#3D8FD6' };
  return { label: 'Okay', stars: 0, color: '#6B9E86' };
}
/** Stars for a grade (empty for the lowest grades, so text never starts with a stray dot). */
export const gradeStars = (g: number) => { const n = gradeInfo(g).stars; return n === 4 ? '💯' : '⭐'.repeat(n); };

/* ====================== Builds ====================== */

/** How a species fights: Speedy fills energy fastest, Bruiser hits hardest, Tank takes hits, Balanced is even. */
export type Build = 'speedy' | 'bruiser' | 'tank' | 'balanced';
export const BUILD_INFO: Record<Build, { label: string; color: string; mult: Partial<Record<Stat, number>>; pro: string; con: string }> = {
  speedy: { label: 'Speedy', color: '#2FB58A', mult: { spd: 1.3, atk: 0.9, hp: 0.85 }, pro: 'Energy fills fastest', con: 'Hits lighter, less HP' },
  bruiser: { label: 'Bruiser', color: '#E5484D', mult: { atk: 1.25, spd: 0.85, def: 0.95 }, pro: 'Big moves hit hardest', con: 'A bit slow, a bit soft' },
  tank: { label: 'Tank', color: '#9A7B5B', mult: { hp: 1.2, def: 1.25, spd: 0.75 }, pro: 'Shrugs off hits', con: 'Slow to charge' },
  balanced: { label: 'Balanced', color: '#8A9AA0', mult: {}, pro: 'Good at everything', con: 'No standout strength' },
};
const BUILD_OF: Record<string, Build> = {};
const setBuild = (b: Build, ids: string) => ids.split(' ').forEach((id) => (BUILD_OF[id] = b));
setBuild('speedy', 'p09 p11 p13 p15 p17 p20 p21 p32 p34 p35 p40 p45 p46 p51 p59 p61 p85 p88 p89');
setBuild('bruiser', 'p03 p05 p06 p08 p16 p19 p24 p29 p38 p47 p58 p63 p66 p68 p69 p70 p72 p79 p86');
setBuild('tank', 'p23 p28 p30 p36 p37 p43 p50 p53 p55 p62 p64 p65 p71 p75 p77 p80 p84');
export const buildOf = (speciesId: string): Build => BUILD_OF[speciesId] ?? 'balanced';

const RARITY_TIER: Record<Rarity, number> = { common: 0, uncommon: 1, rare: 2, epic: 3, legendary: 4 };
const ELEMENT_BONUS: Record<Element, Partial<Record<Stat, number>>> = {
  ember: { atk: 3 },
  tide: { def: 3 },
  moon: { spd: 3 },
  flower: { hp: 15 },
  stone: { def: 3 },
  spark: { spd: 3 },
  frost: { def: 2, hp: 5 },
  wind: { spd: 3 },
  toxic: { atk: 2, hp: 5 },
};

export const pointsEarned = (xp: number) => levelFor(xp) - 1;
export const pointsSpent = (t?: Training) => STATS.reduce((a, s) => a + (t?.[s] ?? 0), 0);
export const pointsLeft = (p: Pick<OwnedPet, 'xp' | 'train'>) => Math.max(0, pointsEarned(p.xp) - pointsSpent(p.train));

export interface StatBlock {
  hp: number;
  atk: number;
  def: number;
  spd: number;
}

/** Final battle stats for a pet. */
export function statsFor(p: { speciesId: string; xp: number; train?: Training; foodBoost?: Training; personality?: Personality; id?: string; nickname?: string; ivs?: Ivs }): StatBlock {
  const sp = SPECIES_BY_ID[p.speciesId];
  const tier = RARITY_TIER[sp.rarity];
  const lv = levelFor(p.xp);
  const el = ELEMENT_BONUS[sp.element];
  const t = p.train ?? {};
  const pers = personalityOf({ id: p.id ?? '', personality: p.personality, speciesId: p.speciesId, nickname: p.nickname });
  const fav = NATURE_STAT[pers];
  const grow = (k: Stat) => (lv - 1) * (LEVEL_GROWTH[k] + (fav === k ? NATURE_GROWTH[k] : 0));
  const raw: StatBlock = {
    hp: 60 + tier * 12 + (el.hp ?? 0) + grow('hp') + (t.hp ?? 0) * STAT_INFO.hp.perPoint,
    atk: 12 + tier * 3 + (el.atk ?? 0) + grow('atk') + (t.atk ?? 0) * STAT_INFO.atk.perPoint,
    def: 10 + tier * 2 + (el.def ?? 0) + grow('def') + (t.def ?? 0) * STAT_INFO.def.perPoint,
    spd: 10 + tier * 2 + (el.spd ?? 0) + grow('spd') + (t.spd ?? 0) * STAT_INFO.spd.perPoint,
  };
  if (fav) raw[fav] *= 1.1;
  // Build: each species leans one way (Speedy, Bruiser, Tank) or stays Balanced.
  const bm = BUILD_INFO[buildOf(p.speciesId)].mult;
  for (const k of ['hp', 'atk', 'def', 'spd'] as Stat[]) raw[k] *= bm[k] ?? 1;
  // Grade: a perfect stat is up to 10% stronger.
  const iv = ivsOf(p);
  for (const k of ['hp', 'atk', 'def', 'spd'] as Stat[]) raw[k] *= 1 + iv[k] / 150;
  // Food boosts: a small percent per stat, up to +10%.
  // (Capped here too, so a friend's card can't carry more than food could ever give: see game/food.ts.)
  for (const k of ['hp', 'atk', 'def', 'spd'] as Stat[]) raw[k] *= 1 + Math.max(0, Math.min(10, Number(p.foodBoost?.[k]) || 0)) / 100;
  return { hp: Math.round(raw.hp), atk: Math.round(raw.atk), def: Math.round(raw.def), spd: Math.round(raw.spd) };
}

/** How much a pet's nature adds to its favored stat right now (null for Lucky and Gentle, which don't favor a stat). */
export function natureBonus(p: Parameters<typeof statsFor>[0]): { stat: Stat; amount: number } | null {
  const pers = personalityOf({ id: p.id ?? '', personality: p.personality, speciesId: p.speciesId, nickname: p.nickname });
  const stat = NATURE_STAT[pers];
  if (!stat) return null;
  return { stat, amount: statsFor({ ...p, personality: pers }) [stat] - statsFor({ ...p, personality: 'lucky' })[stat] };
}

/** Spends one stat point. Returns the pet unchanged if it has none left. */
export function train(p: OwnedPet, stat: Stat): OwnedPet {
  if (pointsLeft(p) <= 0) return p;
  return { ...p, train: { ...p.train, [stat]: (p.train?.[stat] ?? 0) + 1 } };
}


/* ====================== Moves ====================== */

export type MoveKind = 'attack' | 'heal' | 'buff' | 'energy';
export type Status = 'burn' | 'soak' | 'drowsy' | 'stun' | 'chill' | 'poison' | 'sleep';
export type Buff = 'atkUp' | 'defUp' | 'dodgeUp' | 'guard' | 'spdUp' | 'block' | 'evade' | 'counter' | 'focus';

export interface MoveDef {
  id: string;
  name: string;
  emoji: string;
  element: Element | 'normal';
  kind: MoveKind;
  /** Energy it costs. */
  cost: number;
  power?: number;
  /** Goes before normal moves. */
  priority?: boolean;
  status?: { type: Status; chance: number };
  /** Heals this share of the damage dealt. */
  drain?: number;
  /** Heals this share of max HP. */
  heal?: number;
  buff?: Buff;
  /** How long the buff lasts (default 3 turns). */
  buffTurns?: number;
  /** Also clears the user's status. */
  cure?: boolean;
  /** Hits 1.5× harder when the user is slower. */
  slowBonus?: boolean;
  /** A Legendary or Epic pet's special move: free, once per battle. */
  signature?: boolean;
  /** Also hits each benched enemy pet for this share of the damage. */
  splash?: number;
  energy?: number;
  /** A defense move (Block, Dodge, Counter, Shield Wall): shown as Guard, open to every sprite. */
  guardMove?: boolean;
  learn: number;
  desc: string;
}

/** How you play a move in battle: each attack style has its own gesture. `instant` moves (guards) need none. */
export type Gesture = 'tap' | 'mash' | 'rhythm' | 'trace' | 'circle' | 'pop' | 'flick' | 'hold' | 'instant';
export const GESTURE_LABEL: Record<Gesture, string> = { tap: 'Tap', mash: 'Mash', rhythm: 'Rhythm', trace: 'Trace', circle: 'Circle', pop: 'Pop', flick: 'Flick', hold: 'Hold', instant: 'Instant' };
const GESTURE_OF: Record<string, Gesture> = {
  tackle: 'tap', quick: 'tap', shard: 'tap', dash: 'tap', crescent: 'tap', gust: 'tap',
  spark: 'flick', pebble: 'flick', zap: 'flick', goo: 'flick',
  bubble: 'pop', pollen: 'pop', blizzard: 'pop',
  beam: 'trace', tidal: 'trace', thunder: 'trace', eclipse: 'trace', sludge: 'trace',
  vine: 'circle', lullaby: 'circle', drench: 'circle', static: 'circle', scorch: 'circle', coldsnap: 'circle', puff: 'circle', cyclone: 'circle',
  inferno: 'hold', rockslide: 'hold', quake: 'hold',
  petal: 'rhythm',
};
/** The gesture for a move: guards are instant, power-ups and heals are mashed, signatures are rhythm combos. */
export function gestureFor(m: MoveDef): Gesture {
  if (m.signature) return 'rhythm';
  if (GESTURE_OF[m.id]) return GESTURE_OF[m.id];
  if (m.kind === 'buff') return m.buff === 'guard' || m.buff === 'defUp' || m.guardMove ? 'instant' : 'mash';
  if (m.kind === 'heal' || m.kind === 'energy') return 'mash';
  if (m.cost >= 3) return 'hold';
  if (m.priority) return 'tap';
  if (m.status && (m.power ?? 0) <= 30) return 'circle';
  return 'flick';
}

export const MOVES: Record<string, MoveDef> = {
  tackle: { id: 'tackle', name: 'Tackle', emoji: '💥', element: 'normal', kind: 'attack', cost: 0, power: 40, learn: 1, desc: 'A solid hit. Free to use.' },
  focus: { id: 'focus', name: 'Focus', emoji: '🧘', element: 'normal', kind: 'energy', cost: 0, energy: 2, learn: 3, desc: 'Skip attacking to gain 2 extra ⚡.' },
  quick: { id: 'quick', name: 'Quick Jab', emoji: '👊', element: 'normal', kind: 'attack', cost: 0, power: 28, priority: true, learn: 5, desc: 'Weaker, but always goes first.' },
  cry: { id: 'cry', name: 'Battle Cry', emoji: '📣', element: 'normal', kind: 'buff', cost: 1, buff: 'atkUp', learn: 9, desc: 'Attack up for 3 turns.' },
  snack: { id: 'snack', name: 'Snack Break', emoji: '🍙', element: 'normal', kind: 'heal', cost: 2, heal: 0.3, learn: 12, desc: 'Heal 30% of max HP.' },

  spark: { id: 'spark', name: 'Ember Spark', emoji: '🔥', element: 'ember', kind: 'attack', cost: 1, power: 50, status: { type: 'burn', chance: 0.3 }, learn: 1, desc: '30% chance to burn.' },
  dash: { id: 'dash', name: 'Flame Dash', emoji: '☄️', element: 'ember', kind: 'attack', cost: 2, power: 80, priority: true, learn: 7, desc: 'Strong and goes first.' },
  inferno: { id: 'inferno', name: 'Inferno', emoji: '🌋', element: 'ember', kind: 'attack', cost: 3, power: 125, status: { type: 'burn', chance: 0.5 }, learn: 15, desc: 'Huge damage, 50% burn.' },

  bubble: { id: 'bubble', name: 'Bubble Blast', emoji: '🫧', element: 'tide', kind: 'attack', cost: 1, power: 50, status: { type: 'soak', chance: 0.35 }, learn: 1, desc: '35% chance to soak (slows).' },
  wall: { id: 'wall', name: 'Splash Wall', emoji: '🌊', element: 'tide', kind: 'buff', cost: 1, buff: 'defUp', learn: 7, desc: 'Defense way up for 3 turns.' },
  tidal: { id: 'tidal', name: 'Tidal Wave', emoji: '🌀', element: 'tide', kind: 'attack', cost: 3, power: 125, status: { type: 'soak', chance: 0.5 }, learn: 15, desc: 'Huge damage, 50% soak.' },

  beam: { id: 'beam', name: 'Moon Beam', emoji: '🌙', element: 'moon', kind: 'attack', cost: 1, power: 50, status: { type: 'drowsy', chance: 0.25 }, learn: 1, desc: '25% chance to make drowsy.' },
  veil: { id: 'veil', name: 'Night Veil', emoji: '🌫️', element: 'moon', kind: 'buff', cost: 1, buff: 'dodgeUp', learn: 7, desc: 'Much harder to hit for 3 turns.' },
  eclipse: { id: 'eclipse', name: 'Eclipse', emoji: '🌑', element: 'moon', kind: 'attack', cost: 3, power: 125, status: { type: 'drowsy', chance: 0.4 }, learn: 15, desc: 'Huge damage, 40% drowsy.' },

  vine: { id: 'vine', name: 'Vine Whip', emoji: '🌿', element: 'flower', kind: 'attack', cost: 1, power: 50, drain: 0.3, learn: 1, desc: 'Heals you for 30% of the damage.' },
  bloom: { id: 'bloom', name: 'Bloom', emoji: '🌸', element: 'flower', kind: 'heal', cost: 2, heal: 0.35, learn: 7, desc: 'Heal 35% and cure status.' },
  petal: { id: 'petal', name: 'Petal Storm', emoji: '💮', element: 'flower', kind: 'attack', cost: 3, power: 120, drain: 0.25, learn: 15, desc: 'Huge damage that heals you.' },
  rootdown: { id: 'rootdown', name: 'Root Down', emoji: '🌱', element: 'flower', kind: 'buff', cost: 1, buff: 'guard', buffTurns: 2, learn: 4, desc: 'Take much less damage for 2 turns.' },
  pollen: { id: 'pollen', name: 'Pollen Puff', emoji: '🌼', element: 'flower', kind: 'attack', cost: 2, power: 65, status: { type: 'drowsy', chance: 0.5 }, learn: 11, desc: '50% chance to make drowsy.' },

  warmup: { id: 'warmup', name: 'Warm Up', emoji: '🔥', element: 'ember', kind: 'buff', cost: 1, buff: 'atkUp', learn: 4, desc: 'Attack up for 3 turns.' },
  scorch: { id: 'scorch', name: 'Scorch', emoji: '🔥', element: 'ember', kind: 'attack', cost: 2, power: 60, status: { type: 'burn', chance: 0.9 }, learn: 11, desc: 'Almost always burns.' },

  drench: { id: 'drench', name: 'Soak', emoji: '💧', element: 'tide', kind: 'attack', cost: 1, power: 30, status: { type: 'soak', chance: 1 }, learn: 4, desc: 'Weak hit that always soaks (slows).' },
  bshield: { id: 'bshield', name: 'Bubble Shield', emoji: '🫧', element: 'tide', kind: 'buff', cost: 1, buff: 'guard', buffTurns: 2, learn: 11, desc: 'Take much less damage for 2 turns.' },

  lullaby: { id: 'lullaby', name: 'Lullaby', emoji: '🎶', element: 'moon', kind: 'attack', cost: 2, power: 25, status: { type: 'sleep', chance: 0.6 }, learn: 4, desc: '60% chance to put the foe to sleep.' },
  crescent: { id: 'crescent', name: 'Crescent Slash', emoji: '🌙', element: 'moon', kind: 'attack', cost: 2, power: 80, learn: 11, desc: 'A strong, clean hit.' },

  pebble: { id: 'pebble', name: 'Pebble Toss', emoji: '🪨', element: 'stone', kind: 'attack', cost: 1, power: 50, learn: 1, desc: 'A steady stone hit.' },
  stoneskin: { id: 'stoneskin', name: 'Stone Skin', emoji: '🗿', element: 'stone', kind: 'buff', cost: 1, buff: 'guard', buffTurns: 2, learn: 7, desc: 'Take much less damage for 2 turns.' },
  rockslide: { id: 'rockslide', name: 'Rockslide', emoji: '⛰️', element: 'stone', kind: 'attack', cost: 3, power: 125, learn: 15, desc: 'Huge damage.' },
  quake: { id: 'quake', name: 'Quake', emoji: '🌋', element: 'stone', kind: 'attack', cost: 2, power: 70, slowBonus: true, learn: 4, desc: 'Hits 1.5× harder if you are slower.' },

  zap: { id: 'zap', name: 'Zap', emoji: '⚡', element: 'spark', kind: 'attack', cost: 1, power: 50, status: { type: 'stun', chance: 0.2 }, learn: 1, desc: '20% chance to stun.' },
  overclock: { id: 'overclock', name: 'Overclock', emoji: '🔋', element: 'spark', kind: 'buff', cost: 1, buff: 'spdUp', learn: 7, desc: 'Speed way up for 3 turns.' },
  thunder: { id: 'thunder', name: 'Thunderbolt', emoji: '🌩️', element: 'spark', kind: 'attack', cost: 3, power: 120, status: { type: 'stun', chance: 0.35 }, learn: 15, desc: 'Huge damage, 35% stun.' },
  static: { id: 'static', name: 'Static', emoji: '✨', element: 'spark', kind: 'attack', cost: 2, power: 30, status: { type: 'stun', chance: 0.8 }, learn: 4, desc: 'Weak hit, 80% stun.' },

  shard: { id: 'shard', name: 'Ice Shard', emoji: '🧊', element: 'frost', kind: 'attack', cost: 1, power: 42, priority: true, learn: 1, desc: 'Always goes first.' },
  frostarmor: { id: 'frostarmor', name: 'Frost Armor', emoji: '🛡️', element: 'frost', kind: 'buff', cost: 1, buff: 'defUp', learn: 7, desc: 'Defense way up for 3 turns.' },
  blizzard: { id: 'blizzard', name: 'Blizzard', emoji: '🌨️', element: 'frost', kind: 'attack', cost: 3, power: 120, status: { type: 'chill', chance: 0.5 }, learn: 15, desc: 'Huge damage, 50% chill.' },
  coldsnap: { id: 'coldsnap', name: 'Chill', emoji: '❄️', element: 'frost', kind: 'attack', cost: 1, power: 30, status: { type: 'chill', chance: 1 }, learn: 4, desc: 'Weak hit that always chills (slows a lot).' },

  gust: { id: 'gust', name: 'Gust', emoji: '🍃', element: 'wind', kind: 'attack', cost: 1, power: 42, priority: true, learn: 1, desc: 'Always goes first.' },
  updraft: { id: 'updraft', name: 'Updraft', emoji: '🪽', element: 'wind', kind: 'buff', cost: 1, buff: 'dodgeUp', learn: 7, desc: 'Much harder to hit for 3 turns.' },
  cyclone: { id: 'cyclone', name: 'Cyclone', emoji: '🌪️', element: 'wind', kind: 'attack', cost: 3, power: 120, learn: 15, desc: 'Huge damage.' },
  tailwind: { id: 'tailwind', name: 'Tailwind', emoji: '💨', element: 'wind', kind: 'buff', cost: 1, buff: 'spdUp', learn: 4, desc: 'Speed way up for 3 turns.' },

  goo: { id: 'goo', name: 'Goo Ball', emoji: '🟣', element: 'toxic', kind: 'attack', cost: 1, power: 50, status: { type: 'poison', chance: 0.3 }, learn: 1, desc: '30% chance to poison.' },
  antidote: { id: 'antidote', name: 'Antidote', emoji: '🧪', element: 'toxic', kind: 'heal', cost: 2, heal: 0.25, cure: true, learn: 7, desc: 'Heal 25% and cure status.' },
  sludge: { id: 'sludge', name: 'Sludge Wave', emoji: '🫧', element: 'toxic', kind: 'attack', cost: 3, power: 120, status: { type: 'poison', chance: 0.5 }, learn: 15, desc: 'Huge damage, 50% poison.' },
  // Defense moves, open to every sprite (Block is learned at level 6; the rest come from Move Charms).
  block: { id: 'block', name: 'Block', emoji: '🛡️', element: 'normal', kind: 'buff', cost: 1, buff: 'block', buffTurns: 2, guardMove: true, learn: 6, desc: 'The next hit does 70% less.' },
  evade: { id: 'evade', name: 'Dodge', emoji: '💨', element: 'normal', kind: 'buff', cost: 1, buff: 'evade', buffTurns: 2, guardMove: true, learn: 99, desc: 'The next attack misses completely.' },
  counter: { id: 'counter', name: 'Counter', emoji: '🔁', element: 'normal', kind: 'buff', cost: 2, buff: 'counter', buffTurns: 2, guardMove: true, learn: 99, desc: 'The next hit bounces back half its damage.' },
  shieldwall: { id: 'shieldwall', name: 'Shield Wall', emoji: '🧱', element: 'normal', kind: 'buff', cost: 2, buff: 'guard', buffTurns: 3, guardMove: true, learn: 99, desc: 'Takes much less damage for 10 seconds.' },

  puff: { id: 'puff', name: 'Poison Puff', emoji: '☁️', element: 'toxic', kind: 'attack', cost: 1, power: 20, status: { type: 'poison', chance: 1 }, learn: 4, desc: 'Weak hit that always poisons.' },
};

/** Each Legendary and Epic pet's signature move: free, once per battle, with its type's effect. */
const SIG = (id: string, name: string, element: Element, extra: Partial<MoveDef> = {}): MoveDef => ({ id, name, emoji: '✨', element, kind: 'attack', cost: 0, power: 120, learn: 1, signature: true, desc: 'Signature move. Free, once per battle.', ...extra });
export const SIGNATURES: Record<string, MoveDef> = {
  p15: SIG('sig_p15', 'Nine-Tail Fire', 'moon', { splash: 0.35, desc: 'Signature. Also hits every enemy pet on the bench. Once per battle.' }),
  p29: SIG('sig_p29', 'Guardian Roar', 'ember', { status: { type: 'burn', chance: 1 }, desc: 'Signature. Always burns. Once per battle.' }),
  p31: SIG('sig_p31', 'Starfall', 'moon', { status: { type: 'sleep', chance: 0.7 }, desc: 'Signature. 70% sleep. Once per battle.' }),
  p62: SIG('sig_p62', 'Sacred Gate', 'flower', { drain: 0.6, desc: 'Signature. Heals you for 60% of the damage. Once per battle.' }),
  p16: SIG('sig_p16', 'Iron Discipline', 'ember', { status: { type: 'burn', chance: 0.6 }, desc: 'Signature. 60% burn. Once per battle.' }),
  p23: SIG('sig_p23', 'Ancient Ward', 'stone', { drain: 0.3, desc: 'Signature. Heals you for 30% of the damage. Once per battle.' }),
  p25: SIG('sig_p25', 'System Crash', 'spark', { status: { type: 'stun', chance: 1 }, desc: 'Signature. Always stuns. Once per battle.' }),
  p32: SIG('sig_p32', 'Neon Tide Cut', 'tide', { priority: true, desc: 'Signature. Goes first. Once per battle.' }),
  p34: SIG('sig_p34', 'Data Frenzy', 'spark', { status: { type: 'stun', chance: 0.6 }, desc: 'Signature. 60% stun. Once per battle.' }),
  p38: SIG('sig_p38', 'Storm Fist', 'spark', { priority: true, desc: 'Signature. Goes first. Once per battle.' }),
  p66: SIG('sig_p66', 'Streak Blaze', 'ember', { status: { type: 'burn', chance: 1 }, desc: 'Signature. Always burns. Once per battle.' }),
  p68: SIG('sig_p68', 'Mountain Howl', 'ember', { status: { type: 'burn', chance: 0.6 }, desc: 'Signature. 60% burn. Once per battle.' }),
  p69: SIG('sig_p69', 'Mask of Sorrow', 'moon', { status: { type: 'drowsy', chance: 1 }, desc: 'Signature. Always makes drowsy. Once per battle.' }),
  p72: SIG('sig_p72', 'Bone Plague', 'toxic', { status: { type: 'poison', chance: 1 }, desc: 'Signature. Always poisons. Once per battle.' }),
};

/** [basic attack, support move, big attack, ...extras]: the first three make the default kit. */
const ELEMENT_MOVES: Record<Element, string[]> = {
  ember: ['spark', 'dash', 'inferno', 'warmup', 'scorch'],
  tide: ['bubble', 'wall', 'tidal', 'drench', 'bshield'],
  moon: ['beam', 'veil', 'eclipse', 'lullaby', 'crescent'],
  flower: ['vine', 'bloom', 'petal', 'rootdown', 'pollen'],
  stone: ['pebble', 'stoneskin', 'rockslide', 'quake'],
  spark: ['zap', 'overclock', 'thunder', 'static'],
  frost: ['shard', 'frostarmor', 'blizzard', 'coldsnap'],
  wind: ['gust', 'updraft', 'cyclone', 'tailwind'],
  toxic: ['goo', 'antidote', 'sludge', 'puff'],
};

/** Every move a species can learn, in level order. */
export function learnset(speciesId: string): MoveDef[] {
  const el = SPECIES_BY_ID[speciesId].element;
  return [...['tackle', 'focus', 'quick', 'block', 'cry', 'snack'], ...ELEMENT_MOVES[el]].map((id) => MOVES[id]).sort((a, b) => a.learn - b.learn);
}

/** Moves a pet knows: its level-up moves plus any taught with Move Charms (`extra`). */
export const learned = (speciesId: string, xp: number, extra?: string[]) => {
  const base = learnset(speciesId).filter((m) => m.learn <= levelFor(xp));
  const have = new Set(base.map((m) => m.id));
  const taught = (extra ?? []).filter((id) => MOVES[id] && !have.has(id) && canLearnMove(speciesId, id)).map((id) => MOVES[id]);
  return [...base, ...taught];
};

/* ====================== Sister types and Move Charms ====================== */

/** Besides its own type, each type can learn moves of two sister types that fit it (Tide: Frost and Moon). */
export const SISTERS: Record<Element, [Element, Element]> = {
  tide: ['frost', 'moon'],
  ember: ['spark', 'stone'],
  flower: ['stone', 'wind'],
  moon: ['tide', 'frost'],
  stone: ['ember', 'toxic'],
  spark: ['wind', 'ember'],
  frost: ['tide', 'wind'],
  wind: ['spark', 'ember'],
  toxic: ['moon', 'flower'],
};

/** Every move a Move Charm can teach: all type moves, the normal moves and the defense moves (never signatures). */
export const CHARM_MOVES: string[] = Object.keys(MOVES);

/** Whether a species could ever know this move (from leveling up or a charm). */
export function canLearnMove(speciesId: string, moveId: string): boolean {
  const m = MOVES[moveId];
  if (!m || m.signature) return false;
  if (m.element === 'normal') return true;
  const el = SPECIES_BY_ID[speciesId]?.element;
  if (!el) return false;
  return m.element === el || SISTERS[el].includes(m.element);
}

export type TeachCheck = 'can' | 'knows' | 'no';
export function teachCheck(p: { speciesId: string; xp: number; learned?: string[] }, moveId: string): TeachCheck {
  if (learned(p.speciesId, p.xp, p.learned).some((m) => m.id === moveId)) return 'knows';
  return canLearnMove(p.speciesId, moveId) ? 'can' : 'no';
}

/* ====================== Real-time battles ====================== */

/** Energy bolts a move costs in a real-time battle: quick 1, basic 2, strong 3, big 4, signature 5. */
export function rtCost(m: MoveDef): number {
  if (m.signature) return 5;
  if (m.id === 'block' || m.id === 'focus') return 1;
  if (m.id === 'evade') return 2;
  if (m.id === 'counter' || m.id === 'shieldwall') return 3;
  if (m.kind === 'heal') return 3;
  if (m.kind === 'buff' || m.kind === 'energy') return 2;
  const pw = m.power ?? 40;
  return pw <= 45 ? 1 : pw <= 70 ? 2 : pw <= 95 ? 3 : 4;
}
/** Real-time damage power: bigger moves get more per bolt, so saving up pays off. */
export function rtPower(m: MoveDef): number {
  const c = rtCost(m);
  const mult = c === 1 ? 0.75 : c === 2 ? 1.2 : c === 3 ? 1.3 : c === 4 ? 1.35 : 1.6;
  return Math.round((m.power ?? 40) * mult);
}
/** Big moves glow for a moment before they land, so the other side can Block or Dodge. */
export const rtWindupMs = (m: MoveDef) => (rtCost(m) >= 4 ? 900 : 0);

export const MAX_MOVES = 4;

/** The four moves a pet brings to battle: its own picks, or the best ones it knows. */
export function equippedMoves(p: { speciesId: string; xp: number; moves?: string[]; learned?: string[] }): MoveDef[] {
  const known = learned(p.speciesId, p.xp, p.learned);
  const knownIds = new Set(known.map((m) => m.id));
  const chosen = (p.moves ?? []).filter((id) => knownIds.has(id)).slice(0, MAX_MOVES);
  if (chosen.length) return chosen.map((id) => MOVES[id]);
  // Default kit: strongest element attack, element basic, a free move, then a support move.
  const el = SPECIES_BY_ID[p.speciesId].element;
  const order = [ELEMENT_MOVES[el][2], ELEMENT_MOVES[el][0], 'quick', 'tackle', ELEMENT_MOVES[el][1], 'snack', 'cry', 'focus'];
  return order.filter((id) => knownIds.has(id)).slice(0, MAX_MOVES).map((id) => MOVES[id]);
}

/** Toggles a move in or out of a pet's four. */
export function toggleMove(p: OwnedPet, moveId: string): OwnedPet {
  const current = equippedMoves(p).map((m) => m.id);
  if (current.includes(moveId)) {
    if (current.length <= 1) return p;
    return { ...p, moves: current.filter((id) => id !== moveId) };
  }
  if (!learned(p.speciesId, p.xp, p.learned).some((m) => m.id === moveId)) return p;
  if (current.length >= MAX_MOVES) return p;
  return { ...p, moves: [...current, moveId] };
}

/** Puts a move in a pet's four, swapping out `replace` if it already has four. */
export function equipMove(p: OwnedPet, moveId: string, replace?: string): OwnedPet {
  const current = equippedMoves(p).map((m) => m.id);
  if (current.includes(moveId)) return p;
  if (!learned(p.speciesId, p.xp, p.learned).some((m) => m.id === moveId)) return p;
  if (current.length < MAX_MOVES) return { ...p, moves: [...current, moveId] };
  if (!replace || !current.includes(replace)) return p;
  return { ...p, moves: current.map((id) => (id === replace ? moveId : id)) };
}

/** Moves newly learned at exactly this level (for "learned a new move!" messages). */
export const movesLearnedAt = (speciesId: string, level: number) => learnset(speciesId).filter((m) => m.learn === level);
