export type Element = 'flower' | 'moon' | 'ember' | 'tide' | 'stone' | 'spark' | 'frost' | 'wind' | 'toxic';
export const ELEMENTS: Element[] = ['flower', 'tide', 'ember', 'moon', 'stone', 'spark', 'frost', 'wind', 'toxic'];
export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type Stage = 'baby' | 'teen' | 'adult';

export interface Species {
  id: string;
  name: string;
  rarity: Rarity;
  element: Element;
  blurb: string;
}

export interface Meal {
  name: string;
  calories: number | null;
  veggies: boolean;
}

export interface DayLog {
  steps: number;
  /** A sprite was sent on a walk (trip) today: a daily quest. */
  tripStarted?: boolean;
  /** You picked up or petted a sprite in the garden today: a daily quest. */
  gardenPet?: boolean;
  sleepHours: number;
  water: number;
  /** Hidden for now (kept so goal-based nutrition and workouts can come back later). */
  workoutMinutes: number;
  meals: Meal[];
  /** A streak shield saved this day. */
  shielded?: boolean;
  /** Today's pet care. Each completed care task boosts today's XP. */
  care?: DayCare;
  /** Apple Watch / iPhone activity rings as a fraction of each goal (1 = closed). Only from Apple Health. */
  rings?: { move: number; exercise: number; stand: number };
  /** Apple Health's step count at the last sync today, so eggs warm from real walking even if steps were also typed in. */
  healthSteps?: number;
  /** Exercise minutes (any kind of workout counts). Only from Apple Health. */
  exerciseMin?: number;
  /** Mindful minutes (meditation, breathing). Only from Apple Health. */
  mindfulMin?: number;
  /** This day's step and water goals (water in 8 oz glasses), saved so past days keep the goal they had. */
  stepGoal?: number;
  waterGoal?: number;
  /** A Caves trip or longer came home this day (counts toward event acorns). */
  bigTrip?: boolean;
}

export interface DayCare {
  fed?: boolean;
  /** Play sessions today (3 completes the task). */
  played?: number;
  /** A trinket from your bag was given as a treat. */
  treat?: boolean;
  /** Food bar level (0–100) at the time of the last feeding; it drifts down from there. */
  food?: number;
  foodAt?: number;
  /** Fun bar level at the last play. */
  fun?: number;
  funAt?: number;
  /** Stat-boosting foods eaten today (Pellets don't count). */
  boosts?: number;
  /** Care needs filled today (each adds to the XP boost, up to three). */
  needs?: number;
}

export interface OwnedPet {
  id: string;
  /** Arrived in this trade (so the same trade applied on two devices can't make two copies). */
  fromTrade?: string;
  speciesId: string;
  nickname: string;
  xp: number;
  shiny: boolean;
  hatchedOn: string;
  /** Size rolled at hatch (just for looks). Sprites from before sizes have none and count as Medium. */
  size?: import('./size').SpriteSize;
  /** A rare color variant, if this pet has one. */
  skin?: Skin;
  /** Battle personality (older pets get one worked out from their id). */
  personality?: import('./stats').Personality;
  /** Stat points spent through training. */
  train?: import('./stats').Training;
  /** Percent added to each battle stat by food (capped at +10% per stat). */
  foodBoost?: import('./stats').Training;
  /** Foods this pet has tried, so its favorite and least favorite show once found. */
  tasted?: string[];
  /** Hidden quality values (0–15 each) that make up the pet's grade. */
  ivs?: import('./stats').Ivs;
  /** The moves this pet brings to battle (up to 4). */
  moves?: string[];
  /** Moves taught with Move Charms (kept forever, and they go with the pet in a trade). */
  learned?: string[];
  /** Game time (ms) until this pet can breed again. */
  restUntil?: number;
  /** Friendship hearts earned with you (see friendship.ts): levels 1 to 8. */
  friendship?: number;
  /** The highest friendship level whose reward was given. */
  friendRewarded?: number;
  /** A skinned or shiny pet is protected from being merged away until this is set on purpose. */
  mergeOk?: boolean;
  /** What this pet is wearing (cosmetic ids). */
  look?: { hat?: string; aura?: string };
  /** HP left after trips and wild fights, in percent (missing = full). Only potions bring it back. */
  hpPct?: number;
  /** Game time (ms) HP last changed; pets below half heal 10% an hour from then. */
  hpAt?: number;
}

export interface Egg {
  id: string;
  rarity: Rarity;
  /** A one-off step count to hatch (the first-taste egg in the intro needs only 500). */
  need?: number;
  /** Steps walked while this egg sat in an incubator. */
  stepsWalked: number;
  incubating: boolean;
  foundOn: string;
  /** Eggs from the Pet Nursery: who the parents were and which pet will hatch. */
  bred?: { speciesId: string; parents: [string, string]; parentSkins: (Skin | null)[]; parentIvs?: [import('./stats').Ivs, import('./stats').Ivs]; lucky?: number };
  /** Event eggs (e.g. Harvest Eggs) always hatch with this skin. */
  skin?: Skin;
  /** This egg hatches this exact species (e.g. a Baby Titan). */
  species?: string;
  /** A Titan Egg from the Frozen Titan raid, and its tier. */
  titan?: 'bronze' | 'silver' | 'gold';
  /** Came in while the basket was full: waits until the player picks an egg to leave behind. */
  overflow?: boolean;
  /** Bred eggs nest in the nursery until this time (game clock, ms). Steps bring it closer. */
  nestUntil?: number;
}

/** Rare color variants of a pet. */
/** Hatch-only skins (mono = Ink, silver, gold, rainbow) plus the dye skins, which also hatch by luck. Harvest only comes from its event. */
export type Skin = 'mono' | 'silver' | 'gold' | 'rainbow' | 'pastel' | 'retro' | 'sakura' | 'ocean' | 'ember' | 'moonlit' | 'crystal' | 'shadow' | 'galaxy' | 'ancient' | 'slime' | 'harvest' | 'glacier';

export type ChestKind = 'bronze' | 'silver' | 'gold' | 'rainbow';

export interface Chest {
  id: string;
  kind: ChestKind;
  earnedOn: string;
  reason: string;
}

export interface GameState {
  /** The day (YYYY-MM-DD) the Morning Garden recap was last shown. */
  morningShown?: string;
  /** The Partner level last celebrated (so each level-up pops once). */
  partnerLevelSeen?: { id: string; level: number };
  /** Power hour: shows the garden pill until this time (ms). Rewards are paid after the hour by the server. */
  powerUntil?: number;
  /** Power hour tier reached this hour (1: 2X XP, 2: + coins, 3: + chest). */
  powerTier?: number;
  /** Event eggs already claimed, by event id (one per player per event). */
  eventEggs?: Record<string, string>;
  version: 1;
  coins: number;
  activePetId: string | null;
  pets: OwnedPet[];
  eggs: Egg[];
  chests: Chest[];
  incubatorSlots: number;
  items: Record<string, number>;
  /** Care needs: bubbles over the sprite, naps, and today's count. */
  careNeeds?: import('./careNeeds').CareNeedState;
  /** Species ids the player has ever hatched. */
  dex: Record<string, true>;
  days: Record<string, DayLog>;
  /** Dates (YYYY-MM-DD) whose daily quest chest was already earned. */
  questChestDays: Record<string, true>;
  /** Demo-only: shift "today" forward to test multi-day play. */
  dayOffset: number;
  /** Daily login rewards: last day claimed and how many claimed in total. */
  login?: { last: string; count: number };
  /** Streak shields ready to protect a missed day (up to 2). */
  shields?: number;
  /** The last day a shield was earned (one per 7-day streak). */
  shieldEarnedOn?: string;
  /** Lifetime counters for achievements. */
  stats?: { hatched?: number; chests?: number; expeditions?: number; toys?: number; bred?: number; gifts?: number; reactions?: number; bosses?: number; shinies?: number; befriended?: number };
  /** Every pet-and-skin combination you've ever owned, keyed "p15:gold". */
  skinDex?: Record<string, true>;
  /** Today's pet wishes: where each one started counting, and which were granted. */
  wishes?: { day: string; base?: Record<number, number>; granted?: number[] };
  /** Watch-an-ad bonuses used today (up to 3). */
  adBonus?: { day: string; used: number };
  /** Lucky Wheel spins used today, and any extra spins earned (ads, later). */
  wheel?: { day: string; used: number; extra?: number };
  /** Day the shop's dye was bought (one per dye day). */
  boughtDye?: string;
  /** Achievements whose rewards you've claimed. */
  achievements?: Record<string, true>;
  /** Seasonal event rewards claimed, by event run (e.g. "winter-2026") → milestone indexes. */
  events?: Record<string, number[]>;
  /** A pet out exploring. */
  expedition?: { petId: string; placeId: string; startedAt: number; startSteps: number; fights?: import('./expedition').TripFight[]; koAt?: number; planned?: import('./expedition').PlannedLoot };
  /** Cosmetics you own. */
  wardrobe?: Record<string, true>;
  /** What stands on each of the yard's garden lots (decoration ids, null for empty). See game/yard.ts. */
  yardLots?: (string | null)[];
  /** Decorations on the square garden's tiles (see yard.ts). */
  yardItems?: import('./yard').YardItem[];
  /** Set once the save has moved to the litter box starter (older saves keep the bonsai they started with). */
  decorV2?: boolean;
  /** The scene behind your pet (cosmetic id); the home meadow when unset. */
  scene?: string;
  /** Completed trades already swapped into this save. */
  appliedTrades?: Record<string, true>;
  /** Walking finds today: how many 1,000-step marks were rolled and how many finds came up. */
  walkFinds?: { day: string; checked: number; found: number; foraged?: number; potions?: number; wild?: number; eggs?: number; coins?: number; snacks?: number; stops?: number; log?: import('./adventure').Moment[]; fightsDone?: string[]; forks?: import('./trailFights').Fork[]; guardian?: import('./trailFights').Guardian };
  /** Today's trail (see trails.ts) and every trail ever walked. */
  trail?: { day: string; id: import('./trails').TrailId };
  trailsSeen?: import('./trails').TrailId[];
  /** The sprite you walk with (defaults to your active sprite). */
  buddyId?: string;
  /** Your trading stand: sprites up for trade (up to 6) and what you're looking for. Friends see it on your profile. */
  stand?: { note?: string; listed: string[]; /** Move Charms up for trade (move ids). */ charms?: string[] };
  /** The garden setup guide was shown (or skipped). */
  gardenGuided?: boolean;
  /** Garden perks switched on (Legendary decorations; up to 3). Unset means the first 3 placed. */
  perksOn?: string[];
  /** Move Charms bought from the shop today. */
  charmShop?: { day: string; bought: string[] };
  /** Walks: use a potion from your bag automatically when HP drops under 25%. */
  autoPotion?: boolean;
  /** Your Partner: the main sprite that earns hearts from all your steps (shown with a heart in the garden). */
  partnerId?: string;
  /** Sprites you picked to live in the garden (your Partner is always there). */
  gardenPets?: string[];
  /** Lots you had before gardens grew with level (you never lose a lot). */
  lotFloor?: number;
  /** Garden size last shown, so a level-up can show the garden growing. */
  gardenSeen?: { lots: number; sprites: number };
  /** Set once care, food, wishes and toys were retired and old items traded in. */
  careV2?: boolean;
  /** The one-time "No more chores" note: what the trade-in gave (cleared once seen). */
  careNote?: import('./careRetire').TradeIn;
  /** Friendship from care, counted per day so it can't be farmed. */
  friendDay?: { day: string; pets: Record<string, { fed?: number; played?: number; treat?: number; petted?: number; garden?: number }> };
  /** How often each pair of sprites has played together in the garden (3+ makes them friends). See game/play.ts. */
  spriteFriends?: Record<string, number>;
  /** Friendship level-ups waiting to be celebrated. */
  friendUps?: { petId: string; level: number }[];
  /** One page per past walking day, newest first (see journal.ts). */
  journal?: import('./journal').JournalPage[];
  /** Wild pets met on walks, waiting for you to battle or let go. */
  wildPending?: import('./walkFinds').WildEncounter[];
  /** Types whose favorite treat you've found out (by giving it to one of them). */
  favFound?: Partial<Record<Element, true>>;
  /** What was bought at today's Food Market (stock is limited per day). */
  market?: { day: string; bought: Record<string, number> };
  /** Food in the pantry, by food id (see game/food.ts). */
  foods?: Record<string, number>;
  /** The day a Training Crystal was last bought in the shop (one a day). */
  crystalShopDay?: string;
  /** The first-time walkthrough has been seen. */
  tutorialDone?: boolean;
  /** Ids of duplicate pets cleaned up (kept so another device's copy can't bring them back). */
  dupesRemoved?: string[];
  /** Which reminders the player wants, and when the evening check-in comes (hour, 18 to 21). */
  reminderPrefs?: { hour?: number; evening?: boolean; trips?: boolean; eggs?: boolean; raid?: boolean };
  /** Battle record and today's rewarded battles. */
  battle?: { day: string; rewarded: number; wonToday: boolean; wins: number; losses: number };
  /** This week's Sky Tower climb. */
  tower?: import('./tower').TowerState;
  /** Live battles whose rewards were already collected (so a second phone can't collect them again). */
  liveDone?: string[];
  /** The new player intro and what has unlocked. */
  onboard?: {
    /** Picked an egg and hatched the first pet in the intro. */
    hatched?: boolean;
    /** Finished the intro questions (new players) or the quick setup (existing players). */
    done?: boolean;
    /** Saved before the unlock plan: everything stays open. */
    legacy?: boolean;
    /** A new player (Dec 21, 2026 on): features open one at a time with account level. */
    staged?: boolean;
    birthYear?: number;
    focus?: import('./intro').Focus[];
    activity?: import('./intro').Activity;
    health?: 'connected' | 'skipped';
    /** The "Connect Apple Health" card on Home: first shown (YYYY-MM-DD), hidden until (ms), times dismissed. */
    healthNudge?: { since?: string; until?: number; dismissed?: number };
    /** Features whose "now open" card was already shown or dismissed. */
    seen?: string[];
    /** Highest best-pet level whose level-up pop-up was shown. */
    levelShown?: number;
    /** Got the 500-step first-taste egg from the intro. */
    firstEgg?: boolean;
  };
  /** Daily goals. Water is in 8 oz glasses. */
  goals?: {
    steps: number;
    water: number;
    unit?: 'oz' | 'ml';
    /** Glass size in oz used by the + button. */
    glass?: number;
    /** The step goal moves with you each week (set up in the intro). */
    auto?: boolean;
    /** The week (its Monday) the goal was last checked. */
    week?: string;
    /** The last weekly change, shown once on the Today card. */
    changed?: 'up' | 'down';
  };
  /** The daily tip already read today. */
  tipSeen?: string;
  /** Account level: the starting floor (best pet's level when it arrived) and the highest level already rewarded. */
  account?: { floor: number; rewarded: number };
  /** Badges: highest tier earned per badge (1 Wooden … 5 Rainbow), and the 3 shown on your profile. */
  badgeTiers?: Record<string, number>;
  showcase?: string[];
}
