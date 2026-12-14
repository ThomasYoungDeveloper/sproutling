import type { Rarity, Species } from './types';

/**
 * Launch roster: 89 creatures from the Chibi Yokai & Kawaii Monster Pack (Neprosto Assets, Unity Asset Store).
 * Art lives in assets/pets/pNN.png; see src/components/petImages.ts.
 */
export const SPECIES: Species[] = [
  { id: 'p01', name: 'Prism', rarity: 'uncommon', element: 'frost', blurb: 'A shimmering water spirit who sparkles brighter with every glass you drink.' },
  { id: 'p02', name: 'Flushy', rarity: 'common', element: 'tide', blurb: 'Cries a lot, but always reminds you to hydrate.' },
  { id: 'p03', name: 'Maid Major', rarity: 'rare', element: 'ember', blurb: 'Keeps the house spotless and the workouts intense.' },
  { id: 'p04', name: 'Halo Hank', rarity: 'uncommon', element: 'frost', blurb: 'A laid-back angel who finally kicked his bad habits. Now he just needs help with the rest of them.' },
  { id: 'p05', name: 'Chompack', rarity: 'common', element: 'stone', blurb: 'A hungry backpack that loves long hikes.' },
  { id: 'p06', name: 'Yuki', rarity: 'rare', element: 'frost', blurb: 'Sweet, a little intense, and very protective of her trainer.' },
  { id: 'p07', name: 'Coinbot', rarity: 'common', element: 'spark', blurb: 'Saves coins and steps with equal joy.' },
  { id: 'p08', name: 'Kenji', rarity: 'common', element: 'ember', blurb: 'Never skips leg day.' },
  { id: 'p09', name: 'Ninja Frog', rarity: 'uncommon', element: 'wind', blurb: 'Silent, swift, and always stretching.' },
  { id: 'p10', name: 'Dr. Nyx', rarity: 'rare', element: 'moon', blurb: 'A night-owl nurse who insists on eight hours of sleep.' },
  { id: 'p11', name: 'Kitty Claw', rarity: 'uncommon', element: 'wind', blurb: 'Tough on the outside, purrs after a good run.' },
  { id: 'p12', name: 'Reaper Jr.', rarity: 'rare', element: 'toxic', blurb: 'Too small to be scary. Loves bedtime stories.' },
  { id: 'p13', name: 'Yurei', rarity: 'rare', element: 'frost', blurb: 'A ghostly swordswoman with perfect posture.' },
  { id: 'p14', name: 'Chef Boo', rarity: 'common', element: 'moon', blurb: 'A friendly ghost who only cooks veggie dishes.' },
  { id: 'p15', name: 'Kitsune', rarity: 'legendary', element: 'moon', blurb: 'The nine-tailed fox. Said to appear only to the truly dedicated.' },
  { id: 'p16', name: 'Sister Saw', rarity: 'epic', element: 'ember', blurb: 'Strict, scary and unstoppable at the gym.' },
  { id: 'p17', name: 'Vampira', rarity: 'rare', element: 'toxic', blurb: 'Sleeps all day, sprints all night.' },
  { id: 'p18', name: 'Sato', rarity: 'common', element: 'moon', blurb: 'An overworked salaryman. Get him outside for a walk!' },
  { id: 'p19', name: 'Bat Boss', rarity: 'uncommon', element: 'wind', blurb: 'The toughest kid on the block, with a soft spot for streaks.' },
  { id: 'p20', name: 'Pixel Pilot', rarity: 'uncommon', element: 'wind', blurb: 'A glitchy astronaut exploring the step galaxy.' },
  { id: 'p21', name: 'Crimson Shade', rarity: 'rare', element: 'ember', blurb: 'A mysterious hooded figure who moves without a sound.' },
  { id: 'p22', name: 'Princess Pop', rarity: 'uncommon', element: 'flower', blurb: 'A magical girl powered by fruit and veggies.' },
  { id: 'p23', name: 'Stone Neko', rarity: 'epic', element: 'stone', blurb: 'An ancient guardian cat carved from moonstone.' },
  { id: 'p24', name: 'Octo Queen', rarity: 'uncommon', element: 'tide', blurb: 'Rules the tide pools with eight loving arms.' },
  { id: 'p25', name: 'Glitch Queen', rarity: 'epic', element: 'spark', blurb: 'A digital ghost royal flickering between worlds.' },
  { id: 'p26', name: 'Cam-Eye', rarity: 'common', element: 'moon', blurb: 'Watches your progress very, very closely.' },
  { id: 'p27', name: 'Tama', rarity: 'common', element: 'tide', blurb: 'Gets teary when you skip water. Don\'t make her cry.' },
  { id: 'p28', name: 'Ema', rarity: 'common', element: 'flower', blurb: 'A wooden wish plaque. Write your goals on it.' },
  { id: 'p29', name: 'Komainu', rarity: 'legendary', element: 'ember', blurb: 'The shrine\'s guardian lion. Fierce, loyal and legendary.' },
  { id: 'p30', name: 'Shoji Skull', rarity: 'uncommon', element: 'toxic', blurb: 'Lives behind paper doors and loves quiet nights.' },
  { id: 'p31', name: 'Void Wraith', rarity: 'legendary', element: 'moon', blurb: 'A spirit of pure starlight energy. Rarely seen.' },
  { id: 'p32', name: 'Cyber Ronin', rarity: 'epic', element: 'tide', blurb: 'A wandering swordsman upgraded with neon tech.' },
  { id: 'p33', name: 'Twin Phantom', rarity: 'rare', element: 'frost', blurb: 'Two ghosts who always walk together.' },
  { id: 'p34', name: 'Grid Shark', rarity: 'epic', element: 'spark', blurb: 'A holographic shark that swims through data streams.' },
  { id: 'p35', name: 'Dash', rarity: 'common', element: 'wind', blurb: 'Can\'t sit still. Every step is a sprint.' },
  { id: 'p36', name: 'Angel.exe', rarity: 'rare', element: 'moon', blurb: 'A heavenly computer that backs up your progress.' },
  { id: 'p37', name: 'Servo', rarity: 'common', element: 'spark', blurb: 'A server stack that never sleeps (but wants you to).' },
  { id: 'p38', name: 'Thunder Oni', rarity: 'epic', element: 'spark', blurb: 'Crackles with storm energy after a hard workout.' },
  { id: 'p39', name: 'App Pal', rarity: 'common', element: 'spark', blurb: 'A cheerful tablet full of healthy reminders.' },
  { id: 'p40', name: 'Drone Eye', rarity: 'uncommon', element: 'spark', blurb: 'Hovers nearby to track every step.' },
  { id: 'p41', name: 'VR Shade', rarity: 'uncommon', element: 'moon', blurb: 'Prefers virtual worlds. Help it touch grass.' },
  { id: 'p42', name: 'Jackpot', rarity: 'uncommon', element: 'spark', blurb: 'A lucky slot machine that pays out in streaks.' },
  { id: 'p43', name: 'Riko', rarity: 'common', element: 'flower', blurb: 'A rice cooker who always has a warm meal ready.' },
  { id: 'p44', name: 'Salmon Sob', rarity: 'common', element: 'tide', blurb: 'A sad sushi who cheers up when you eat your veggies.' },
  { id: 'p45', name: 'Mic Drop', rarity: 'common', element: 'wind', blurb: 'Sings louder the more you move.' },
  { id: 'p46', name: 'Mail Wing', rarity: 'uncommon', element: 'wind', blurb: 'A flying mailbox that delivers encouraging notes.' },
  { id: 'p47', name: 'Fizzle Fish', rarity: 'uncommon', element: 'toxic', blurb: 'A spiky little fish with a big attitude.' },
  { id: 'p48', name: 'Calc Pal', rarity: 'common', element: 'spark', blurb: 'Loves counting steps, calories and glasses of water.' },
  { id: 'p49', name: 'Tako Taco', rarity: 'common', element: 'flower', blurb: 'A takoyaki octopus who loves a balanced plate.' },
  { id: 'p50', name: 'Stopper', rarity: 'common', element: 'stone', blurb: 'Reminds you to stop and stretch.' },
  { id: 'p51', name: 'Bullet Bo', rarity: 'uncommon', element: 'wind', blurb: 'A speedy bullet train that loves long-distance walks.' },
  { id: 'p52', name: 'Peekaboo Sign', rarity: 'common', element: 'ember', blurb: 'A shy sign that peeks out when you hit your goals.' },
  { id: 'p53', name: 'Bento Buddies', rarity: 'common', element: 'flower', blurb: 'A whole lunchbox of tiny friends.' },
  { id: 'p54', name: 'Printy', rarity: 'common', element: 'moon', blurb: 'Prints out your daily stats with a happy tongue.' },
  { id: 'p55', name: 'Desky', rarity: 'common', element: 'stone', blurb: 'A grumpy desk who wants you to stand up more.' },
  { id: 'p56', name: 'Kasa', rarity: 'uncommon', element: 'wind', blurb: 'An old umbrella spirit that loves rainy-day walks.' },
  { id: 'p57', name: 'Vee', rarity: 'common', element: 'flower', blurb: 'A cheerful vase who holds your flowers of progress.' },
  { id: 'p58', name: 'Snapjaw', rarity: 'uncommon', element: 'toxic', blurb: 'A stapler with an appetite for paperwork.' },
  { id: 'p59', name: 'Signal', rarity: 'common', element: 'spark', blurb: 'Green means go! Time for a walk.' },
  { id: 'p60', name: 'Musubi', rarity: 'common', element: 'tide', blurb: 'A salmon rice ball, ready for a picnic.' },
  { id: 'p61', name: 'Soda Pop', rarity: 'uncommon', element: 'frost', blurb: 'A fizzy girl who loves sparkling water.' },
  { id: 'p62', name: 'Torii Spirit', rarity: 'legendary', element: 'flower', blurb: 'A winged shrine gate. Pass through it and grow stronger.' },
  { id: 'p63', name: 'Geta Chomp', rarity: 'rare', element: 'stone', blurb: 'A wooden sandal that bites. Walk carefully!' },
  { id: 'p64', name: 'Kitty Pile', rarity: 'rare', element: 'flower', blurb: 'Four golden cats in one. Four times the cuddles.' },
  { id: 'p65', name: 'Daruma', rarity: 'uncommon', element: 'stone', blurb: 'Knock it down and it pops right back up, just like your streak.' },
  { id: 'p66', name: 'Flame Daruma', rarity: 'epic', element: 'ember', blurb: 'A blazing daruma that burns brightest on long streaks.' },
  { id: 'p67', name: 'Tanuki', rarity: 'rare', element: 'stone', blurb: 'A leaf-wearing trickster who loves forest walks.' },
  { id: 'p68', name: 'Namahage', rarity: 'epic', element: 'ember', blurb: 'A wild mountain spirit that scares away laziness.' },
  { id: 'p69', name: 'Hannya', rarity: 'epic', element: 'moon', blurb: 'A tragic spirit mask with surprising strength.' },
  { id: 'p70', name: 'Aka Oni', rarity: 'rare', element: 'ember', blurb: 'A red demon mask with a fiery temper and a warm heart.' },
  { id: 'p71', name: 'Jizo', rarity: 'rare', element: 'stone', blurb: 'A peaceful stone guardian who protects travelers.' },
  { id: 'p72', name: 'Gashadokuro', rarity: 'epic', element: 'toxic', blurb: 'A skeleton spirit wreathed in violet flame.' },
  { id: 'p73', name: 'Chochin', rarity: 'rare', element: 'ember', blurb: 'A paper lantern ghost that lights your evening walks.' },
  { id: 'p74', name: 'Inky', rarity: 'uncommon', element: 'toxic', blurb: 'An octopus kid with too many arms to count.' },
  { id: 'p75', name: 'Miso Grump', rarity: 'common', element: 'tide', blurb: 'A soup bowl with a grumpy face but a warm heart.' },
  { id: 'p76', name: 'Kuro', rarity: 'rare', element: 'frost', blurb: 'A gothic doll who carries her own little umbrella.' },
  { id: 'p77', name: 'Vendy', rarity: 'uncommon', element: 'tide', blurb: 'A vending machine that only dispenses water.' },
  { id: 'p78', name: 'Tako Star', rarity: 'common', element: 'tide', blurb: 'A takoyaki pop star with a microphone.' },
  { id: 'p79', name: 'Ramen Rex', rarity: 'common', element: 'ember', blurb: 'A spicy noodle bowl that loves to stretch.' },
  { id: 'p80', name: 'Grumpy Onigiri', rarity: 'common', element: 'stone', blurb: 'Always frowning, always nutritious.' },
  { id: 'p81', name: 'Squid Fairy', rarity: 'uncommon', element: 'tide', blurb: 'A magical squid who grants hydration wishes.' },
  { id: 'p82', name: 'Omu', rarity: 'common', element: 'flower', blurb: 'A happy rice ball and the most loyal friend you\'ll ever have.' },
  { id: 'p83', name: 'Bag-chan', rarity: 'common', element: 'flower', blurb: 'A polite shopping bag that always says thank you.' },
  { id: 'p84', name: 'Melon Turtle', rarity: 'uncommon', element: 'flower', blurb: 'A melon-bread turtle. Slow and steady wins the streak.' },
  { id: 'p85', name: 'Taiyaki', rarity: 'common', element: 'wind', blurb: 'A fish-shaped cake that swims through the air.' },
  { id: 'p86', name: 'Angry Tako', rarity: 'uncommon', element: 'toxic', blurb: 'A takoyaki with a short fuse and a big heart.' },
  { id: 'p87', name: 'Ramen Pal', rarity: 'common', element: 'ember', blurb: 'A happy noodle bowl, always ready to slurp.' },
  { id: 'p88', name: 'Pocky Spider', rarity: 'common', element: 'toxic', blurb: 'A snack-stick spider that\'s more sweet than scary.' },
  { id: 'p89', name: 'Melon Soda', rarity: 'common', element: 'frost', blurb: 'A fizzy green friend who reminds you to drink up.' },
];

/**
 * Event-only sprites (the Baby Titans from The Big Freeze, Dec 2026). They never come from normal eggs,
 * wild finds, trails or breeding, and don't count toward the Sprite-dex total.
 */
export const EVENT_SPECIES: Species[] = [
  { id: 'p90', name: 'Snow Angel', rarity: 'legendary', element: 'moon', blurb: 'A tiny ice angel who watches over the garden through the longest winter nights.' },
  { id: 'p91', name: 'Cloud Wisp', rarity: 'legendary', element: 'wind', blurb: 'A sleepy spirit that drifts along inside its own little snow cloud.' },
  { id: 'p92', name: 'Ice Cube', rarity: 'legendary', element: 'frost', blurb: 'A chunky ice-block buddy. Keeps its cool no matter what.' },
  { id: 'p93', name: 'Snow Pup', rarity: 'legendary', element: 'frost', blurb: 'A fluffy wolf pup that followed the blizzard home.' },
  { id: 'p94', name: 'Ice Sprite', rarity: 'legendary', element: 'tide', blurb: 'A frost fairy with swirling ice hair and a cold little smile.' },
];

export const SPECIES_BY_ID: Record<string, Species> = Object.fromEntries([...SPECIES, ...EVENT_SPECIES].map((s) => [s.id, s]));
const REGULAR = new Set(SPECIES.map((s) => s.id));
/** Sprite-dex entries that count toward the total (event-only sprites are a bonus). */
export const dexFound = (dex: Record<string, unknown>) => Object.keys(dex).filter((id) => REGULAR.has(id)).length;

export function speciesOfRarity(r: Rarity): Species[] {
  return SPECIES.filter((s) => s.rarity === r);
}
