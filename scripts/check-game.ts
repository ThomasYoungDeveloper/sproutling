import * as RAID from '../src/game/raid';
import { xpMult } from '../src/game/raidDates';
import { newGame } from '../src/game/seed';
import * as YARD from '../src/game/yard';
import * as SZ from '../src/game/size';
import * as KOS from '../src/game/cosmetics';
import * as WATCH from '../src/game/watch';
import * as A from '../src/game/actions';
import { CHESTS, oddsFor } from '../src/game/loot';
import { SPECIES, speciesOfRarity } from '../src/game/species';
import { RARITIES, stepsToHatch, eggSteps } from '../src/game/rarity';
import { planReminders as planRemindersFn } from '../src/game/reminders';
import { buildCard, readCard } from '../src/game/card';
import * as C from '../src/game/care';
import * as T from '../src/game/trade';
import * as B from '../src/game/battle';
import * as Cos from '../src/game/cosmetics';
import * as Team from '../src/game/team';
import * as Ex from '../src/game/expedition';
import * as Ach from '../src/game/achievements';
import * as Sk from '../src/game/skins';
import * as CN from '../src/game/careNeeds';
import * as Br from '../src/game/breeding';
import * as St from '../src/game/stats';
import { levelFor, levelProgress, stageFor, scoreDay, STAGE_XP, STAGE_LEVEL } from '../src/game/scoring';
import * as AC from '../src/game/account';
import * as BadgeMod from '../src/game/badges';
import type { ChestKind, Egg, GameState } from '../src/game/types';
import { mergeSaves } from '../src/game/merge';
import * as Pw from '../src/game/powerups';
import * as Hp from '../src/game/hp';
import * as Wd from '../src/game/wild';
import * as Tw from '../src/game/tower';
import * as In from '../src/game/intro';
import * as Un from '../src/game/unlocks';
import { dailyQuests } from '../src/game/scoring';
import { HIDDEN } from '../src/game/features';
// Most checks below were written for the full habit set; steps-only mode is checked at the end.
HIDDEN.healthHabits = false;
HIDDEN.catching = false; // legacy catching checks still run; the game ships with catching hidden
const F_count = (s: any, id: string) => s.foods?.[id] ?? 0;

let fails = 0;
const ok = (c: boolean, m: string) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

(Object.keys(CHESTS) as ChestKind[]).forEach((k) => {
  const sum = Object.values(CHESTS[k].eggRarity).reduce((a, b) => a + b, 0);
  ok(sum === 100, `${k} rarity weights sum to 100 (${sum})`);
  const o = oddsFor(k); ok(Math.abs(Object.values(o).reduce((a, b) => a + b, 0) - CHESTS[k].eggChance) < 0.5, `${k} odds add up to egg chance`);
});
RARITIES.forEach((r) => ok(speciesOfRarity(r).length > 0, `${r} has species (${speciesOfRarity(r).length})`));
ok(new Set(SPECIES.map((s) => s.id)).size === SPECIES.length, 'species ids unique');

let s0 = newGame();
ok(A.needsStarter(s0), 'new players must pick a starter egg');
const st = A.chooseStarter(s0, () => 0.3);
ok(st.state.pets.length === 1 && SPECIES.find((x) => x.id === st.pet.speciesId)!.rarity === 'common', 'starter is a Common');
const starterEls = new Set(Array.from({ length: 800 }, () => A.chooseStarter(s0).pet.speciesId).map((id) => SPECIES.find((x) => x.id === id)!.element));
ok(starterEls.size === 9, 'the one starter egg can hatch every type');
ok(st.state.chests.length === 1, 'starter comes with a welcome chest');
let s = st.state; s = { ...s, eggs: [{ id: 'egg1', rarity: 'common', stepsWalked: 2100, incubating: true, foundOn: '' }, { id: 'egg2', rarity: 'rare', stepsWalked: 0, incubating: false, foundOn: '' }], days: { [A.todayKey(s)]: { steps: 4200, sleepHours: 7.5, water: 3, workoutMinutes: 0, meals: [{ name: 'Oats', calories: 320, veggies: true }] } } };
const xp0 = A.activePet(s)!.xp, coins0 = s.coins;
s = A.addSteps(s, 1000);
ok(A.activePet(s)!.xp === xp0 + 13, 'steps give XP to active pet (with the 1.3x everyone gets now)');
ok(s.coins > coins0 - 1, 'coins never drop when earning');
const egg = s.eggs.find((e) => e.incubating)!;
ok(egg.stepsWalked === 2100 + 1000, 'steps warm incubating egg');
ok(s.eggs.find((e) => !e.incubating)!.stepsWalked === 0, 'idle egg not warmed');
s = A.addSteps(s, stepsToHatch('common'));
ok(A.isReady(s.eggs.find((e) => e.id === egg.id)!), 'egg ready after enough steps');
const h = A.hatch(s, egg.id, () => 0.5)!;
ok(!!h && h.state.pets.length === 2 && h.state.eggs.length === 1, 'hatch adds pet and removes egg');
ok(speciesOfRarity('common').some((x) => x.id === h.pet.speciesId), 'hatched species matches egg rarity');
s = h.state;
const chestsBefore = s.chests.length;
s = A.addSteps(s, 8000 - A.today(s).steps); s = A.setWater(s, 8); s = A.addMeal(s, { name: 'a', calories: null, veggies: false }); s = A.addMeal(s, { name: 'b', calories: null, veggies: true });
ok(s.chests.length === chestsBefore + 1, 'bronze chest granted when all quests done');
s = A.addSteps(s, 500);
ok(s.chests.length === chestsBefore + 1, 'bronze chest only once per day');
const c = s.chests[0]; const r = A.openChestById(s, c.id, () => 0.01)!;
ok(r.state.chests.length === s.chests.length - 1 && r.result.coins >= CHESTS[c.kind].coins[0], 'opening chest pays coins and removes it');
const before = A.activePet(s)!.xp; s = A.setWater(s, 7);
ok(A.activePet(s)!.xp < before, 'undoing a habit removes its XP (and the quest bonus)');
s = A.incubate(A.incubate(s, s.eggs[0].id), 'nope');
ok(A.incubatingCount(s) <= s.incubatorSlots, 'incubator slots respected');
let t = A.setWater(s, 3); const c0 = t.coins; for (let i = 0; i < 20; i++) { t = A.setWater(t, 4); t = A.setWater(t, 3); }
ok(t.coins === c0, 'toggling a habit up and down cannot farm coins');
// Friends
const card = buildCard(t);
ok(card.v === 1 && card.team.length === Math.min(t.pets.length, 6) && card.team[0].speciesId === A.activePet(t)!.speciesId, 'trainer card leads with the active pet');
ok(!('meals' in card) && !JSON.stringify(card).includes('sleep'), 'trainer card shares no health details');
ok(JSON.stringify(card).length < 8000, 'trainer card fits the database size limit');
ok(readCard({}) === null && readCard(card) !== null, 'old or empty cards are ignored safely');
const g0 = A.openGifts(t, 3, () => 0.5);
ok(g0.coins === 30 && g0.chests === 0 && g0.state.coins === t.coins + 30, 'each gift pays 10 coins');
const g1 = A.openGifts(t, 2, () => 0.05);
ok(g1.chests === 2 && g1.state.chests.length === t.chests.length + 2, 'gifts can hide a surprise Bronze chest');
ok(A.openGifts(t, 0).state.coins === t.coins, 'no gifts, no coins');
// Daily login
let L: GameState = { ...t, login: undefined };
ok(A.loginStatus(L).canClaim && A.loginStatus(L).index === 0, 'new players can claim day 1');
const l1 = A.claimLogin(L)!; ok(l1.day === 1 && l1.state.coins === L.coins + 25, 'day 1 pays 25 coins');
ok(A.claimLogin(l1.state) === null, 'only one login reward per day');
L = l1.state; for (let i = 0; i < 5; i++) L = A.claimLogin(A.nextDay(L))!.state;
const l7 = A.claimLogin(A.nextDay(L))!; ok(l7.day === 7 && l7.state.chests.some((c) => c.kind === 'silver'), 'day 7 gives a Silver chest');
const l8 = A.claimLogin(A.nextDay(A.nextDay(l7.state)))!; ok(l8.day === 1, 'calendar loops, and a missed day doesn’t punish you');
// Levels
ok(levelFor(0) === 1 && levelFor(49) === 1 && levelFor(50) === 2 && levelFor(300) === 4 && levelFor(1050) === 7, 'level thresholds');
ok(stageFor(STAGE_XP.teen - 1) === 'baby' && stageFor(STAGE_XP.teen) === 'teen' && stageFor(STAGE_XP.adult) === 'adult' && STAGE_LEVEL.teen === 3 && STAGE_LEVEL.adult === 6, 'teen at Lv3, adult at Lv6');
const lp = levelProgress(200); ok(lp.level === 3 && lp.into === 50 && lp.need === 150, 'level progress bar math');
// Care was retired: no hunger, everyone gets the full bonus, no care reminders
let K = { ...t, days: {}, items: {} } as GameState;
K = A.addSteps(K, 5000);
ok(C.moodFor(A.today(K), new Date(2027, 1, 1, 12).getTime()) !== ('hungry' as any), 'sprites never get hungry now');
ok(Math.abs(C.careMultiplier(A.today(K)) - 1.3) < 1e-9, 'everyone gets the full 1.3x XP bonus without chores');
ok(!C.reminders(K).some((r) => r.id === 'feed' || r.id === 'play' || r.id === 'treat'), 'no care reminders');
// Trading
let TR = { ...t, pets: [...t.pets.map((p) => ({ ...p, hatchedOn: '2020-01-01' })), { id: 'extra1', speciesId: 'p02', nickname: 'Extra', xp: 60, shiny: false, hatchedOn: '' }] } as GameState;
const notActive = TR.pets.find((p) => p.id !== TR.activePetId)!;
ok(!T.canOffer(TR, TR.activePetId!, new Set()).ok, 'active pet cannot be traded');
ok(T.canOffer(TR, notActive.id, new Set()).ok && !T.canOffer(TR, notActive.id, new Set([notActive.id])).ok, 'pet in another trade cannot be offered');
ok(!T.canOffer({ ...TR, pets: [TR.pets[0]] }, TR.pets[0].id, new Set()).ok, 'cannot trade your only pet');
const incoming: T.TradePet = { id: 'theirs', speciesId: 'p15', nickname: 'Foxy', xp: 1200, shiny: true };
const ap = T.applyTrade(TR, 'trade1', notActive.id, incoming)!;
ok(ap.state.pets.length === TR.pets.length && !ap.state.pets.some((p) => p.id === notActive.id) && ap.state.pets.some((p) => p.speciesId === 'p15' && p.xp === 1200 && p.shiny), 'trade swaps the pets, keeping level and shine');
ok(ap.received.id !== 'theirs' && ap.state.dex['p15'] === true, 'received pet gets a fresh id and joins the Pet-dex');
ok(T.applyTrade(ap.state, 'trade1', notActive.id, incoming) === null, 'a trade is applied only once');
const ap2 = T.applyTrade(TR, 'trade2', TR.activePetId!, incoming)!; ok(ap2.state.activePetId === ap2.received.id, 'if your active pet left, the new pet becomes active');
// Battles
ok(B.effectiveness('flower', 'tide') === 2 && B.effectiveness('tide', 'flower') === 0.5 && B.effectiveness('flower', 'ember') === 1, 'type strengths are 2× and ½');
{
  const els = Object.keys(B.BEATS) as (keyof typeof B.BEATS)[];
  ok(els.length === 9 && els.every((e) => B.BEATS[e].length === 2 && B.weakTo(e).length === 2 && !B.BEATS[e].includes(e)), 'each of the 9 types beats two and loses to two');
  ok(els.every((e) => B.BEATS[e].every((x) => !B.BEATS[x].includes(e))), 'no two types beat each other');
  const counts = els.map((e) => SPECIES.filter((x) => x.element === e).length);
  ok(counts.every((n) => n >= 8 && n <= 12), `every type has 8 to 12 pets (${counts.join(', ')})`);
}
let seed = 7; const rr = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const mk = (id: string, lv: number, extra: Partial<B.PetLike> = {}): B.PetLike => ({ id: id + lv + rr(), speciesId: id, nickname: id, xp: 25 * lv * (lv - 1), shiny: false, ...extra });
const sim = (a: B.PetLike[], b: B.PetLike[], buffs: B.HabitBuff[] = [], opts = {}) => { const r = B.simulate(B.startBattle(a, b, buffs, opts), rr); return { over: r.battle.over, n: r.turns }; };
const commons = SPECIES.filter((x) => x.rarity === 'common').map((x) => x.id);
const spread = (lv: number) => { const t: Record<string, number> = {}; for (let k = 1; k < lv; k++) { const st = ['hp', 'atk', 'def', 'spd'][Math.floor(rr() * 4)]; t[st] = (t[st] ?? 0) + 1; } return t; };
let even = 0, strong = 0, maxTurns = 0, totalTurns = 0, powered = 0, trained = 0;
const allBuffs: B.HabitBuff[] = [{ id: 'rested', label: '', emoji: '', text: '' }, { id: 'hydrated', label: '', emoji: '', text: '' }, { id: 'energized', label: '', emoji: '', text: '' }, { id: 'cared', label: '', emoji: '', text: '' }];
for (let i = 0; i < 300; i++) {
  const team = (lv = 6) => [0, 1, 2].map(() => mk(commons[Math.floor(rr() * commons.length)], lv, { train: spread(lv) }));
  const r1 = sim(team(), team()); if (r1.over === 'win') even++; maxTurns = Math.max(maxTurns, r1.n); totalTurns += r1.n;
  const r2 = sim(team(10), team(6)); if (r2.over === 'win') strong++;
  const r3 = sim(team(), team(), allBuffs, { care: 1.3, streak: 7 }); if (r3.over === 'win') powered++;
  const untrained = [0, 1, 2].map(() => mk(commons[Math.floor(rr() * commons.length)], 6));
  const r4 = sim(team(), untrained); if (r4.over === 'win') trained++;
}
ok(even > 110 && even < 190, `even teams are balanced (${Math.round(even / 3)}% wins)`);
ok(strong > 255, `higher-level team usually wins (${Math.round(strong / 3)}%)`);
ok(powered > even + 20 && powered < 270, `healthy-habit buffs help (${Math.round(powered / 3)}% vs ${Math.round(even / 3)}%)`);
ok(trained > 160, `spending stat points makes pets stronger (${Math.round(trained / 3)}% vs untrained)`);
ok(maxTurns < 45 && totalTurns / 300 > 5, `battles last a good while but end (avg ${Math.round(totalTurns / 300)} turns, longest ${maxTurns})`);
// Moves, energy, statuses
const g = B.startBattle([mk('p02', 15)], [mk('p03', 15)]);
const tide = SPECIES.find((x) => x.id === 'p02')!.element;
ok(g.mine[0].moves.length === 4 && g.mine[0].energy === 1, 'pets bring 4 moves and start with 1 energy');
const big = g.mine[0].moves.find((m) => m.cost === 3)!;
const f0 = B.playTurn(g, { type: 'move', moveId: big.id }, { type: 'move', moveId: 'tackle' }, () => 0.5);
ok(f0.some((f) => f.event.side === 'me' && f.event.move?.id === 'tackle'), 'not enough energy falls back to Tackle');
ok(f0[f0.length - 1].battle.mine[0].energy === 2, 'energy builds up every turn');
const swapB = B.startBattle([mk('p02', 5), mk('p03', 5)], [mk('p04', 5)]);
const sw = B.playTurn(swapB, { type: 'switch', index: 1 }, { type: 'move', moveId: 'tackle' }, () => 0.5);
ok(sw[0].event.kind === 'switch' && sw[sw.length - 1].battle.mi === 1, 'you can switch pets');
const quickB = B.startBattle([mk('p02', 6, { train: { spd: 0 } })], [mk('p03', 6, { train: { spd: 5 } })]);
const qf = B.playTurn(quickB, { type: 'move', moveId: 'quick' }, { type: 'move', moveId: 'tackle' }, () => 0.5);
ok(qf.find((f) => f.event.kind === 'move' || f.event.kind === 'miss')!.event.side === 'me', 'Quick Jab goes first even against a faster pet');
const burnTest = B.startBattle([mk('p02', 5)], [mk('p03', 5)]); burnTest.theirs[0].status = { type: 'burn', turns: 3 };
const bf = B.playTurn(burnTest, { type: 'move', moveId: 'tackle' }, { type: 'move', moveId: 'tackle' }, () => 0.5);
ok(bf.some((f) => f.event.kind === 'burn'), 'burns hurt at the end of the turn');
// Gestures: how well you play the move sets the hit
const gb = B.startBattle([mk('p02', 8)], [mk('p03', 8)]);
const dmgFor = (grade?: B.Grade) => B.playTurn(gb, { type: 'move', moveId: 'tackle', grade }, { type: 'move', moveId: 'tackle' }, () => 0.5).find((f) => f.event.side === 'me' && f.event.kind === 'move')!.event.damage!;
const dMiss = dmgFor('miss'), dNone = dmgFor(), dPerfect = dmgFor('perfect');
ok(dMiss < dNone && dNone < dPerfect, `gesture grade scales damage (miss ${dMiss}, none ${dNone}, perfect ${dPerfect})`);
ok(Math.abs(dPerfect / dMiss - 1.15 / 0.8) < 0.15, 'perfect hits about 1.44x a miss');
ok(Object.values(St.MOVES).every((m) => St.gestureFor(m) !== undefined) && St.gestureFor(St.MOVES.wall) === 'instant' && St.gestureFor(St.MOVES.inferno) === 'hold', 'every move has a gesture; guards are instant');
// Stats and training
const pet0 = { id: 'tr1', speciesId: 'p02', nickname: 'T', xp: 25 * 6 * 5, shiny: false, hatchedOn: '' } as any;
ok(St.pointsLeft(pet0) === 5, 'one stat point per level');
const pet1 = St.train(pet0, 'atk'); ok(St.statsFor(pet1).atk > St.statsFor(pet0).atk && St.pointsLeft(pet1) === 4, 'training raises a stat');
let pet2 = pet1; for (let i = 0; i < 10; i++) pet2 = St.train(pet2, 'hp'); ok(St.pointsLeft(pet2) === 0 && pet2.train?.hp === 4, 'cannot spend more points than earned');
ok(St.personalityOf(pet0) === St.personalityOf({ ...pet0 }), 'older pets get a stable personality');
ok(St.equippedMoves({ speciesId: 'p02', xp: 0 }).length === 2 && St.equippedMoves({ speciesId: 'p02', xp: 25 * 15 * 14 }).length === 4, 'pets learn more moves as they level');
const tog = St.toggleMove({ ...pet0, xp: 25 * 15 * 14 }, 'tackle'); ok(St.equippedMoves(tog).length >= 1, 'moves can be swapped');
let R = { ...t, battle: undefined } as GameState; const coins0b = R.coins;
const f1 = B.finishBattle(R, true, true); ok(f1.reward.coins === 20 && f1.reward.chest && f1.state.chests.length === R.chests.length + 1, 'first win: 20 coins and a Bronze chest');
R = f1.state; const f2 = B.finishBattle(R, true, false); ok(f2.reward.coins === 15 && !f2.reward.chest, 'later wins: coins only');
R = f2.state; for (let i = 0; i < 3; i++) R = B.finishBattle(R, false, true).state;
const f6 = B.finishBattle(R, true, true); ok(f6.reward.coins === 0 && !f6.reward.rewarded && B.battlesLeftToday(R) === 0, 'only 5 rewarded battles a day');
ok(B.finishBattle(A.nextDay(R), true, true).reward.chest, 'rewards reset the next day');
ok(f6.state.battle!.wins === 3 && f6.state.battle!.losses === 3, 'battle record is kept');
// Cosmetics, toys and the daily shop
let W = { ...t, coins: 1000, wardrobe: {} } as GameState;
const shop1 = Cos.shopToday(W), shop1b = Cos.shopToday(W), shop2 = Cos.shopToday(A.nextDay(W));
ok(shop1.length === Cos.SHOP_SIZE && shop1.map((c) => c.id).join() === shop1b.map((c) => c.id).join(), 'shop is the same all day');
ok(shop1.map((c) => c.id).join() !== shop2.map((c) => c.id).join(), 'shop changes the next day');
ok(['hat', 'aura', 'scene'].every((sl) => shop1.some((c) => c.slot === sl)) && !shop1.some((c) => c.slot === 'toy'), 'shop has hats, an aura and a scene, and no toys');
ok(!shop1.some((c) => c.premium || c.special || c.price <= 0), 'shop never sells premium or special items');
ok(Cos.owns(W, 'ball') && Cos.owns(W, 'meadow') && Cos.ownedToys(W).length === 1, 'everyone starts with a ball and the meadow');
const item = shop1.find((c) => c.slot === 'hat')!;
const bought = Cos.buy(W, item.id); ok(bought.ok && bought.state.coins === 1000 - item.price && Cos.owns(bought.state, item.id), 'buying takes coins and adds to wardrobe');
ok(!Cos.buy((bought as any).state, item.id).ok, 'cannot buy twice');
ok(!Cos.buy({ ...W, coins: 5 }, item.id).ok, 'cannot buy without enough coins');
const notInShop = Cos.COSMETICS.find((c) => c.price > 0 && !c.premium && !c.special && !shop1.includes(c))!; ok(!Cos.buy(W, notInShop.id).ok, 'only today’s items can be bought');
W = (bought as any).state; W = Cos.equip(W, 'hat', item.id); ok(A.activePet(W)!.look?.hat === item.id, 'hat goes on the active pet');
ok(Cos.equip(W, 'hat', 'crown') === W || A.activePet(Cos.equip(W, 'hat', 'crown'))!.look?.hat === item.id, 'cannot wear an item you don’t own');
W = Cos.equip(W, 'hat', null); ok(!A.activePet(W)!.look?.hat, 'hats come off');
const sc = shop1.find((c) => c.slot === 'scene')!; const W2 = Cos.buy({ ...W, coins: 5000 }, sc.id); // enough for any day's scene ok(W2.ok && Cos.equip((W2 as any).state, 'scene', sc.id).scene === sc.id, 'scenes can be bought and set');
let gotCos = 0; for (let i = 0; i < 200; i++) if (Cos.rollChestCosmetic(W, 'gold')) gotCos++;
ok(gotCos > 90 && gotCos < 150, `gold chests often hold a cosmetic (${gotCos}/200)`);
const withChest = A.grantChest(W, 'gold', 'test', () => 0.5); const op = A.openChestById(withChest, withChest.chests.slice(-1)[0].id, () => 0.01)!;
ok(!!op.result.cosmetic && Cos.owns(op.state, op.result.cosmetic!), 'chest cosmetics land in your wardrobe');
const tp = T.toTradePet({ ...A.activePet(W)!, look: { hat: 'party' } }); ok(!('look' in tp), 'outfits stay with you when trading a pet');
// Teams
ok(Team.weekStart('2026-11-16') === '2026-11-16' && Team.weekStart('2026-11-22') === '2026-11-16' && Team.weekStart('2026-11-23') === '2026-11-23', 'weeks start on Monday');
ok(Team.teamGoal(4) === 100000 && Team.teamGoal(0) === 25000, 'team goal scales with members');
let WS = { ...newGame(), dayOffset: 0, days: {} } as GameState;
const todayK = A.todayKey(WS); const mon = Team.weekStart(todayK);
WS = { ...WS, days: { [todayK]: { ...A.today(WS), steps: 4000 }, ...(mon < todayK ? { [mon]: { ...A.today(WS), steps: 3000 } } : {}), '2000-01-03': { ...A.today(WS), steps: 99999 } } };
ok(Team.weekSteps(WS) === (mon < todayK ? 7000 : 4000), 'week steps only count this week');
// Expeditions
let E = { ...t, expedition: undefined, pets: [...t.pets.map((p) => ({ ...p, xp: 50 }))] } as GameState;
const epet = E.pets[0];
ok(!Ex.canStart(E, epet.id, 'caves').ok, 'locked places need a higher level');
const T0 = 1_000_000_000_000;
E = Ex.start(E, epet.id, 'meadow', T0);
ok(Array.isArray(E.expedition?.fights), 'a trip plans its wild fights when the pet leaves');
{
  const counts = new Set<number>();
  let inRange = true, ordered = true;
  const strong = { ...E, pets: E.pets.map((p) => ({ ...p, xp: 90000 })) } as GameState;
  for (let i = 0; i < 60; i++) {
    const f = Ex.planFights(strong, epet.id, Ex.PLACE_BY_ID.mountain, 'm' + i);
    counts.add(f.length);
    if (f.length > 6) inRange = false;
    if (f.some((x, j) => j > 0 && (x.at ?? 0) < (f[j - 1].at ?? 0))) ordered = false;
  }
  ok(inRange && counts.size >= 2, `trips have a random number of fights in range (${[...counts].join(',')})`);
  ok(ordered, 'fights happen at random spots, in order along the way');
}
E = { ...E, expedition: { ...E.expedition!, fights: [{ speciesId: 'p01', name: 'Wild', won: true, hpAfter: 70 }], koAt: undefined, planned: { foods: ['carrot'], chest: null, egg: null, item: null } } };
ok(!!E.expedition && !Ex.canStart(E, epet.id, 'meadow').ok, 'one expedition at a time');
ok(!Ex.progress(E, T0)!.done && Ex.finish(E, rr, T0) === null, 'not done right away');
ok(Math.abs(Ex.progress(E, T0 + 2 * 3_600_000)!.pct - 0.5) < 0.01, 'half the time is half done (the Meadow is 4 hours)');
const Ewalk = A.addSteps(E, 10000); ok(!Ex.progress(Ewalk, T0)!.done && Ex.progress(Ewalk, T0 + 80 * 60_000 + 1000)!.done, 'steps make a walk up to 3x faster, never instant');
ok(Math.abs(Ex.progress(A.addSteps(E, 3000), T0 + 3_600_000)!.pct - 0.5) < 0.01, '1,000 steps take 20 minutes off (1 hour + 3,000 steps = half of 4 hours)');
ok(Ex.progress(E, T0 + 4 * 3_600_000)!.done && !Ex.progress(E, T0 + 3.9 * 3_600_000)!.done, 'with no walking the timer still brings it home');
const fin = Ex.finish(Ewalk, () => 0.01, T0 + 80 * 60_000 + 1000)!;
ok(!fin.state.expedition && fin.loot.coins >= 15 && fin.loot.story.includes(epet.nickname), 'returning pet brings coins and a story');
ok(fin.state.pets.find((p) => p.id === epet.id)!.xp === Ewalk.pets.find((p) => p.id === epet.id)!.xp + 30, 'expedition XP comes from the steps walked');
ok(!Ex.recall(E).expedition, 'you can call a pet home early');
ok(fin.state.pets.find((p) => p.id === epet.id)!.hpPct === 70 && fin.loot.foods.length === 0, 'a won trip fight lowers HP (food was retired)');
{
  // Knocked out on the second of two fights: home early with a share and no chest.
  let K = { ...t, expedition: undefined, pets: t.pets.map((p) => ({ ...p, xp: 5000 })) } as GameState;
  const kp = K.pets[0];
  K = Ex.start(K, kp.id, 'caves', T0);
  K = { ...K, expedition: { ...K.expedition!, fights: [{ speciesId: 'p01', name: 'Wild A', won: true, hpAfter: 40 }, { speciesId: 'p02', name: 'Wild B', won: false, hpAfter: 0 }], koAt: 2 / 3, planned: { foods: ['carrot', 'berries'], chest: 'bronze', egg: null, item: null } } };
  ok(Ex.progress(K, T0 + 4 * 3_600_000)!.done && !Ex.progress(K, T0 + 3 * 3_600_000)!.done, 'a knocked-out pet comes home early');
  const kf = Ex.finish(K, () => 0.01, T0 + 4 * 3_600_000)!;
  ok(Ex.tripStops(K).map((x) => x.kind).join(',') === 'fight,food,fight', 'a knocked-out trip shows its fights and food, but no treasure');
  ok(kf.loot.knockedOut && !kf.loot.chest && !kf.loot.egg && kf.loot.foods.length === 0, 'knocked out comes home early with no chest or egg');
  ok(kf.state.pets.find((p) => p.id === kp.id)!.hpPct === 0 && !Ex.canStart(kf.state, kp.id, 'meadow').ok, 'a knocked-out pet can’t go on a trip');
  ok(!Hp.usePotion(Hp.addPotions(kf.state, 'full'), kp.id, 'full').ok, 'potions can’t wake a knocked-out pet');
  const startRest = kf.state.pets.find((p) => p.id === kp.id)!.hpAt!;
  const realAt = (ms: number) => startRest - kf.state.dayOffset * 86_400_000 + ms;
  ok(startRest != null && Hp.isKnockedOut(Hp.restPets(kf.state, realAt(0)).pets.find((p) => p.id === kp.id)), 'a knocked-out pet starts resting');
  const half = Hp.restPets(kf.state, realAt(90 * 60_000));
  ok(Hp.hpPct(half.pets.find((p) => p.id === kp.id)) === 37.5 && Ex.canStart(half, kp.id, 'meadow').ok, 'HP comes back by itself over time (37.5% after 90 minutes resting)');
  const woke = Hp.restPets(Hp.restPets(half, realAt(3 * 3_600_000)), realAt(20 * 3_600_000));
  ok(Hp.hpPct(woke.pets.find((p) => p.id === kp.id)) === Hp.REST_UP_TO && woke.pets.find((p) => p.id === kp.id)!.hpAt == null, 'healing by itself goes all the way to full');
  const hurt = Hp.setHp(woke, kp.id, 70);
  ok(Hp.restPets(hurt, realAt(40 * 3_600_000)).pets.find((p) => p.id === kp.id)!.hpPct === undefined, 'pets above 50% heal to full over time too');
  const at50 = Hp.setHp(woke, kp.id, 50);
  const healed = Hp.usePotion(Hp.addPotions(at50, 'small'), kp.id, 'small');
  ok(healed.ok && Hp.hpPct(healed.state.pets.find((p) => p.id === kp.id)) === 100, 'a Small Potion heals half (50% + 50%)');
  const full = Hp.usePotion(Hp.addPotions(at50, 'full'), kp.id, 'full');
  ok(full.ok && full.state.pets.find((p) => p.id === kp.id)!.hpPct === undefined, 'a Full Potion heals to full');
  {
    const bb = B.startBattle([kp], [kp]);
    const hurt = { ...bb, mine: [{ ...bb.mine[0], hp: 10 }] };
    const fr = B.playTurn(hurt, { type: 'potion', heal: 50, label: 'Small Potion' }, { type: 'move', moveId: 'focus' });
    ok(fr[0].event.kind === 'heal' && fr[0].battle.mine[0].hp === 10 + Math.round(bb.mine[0].maxHp / 2), 'drinking a potion in battle heals and uses your turn');
  }
  ok(!Hp.usePotion({ ...kf.state, items: {} }, kp.id, 'small').ok, 'no potion, no heal');
  // Real fights: a strong pet usually clears the Meadow; a nearly knocked-out one often doesn't.
  let wins = 0, lowWins = 0;
  const mid = { ...K, pets: K.pets.map((p) => ({ ...p, xp: 2300 })) } as GameState; // about level 10
  for (let i = 0; i < 40; i++) {
    if (Ex.planFights(K, kp.id, Ex.PLACE_BY_ID.shrine, 'a' + i).every((f) => f.won)) wins++;
    if (Ex.planFights(Hp.setHp(mid, kp.id, 10), kp.id, Ex.PLACE_BY_ID.mountain, 'a' + i).every((f) => f.won)) lowWins++;
  }
  ok(wins > 30, `a strong pet usually wins its trip fights (${wins}/40)`);
  ok(lowWins < 30, `a hurt pet on a hard trip often gets knocked out (${lowWins}/40 made it)`);
}
// Badges (replaced achievements)
{
  const BG = BadgeMod;
  let H = { ...t, achievements: {}, stats: {}, battle: undefined, wardrobe: {}, badgeTiers: {} } as GameState;
  const win = (st: GameState, n: number) => ({ ...st, battle: { day: '', rewarded: 0, wonToday: false, wins: n, losses: 0 } }) as GameState;
  ok(!BG.pendingTierUp(win(H, 9)) || BG.pendingTierUp(win(H, 9))!.b.id !== 'battler', 'nine wins is not a Battler tier yet');
  H = win(H, 10);
  ok(BG.badgeStatus(H).find((x) => x.b.id === 'battler')!.tier === 1 && Ach.claimable(H).some((x) => x.b.id === 'battler'), '10 wins reaches Wooden Battler');
  const Hc = BG.claimTier(H, 'battler');
  ok(Hc.coins === H.coins + 50 && Hc.badgeTiers!.battler === 1, 'Wooden pays 50 coins');
  ok(BG.claimTier(Hc, 'battler') === Hc, 'a tier is paid only once');
  const H5 = win(Hc, 1000);
  const once = BG.claimTier(H5, 'battler');
  ok(once.badgeTiers!.battler === 2 && once.chests.length === H5.chests.length + 1, 'tiers are paid one at a time (Bronze chest next)');
  const fresh = BG.ensureBadges({ ...win(H, 160), badgeTiers: undefined } as GameState);
  ok(fresh.badgeTiers!.battler === 3 && !BG.pendingTierUp(fresh), 'badges arriving count past work without a pile of rewards');
  const fullDex = { ...H, dex: Object.fromEntries(SPECIES.map((x) => [x.id, true])), badgeTiers: { collector: 4 } } as GameState;
  ok(Cos.owns(BG.claimTier(fullDex, 'collector'), 'trophy'), 'Rainbow Collector still gives the Champion Laurel');
  ok(new Set(BG.BADGES.map((b) => b.id)).size === BG.BADGES.length && BG.BADGES.length === 14 && BG.BADGES.every((b) => b.steps.every((v, i) => !i || v > b.steps[i - 1])), '14 unique badges in steps-only mode (water and sleep hidden), each tier needs more');
}
// Skins
let n0 = 0; const counts: Record<string, number> = {}; let sd = 99; const srng = () => ((sd = (sd * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 100000; i++) { const k = Sk.rollSkin(srng) ?? 'none'; counts[k] = (counts[k] ?? 0) + 1; }
ok(Math.abs(counts.mono / 1000 - 5) < 0.6 && Math.abs(counts.silver / 1000 - 3) < 0.5 && Math.abs(counts.gold / 1000 - 1.5) < 0.4 && Math.abs(counts.rainbow / 1000 - 0.5) < 0.25, `skin odds ~5/3/1.5/0.5% (${counts.mono / 1000}/${counts.silver / 1000}/${counts.gold / 1000}/${counts.rainbow / 1000})`);
let bredSkins = 0; for (let i = 0; i < 20000; i++) if (Sk.rollSkin(srng, Sk.BRED_SKIN_BOOST)) bredSkins++;
ok(Math.abs(bredSkins / 200 - 40) < 3, `nursery eggs ~40% skins, dye skins included (${bredSkins / 200}%)`);
let inherited = 0; for (let i = 0; i < 20000; i++) if (Sk.rollSkin(srng, 1, ['gold', null]) === 'gold') inherited++;
ok(inherited / 200 > 24 && inherited / 200 < 29, `a gold parent passes gold ~26% of the time (${inherited / 200}%)`);
ok(Sk.noteSkin(t, { speciesId: 'p02', skin: 'gold' }).skinDex!['p02:gold'] === true, 'skins are recorded in the Skin-dex');
// Breeding
const NOW = 2_000_000_000_000;
let Bd = { ...t, coins: 500, expedition: undefined, eggs: [], pets: [
  { id: 'mom', speciesId: 'p15', nickname: 'Foxy', xp: 1100, shiny: false, hatchedOn: '', skin: 'gold' as const },
  { id: 'dad', speciesId: 'p02', nickname: 'Flushy', xp: 1100, shiny: false, hatchedOn: '' },
  { id: 'kid', speciesId: 'p82', nickname: 'Omu', xp: 100, shiny: false, hatchedOn: '' } ], activePetId: 'mom' } as GameState;
ok(!Br.canBreed(Bd, 'mom', 'kid', NOW).ok, 'only adults (level 7+) can breed');
ok(!Br.canBreed(Bd, 'mom', 'mom', NOW).ok, 'a pet cannot breed with itself');
ok(!Br.canBreed({ ...Bd, coins: 50 }, 'mom', 'dad', NOW).ok, 'breeding costs 300 coins');
const br = Br.breed(Bd, 'mom', 'dad', () => 0.7, NOW)!;
ok(br.state.coins === 200 && br.state.eggs.length === 1 && br.egg.bred!.parentSkins[0] === 'gold', 'breeding makes an egg that remembers the parents');
ok(['p15', 'p02'].includes(br.egg.bred!.speciesId) && br.egg.rarity === SPECIES.find((x) => x.id === br.egg.bred!.speciesId)!.rarity, 'baby is a parent species with matching egg rarity');
{
  const ne = br.state.eggs[0];
  const hrs = Br.NEST_HOURS[ne.rarity];
  ok(ne.nestUntil === br.state.eggs[0].nestUntil && Br.nestLeftMs(br.state, NOW) === hrs * 3_600_000, 'a bred egg nests for its rarity\'s time');
  ok(A.basketCount(br.state) === 0 && A.incubate({ ...br.state, incubatorSlots: 2 }, ne.id).eggs[0].incubating === false, 'a nesting egg is not in the basket and can\'t be incubated');
  ok(!Br.canBreed({ ...br.state, coins: 999 }, 'mom', 'dad', NOW + 30 * 3_600_000).ok, 'only one egg nests at a time');
  const walked = A.addSteps(br.state, 4000);
  ok(Math.abs(Br.nestLeftMs(br.state, NOW) - Br.nestLeftMs(walked, NOW) - 3_600_000) < 1000, '1,000 steps take 15 minutes off a nest');
  ok(Br.collectNest(br.state, NOW + 60_000) === null, 'a nest can\'t be collected early');
  const got = Br.collectNest(br.state, NOW + hrs * 3_600_000 + 1) as { state: GameState; egg: Egg; overflow: boolean };
  ok(!!got.state && A.basketCount(got.state) === 1 && got.state.eggs[0].nestUntil == null && !got.overflow, 'a finished nest egg goes into the basket');
  ok(eggSteps(got.egg) === Math.round(stepsToHatch(got.egg.rarity) / 2), 'nursery eggs need half the walk');
  ok(!Br.canBreed(got.state, 'mom', 'dad', NOW + 3_600_000).ok && Br.canBreed({ ...got.state, coins: 500 }, 'mom', 'dad', NOW + 25 * 3_600_000).ok, 'parents rest for 24 hours');
}
const sur = Br.breed(Bd, 'mom', 'dad', () => 0.01, NOW)!; ok(sur.surprise && !['p15', 'p02'].includes(sur.egg.bred!.speciesId), 'surprise babies can happen');
const surEl = SPECIES.find((x) => x.id === sur.egg.bred!.speciesId)!.element; ok(['moon', 'tide', SPECIES.find((x) => x.id === 'p02')!.element, SPECIES.find((x) => x.id === 'p15')!.element].includes(surEl), 'surprise shares a parent element');
let HB = { ...br.state, eggs: br.state.eggs.map((e) => ({ ...e, nestUntil: undefined, incubating: true, stepsWalked: 1e9 })) } as GameState;
const hb = A.hatch(HB, HB.eggs[0].id, () => 0.001)!;
ok(hb.pet.speciesId === br.egg.bred!.speciesId, 'the nursery egg hatches the promised species');
ok(hb.pet.skin === "gold" && !!hb.state.skinDex?.[`${hb.pet.speciesId}:gold`], 'lucky babies inherit a parent skin and fill the Skin-dex');
// Streak shields
let SH = { ...newGame(), dayOffset: 0, days: {}, pets: t.pets, activePetId: t.activePetId } as GameState;
for (let i = 0; i < 7; i++) { SH = A.setSleep(A.setWater(A.addSteps(SH, 9000), 6), 8); if (i < 6) SH = A.nextDay(SH); }
ok(A.streak(SH) === 7 && SH.shields === 1, 'a 7-day streak earns a shield');
SH = A.nextDay(A.nextDay(SH));
ok(A.streak(SH) === 0, 'missing a day breaks the streak without a shield');
const shielded = A.applyShields(SH);
ok(shielded.used === 1 && shielded.state.shields === 0 && A.streak(shielded.state) === 8, 'a shield saves the streak');
ok(A.applyShields(shielded.state).used === 0, 'shields are not used twice');
// Guild raids
{
  const Tm = require('../src/game/team');
  const bosses = new Set(['2026-11-02', '2026-11-09', '2026-11-16', '2026-11-23'].map((w: string) => Tm.raidBoss(w).name));
  ok(bosses.size === 4, 'a different guild boss each week for 4 weeks');
  const RB = B.startBattle([t.pets[0]], [t.pets[0]]);
  ok(B.raidDamage(RB) === 0, 'no raid damage before any hits');
  RB.theirs[0].hp = RB.theirs[0].maxHp - 20; RB.over = 'win';
  ok(B.raidDamage(RB) === 9, 'a battle win adds a little raid damage (30% of damage dealt, 1.5× for a win)');
  RB.theirs[0].hp = -999;
  ok(B.raidDamage(RB) <= B.RAID_BATTLE_MAX && B.RAID_BATTLE_MAX === 80, 'battle raid hits are capped at 80 (walking does most of it)');
}
// Ranked seasons
{
  const R = require('../src/game/ranked');
  ok(R.tierFor(0).id === 'bronze' && R.tierFor(99).id === 'bronze' && R.tierFor(100).id === 'silver' && R.tierFor(5000).id === 'legend', 'ranked tiers by points');
  ok(R.tierProgress(175).next.id === 'gold' && Math.abs(R.tierProgress(175).frac - 0.5) < 1e-9 && R.tierProgress(175).need === 75, 'tier progress halfway to gold');
  ok(R.tierProgress(2000).next === null, 'legend has no next tier');
  ok(R.seasonDaysLeft(new Date('2026-11-30T10:00:00Z')) === 1 && R.seasonDaysLeft(new Date('2026-11-01T00:00:00Z')) === 30, 'season days left');
  const base = newGame();
  const leg = R.seasonReward(base, 1600).state;
  ok(leg.coins === base.coins + 500 && leg.chests.length === base.chests.length + 1 && leg.wardrobe.trophy, 'legend reward: coins, gold chest, laurel');
  const br = R.seasonReward(base, 10).state;
  ok(br.coins === base.coins + 50 && br.chests.length === base.chests.length, 'bronze reward is coins only');
}
// Seasonal events
{
  const Ev = require('../src/game/events');
  const K2 = require('../src/game/cosmetics');
  ok(Ev.eventOn('2026-11-16').key === 'harvestv2-2026', 'harvest runs in November (new reward ladder)');
  ok(Ev.eventOn('2026-12-25').key === 'winter-2026' && Ev.eventOn('2027-01-03').key === 'winter-2026', 'winter festival wraps past New Year');
  ok(Ev.eventOn('2027-01-03').start === '2026-12-01' && Ev.eventOn('2027-01-03').end === '2027-01-06', 'winter run dates');
  ok(Ev.eventOn('2026-02-10') === null, 'no event in February');
  ok(Ev.nextEvent('2026-11-16').event.id === 'winter' && Ev.nextEvent('2027-02-01').start === '2027-11-01', 'next event lookup');
  ok(K2.shopToday(newGame()).every((c: any) => !c.event), 'event items never in the shop');
  for (const e of Ev.EVENTS) for (const m of e.milestones) if (m.item) ok(!!K2.COSMETIC_BY_ID[m.item], 'event item exists: ' + m.item);
  // Tokens from quests during the event only
  const run = { start: '2026-11-01', end: '2026-11-30' };
  const full = { ...A.today(newGame()), steps: 9000, water: 8, sleepHours: 8 };
  const ES = { ...newGame(), days: { '2026-10-31': full, '2026-11-02': full, '2026-11-03': { ...full, water: 0 } } } as GameState;
  ok(Ev.eventTokens(ES, run) === 7, 'tokens: (3 quests + 1 for 5k steps) + (2 + 1), days outside the event ignored');
  const big = { ...full, steps: 26000, care: { fed: true, played: 3, treat: true }, bigTrip: true };
  ok(Ev.dayTokens(big) === 7, 'a perfect day: 3 habits + care + 2 from steps (capped) + trip = 7');
  ok(Ev.dayTokens({ ...full, care: { fed: true, played: 2, treat: true } }) === 4, 'pet care only counts when all of it is done');
  const hv = Ev.EVENTS.find((e: any) => e.id === 'harvest');
  ok(hv.milestones.map((m: any) => m.tokens).join() === '5,12,20,30,40,50' && !hv.milestones.some((m: any) => m.item === 'pie'), 'harvest ladder: no food, 5 to 50');
  const egg = hv.milestones.findIndex((m: any) => m.egg);
  const dye = hv.milestones.findIndex((m: any) => m.dye && !m.chest);
  const rich = { ...newGame(), dayOffset: 0, days: Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`2026-11-${String(i + 1).padStart(2, '0')}`, big])) } as GameState;
  const Dy2 = require('../src/game/dyes');
  const inNov = { ...rich, dayOffset: Math.round((Date.parse('2026-11-20T12:00:00') - Date.now()) / 86400000) };
  if (Ev.currentEvent(inNov)) {
    const e1 = Ev.claimMilestone(inNov, egg);
    ok(e1.ok && e1.state.eggs.some((x: any) => x.skin === 'harvest'), 'the Harvest Egg reward adds an egg that hatches Harvest');
    const d1 = Ev.claimMilestone(inNov, dye);
    ok(d1.ok && Dy2.dyesOwned(d1.state, 'harvest') === 1, 'the Festival Dye reward adds a Harvest dye');
  }
}
// Pet grades
{
  let seed = 7; const rq = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const iv = St.rollIvs(rq);
  ok(Object.values(iv).every((v) => v >= 0 && v <= 15 && Number.isInteger(v)), 'quality values are 0-15');
  ok(St.gradeOf({ ivs: { hp: 15, atk: 15, def: 15, spd: 15 } }) === 100 && St.gradeOf({ ivs: { hp: 0, atk: 0, def: 0, spd: 0 } }) === 0, 'grade 0% to 100%');
  ok(St.gradeInfo(100).label === 'Perfect' && St.gradeInfo(85).stars === 3 && St.gradeInfo(40).stars === 0, 'grade labels');
  const old = { id: 'abc123', speciesId: 'p15', nickname: 'Foxy', xp: 0, shiny: false, hatchedOn: '' };
  ok(St.gradeOf(old) === St.gradeOf({ ...old }) && St.gradeOf(old) >= 0, 'older pets get a stable grade');
  ok(St.readIvs({ hp: 99, atk: -3, def: 7.4, spd: 2 })!.hp === 15 && St.readIvs({ hp: 1 }) === undefined, 'bad quality values are cleaned up');
  const perfect = St.statsFor({ speciesId: 'p15', xp: 5000, ivs: { hp: 15, atk: 15, def: 15, spd: 15 }, personality: 'gentle' });
  const zero = St.statsFor({ speciesId: 'p15', xp: 5000, ivs: { hp: 0, atk: 0, def: 0, spd: 0 }, personality: 'gentle' });
  ok(perfect.atk > zero.atk && perfect.atk <= Math.ceil(zero.atk * 1.11), 'a perfect pet is up to 10% stronger');
  const kids = Array.from({ length: 200 }, () => St.inheritIvs(rq, { hp: 15, atk: 15, def: 15, spd: 15 }, { hp: 15, atk: 15, def: 15, spd: 15 }));
  ok(kids.every((k) => Object.values(k).every((v) => v >= 5)), 'nursery babies have every stat at least 5');
  const avgKid = kids.reduce((a, k) => a + St.gradeOf({ ivs: k }), 0) / kids.length;
  ok(avgKid > 75, 'great parents make better babies (avg ' + Math.round(avgKid) + '%)');
  // Trades keep the grade
  const tp = T.toTradePet({ ...old, ivs: { hp: 1, atk: 2, def: 3, spd: 4 } } as any);
  const g0 = { ...newGame(), pets: [{ ...old, id: 'mine' }, { ...old, id: 'give' }], activePetId: 'mine' } as GameState;
  const got = T.applyTrade(g0, 'tr1', 'give', tp, rq)!.received;
  ok(got.ivs?.def === 3 && got.id !== old.id, 'traded pets keep their grade');
}
// Apple Health extras: rings, exercise, mindful, water
{
  const Sc = require('../src/game/scoring');
  let H = A.setHealthExtras(newGame(), { rings: { move: 1.2, exercise: 1, stand: 0.6 }, exerciseMin: 34, mindfulMin: 6, water: 7 });
  const dH = A.today(H);
  ok(Sc.ringsClosed(dH) === 2 && Sc.scoreDay(dH).rings === 30, 'two closed rings = 30 XP');
  ok(Sc.scoreDay(dH).mindful === 10, '5+ mindful minutes = 10 XP');
  ok(dH.water === 7, 'water syncs from Apple Health');
  ok(A.today(A.setHealthExtras(H, { water: 3 })).water === 7, 'synced water never lowers what you logged');
  const ids = B.habitBuffs(H).map((b: any) => b.id);
  ok(ids.includes('trained') && ids.includes('calm') && !ids.includes('rings'), 'trained and calm buffs; rings needs all 3');
  const H3 = A.setHealthExtras(H, { rings: { move: 1, exercise: 1, stand: 1 } });
  ok(Sc.scoreDay(A.today(H3)).rings === 60 && B.habitBuffs(H3).some((b: any) => b.id === 'rings'), 'all three rings: 60 XP and the Rings Closed buff');
  const pet = { speciesId: 'p15', nickname: 'X', xp: 3000, shiny: false };
  const calmF = B.makeFighter(pet, 'm0', [{ id: 'calm', label: '', emoji: '', text: '' }]);
  ok(calmF.calm === true, 'calm fighters are marked');
  const plain = B.makeFighter(pet, 'a').stats.atk;
  const tr = B.makeFighter(pet, 'b', [{ id: 'trained', label: '', emoji: '', text: '' }]).stats.atk;
  ok(tr > plain, 'trained raises attack');
}
// Reminders
{
  const R = require('../src/game/reminders');
  const base = newGame();
  const S0 = { ...base, pets: [{ id: 'x', speciesId: 'p1', nickname: 'Fluff', xp: 0, shiny: false, hatchedOn: '' }], activePetId: 'x' };
  const morning = new Date(); morning.setHours(9, 0, 0, 0);
  const plan = R.planReminders(S0, { now: morning.getTime() });
  ok(plan.some((r: any) => r.id === 'habits-0' && new Date(r.at).getHours() === 19), 'evening reminder tonight when habits are not done');
  ok(plan.every((r: any) => r.at > morning.getTime()), 'reminders are always in the future');
  const doneDay = A.setWater(A.setSleep(A.addSteps(S0, 9000), 8), 8);
  ok(!R.planReminders(doneDay, { now: morning.getTime() }).some((r: any) => r.id === 'habits-0'), 'no reminder tonight once habits are done');
  const late = new Date(morning); late.setHours(21);
  ok(!R.planReminders(S0, { now: late.getTime() }).some((r: any) => r.id === 'habits-0'), 'no reminder for an evening that already passed');
  {
    const since = new Date(morning); const key = `${since.getFullYear()}-${String(since.getMonth() + 1).padStart(2, '0')}-${String(since.getDate()).padStart(2, '0')}`;
    const HS = { ...S0, onboard: { ...S0.onboard, health: 'skipped', healthNudge: { since: key } } };
    const hp = R.planReminders(HS, { now: morning.getTime(), healthOff: true }).filter((r: any) => r.id.startsWith('health-'));
    ok(hp.length === 3 && new Set(hp.map((r: any) => r.body)).size === 3, 'three Health nudges, each a different reason');
    ok(hp.every((r: any, i: number) => i === 0 || r.at - hp[i - 1].at >= 6 * 86400000), 'Health nudges are a week apart');
    ok(!R.planReminders(HS, { now: morning.getTime(), healthOff: false }).some((r: any) => r.id.startsWith('health-')), 'no Health nudges once connected');
  }
  ok(R.planReminders(S0, { now: morning.getTime(), inGuild: true, raidHpLeft: 900 }).some((r: any) => r.id === 'guild') || morning.getDay() === 0 || morning.getDay() === 6, 'guild reminder before the weekend ends');
  ok(R.planReminders({ ...S0, pets: [], activePetId: null }, { now: morning.getTime() }).length === 0, 'no reminders before you have a pet');
  // Guild boss already beaten: no "hit the boss" nudge; point at the next chest instead, and announce Monday's boss.
  const wed = new Date(2026, 10, 18, 9).getTime();
  const team = (damage: number, total: number) => ({ raid: { hp: 5000, damage, hits_left: 5 }, total, goal: 100000 });
  const alive = R.planReminders(S0, { now: wed, ...R.guildReminderOpts(team(1000, 50000)) });
  ok(alive.some((r: any) => r.id === 'guild' && /HP left/.test(r.body)), 'the Saturday reminder mentions the boss while it is still alive');
  const beatenPlan = R.planReminders(S0, { now: wed, ...R.guildReminderOpts(team(5000, 80806)) });
  ok(!beatenPlan.some((r: any) => /HP left/.test(r.body)), 'no boss mention once the guild boss is defeated');
  ok(beatenPlan.some((r: any) => r.id === 'guild' && r.body.includes('19,194') && r.body.includes('Silver')), 'beaten boss: Saturday nudge names the steps left for the Silver chest');
  ok(R.planReminders(S0, { now: wed, ...R.guildReminderOpts(team(5000, 150000)) }).some((r: any) => r.id === 'guild' && r.body.includes('Gold')), 'Silver earned: nudge points at the Gold chest');
  ok(!R.planReminders(S0, { now: wed, ...R.guildReminderOpts(team(5000, 200000)) }).some((r: any) => r.id === 'guild'), 'no guild nudge once both chests are earned');
  const newBoss = beatenPlan.find((r: any) => r.id === 'raid-new');
  ok(!!newBoss && new Date(newBoss.at).getDay() === 1 && new Date(newBoss.at).getHours() === 12, 'new boss reminder at noon next Monday');
  ok(!R.planReminders(S0, { now: wed }).some((r: any) => r.id === 'raid-new' || r.id === 'guild'), 'no guild reminders when not in a guild');
}
// Walking finds
{
  const W = require('../src/game/walkFinds');
  const base = { ...newGame(), pets: [{ id: 'w', speciesId: 'p1', nickname: 'W', xp: 0, shiny: false, hatchedOn: '' }], activePetId: 'w' };
  const hit = () => () => 0.1; // 0.1*100 = 10: a chest when unverified (<12), a chest when verified (8..20)
  const eggRoll = () => () => 0.01;
  const walked = A.addSteps(base, 5400);
  const r1 = W.rollWalkFinds(walked, false, hit);
  const nf = (fs: any[]) => fs.filter((f: any) => f.kind === 'chest' || f.kind === 'egg');
  ok(nf(r1.finds).length === W.MAX_FINDS_PER_DAY && nf(r1.finds).every((f: any) => f.kind === 'chest'), 'finds are capped at 3 a day');
  ok(r1.state.chests.length === walked.chests.length + 3, 'found chests land in your chest list');
  ok(W.rollWalkFinds(r1.state, false, hit).finds.length === 0, 'the same steps never roll twice');
  ok(nf(W.rollWalkFinds(walked, false, eggRoll).finds).every((f: any) => f.kind === 'chest'), 'typed-in steps never find eggs');
  ok(nf(W.rollWalkFinds(walked, true, eggRoll).finds).every((f: any) => f.kind === 'egg'), 'Apple Health steps can find eggs');
  ok(nf(W.rollWalkFinds(walked, true, eggRoll).finds).filter((f: any) => f.kind === 'egg').length === 1, 'at most one egg a day from walking');
  ok(W.rollWalkFinds(A.addSteps(base, 900), false, hit).finds.length === 0, 'nothing before the first 1,000 steps');
  const a = W.rollWalkFinds(walked, true), b = W.rollWalkFinds(walked, true);
  ok(JSON.stringify(a.finds) === JSON.stringify(b.finds), 'each 1,000-step mark has one fixed roll');
  let found = 0; for (let d = 0; d < 400; d++) { let g = A.addSteps({ ...base, pets: [{ ...base.pets[0], id: 'x' + d }] }, 10000); found += nf(W.rollWalkFinds(g, true).finds).length; }
  ok(found / 400 > 1 && found / 400 < 3, `about 1.5–2 finds on a 10k-step day (got ${(found / 400).toFixed(2)})`);
}
// Incubators
{
  const I = require('../src/game/incubators');
  let g = { ...newGame(), coins: 20000 };
  ok(I.nextIncubatorPrice(g) === 1500, 'second incubator costs 1,500');
  const r1 = I.buyIncubator(g); ok(r1.ok && r1.state.incubatorSlots === 2 && r1.state.coins === 18500, 'buying adds a slot and takes the coins');
  const r2 = I.buyIncubator(r1.state); const r3 = I.buyIncubator(r2.state);
  ok(r3.ok && r3.state.incubatorSlots === 4 && r3.state.coins === 4500, 'prices climb 1,500, 4,000, 10,000');
  ok(!I.buyIncubator(r3.state).ok && I.nextIncubatorPrice(r3.state) === null, 'no more than 4 incubators');
  ok(!I.buyIncubator({ ...newGame(), coins: 100 }).ok, 'cannot buy without enough coins');
}
// Apple Health steps warm eggs even after steps were typed in
{
  let g = { ...newGame(), eggs: [{ id: 'e', rarity: 'common', stepsWalked: 0, incubating: true, foundOn: '' }] } as any;
  g = A.addSteps(g, 6000); // typed in by hand
  const e0 = g.eggs[0].stepsWalked;
  g = A.syncHealthSteps(g, 3500); // Health is lower: nothing new walked yet
  ok(A.today(g).steps === 6000 && g.eggs[0].stepsWalked === e0, 'a lower Health count never lowers the day or warms eggs');
  g = A.syncHealthSteps(g, 4200); // walked 700 more
  ok(g.eggs[0].stepsWalked === e0 + 700 && A.today(g).steps === 6000, 'steps walked after that still warm the egg');
  g = A.syncHealthSteps(g, 7000); // passes the typed count
  ok(A.today(g).steps === 7000 && g.eggs[0].stepsWalked === e0 + 3500, 'passing the typed count raises the day too, no double counting');
  let h = { ...newGame(), eggs: [{ id: 'e', rarity: 'common', stepsWalked: 0, incubating: true, foundOn: '' }] } as any;
  h = A.syncHealthSteps(h, 2500);
  ok(h.eggs[0].stepsWalked === 2500 && A.today(h).steps === 2500, 'first Health sync of the day counts all of it');
}
// Better babies and Lucky eggs
{
  const strong = { hp: 13, atk: 12, def: 12, spd: 13 };
  const weak = { hp: 9, atk: 11, def: 8, spd: 12 };
  let seed = 7;
  const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
  let sum = 0;
  for (let i = 0; i < 2000; i++) { const v = St.inheritIvs(rng, strong, weak); sum += v.hp + v.atk + v.def + v.spd; }
  const avgGrade = (sum / 2000 / 60) * 100;
  ok(avgGrade > 75, `babies lean toward the stronger parent (average ${avgGrade.toFixed(1)}%)`);
  const lucky = St.inheritIvs(() => 0, strong, weak, 2);
  ok(lucky.hp === 15 && lucky.spd === 15 && lucky.atk === 14, 'a Lucky egg adds to every stat, capped at 15');
  const r = St.likelyGrade(strong, weak);
  ok(r.low >= 60 && r.high <= 100 && r.low < r.high, `likely grade range looks sensible (${r.low}-${r.high}%)`);
}

// Power-ups: Training Crystals and combining duplicates
{
  const pet = (id: string, ivs: any) => ({ id, speciesId: 'p01', nickname: id, xp: 900, shiny: false, hatchedOn: '', ivs }) as any;
  let g = { ...newGame(), coins: 2000, pets: [pet('a', { hp: 9, atk: 12, def: 8, spd: 12 }), pet('b', { hp: 11, atk: 6, def: 10, spd: 6 }), pet('c', { hp: 15, atk: 15, def: 15, spd: 15 })], activePetId: 'a' } as GameState;
  ok(!Pw.canUseCrystal(g, 'a', 'def').ok, 'no crystal, no power-up');
  g = Pw.buyCrystal(g, '2026-11-17');
  ok(Pw.crystalsOf(g) === 1 && g.coins === 2000 - Pw.CRYSTAL_PRICE, 'the shop sells a crystal');
  ok(Pw.buyCrystal(g, '2026-11-17') === g, 'only one crystal a day from the shop');
  g = Pw.useCrystal(g, 'a', 'def');
  ok(St.ivsOf(g.pets[0]).def === 9 && Pw.crystalsOf(g) === 0, 'a crystal adds +1 to the chosen stat');
  ok(!Pw.canUseCrystal(Pw.addCrystals(g, 1), 'c', 'hp').ok, 'a maxed stat cannot go higher');
  const prev = Pw.combinePreview(g.pets[0], g.pets[1]);
  {
    const A = St.ivsOf(g.pets[0]), B = St.ivsOf(g.pets[1]);
    const want = St.STATS.every((k) => prev.after[k] === (B[k] > A[k] && A[k] < St.IV_MAX ? A[k] + 1 : A[k]));
    ok(St.STATS.some((k) => B[k] > A[k]) ? want && prev.bonus === null : prev.bonus !== null, 'merging adds +1 to each stat the spare beats, nothing more');
    const lo = Pw.combinePreview({ ...g.pets[0], ivs: { hp: 10, atk: 10, def: 4, spd: 10 } } as any, { ...g.pets[1], ivs: { hp: 1, atk: 1, def: 1, spd: 1 } } as any);
    ok(lo.bonus === 'def' && lo.after.def === 5 && lo.after.hp === 10, 'a weaker spare still gives +1 to the lowest stat');
  }
  ok(!Pw.canCombine(g, 'b', 'a').ok, 'your active pet can’t be used up as a spare');
  const g2 = Pw.combinePets(g, 'a', 'b');
  ok(g2.pets.length === 2 && !g2.pets.some((p) => p.id === 'b') && St.gradeOf(g2.pets[0]) > St.gradeOf(g.pets[0]), 'combining removes the spare and raises the grade');
  // Skinned and shiny copies are protected until unlocked on purpose.
  const gs = { ...g, pets: g.pets.map((p) => (p.id === 'b' ? { ...p, skin: 'rainbow' as const } : p)) } as GameState;
  ok(!Pw.canCombine(gs, 'a', 'b').ok && Pw.combinePets(gs, 'a', 'b') === gs, 'a skinned copy can’t be merged away while protected');
  const gu = Pw.setMergeOk(gs, 'b', true);
  ok(Pw.canCombine(gu, 'a', 'b').ok, 'unlocking it on purpose allows the merge');
  ok(!Pw.setMergeOk(gu, 'b', false).pets.find((p) => p.id === 'b')!.mergeOk, 'protect again turns it back off');
  const gc = Pw.spendCrystalLowest(Pw.addCrystals(g, 1), 'b');
  ok(St.ivsOf(gc.pets.find((p) => p.id === 'b')!).atk === 7 && Pw.crystalsOf(gc) === 0, 'Power up with Crystals raises the lowest stat');
  const gg = A.grantChest(newGame(), 'gold', 'test');
  const og = A.openChestById(gg, gg.chests[0].id)!;
  ok(Pw.crystalsOf(og.state) >= 1 && (og.result.crystals ?? 0) >= 1, 'gold chests always hold a Training Crystal');
}

// Food, needs and feeding
{
  const F = require('../src/game/food');
  const C = require('../src/game/care');
  const W = require('../src/game/walkFinds');
  const pet = { id: 'fp4', speciesId: 'p01', nickname: 'Fp', xp: 900, shiny: false, hatchedOn: '' } as any;
  let g = { ...newGame(), pets: [pet], activePetId: 'fp4', coins: 1000 } as GameState;
  const t0 = Date.parse('2026-11-17T09:00:00Z');
  g = C.feed(g, 'pellets', t0);
  ok(!!A.today(g).care?.fed && F.needsFor(A.today(g), t0).food >= 60 && !g.pets[0].foodBoost, 'Pellets fill the food bar with no stat bonus');
  ok(F.needsFor(A.today(g), t0 + 5 * 3600000).food < F.needsFor(A.today(g), t0).food, 'the food bar drifts down over the day');
  ok(F.needsFor(A.today(g), t0 + 48 * 3600000).food === F.NEED_FLOOR, 'bars never go below the floor');
  g = F.addFood(g, 'sushi');
  g = C.feed(g, 'sushi', t0);
  ok(g.pets[0].foodBoost?.atk === 2.5 && F.foodCount(g, 'sushi') === 0, 'an epic food adds +2.5% to its stat');
  g = F.addFood(g, 'berries', 5);
  g = C.feed(g, 'berries', t0); g = C.feed(g, 'berries', t0);
  ok(g.pets[0].foodBoost?.hp === 1.6 && A.today(g).care?.boosts === 3, 'common food adds +0.8% each');
  const strong = { ...pet, xp: 50000, foodBoost: { atk: 10 } };
  ok(St.statsFor(strong).atk > St.statsFor({ ...pet, xp: 50000 }).atk && St.statsFor(strong).atk <= Math.ceil(St.statsFor({ ...pet, xp: 50000 }).atk * 1.1) + 1, 'a full +10% food boost is +10% on that stat');
  const fourth = C.feed(g, 'berries', t0);
  ok(fourth.pets[0].foodBoost?.hp === 1.6 && F.foodCount(fourth, 'berries') === F.foodCount(g, 'berries') - 1, 'after three stat bonuses a day, food still feeds but adds no bonus');
  {
    const fav = { ...pet, id: 'fp' }; // loves berries, dislikes mushrooms
    ok(F.tasteOf(fav).fav === 'berries' && F.boostFor(fav, F.FOOD_BY_ID.berries) === 1.6 && F.boostFor(fav, F.FOOD_BY_ID.mushroom) === Math.round(F.boostOf(F.FOOD_BY_ID.mushroom) * 5) / 10, 'favorite food doubles the boost, disliked halves it');
    ok(F.tasteKnown(fav, 'berries') === 'new' && F.tasteKnown({ ...fav, tasted: ['berries'] }, 'berries') === 'fav', 'a favorite is only shown once tried');
    ok(!!(g.pets[0].tasted?.includes('berries') && g.pets[0].tasted?.includes('sushi')), 'feeding remembers what a pet has tried');
  }
  ok(F.boostFor({ ...pet, foodBoost: { atk: 9.6 } }, F.FOOD_BY_ID.sushi) === 0.4 && F.boostFor({ ...pet, foodBoost: { atk: 10 } }, F.FOOD_BY_ID.sushi) === 0, 'food boosts stop at +10%');
  let foodFinds = 0;
  for (let d = 0; d < 300; d++) { const w = A.addSteps({ ...g, pets: [{ ...pet, id: 'f' + d }], walkFinds: undefined }, 10000); foodFinds += W.rollWalkFinds(w, false).finds.filter((f: any) => f.kind === 'food').length; }
  ok(foodFinds === 0, 'walks no longer turn up food');
  const played = C.play(C.play(C.play(g, t0), t0), t0);
  ok(F.needsFor(A.today(played), t0).fun >= 80, 'playing fills the fun bar');
}

// Food Market
{
  const Mk = require('../src/game/market');
  const day = '2026-11-17';
  const stock = Mk.marketFor(day);
  ok(stock.length === 5 && stock[0].special && ['rare', 'epic', 'legendary'].includes(stock[0].food.rarity), 'the market has a special plus 4 everyday foods');
  ok(JSON.stringify(Mk.marketFor(day)) === JSON.stringify(stock), 'everyone sees the same stock on the same day');
  ok(JSON.stringify(Mk.marketFor('2026-11-18')) !== JSON.stringify(stock), 'the stock changes the next day');
  let m = { ...newGame(), coins: 5000 } as GameState;
  const slot = stock[1];
  for (let i = 0; i < slot.stock; i++) { const r = Mk.buyFromMarket(m, day, slot.food.id); if (r.ok) m = r.state; }
  ok(F_count(m, slot.food.id) === slot.stock && !Mk.buyFromMarket(m, day, slot.food.id).ok, 'market stock runs out for the day');
  ok(Mk.buyFromMarket(m, '2026-11-18', slot.food.id).ok === Mk.marketFor('2026-11-18').some((x: any) => x.food.id === slot.food.id), 'stock resets the next day');
  ok(Mk.nextDay('2026-11-30') === '2026-12-01', 'tomorrow rolls over months');
}

// Merging the phone and web saves
{
  const egg = (id: string, w = 0) => ({ id, rarity: 'common', stepsWalked: w, incubating: true, foundOn: '' }) as any;
  const base = { ...newGame(), coins: 100, eggs: [egg('e1'), egg('e2')], chests: [{ id: 'c1', kind: 'bronze', earnedOn: '', reason: '' }] } as GameState;
  // Phone: walked 3,000 steps (egg warms) and earned 50 coins.
  const phone = { ...base, coins: 150, eggs: [egg('e1', 3000), egg('e2')] } as GameState;
  // Web: hatched e2, opened the chest, spent 30 coins, got a new egg.
  const web = { ...base, coins: 70, eggs: [egg('e1'), egg('e3')], chests: [] } as GameState;
  const m = mergeSaves(base, phone, web);
  ok(m.eggs.find((e) => e.id === 'e1')?.stepsWalked === 3000, 'merge keeps the egg steps walked on the phone');
  ok(!m.eggs.some((e) => e.id === 'e2'), 'merge keeps an egg hatched on the other device hatched');
  ok(m.eggs.some((e) => e.id === 'e3'), 'merge keeps a new egg from the other device');
  ok(m.chests.length === 0, 'merge keeps an opened chest opened');
  ok(m.coins === 120, `merge adds coin changes from both sides (got ${m.coins})`);
  const m2 = mergeSaves(base, web, phone);
  ok(m2.coins === 120 && m2.eggs.length === 2, 'merge gives the same result in either direction');
  const d = '2026-11-16';
  const a = { ...base, days: { [d]: { steps: 4000, sleepHours: 7, water: 2, workoutMinutes: 0, meals: [] } } } as GameState;
  const b = { ...base, days: { [d]: { steps: 2500, sleepHours: 0, water: 5, workoutMinutes: 0, meals: [] } } } as GameState;
  const md = mergeSaves(base, a, b).days[d];
  ok(md.steps === 4000 && md.water === 5 && md.sleepHours === 7, 'merge keeps the higher value of each habit');
}
// Live battles: both phones replay the same history and see the same battle
{
  const g = newGame();
  const sp = SPECIES.slice(0, 3);
  const mk = (i: number, n: string) => ({ id: `${n}${i}`, speciesId: sp[i].id, nickname: `${n}${i}`, xp: 900 + i * 300, shiny: false }) as B.PetLike;
  const cT: B.LiveTeam = { pets: [mk(0, 'c'), mk(1, 'c')], buffs: [], care: 1, streak: 2 };
  const oT: B.LiveTeam = { pets: [mk(1, 'o'), mk(2, 'o')], buffs: [], care: 1, streak: 0 };
  const hist: B.LiveTurn[] = [];
  let r = B.liveReplay(cT, oT, 'seed123', hist);
  for (let i = 0; i < 60 && !r.battle.over; i++) {
    const c = B.aiAction(r.battle, 'me');
    const o = B.aiAction(r.battle, 'them');
    hist.push({ c, o });
    r = B.liveReplay(cT, oT, 'seed123', hist);
  }
  ok(!!r.battle.over, 'a live battle finishes');
  const again = B.liveReplay(cT, oT, 'seed123', JSON.parse(JSON.stringify(hist)));
  ok(JSON.stringify(again.battle) === JSON.stringify(r.battle), 'replaying the same live history gives the same battle on both phones');
  const f = B.flipBattle(r.battle);
  ok(f.mine[0].nickname === 'o0' || f.mine[0].nickname === 'o1', 'the opponent sees their own pets on their side');
  ok((r.battle.over === 'win') === (f.over === 'lose'), 'the opponent sees the opposite result');
  const ff = B.flipFrames(r.last);
  ok(ff.every((x, i) => x.event.side !== r.last[i].event.side), 'flipped events swap sides');
  ok(!r.last.some((x) => /They send out|Go /.test(x.event.text ?? '')), 'faint lines read the same from both sides');
  const team = B.liveTeamFrom(g, g.pets.map((p) => p.id));
  ok(team.pets.length === Math.min(3, g.pets.length) && Array.isArray(team.buffs), 'a live team is built from your pets and today\'s buffs');
}
// Wild pets on walks
{
  const W = require('../src/game/walkFinds');
  const g0 = { ...t, wildPending: [], walkFinds: undefined, days: {} } as GameState;
  let wilds = 0;
  for (let d = 0; d < 200; d++) {
    const g = A.addSteps({ ...g0, pets: [{ ...g0.pets[0], id: 'w' + d }] }, 10000);
    wilds += W.rollWalkFinds(g, true).state.wildPending?.length ?? 0;
  }
  ok(wilds / 200 > 1 && wilds / 200 <= W.MAX_WILD_PER_DAY, `about 1-2 wild pets on a 10k-step day (got ${(wilds / 200).toFixed(2)})`);
  const g = W.rollWalkFinds(A.addSteps(g0, 30000), true, () => () => 0.001).state;
  ok((g.wildPending ?? []).length === W.MAX_WILD_PER_DAY, 'no more than 3 wild pets a day');
  const w = g.wildPending![0];
  const before = g.coins;
  const win = Wd.resolveWild(g, w.id, true, () => 0.05);
  ok(win.reward!.coins > 0 && win.state.coins === before + win.reward!.coins, 'beating a wild pet pays coins');
  ok(!win.reward!.joined && win.state.wildPending!.find((x) => x.id === w.id)?.bond?.impressed === true, 'after a win it stays, impressed, to be befriended');
  // Bond climb
  const Bd = require('../src/game/bond');
  const wc = { id: 'wc', speciesId: 'p02', level: 3, rarity: 'common', at: 0 };
  const gb = { ...g, wildPending: [wc], items: { 'Tide Taffy': 2, 'Ember Cookie': 1 } } as GameState;
  ok(Bd.favoriteOf(wc) === 'Tide Taffy', 'water sprites love Tide Taffy');
  const t1 = Bd.giveTreat(gb, 'wc', 'Ember Cookie');
  ok(t1.gain === Bd.TRUST_OTHER && !t1.loved && t1.state.items['Ember Cookie'] === 0, 'any treat adds a little trust and is used up');
  const t2 = Bd.giveTreat(t1.state, 'wc', 'Tide Taffy');
  ok(t2.loved && t2.gain === Bd.TRUST_FAVORITE && t2.state.favFound.tide === true, 'the favorite adds a lot and is remembered');
  const yes = Bd.befriend(gb, 'wc', () => 0.1);
  ok(!!yes.joined && yes.climb.join() === '1,2,3,4,5,6' && yes.state.pets.length === gb.pets.length + 1 && !yes.state.wildPending.length, 'reaching its color: it joins you');
  const no = Bd.befriend(gb, 'wc', () => 0.99);
  ok(!no.joined && no.climb.join() === '1' && !no.fled && no.triesLeft === 2 && no.state.wildPending[0].bond.tries === 1, 'a miss uses a try (and it may stay)');
  const imp = Bd.befriend(Bd.impress(gb, 'wc'), 'wc', () => 0.99);
  ok(!!imp.joined && imp.climb.join() === '2', 'impressed: the climb starts a color higher (enough for a common)');
  let gg = gb, last: any;
  for (let i = 0; i < 3; i++) { const sq = [0.99, 0.5]; let k = 0; last = Bd.befriend(gg, 'wc', () => sq[k++ % 2]); gg = last.state; }
  ok(last.fled && !gg.wildPending?.length, 'after three misses it wanders off');
  ok(Bd.tryChance({ ...wc, rarity: 'legendary' }) < Bd.tryChance(wc), 'rarer sprites are harder to befriend');
  const lose = Wd.resolveWild(g, w.id, false);
  ok(!lose.reward && lose.state.coins === g.coins && lose.state.wildPending!.length === 2, 'losing means it runs off with nothing');
  ok(Wd.letGo(g, w.id).wildPending!.length === 2, 'you can let a wild pet go');
}
// Sky Tower
{
  const g = { ...t, tower: undefined, chests: [], items: {} } as GameState;
  const tw = Tw.towerOf(g);
  ok(tw.floor === 0 && Tw.canClimb(g).ok, 'a fresh tower starts at floor 0');
  ok(Tw.themeFor('2026-11-16').id !== Tw.themeFor('2026-11-23').id, 'the tower theme changes every week');
  ok(Tw.floorTeam(g, 1).length === 2 && Tw.floorTeam(g, 5).length === 3 && JSON.stringify(Tw.floorTeam(g, 5)) === JSON.stringify(Tw.floorTeam(g, 5)), 'floors have fixed themed teams (2 pets low, 3 higher)');
  ok(Tw.floorTeam(g, 10)[0].nickname.startsWith('Boss'), 'floor 10 has a boss');
  let r = Tw.finishFloor(g, true);
  ok(r.state.tower!.floor === 1 && !!r.state.tower!.choose && r.coins === Tw.coinsFor(1), 'clearing a floor pays coins and offers a blessing');
  ok(Tw.blessingChoices(r.state).length === 3 && Tw.blessingChoices(r.state)[0].id === 'heal', 'three blessings to pick from, healing always one of them');
  let g2 = Tw.chooseBlessing(r.state, 'surge');
  ok(!g2.tower!.choose && g2.tower!.blessings.includes('surge'), 'picking a blessing keeps it for the week');
  const b0 = B.startBattle([g.pets[0]], Tw.floorTeam(g, 2));
  ok(Tw.bless(b0, ['surge']).mine[0].stats.atk > b0.mine[0].stats.atk, 'Power Surge raises attack');
  g2 = { ...g2, tower: { ...g2.tower!, floor: 2 } };
  r = Tw.finishFloor(g2, true);
  ok(r.chest === 'bronze' && r.state.chests.length === 1, 'floor 3 gives a Bronze chest');
  const healed = Tw.chooseBlessing(Hp.setHp(r.state, r.state.pets[0].id, 20), 'heal');
  ok(Hp.hpPct(healed.pets[0]) === 50, 'Second Wind heals 30%');
  const lost = Tw.finishFloor(healed, false);
  ok(lost.state.tower!.floor === 3 && !Tw.canClimb(lost.state).ok, 'losing ends the climb for today but keeps your floor');
  const nd = A.nextDay(lost.state);
  ok(Tw.towerOf(nd).restDay !== A.todayKey(nd), 'the rest is over the next day');
  const top = Tw.finishFloor({ ...healed, tower: { ...healed.tower!, floor: 9 } }, true);
  ok(top.chest === 'rainbow' && top.crystals === 2 && !top.state.tower!.choose && !Tw.canClimb(top.state).ok, 'the boss gives a Rainbow Chest and crystals, and the tower is done');
}

console.log('\nEgg basket');
{
  const base = newGame();
  const full = { ...base, eggs: Array.from({ length: A.EGG_BASKET }, (_, i) => ({ ...A.newEgg(base, 'common'), id: `b${i}` })) };
  ok(A.basketFull(full), `the basket holds ${A.EGG_BASKET}`);
  ok(A.EGG_BASKET === 12, 'the basket holds 12 eggs');
  const r = A.addEgg(full, 'epic');
  const ov = r.state.eggs.find((e) => e.overflow)!;
  ok(r.overflow && ov?.rarity === 'epic' && A.basketCount(r.state) === 12 && r.state.coins === full.coins, 'a new egg in a full basket waits (no coins, nothing lost)');
  ok(A.incubate({ ...r.state, incubatorSlots: 4 }, ov.id).eggs.find((e) => e.id === ov.id)!.incubating === false, 'a waiting egg can\'t go in an incubator');
  const pet = { ...r.state, pets: [{ id: 'pp', speciesId: 'p01', nickname: 'P', xp: 0, shiny: false } as any], activePetId: 'pp' };
  const left = A.leaveEgg(pet, 'b0')!;
  ok(!left.state.eggs.some((e) => e.id === 'b0') && !left.state.eggs.some((e) => e.overflow) && A.basketCount(left.state) === 12 && left.state.eggs.some((e) => e.id === ov.id), 'leaving a basket egg moves the waiting egg in');
  ok(left.xp === A.LEAVE_XP.common && left.state.pets[0].xp === A.LEAVE_XP.common, 'leaving an egg gives the active pet XP');
  const leftNew = A.leaveEgg(pet, ov.id)!;
  ok(!leftNew.state.eggs.some((e) => e.id === ov.id) && A.basketCount(leftNew.state) === 12 && leftNew.xp === A.LEAVE_XP.epic, 'you can leave the new egg itself');
  let many = full as GameState;
  for (let i = 0; i < 5; i++) many = A.addEgg(many, 'rare').state;
  ok(A.overflowEggs(many).length === A.MAX_OVERFLOW, `up to ${A.MAX_OVERFLOW} eggs can wait`);
  const inc = { ...full, eggs: full.eggs.map((e, i) => (i === 0 ? { ...e, incubating: true } : e)) };
  ok(!A.basketFull(inc) && !A.addEgg(inc, 'common').overflow, 'eggs in an incubator do not count toward the basket');
  let saw = false;
  for (let i = 0; i < 40 && !saw; i++) {
    const g = A.grantChest(full, 'silver', 'test');
    const o = A.openChestById(g, g.chests[g.chests.length - 1].id)!;
    if (o.result.basketFull) saw = !!o.result.eggRarity && o.state.eggs.some((e) => e.overflow);
  }
  ok(saw, 'a Silver chest opened with a full basket still shows its egg, which waits');
  ok(stepsToHatch('common') === 3 * 1300 && stepsToHatch('legendary') === 25 * 1300, 'eggs take longer to hatch (Common 3 km, Legendary 25 km)');
  ok(CHESTS.bronze.eggChance === 10, 'Bronze chests have a 10% egg chance');
}
{
  const Pw2 = require('../src/game/powerups');
  const g = { ...newGame(), items: { [Pw2.CRYSTAL]: 5, 'Moon Mochi': 1 } };
  const t = C.treat(g);
  ok(t.items[Pw2.CRYSTAL] === 5 && t.items['Moon Mochi'] === 0, 'Treat uses a trinket, never a Training Crystal');
  ok(C.trinketCount({ ...newGame(), items: { [Pw2.CRYSTAL]: 3 } }) === 0 && C.treat({ ...newGame(), items: { [Pw2.CRYSTAL]: 3 } }).items[Pw2.CRYSTAL] === 3, 'crystals alone do not count as treats');
}
{
  // Trade requests: friends' cards carry pet ids and trip flags; the asked-for pet is a small snapshot.
  const mk = (id: string, nickname: string) => ({ id, speciesId: 'p01', nickname, xp: 400, shiny: false, hatchedOn: '2026-11-01' }) as any;
  let g: GameState = { ...newGame(), pets: [mk('pA', 'Ace'), mk('pB', 'Bun'), mk('pC', 'Cog')], activePetId: 'pA' };
  g = { ...g, expedition: { petId: 'pC', placeId: 'meadow', startedAt: Date.now(), startSteps: 0 } as any };
  const card = buildCard(g);
  ok(card.team.every((p) => !!p.id), 'friend cards include each pet id');
  ok(card.team.find((p) => p.id === 'pC')?.away === true && !card.team.find((p) => p.id === 'pB')?.away, 'a pet on a trip shows as away on the card');
  const want = T.toWantPet(card.team.find((p) => p.id === 'pB')!)!;
  ok(want.id === 'pB' && JSON.stringify(want).length < 600 && !(want as any).moves, 'the asked-for pet is a small snapshot that fits the trade check');
  ok(T.toWantPet({ speciesId: 'p01', nickname: 'Old', xp: 1, shiny: false }) === null, 'pets on old cards (no id) cannot be asked for');
  const busy = new Set<string>();
  ok(T.canGive(g, g.activePetId!, busy).ok, 'you can give your active pet when a friend asks for it');
  ok(!T.canGive(g, 'pC', busy).ok && !T.canOffer(g, 'pC', busy).ok, 'a pet on a trip cannot be traded');
  ok(!T.canGive(g, 'pB', new Set(['pB'])).ok, 'a pet already in another trade cannot be given');
  ok(!T.canGive({ ...g, pets: [g.pets[0]] }, g.pets[0].id, busy).ok, 'you cannot give away your only pet');
  // Accepting completes the swap through the usual path: the asker gets the friend's pet.
  const got = T.applyTrade(g, 'req1', 'pB', { id: 'x9', speciesId: 'p15', nickname: 'Kitsune', xp: 5000, shiny: false });
  ok(!!got && !got.state.pets.some((p) => p.id === 'pB') && got.state.pets.some((p) => p.speciesId === 'p15'), 'an accepted request swaps the pets');
}
{
  // Trained pets arrive as trained: points, food boosts and moves travel with them (checked).
  const mk = { id: 'tA', speciesId: 'p15', nickname: 'Foxy', xp: 5000, shiny: false, hatchedOn: '2026-11-01', train: { atk: 3, spd: 2 }, foodBoost: { hp: 2.5 }, moves: ['beam', 'tackle'] } as any;
  const tp = T.toTradePet(mk);
  ok(JSON.stringify(tp).length < 600, 'a trained pet still fits the trade size check');
  const g: GameState = { ...newGame(), pets: [{ id: 'm1', speciesId: 'p01', nickname: 'Mine', xp: 10, shiny: false, hatchedOn: '' } as any, { id: 'm2', speciesId: 'p01', nickname: 'Two', xp: 10, shiny: false, hatchedOn: '' } as any], activePetId: 'm1' };
  const r = T.applyTrade(g, 'tt1', 'm2', tp)!;
  ok(r.received.train?.atk === 3 && r.received.train?.spd === 2, 'training points stay with a traded pet');
  ok(r.received.foodBoost?.hp === 2.5 && r.received.moves?.join() === 'beam,tackle', 'food boosts and chosen moves stay with a traded pet');
  ok(St.statsFor(r.received).atk === St.statsFor(mk).atk, 'a traded pet has the same stats it had before');
  const cheat = T.applyTrade(g, 'tt2', 'm2', { ...tp, xp: 0, train: { atk: 50 }, foodBoost: { atk: 999 }, moves: ['eclipse'] })!;
  ok(!cheat.received.train && (cheat.received.foodBoost?.atk ?? 0) <= 10 && !cheat.received.moves, 'a traded pet cannot arrive with more training, boosts or moves than it could have');
}
{
  // New player intro: starter egg odds, hatching, age check, goals, unlocks.
  let seed = 42; const rng = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x80000000);
  const n = 20000; const count: Record<string, number> = {}; let skins = 0;
  for (let i = 0; i < n; i++) { const e = In.rollStarterEgg(rng); count[e.rarity] = (count[e.rarity] ?? 0) + 1; if (e.skin) skins++; }
  ok(Math.abs(count.common / n - 0.85) < 0.015 && Math.abs((count.uncommon ?? 0) / n - 0.12) < 0.01 && Math.abs((count.rare ?? 0) / n - 0.03) < 0.006, 'starter eggs: 85% common, 12% uncommon, 3% rare');
  ok(Math.abs(skins / n - 0.09) < 0.008 && !count.epic && !count.legendary, 'starter skins about 9% (Ink 5, Silver 3, Gold 1), never epic or legendary');
  const h = In.hatchStarter(newGame(), { rarity: 'uncommon', skin: 'gold' }, rng);
  ok(h.state.pets.length === 1 && h.state.activePetId === h.pet.id && h.pet.skin === 'gold' && h.state.chests.length === 1 && !!h.state.onboard?.hatched, 'hatching the starter gives an active pet with its skin and a welcome chest');
  const yr = new Date().getFullYear();
  ok(In.tooYoung(yr - 12) && !In.tooYoung(yr - 13) && !In.tooYoung(yr - 30), 'under 13 by year is turned away; 13 and up can play');
  ok(In.suggestGoal(4700) === 5200 && In.suggestGoal(10000) === 11000 && In.suggestGoal(0) === In.ACTIVITY_GOAL.low, 'suggested goal is a little above the 4-week average');
  // Personal goals carry into today's quests; past days keep the goals they had.
  const g: GameState = { ...h.state, goals: { steps: 5200, water: 8 } };
  ok(dailyQuests(A.today(g))[0].label === 'Walk 5,200 steps', 'today’s walking quest uses your own goal');
  const walked = A.addSteps(g, 5200);
  ok(dailyQuests(A.today(walked))[0].done && A.today(walked).stepGoal === 5200, 'reaching your own goal finishes the quest, and the day remembers it');
  ok(dailyQuests({ ...A.today(newGame()), stepGoal: undefined, waterGoal: undefined, steps: 8000, water: 6 })[1].done, 'old days keep the old 8,000 / 6 glass goals');
  // Weekly goal: up after a strong week, down after a slow one.
  const monday = new Date(2026, 10, 16, 9);
  const key = (o: number) => { const d = new Date(monday); d.setDate(d.getDate() + o); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const weekOf = (steps: number) => Object.fromEntries(Array.from({ length: 7 }, (_, i) => [key(-1 - i), { ...A.today(newGame()), steps, stepGoal: 6000 }]));
  const base: GameState = { ...newGame(), goals: { steps: 6000, water: 8, auto: true, week: '2026-11-09' } };
  ok(In.adjustGoal({ ...base, days: weekOf(7000) }, monday, key).goals!.steps === 6300, 'a strong week raises the goal about 5%');
  ok(In.adjustGoal({ ...base, days: weekOf(1000) }, monday, key).goals!.steps === 5700, 'a slow week lowers it about 5%');
  ok(In.adjustGoal(In.adjustGoal({ ...base, days: weekOf(7000) }, monday, key), monday, key).goals!.steps === 6300, 'the goal changes only once a week');
  // Unlocks: new players open things one at a time; older saves keep everything.
  const fresh = h.state;
  ok(Un.unlocked(fresh, 'trips') && Un.unlocked(fresh, 'battles') && Un.unlocked(fresh, 'breeding') && !Un.newUnlock(fresh), 'everything is open from the start');
  const lv3 = { ...fresh, account: { floor: 2, rewarded: 1 } }; // account level 2
  ok(!Un.levelMoment(fresh) && !Un.levelMoment(Un.markLevelShown(fresh)), 'no level-up pop-up until something new is reached');
  const lv7 = { ...Un.markLevelShown(fresh, 5), account: { floor: 6, rewarded: 1 } };
  ok(!Un.levelMoment(Un.markLevelShown(lv7, 7)), 'each level only pops up once');
  const old = A.cleanSave({ ...newGame(), pets: [{ id: 'x', speciesId: 'p01', nickname: 'Old', xp: 0, shiny: false, hatchedOn: '' } as any], activePetId: 'x' });
  ok(!!old.onboard?.legacy && Un.unlocked(old, 'breeding') && !Un.newUnlock(old) && In.needsIntro(old), 'older saves keep everything open and only get the quick setup');
}
// Starter boost: double habit coins until level 6
{
  const lowLv = { ...R, coins: 0, days: {}, pets: R.pets.map((p) => ({ ...p, xp: 0 })) };
  const a1 = A.updateToday(lowLv, (d) => ({ ...d, steps: 4000 }));
  ok(lowLv.pets.length > 0 && A.starterBoost(lowLv), 'new players get the starter boost');
  const big = { ...lowLv, pets: lowLv.pets.map((p) => ({ ...p, xp: 99999 })) };
  const a2 = A.updateToday(big, (d) => ({ ...d, steps: 4000 }));
  ok(!A.starterBoost(big) && a2.coins > 0 && a1.coins === a2.coins * 2, 'starter boost doubles habit coins, then ends');
}
// Dyes: dye days, buying and using
{
  const Dy = require('../src/game/dyes');
  let days = 0, rare = 0;
  for (let i = 0; i < 3000; i++) { const d = Dy.dyeOfDay(`2027-01-${i}`); if (d) { days++; if (d.rarity !== 'common' && d.rarity !== 'uncommon') rare++; } }
  ok(Math.abs(days / 3000 - 1 / 3) < 0.03, `about 1 day in 3 is a dye day (${(days / 30).toFixed(1)}%)`);
  ok(Math.abs(rare / days - 0.34) < 0.05, 'about a third of shop dyes are rare or better');
  ok(!Dy.DYES.some((d: any) => ['silver', 'gold'].includes(d.skin)), 'Silver and Gold stay hatch-only');
  ok(Dy.dyeOf('rainbow')?.rarity === 'mythic' && Dy.DYE_PRICE.mythic > Dy.DYE_PRICE.legendary && Dy.WHEEL_DYE_ODDS.mythic === 0, 'Rainbow is a pricey Mythic dye, never a normal Wheel dye');
  let day = ''; for (let i = 0; i < 50 && !day; i++) if (Dy.dyeOfDay(`2027-02-${i}`)) day = `2027-02-${i}`;
  const d = Dy.dyeOfDay(day);
  const base = { ...R, coins: 20000, items: {}, boughtDye: undefined };
  const b = Dy.buyDye(base, day);
  ok(b.ok && b.state.coins === 20000 - Dy.DYE_PRICE[d.rarity] && Dy.dyesOwned(b.state, d.skin) === 1, 'buying the day’s dye costs its rarity price');
  ok(!Dy.buyDye(b.state, day).ok, 'one dye per dye day');
  const pet = b.state.pets[0];
  const u = Dy.useDye(b.state, pet.id, d.skin);
  ok(u.ok && u.state.pets[0].skin === d.skin && Dy.dyesOwned(u.state, d.skin) === 0 && u.state.skinDex[`${pet.speciesId}:${d.skin}`], 'using a dye gives the pet that skin for good and logs it');
}
// Pet wishes were retired
{
  const Wi = require('../src/game/wishes');
  ok(Wi.wishPlan('2027-03-01', 'pet').length === 0 && !Wi.activeWish({ ...R, dayOffset: 1 } as any), 'no wishes any more');
}
// Power hour payout
{
  const base: any = { ...R };
  const xpOf = (st: any) => st.pets.find((p: any) => p.id === st.activePetId)?.xp ?? 0;
  const t1 = A.payPowerHour(base, 1, 2500, '2027-01-05');
  const t3 = A.payPowerHour(base, 3, 2500, '2027-01-05');
  ok(xpOf(t1) - xpOf(base) === 25 && t1.coins === base.coins && t1.chests.length === base.chests.length, 'power hour tier 1: the extra step XP');
  ok(t3.coins === base.coins + 100 && t3.chests.length === base.chests.length + 1, 'tier 3 adds coins and a Silver chest');
}

// Frost Egg upgrade after re-ranking
{
  const RR = require('../src/game/raid');
  let g: any = RR.addTitanEgg({ ...R, eggs: [], eventEggs: {} }, 'bronze');
  const up = RR.upgradeTitanEgg(g, 'gold');
  ok(up.eggs.length === 1 && up.eggs[0].titan === 'gold' && up.eventEggs.frost26 === 'gold', 'a bronze Frost Egg upgrades to gold in place');
  ok(eggSteps(up.eggs[0]) === Math.round(stepsToHatch('epic') / 2), 'Frost Eggs hatch in half the steps');
  ok(RR.upgradeTitanEgg(up, 'silver') === up && !RR.isTierUpgrade('gold', 'bronze'), 'never downgrades');
  const hatched = { ...g, eggs: [] };
  ok(RR.upgradeTitanEgg(hatched, 'gold').eggs.length === 1, 'already hatched: the better egg is added');
}

// Lucky Wheel
{
  const Wh = require('../src/game/wheel');
  ok(Math.abs(Wh.SLOTS.reduce((a: number, b: any) => a + b.odds, 0) - 100) < 1e-9, 'wheel odds add up to 100');
  ok(Wh.SLOTS.length === 16 && Wh.SLOTS.filter((x: any) => x.jackpot).length === 1 && Wh.JACKPOT_COINS === 9999, 'a 16-slice wheel with one jackpot');
  let g = { ...R, wheel: undefined } as any;
  g = A.updateToday(g, (d: any) => ({ ...d, steps: 0, water: 0, sleepHours: 0 }));
  ok(Wh.spinsLeft(g) === 0 && !Wh.spin(g), 'no spin until the 3 habits are done');
  g = A.updateToday(g, (d: any) => ({ ...d, steps: 20000, water: 20, sleepHours: 8 }));
  ok(Wh.spinsLeft(g) === 1, 'finishing the habits earns one spin');
  let seed = 3; const rq = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const r = Wh.spin(g, rq);
  ok(!!r && Wh.spinsLeft(r.state) === 0 && r.state.wheel.used === 1, 'one spin a day');
  const counts: Record<string, number> = {};
  for (let i = 0; i < 4000; i++) { const x = Wh.spin(g, rq); counts[x.prize.kind] = (counts[x.prize.kind] ?? 0) + 1; }
  ok(Math.abs((counts.dye ?? 0) / 4000 - 0.06) < 0.015 && Math.abs((counts.egg ?? 0) / 4000 - 0.03) < 0.012, 'dyes about 6%, eggs about 3%');
  { let gotCoins = false, gotRainbow = false;
    for (let i = 0; i < 60000 && !(gotCoins && gotRainbow); i++) { const x = Wh.spin(g, rq); if (x.slot === Wh.SLOTS.findIndex((q: any) => q.jackpot)) { if (x.prize.kind === 'coins' && x.prize.coins === 9999 && x.prize.jackpot) gotCoins = true; if (x.prize.kind === 'dye' && x.prize.dye.skin === 'rainbow' && x.prize.jackpot) gotRainbow = true; } }
    ok(gotCoins && gotRainbow, 'the jackpot is 9,999 coins or a Rainbow Dye');
    ok(Wh.SLOTS.find((q: any) => q.jackpot).odds <= 0.1, 'the jackpot is very rare (1 in 1,000)'); }
  let gotDye = false, gotEgg = false;
  for (let i = 0; i < 400 && !(gotDye && gotEgg); i++) { const x = Wh.spin(g, rq); if (x.prize.kind === 'dye') gotDye = Object.keys(x.state.items).some((k) => k.endsWith(' Dye')); if (x.prize.kind === 'egg') gotEgg = x.state.eggs.length > g.eggs.length || x.state.coins > g.coins; }
  ok(gotDye && gotEgg, 'dye and egg prizes land in the Bag and the Eggs tab');
}

// Rainbow Chest: super rare, always Epic or Legendary
{
  const L = require('../src/game/loot');
  const A2 = require('../src/game/actions');
  let ok2 = true;
  for (let i = 0; i < 300; i++) { const r = L.openChest('rainbow'); if (!r.eggRarity || !['epic', 'legendary'].includes(r.eggRarity) || r.coins < 500) ok2 = false; }
  ok(ok2, 'Rainbow Chests always hold an Epic or Legendary egg and 500+ coins');
  const base = require('../src/game/seed').newGame();
  if (base) {
    let ups = 0, n = 4000;
    for (let i = 0; i < n; i++) {
      const s0 = { ...base, chests: [{ id: 'g', kind: 'gold', from: 'test' }], eggs: [] };
      const r = A2.openChestById(s0, 'g');
      if (r.result.upgraded) ups++;
    }
    ok(Math.abs(ups / n - 1 / 40) < 0.012, `about 1 in 40 Gold chests turn into a Rainbow Chest (${(ups / n * 100).toFixed(1)}%)`);
    const s1 = { ...base, chests: [{ id: 'r', kind: 'rainbow', from: 'test' }], eggs: [] };
    const o = A2.openChestById(s1, 'r');
    ok(o.result.crystals >= 2 && o.result.potions.full === 1, 'Rainbow Chests give 2-3 crystals and a Full Potion');
  }
}

// Rainbow Chests can't be farmed: one per source per period
{
  const A3 = require('../src/game/actions');
  const g0 = require('../src/game/seed').newGame();
  const a1 = A3.grantRainbow(g0, 'tower', '2027-01-04', 'top');
  const a2 = A3.grantRainbow(a1.state, 'tower', '2027-01-04', 'top again');
  ok(a1.kind === 'rainbow' && a2.kind === 'gold' && a2.state.chests.filter((c: any) => c.kind === 'rainbow').length === 1, 'the tower gives one Rainbow Chest a week (a repeat gives Gold)');
  const a3 = A3.grantRainbow(a2.state, 'tower', '2027-01-11', 'next week');
  ok(a3.kind === 'rainbow', 'a new tower week can give another');
  let ups = 0;
  let st = { ...g0, eggs: [] };
  for (let i = 0; i < 400; i++) { st = { ...st, chests: [{ id: 'g' + i, kind: 'gold', reason: 't' }] }; const r = A3.openChestById(st, 'g' + i); if (r.result.upgraded) ups++; st = r.state; }
  ok(ups <= 1, `lucky Gold chests turn Rainbow at most once a week (${ups})`);
}

// Choosing who goes in after a faint
{
  const B2 = require('../src/game/battle');
  const mk = (id: string, sp: string) => ({ id, speciesId: sp, nickname: id, xp: 5000 });
  let b = B2.startBattle([mk('a', 'p01'), mk('b', 'p02'), mk('c', 'p03')], [mk('x', 'p04'), mk('y', 'p05')]);
  b = { ...b, mine: b.mine.map((f: any, i: number) => (i === 0 ? { ...f, hp: 1 } : f)) };
  let guard = 0;
  while (!b.over && b.mine[0].hp > 0 && guard++ < 20) { const fr = B2.playTurn(b, { type: 'move', moveId: b.mine[0].moves[0].id }, B2.aiAction(b, 'them')); b = fr[fr.length - 1].battle; }
  ok((b.choose ?? []).includes('me') && b.mi === 1, 'after a faint with 2 pets left, you get to choose (next in line shows for now)');
  const fr2 = B2.playTurn(b, { type: 'move', moveId: b.mine[2].moves[0].id, lead: 2 }, B2.aiAction(b, 'them'));
  ok(fr2[0].event.kind === 'switch' && fr2[0].battle.mi === 2 && !fr2[fr2.length - 1].battle.choose?.includes('me'), 'the pet you pick goes in for free before the turn');
}

// Short numbers for tight spots
{
  const { shortNumber } = require('../src/lib/shortNumber');
  ok(shortNumber(999) === '999' && shortNumber(1500) === '1.5K' && shortNumber(10000) === '10K' && shortNumber(12500) === '12.5K' && shortNumber(1234567) === '1.23M' && shortNumber(1250) === '1.25K' && shortNumber(1100) === '1.1K' && shortNumber(12345) === '12.34K' && shortNumber(3e9) === '3B' && shortNumber(999999) === '999.9K', 'big numbers shorten to K, M and B');
}

// Potions during a trip
{
  const Ex2: any = Ex;
  const H2: any = Hp;
  const g0 = require('../src/game/seed').newGame();
  const pet = { id: 'tp1', speciesId: 'p01', nickname: 'Tripper', xp: 900, hpPct: 4, shiny: false, hatchedOn: '' } as any;
  let g = { ...g0, pets: [pet], activePetId: 'tp1' };
  g = H2.addPotions(g, 'full', 2);
  const place = Ex2.PLACE_BY_ID.caves;
  let started = null as any;
  for (let i = 0; i < 200 && !started; i++) { const t0 = 1_800_000_000_000 + i * 7777; const st = Ex2.start(g, pet.id, place.id, t0); if (st.expedition?.koAt) started = { st, t0 }; }
  if (started) {
    const before = started.st.expedition.koAt;
    const r = Ex2.tripPotion(started.st, 'full', started.t0 + 1000);
    ok(r.ok && r.healed > 0 && H2.potionsOf(r.state, 'full') === 1, 'a potion on a trip heals now and uses one potion');
    ok(!r.state.expedition.koAt || r.state.expedition.koAt >= before, 'after a potion the pet goes at least as far as before');
  } else ok(true, 'a potion on a trip (no knock-out trip found to test)');
  const none = Ex2.tripPotion(g, 'small');
  ok(!none.ok, 'no potion without a trip');
}

{
  // Natures: the favored stat grows faster every level, and the gap widens with level.
  const base = { speciesId: 'p15', ivs: { hp: 7, atk: 7, def: 7, spd: 7 } };
  const lo = St.natureBonus({ ...base, xp: 0, personality: 'swift' });
  const hi = St.natureBonus({ ...base, xp: 20000, personality: 'swift' });
  ok(!!lo && !!hi && lo.stat === 'spd' && hi.amount > lo.amount && hi.amount >= 5, 'Swift speed bonus grows with level');
  const sw = St.statsFor({ ...base, xp: 20000, personality: 'swift' });
  const ge = St.statsFor({ ...base, xp: 20000, personality: 'gentle' });
  ok(sw.spd > ge.spd && sw.atk === ge.atk && sw.hp === ge.hp, 'Swift only changes Speed');
  ok(St.natureBonus({ ...base, xp: 20000, personality: 'lucky' }) === null, 'Lucky has no stat bonus');
}

/* ---------- Battle rework: 9 types, new moves, signatures ---------- */
{
  const fixed = (v: number) => () => v;
  const sp = (el: string, rarity = 'common') => SPECIES.find((x) => x.element === el && (rarity === 'any' || x.rarity === rarity))!.id;
  const pet = (id: string, lv = 15, extra: Partial<B.PetLike> = {}): B.PetLike => ({ id: 'x' + id + lv, speciesId: id, nickname: id, xp: 25 * lv * (lv - 1), shiny: false, ...extra });
  const all = Object.values(St.MOVES);
  ok(all.every((m) => m.element === 'normal' || Object.keys(B.BEATS).includes(m.element)), 'every move has a real type');
  ok(SPECIES.every((x) => St.learnset(x.id).length >= 8), 'every pet can learn at least 8 moves');
  ok(SPECIES.every((x) => St.equippedMoves({ speciesId: x.id, xp: 25 * 15 * 14 }).length === 4), 'every pet brings 4 moves at level 15');
  ok(St.equippedMoves({ speciesId: sp('tide'), xp: 0, moves: ['bogus'] }).length >= 1, 'unknown saved moves fall back to a default kit');
  const sigs = SPECIES.filter((x) => x.rarity === 'epic' || x.rarity === 'legendary');
  ok(sigs.every((x) => St.SIGNATURES[x.id]?.signature), 'every Epic and Legendary pet has a signature move');
  ok(SPECIES.filter((x) => x.rarity !== 'epic' && x.rarity !== 'legendary').every((x) => !St.SIGNATURES[x.id]), 'other pets have no signature');
  // Signature: free, once per battle.
  const kit = pet('p15');
  let b = B.startBattle([kit], [pet(sp('tide'), 15)]);
  ok(B.active(b, 'me').sig?.id === 'sig_p15' && B.allMoves(B.active(b, 'me')).some((m) => m.signature), 'Kitsune brings Nine-Tail Fire');
  let fr = B.playTurn(b, { type: 'move', moveId: 'sig_p15' }, { type: 'move', moveId: 'tackle' }, fixed(0.5));
  b = fr[fr.length - 1].battle;
  ok(B.active(b, 'me').sigUsed === true && !B.allMoves(B.active(b, 'me')).some((m) => m.signature), 'a signature move works once per battle');
  // Splash hits the bench.
  b = B.startBattle([kit], [pet(sp('tide'), 30), pet(sp('ember'), 30)]);
  const benchHp = b.theirs[1].hp;
  fr = B.playTurn(b, { type: 'move', moveId: 'sig_p15' }, { type: 'move', moveId: 'tackle' }, fixed(0.5));
  ok(fr[fr.length - 1].battle.theirs[1].hp < benchHp, 'Nine-Tail Fire also hits the bench');
  // Poison: hurts every turn, cured by switching.
  b = B.startBattle([pet(sp('tide'), 20), pet(sp('ember'), 20)], [pet(sp('toxic'), 20)]);
  b.mine[0].status = { type: 'poison', turns: 99 };
  const hp0 = b.mine[0].hp;
  fr = B.playTurn(b, { type: 'move', moveId: 'focus' }, { type: 'move', moveId: 'focus' }, fixed(0.5));
  b = fr[fr.length - 1].battle;
  ok(b.mine[0].hp < hp0 && b.mine[0].status?.type === 'poison', 'poison hurts each turn and stays');
  fr = B.playTurn(b, { type: 'switch', index: 1 }, { type: 'move', moveId: 'focus' }, fixed(0.5));
  ok(!fr[fr.length - 1].battle.mine[0].status, 'switching out cures poison');
  // Guard cuts damage; super effective doubles it.
  const hit = (foeId: string, moveId: string, guard = false) => {
    const bb = B.startBattle([pet(sp('stone'), 20)], [pet(foeId, 20)]);
    bb.mine[0].energy = 5;
    if (guard) bb.theirs[0].buffs.guard = 2;
    const f = B.playTurn(bb, { type: 'move', moveId }, { type: 'move', moveId: 'focus' }, fixed(0.5)).find((x) => x.event.kind === 'move' && x.event.side === 'me');
    return f?.event.damage ?? 0;
  };
  const sameStats = SPECIES.find((x) => x.element === 'spark' && x.rarity === 'common')!.id;
  ok(hit(sameStats, 'pebble', true) < hit(sameStats, 'pebble'), 'Guard means less damage');
  const fe = B.startBattle([pet(sp('stone'), 20)], [pet(sp('spark'), 20)]);
  const fx = B.playTurn(fe, { type: 'move', moveId: 'pebble' }, { type: 'move', moveId: 'focus' }, fixed(0.5)).find((x) => x.event.side === 'me' && x.event.kind === 'move');
  ok(fx?.event.effect === 2 && /Super effective/.test(fx.event.text), 'Stone is super effective on Spark');
  // Stun can cost a turn; chill slows.
  b = B.startBattle([pet(sp('spark'), 20)], [pet(sp('frost'), 20)]);
  b.mine[0].status = { type: 'stun', turns: 2 };
  fr = B.playTurn(b, { type: 'move', moveId: 'tackle' }, { type: 'move', moveId: 'focus' }, fixed(0.1));
  ok(fr.some((x) => x.event.side === 'me' && x.event.kind === 'doze'), 'a stunned pet can lose its turn');
  const day = { steps: 0, sleepHours: 0, water: 0, workoutMinutes: 30, meals: [], mindfulMin: 10, rings: { move: 1, exercise: 1, stand: 1 } } as any;
  // Habit XP is the same whatever the type.
  ok((['flower', 'tide', 'ember', 'moon', 'stone', 'spark', 'frost', 'wind', 'toxic'] as const).every((e) => scoreDay(day, e).total === scoreDay(day).total), 'habit XP is the same for every type');
  ok(Tw.THEMES.length === 9 && Tw.THEMES.every((t) => /hit harder/.test(t.weakTo)), 'a tower for every type');
}

/* ---------- Evening reminders ---------- */
{
  const day = new Date(); day.setHours(12, 0, 0, 0);
  const R = planRemindersFn;
  const base = { ...newGame(), dayOffset: 0, pets: t.pets, activePetId: t.activePetId } as GameState;
  const r = R(base, { now: day.getTime() });
  const ev = r.find((x) => x.id === 'habits-0')!;
  ok(!!ev && new Date(ev.at).getHours() === 19 && /steps/.test(ev.body) && /glass/.test(ev.body), 'the evening check-in says what is left, at 7 pm by default');
  ok(r.every((x) => !/[\u{1F300}-\u{1FAFF}]/u.test(x.title)), 'reminder titles have no emoji');
  const r8 = R({ ...base, reminderPrefs: { hour: 21 } }, { now: day.getTime() });
  ok(new Date(r8.find((x) => x.id === 'habits-0')!.at).getHours() === 21, 'the check-in time can be changed');
  ok(!R({ ...base, reminderPrefs: { evening: false } }, { now: day.getTime() }).some((x) => x.id.startsWith('habits')), 'the evening check-in can be turned off');
}

/* ---------- Trades can't duplicate pets ---------- */
{
  const T2 = T;
  const base = { ...newGame(), pets: [{ id: 'give', speciesId: 'p84', nickname: 'Melon', xp: 100, shiny: false, hatchedOn: '' }, { id: 'keep', speciesId: 'p01', nickname: 'K', xp: 0, shiny: false, hatchedOn: '' }], activePetId: 'give' } as GameState;
  const get = { id: 'theirs', speciesId: 'p47', nickname: 'Fizzle Fish', xp: 0, shiny: false, hatchedOn: '2026-11-16', ivs: { hp: 5, atk: 6, def: 7, spd: 8 } } as any;
  const a1 = T2.applyTrade(base, 'trade-123', 'give', get)!.state;
  const a2 = T2.applyTrade(base, 'trade-123', 'give', get)!.state; // the other phone applies it too
  const m = A.cleanSave(mergeSaves(base, a1, a2));
  ok(m.pets.filter((p) => p.speciesId === 'p47').length === 1 && !m.pets.some((p) => p.id === 'give'), 'a trade applied on two phones gives one pet, not two');
  const dup = { ...base, pets: [...base.pets, { id: 'x1', speciesId: 'p47', nickname: 'F', xp: 0, shiny: false, hatchedOn: '1', ivs: { hp: 1, atk: 2, def: 3, spd: 4 } }, { id: 'x2', speciesId: 'p47', nickname: 'F', xp: 0, shiny: false, hatchedOn: '1', ivs: { hp: 1, atk: 2, def: 3, spd: 4 } }], activePetId: 'x2' } as GameState;
  const cl = A.cleanSave(dup);
  ok(cl.pets.filter((p) => p.speciesId === 'p47').length === 1 && cl.activePetId === 'x2' && !!cl.dupesRemoved?.includes('x1'), 'exact duplicate pets are cleaned up, keeping the active one');
  const back = A.cleanSave(mergeSaves(dup, cl, dup));
  ok(back.pets.filter((p) => p.speciesId === 'p47').length === 1, 'a cleaned-up duplicate does not come back from another device');
}

ok(A.cleanSave({ ...newGame(), items: { 'Tide Shell': 2, 'Tide Taffy': 1, 'Moon Seed': 1 } } as GameState).items['Tide Taffy'] === 3, 'old trinkets become snacks (counts carry over)');
// Multi-pet trades
{
  const MT = { ...TR, pets: [...TR.pets, { id: 'm2', speciesId: 'p03', nickname: 'Two', xp: 10, shiny: false, hatchedOn: '' }, { id: 'm3', speciesId: 'p04', nickname: 'Three', xp: 10, shiny: false, hatchedOn: '' }] } as GameState;
  const others = MT.pets.filter((p) => p.id !== MT.activePetId).map((p) => p.id);
  ok(T.canOfferGroup(MT, others.slice(0, 3), new Set()).ok, 'can offer up to 3 pets together');
  ok(!T.canOfferGroup(MT, [...others, MT.activePetId!].slice(0, 4), new Set()).ok, 'no more than 3 pets per trade');
  ok(!T.canOfferGroup(MT, [MT.activePetId!], new Set()).ok, 'active pet still cannot be offered in a group');
  const small = { ...MT, pets: MT.pets.slice(0, 2), activePetId: MT.pets[0].id } as GameState;
  ok(!T.canOfferGroup(small, [small.pets[1].id, small.pets[0].id], new Set(), { allowActive: small.pets[0].id }).ok, 'you must keep at least one pet');
  const gets: T.TradePet[] = [{ id: 'g1', speciesId: 'p15', nickname: 'A', xp: 100, shiny: false }, { id: 'g2', speciesId: 'p16', nickname: 'B', xp: 100, shiny: false }];
  const give = others.slice(0, 3);
  const m = T.applyTradeMulti(MT, 'mt1', give, gets)!;
  ok(m.state.pets.length === MT.pets.length - 3 + 2 && give.every((id) => !m.state.pets.some((p) => p.id === id)), 'multi trade gives all your pets and gets all theirs');
  ok(m.received.map((p) => p.id).join() === 'tr_mt1,tr_mt1_1', 'multi trade received ids come from the trade');
  const uuid = '3f2a9c1e-7b44-4e0a-9d1c-5a6b7c8d9e0f';
  const mu = T.applyTradeMulti(MT, uuid, give, [...gets, { ...gets[0], id: 'g3' }])!;
  ok(new Set(mu.received.map((p) => p.id)).size === 3 && new Set(mu.state.pets.map((p) => p.id)).size === mu.state.pets.length, 'long trade ids still give each received pet its own id');
  ok(A.cleanSave(mu.state).pets.length === mu.state.pets.length, 'duplicate cleanup keeps every pet from a multi trade');
  ok(new Set(m.state.pets.map((p) => p.id)).size === m.state.pets.length, 'multi trade makes no duplicate ids');
  ok(T.applyTradeMulti(m.state, 'mt1', give, gets) === null, 'a multi trade is applied only once');
  const again = T.applyTradeMulti(MT, 'mt1', give, gets)!;
  ok(again.received.map((p) => p.id).join() === m.received.map((p) => p.id).join(), 'the same trade on two devices gives the same ids');
  ok(m.state.pets.some((p) => p.id === m.state.activePetId), 'active pet is still valid after a multi trade');
  ok(T.applyTradeMulti(MT, 'mt2', give, [{ ...gets[0], speciesId: 'nope' }]) === null, 'bad species aborts the whole trade');
  const epic = T.tradeValue({ id: 'e', speciesId: gets[0].speciesId, nickname: 'x', xp: 0, shiny: false });
  ok(T.groupValue(gets) > epic && T.tradeValue({ id: 'e', speciesId: gets[0].speciesId, nickname: 'x', xp: 0, shiny: false, skin: 'gold' }) > epic, 'trade value grows with more pets and skins');
}
// Apple Watch snapshot and buttons
{
  const base = { ...TR } as GameState;
  const snap = WATCH.watchSnapshot(base, { total: 30000, goal: 100000 });
  ok(snap.v === 1 && !!snap.pet && snap.goal > 0, 'watch snapshot has the sprite and the step goal');
  ok(snap.guild?.label === 'Guild Silver chest' && snap.guild.stepsLeft === 20000, 'watch shows steps to the next guild chest');
  ok(WATCH.watchSnapshot(base, { total: 100000, goal: 100000 }).guild === null, 'no guild goal once Gold is reached');
  ok(['good', 'hungry', 'bored', 'thirsty', 'tired'].includes(snap.status.key), 'watch status is one of the known moods');
  const fed = WATCH.applyWatchAction(base, { id: 'a1', kind: 'feed' });
  ok(WATCH.watchSnapshot(fed).needs.food >= snap.needs.food, 'Feed on the watch fills food');
  const watered = WATCH.applyWatchAction(base, { id: 'a2', kind: 'water' });
  ok(A.today(watered).water > A.today(base).water, '+1 water on the watch logs a glass');
  ok(JSON.parse(JSON.stringify(snap)).status.text.length > 0, 'watch snapshot survives JSON');
}

// Guild steps: Apple Health steps count in full, typed-in steps up to 10,000 a day.
{
  const T2 = Team;
  const base = newGame();
  const k = A.todayKey(base);
  const day = (steps: number, healthSteps?: number) => ({ ...base, days: { [k]: { ...A.today(base), steps, ...(healthSteps !== undefined ? { healthSteps } : {}) } } }) as GameState;
  ok(T2.guildWeekSteps(day(30000)) === 10000, 'typed-in steps count up to 10,000 a day for the guild');
  ok(T2.guildWeekSteps(day(30000, 30000)) === 30000, 'Apple Health steps count in full');
  ok(T2.guildWeekSteps(day(26000, 12000)) === 22000, 'Health steps plus up to 10,000 typed on top');
}
// Account level: earned from playing, never below the starting floor, rewards once per level.
{
  const AA = A;
  const base = newGame();
  const day = { ...A.today(base), steps: 9000, water: 3, sleepHours: 7, stepGoal: 8000 };
  ok(AC.dayXp(day) === 20 + 100 + 90 + 25 + 25, 'a full day earns played + goal + steps + water + sleep XP');
  ok(AC.accountLevelFor(AC.accountXpFor(5)) === 5 && AC.accountLevelFor(AC.accountXpFor(5) - 1) === 4, 'level thresholds line up');
  const old = { ...base, pets: base.pets.map((p) => ({ ...p, xp: 2000 })) };
  const moved = AC.ensureAccount(old);
  ok(AC.accountLevel(moved) >= AC.bestPetLevel(old), 'existing players start at least at their best pet level');
  ok(AA.claimLevelReward(moved).coins === moved.coins, 'switching over pays no pile of coins');
  const up = { ...moved, account: { floor: moved.account!.floor, rewarded: AC.accountLevel(moved) - 2 } };
  const paid = AA.claimLevelReward(up);
  ok(paid.coins === up.coins + 200 && AA.claimLevelReward(paid).coins === paid.coins, 'level-ups pay 100 coins each, only once');
  const traded = { ...moved, pets: moved.pets.map((p) => ({ ...p, xp: 0 })) };
  ok(AC.accountLevel(traded) === AC.accountLevel(moved), 'trading pets away never lowers the account level');
}
// Steps only: water, sleep, exercise, mindful and rings are hidden.
{
  HIDDEN.healthHabits = true;
  const g = newGame();
  const qs = dailyQuests(A.today(g));
  ok(qs.map((q) => q.id).join() === 'walk,trip,garden', 'quests are a walk, sending a sprite out, and the garden');
  const Frq: any = require('../src/game/friendship');
  const hi = Frq.careFriendship({ ...g, pets: [{ id: 'q1', speciesId: 'p01', xp: 0, shiny: false }], activePetId: 'q1' } as any, 'petted', 'q1');
  ok(dailyQuests(A.today(hi)).find((q) => q.id === 'garden')!.done, 'picking up a sprite finishes the garden quest');
  const soaked = A.updateToday(g, (d) => ({ ...d, water: 20, sleepHours: 8, mindfulMin: 30, exerciseMin: 60, rings: { move: 1, exercise: 1, stand: 1 } }));
  const ids = B.habitBuffs(soaked).map((b) => b.id);
  ok(!ids.some((id) => ['rested', 'hydrated', 'trained', 'calm', 'rings'].includes(id)), 'steps only: no water, sleep, exercise, mindful or ring buffs');
  ok(!B.buffInfo(g).some((b) => b.id === 'hydrated' || b.id === 'rested'), 'steps only: the buff list leaves them out');
  { const noon = new Date(2027, 1, 1, 12).getTime(); ok(C.moodFor(A.today(g), noon) !== 'thirsty' && C.moodFor(A.today(g), noon) !== 'sleepy', 'steps only: never thirsty, and not sleepy at noon'); }
  ok(!C.reminders(g).some((r) => r.id === 'water' || r.id === 'sleep'), 'steps only: no water or sleep reminders');
}
// Idle adventure: today's finds are kept as story moments
{
  const Adv = require('../src/game/adventure');
  const WF = require('../src/game/walkFinds');
  const g = A.updateToday(newGame(), (d) => ({ ...d, steps: 5200 }));
  const r = WF.rollWalkFinds(g, true, () => () => 0.01);
  const log = Adv.momentsToday(r.state);
  ok(log.length === r.finds.length && log.length > 0, 'every find today is saved as a moment');
  ok(log.some((m: any) => m.kind === 'coins') && r.state.coins > g.coins, 'walks can turn up coins');
  ok(log.every((m: any) => typeof Adv.momentText(m, 'Miso') === 'string' && Adv.momentText(m, 'Miso').length > 10), 'each moment has a story line');
  ok(Adv.momentText(log[0], 'Miso') === Adv.momentText(log[0], 'Miso'), 'story lines stay the same');
  const r2 = WF.rollWalkFinds(A.updateToday(r.state, (d) => ({ ...d, steps: 6400 })), true, () => () => 0.01);
  ok(Adv.momentsToday(r2.state).length === log.length + r2.finds.length, 'new finds add to the log');
}
// Catching hidden: wild sprites still turn up, but only to battle. They head home after the fight.
{
  const W: any = require('../src/game/walkFinds');
  const Wi: any = require('../src/game/wild');
  const g0 = { ...t, wildPending: [], walkFinds: undefined, days: {} } as GameState;
  HIDDEN.catching = true;
  let found: GameState | null = null;
  for (let d = 0; d < 60 && !found; d++) {
    const r = W.rollWalkFinds(A.addSteps({ ...g0, pets: [{ ...g0.pets[0], id: 'h' + d }] }, 10000), true).state;
    if (r.wildPending?.length) found = r;
  }
  ok(!!found, 'catching hidden: wild sprites still turn up on walks to battle');
  if (found) {
    const id = found.wildPending![0].id;
    const won = Wi.resolveWild(found, id, true);
    ok(!won.state.wildPending.some((x: any) => x.id === id) && won.reward.coins > 0, 'catching hidden: a win pays out and the sprite heads home');
  }
  HIDDEN.catching = false;
}
// Event stars, steps-only: no water or sleep rows; still up to 7; earlier days keep their old stars.
{
  const Ev: any = require('../src/game/events');
  HIDDEN.healthHabits = true;
  const log: any = { steps: 21000, sleepHours: 8, water: 9, workoutMinutes: 0, meals: [], care: { fed: true, played: 3, treat: true }, bigTrip: true };
  const rows = Ev.dayChecklist(log, '2026-12-06');
  ok(!rows.some((r: any) => r.id === 'water' || r.id === 'sleep'), 'event stars: no water or sleep rows when steps-only');
  ok(rows.reduce((n: number, r: any) => n + r.max, 0) === Ev.TOKENS_PER_DAY, 'event stars: rows still add up to 7 a day');
  ok(Ev.dayChecklist(log, '2026-12-03').some((r: any) => r.id === 'water'), 'event stars: days before the change keep their water and sleep stars');
  HIDDEN.healthHabits = false;
}
// Friendship, trails, buddy, journal
{
  const Fr: any = require('../src/game/friendship');
  const Tr: any = require('../src/game/trails');
  const Jn: any = require('../src/game/journal');
  const W: any = require('../src/game/walkFinds');
  const Cr: any = require('../src/game/care');
  let g = { ...t, wildPending: [], walkFinds: undefined, days: {}, friendDay: undefined, friendUps: [] } as GameState;
  const pid = g.activePetId!;
  const pts = () => g.pets.find((p) => p.id === pid)!.friendship ?? 0;
  for (let i = 0; i < 4; i++) g = Fr.petPet(g);
  ok(pts() === 1 && Fr.pettingLeft(g) === 0, 'carrying or petting gives 1 heart a day');
  ok(Cr.play(g) === g || pts() === 1, 'play no longer gives hearts');
  const coins0 = g.coins, chests0 = g.chests.length;
  g = Fr.addFriendship(g, pid, 40);
  ok(Fr.friendOf(g.pets.find((p) => p.id === pid)!).level === 3 && g.coins === coins0 && (g.friendUps ?? []).length === 2, 'level-ups are perks, not coins, and still celebrate');
  g = Fr.addFriendship(g, pid, 1000);
  ok(Fr.friendOf(g.pets.find((p) => p.id === pid)!).level === 8 && Fr.MAX_FRIEND === 8 && g.chests.length === chests0, 'friendship goes to level 8 with no chests');
  ok(Fr.hasPerk(g.pets.find((p) => p.id === pid), 5) && !Fr.hasPerk({ friendship: 100 }, 5), 'Hang in there! unlocks at level 5');
  ok(Fr.partnerOf({ ...g, partnerId: 'nope' })?.id === g.activePetId && Fr.partnerOf(Fr.setPartner(g, g.pets[0].id))?.id === g.pets[0].id, 'your Partner defaults to your active sprite and can be changed');
  ok(Tr.trailToday(g) === 'meadow', 'the default trail is the Meadow');
  g = Tr.setTrail(g, 'caves');
  ok(Tr.trailToday(g) === 'caves' && g.trailsSeen!.includes('caves'), 'you can pick a trail');
  let w = A.addSteps(g, 10000);
  ok(Tr.setTrail(w, 'beach') === w, 'the trail is set once you reach the first stop');
  const coinsB = w.coins, chestsB = w.chests.length;
  w = W.rollWalkFinds(w, true).state;
  ok(w.walkFinds!.stops === 4 && w.chests.length >= chestsB + 1 && w.coins >= coinsB + 65, 'trail stops pay out at 2,500, 5,000, 7,500 and a Silver chest at 10,000');
  ok((w.pets.find((p) => p.id === pid)!.friendship ?? 0) >= pts() + 5, 'the walk buddy gains friendship every 2,000 steps');
  const nextDay = A.addSteps(A.nextDay(w), 1000);
  const after = W.rollWalkFinds(nextDay, true).state;
  ok(after.journal?.[0]?.day === w.walkFinds!.day && after.journal![0].moments.length > 0, 'yesterday becomes a journal page');
  ok(Jn.stickers(after).find((x: any) => x.id === 'tenk').done, 'the 10,000-step sticker is earned');
}
// Intro first taste: a 500-step egg already warming, given once.
{
  const In: any = require('../src/game/intro');
  const R: any = require('../src/game/rarity');
  const g1 = In.giveFirstEgg(t);
  const egg = g1.eggs[g1.eggs.length - 1];
  ok(egg.incubating && R.eggSteps(egg) === 500 && In.giveFirstEgg(g1) === g1, 'the intro gives one 500-step egg, already warming');
}
// Hatching upgrades: featured sprites, real odds, Hatch all.
{
  const Fe: any = require('../src/game/featured');
  const f = Fe.featuredFor('2026-12-07');
  ok(f.length === 3 && ['uncommon', 'rare', 'epic'].every((r, i) => SPECIES.find((x) => x.id === f[i])!.rarity === r), 'one Uncommon, one Rare and one Epic are featured');
  ok(JSON.stringify(Fe.featuredFor('2026-12-13')) === JSON.stringify(f) && JSON.stringify(Fe.featuredFor('2026-12-14')) !== JSON.stringify(f), 'picks last Monday to Sunday, then change');
  ok(Fe.featuredDaysLeft('2026-12-07') === 7 && Fe.featuredDaysLeft('2026-12-13') === 1, 'days left count down to Sunday');
  const odds = Fe.speciesOdds('rare', f);
  const sum = odds.reduce((n: number, o: any) => n + o.chance, 0);
  const star = odds.find((o: any) => o.featured), plain = odds.find((o: any) => !o.featured);
  ok(Math.abs(sum - 1) < 1e-9 && Math.abs(star.chance / plain.chance - 3) < 1e-9, 'odds add up to 100% and featured sprites are exactly 3x');
  let hits = 0;
  const rng = (() => { let x = 7; return () => ((x = (x * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < 6000; i++) if (Fe.pickHatchSpecies('rare', f, rng).id === star.species.id) hits++;
  ok(Math.abs(hits / 6000 - star.chance) < 0.02, 'hatching follows the shown odds');
  let g: GameState = { ...t, incubatorSlots: 4, eggs: [0, 1, 2, 3].map((i) => ({ id: 'ha' + i, rarity: 'common', stepsWalked: 999999, incubating: i < 3 } as Egg)) };
  const r = A.hatchAll(g);
  ok(r.hatched.length === 3 && r.state.eggs.length === 1 && r.state.pets.length === g.pets.length + 3, 'Hatch all hatches every ready egg and nothing else');
}
// One Adventure: trail fights, forks, the Guardian, harder trails.
{
  const Tr: any = require('../src/game/trails');
  const TF: any = require('../src/game/trailFights');
  const W: any = require('../src/game/walkFinds');
  const HP: any = require('../src/game/hp');
  let g = { ...t, wildPending: [], walkFinds: undefined, days: {}, trail: undefined } as GameState;
  const pid = g.activePetId!;
  g = { ...g, pets: g.pets.map((p) => (p.id === pid ? { ...p, xp: 5000, hpPct: 100 } : p)) };
  ok(TF.planTrailFights('2026-12-07', 'meadow', []).length === 1 && TF.planTrailFights('2026-12-07', 'mountain', []).length === 4, 'each trail has its own number of fights');
  ok(TF.planTrailFights('2026-12-07', 'beach', [{ n: 1, openedAt: 0, choice: 'risky' }]).length === 4, 'a risky fork adds two fights');
  ok(TF.planTrailFights('2026-12-07', 'caves', []).every((f: any) => f.at >= 500 && f.at <= 9500), 'fights are spread through the walk');
  g = Tr.setTrail(g, 'caves');
  let w = A.addSteps(g, 6000);
  const now = 1_800_000_000_000;
  const r1 = W.advanceWalk(w, true, now);
  w = r1.state;
  const fights = (w.walkFinds!.log ?? []).filter((m: any) => m.kind === 'fight');
  ok(fights.length >= 1, 'your buddy fights wild sprites as your steps add up');
  ok(fights.every((m: any) => ['stone', 'toxic'].includes(require('../src/game/species').SPECIES_BY_ID[m.speciesId].element)), 'trail fights use that trail\'s wild sprites');
  ok(HP.hpPct(w.pets.find((p) => p.id === pid)) === (fights[fights.length - 1] as any).hpAfter, 'your buddy keeps the HP it ends on');
  ok(W.advanceWalk(w, true, now).state === w, 'running again changes nothing (no re-rolls)');
  ok((w.walkFinds!.forks ?? []).length === 2 && TF.openFork(w)?.n === 2 && w.walkFinds!.forks!.find((f: any) => f.n === 1)?.choice === 'safe', 'forks open at stops 1 and 2; one already walked past counts as safe');
  const c0 = w.coins;
  let ws = TF.chooseFork(w, 2, 'safe');
  ok(ws.coins === c0 + TF.FORK_SAFE_COINS && !TF.openFork(ws), 'the safe path pays 40 coins');
  ok(TF.chooseFork(ws, 2, 'risky') === ws, 'a fork can only be picked once');
  const wa = W.advanceWalk(w, true, now + TF.FORK_AUTO_MS + 1).state;
  ok(wa.walkFinds!.forks!.find((f: any) => f.n === 2)?.choice === 'safe' && wa.walkFinds!.forks!.find((f: any) => f.n === 2)?.auto, 'an unpicked fork goes safe after an hour');
  const wr = W.advanceWalk(TF.chooseFork(w, 2, 'risky'), true, now).state;
  const before = (w.walkFinds!.log ?? []).filter((m: any) => m.kind === 'fight').length;
  const after = (wr.walkFinds!.log ?? []).filter((m: any) => m.kind === 'fight').length;
  ok(after >= before, 'risky path fights run once the steps reach them');
  // Knocked out: no more fights today.
  let ko = { ...w, pets: w.pets.map((p) => (p.id === pid ? { ...p, hpPct: 0 } : p)) };
  ko = A.addSteps(ko, 4000);
  const kr = W.advanceWalk(ko, true, now).state;
  ok((kr.walkFinds!.log ?? []).filter((m: any) => m.kind === 'fight').length === before, 'a knocked-out buddy doesn\'t fight');
  // Guardian at 10,000.
  let gd = W.advanceWalk(A.addSteps(w, 4000), true, now).state;
  const gu = TF.guardianToday(gd);
  ok(!!gu && !gu.won, 'the Trail Guardian waits at 10,000 steps');
  ok(TF.guardianChestToday(w) === gu!.chest, 'the chest behind the Guardian is known before you reach it');
  const ch = gd.chests.length;
  gd = TF.winGuardian(gd);
  const got = gd.chests.slice(ch).map((c: any) => c.kind);
  ok(got.length === 1 + (gu!.chest ? 1 : 0) && got.includes('gold') && TF.guardianToday(gd).won, 'beating the Guardian gives a Gold chest (plus the chest behind it on some days)');
  ok(TF.winGuardian(gd) === gd, 'the Guardian pays once a day');
  // Force a chest behind the Guardian.
  let gc = W.advanceWalk(A.addSteps(w, 4000), true, now).state;
  gc = { ...gc, walkFinds: { ...gc.walkFinds!, guardian: { ...gc.walkFinds!.guardian!, chest: 'rainbow' } } };
  const gc0 = gc.chests.length;
  gc = TF.winGuardian(gc);
  const gotc = gc.chests.slice(gc0).map((c: any) => c.kind);
  ok(gotc.length === 2 && gotc.includes('gold') && gotc.includes('rainbow'), 'a chest behind the Guardian is yours when you win');
  ok(/rainbow chest was waiting/.test(require("../src/game/adventure").momentText((gc.walkFinds!.log ?? []).find((m: any) => m.kind === "guardian")!, "Miso")), 'the walk log mentions the chest behind the Guardian');
  let hits = 0;
  for (let i = 0; i < 2000; i++) if (TF.guardianChest(require("../src/game/random").seededRng(`gct${i}`))) hits++;
  ok(hits > 560 && hits < 840, `a chest waits behind the Guardian about a third of the time (${hits}/2000)`);
  // Loot climbs with the trail.
  {
    const mk = (trail: string) => { let x: any = { ...gc, trail: { day: gc.walkFinds!.day, id: trail } }; x = { ...x, walkFinds: { ...x.walkFinds, guardian: { ...gc.walkFinds!.guardian, trail, won: false, chest: undefined } } }; return x; };
    const seq = (vals: number[]) => { let i = 0; return () => vals[i++ % vals.length]; };
    const easy = TF.winGuardian(mk('meadow'), seq([0.5]));
    const top = TF.winGuardian(mk('mountain'), seq([0.01]));
    ok(easy.chests.slice(-1)[0].kind === 'gold' && top.chests.some((c: any) => c.kind === 'rainbow'), 'easy trails pay a Gold chest, Moon Mountain a Rainbow one');
    ok(top.coins - mk('mountain').coins === 200 && easy.coins - mk('meadow').coins === 60, 'Guardian coins: 60 on easy trails, 200 on Moon Mountain');
    ok((top.items?.['Training Crystal'] ?? 0) > (mk('mountain').items?.['Training Crystal'] ?? 0), 'harder trails add a Training Crystal');
    const charmsTop = Object.keys(top.items ?? {}).filter((k) => k.startsWith('charm:') && !(mk('mountain').items ?? {})[k]);
    ok(charmsTop.length === 1 && require('../src/game/charms').isRareCharm(charmsTop[0].slice(6)), 'Moon Mountain always gives a rare Move Charm');
    ok(TF.guardianTeam({ ...gc.walkFinds!.guardian, helper: 'p02' }).length === 2 && TF.guardianTeam({ ...gc.walkFinds!.guardian, helper: undefined }).length === 1, 'the Moon Mountain Guardian brings a helper');
    let rb = 0; for (let i = 0; i < 1000; i++) if (TF.guardianChest(require('../src/game/random').seededRng(`m${i}`), 3)) rb++;
    ok(rb > 430 && rb < 570, `a chest waits behind the Moon Mountain Guardian about half the time (${rb}/1000)`);
  }
  ok(require('../src/game/friendship').buddyOf(w)?.id === require('../src/game/friendship').partnerOf(w)?.id, 'your Partner is the one who walks with you');
  // Harder trails need account levels.
  const low = { ...t, xp: 0, days: {} } as GameState;
  ok(!Tr.trailOpen(low, 'shrine') && Tr.setTrail(low, 'mountain') === low && Tr.trailOpen(low, 'beach'), 'Sakura Shrine and Moon Mountain open with account level');
}
{
  const st: any = { pets: [{ id: 'a', speciesId: 'p65', xp: 100, shiny: false }, { id: 'b', speciesId: 'p65', xp: 900, shiny: false, skin: 'gold' }, { id: 'c', speciesId: 'p02', xp: 1, shiny: true }], skinDex: { 'p65:gold': true, 'p65:moonlit': true } };
  const ds = Sk.dexStyles(st, 'p65');
  const found = ds.filter((d) => d.found).map((d) => d.key);
  ok(found.join() === 'normal,gold,moonlit' && ds.length === 19 && ds[1].owned[0].id === 'b' && ds[2].owned.length === 0 && !ds.find((d) => d.key === 'shiny')!.found, 'Sprites close-up lists found styles first, with the ones you own now');
  ok(Sk.dexStyles(st, 'p02').filter((d) => d.found).map((d) => d.key).join() === 'normal,shiny', 'a shiny you own counts as a found style');
}
{
  // Care needs and poops were retired
  let s: any = { ...newGame(), careNeeds: { needs: [{ kind: 'hungry', at: 1 }], nextAt: 0, day: '', paid: 0, done: 0 } };
  s = CN.tickNeeds(s, Date.now());
  ok(!s.careNeeds && CN.careOf(s).needs.length === 0, 'needs and poops never pop up any more (and old ones are cleared)');
}
// --- sprite sizes ---
{
  let r = 1; const rng = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  const n: Record<string, number> = {};
  for (let i = 0; i < 20000; i++) { const z = SZ.rollSize(rng); n[z] = (n[z] ?? 0) + 1; }
  ok(Math.abs(n.M / 20000 - 0.55) < 0.02 && Math.abs((n.XXL ?? 0) / 20000 - 0.01) < 0.004, 'sizes roll at the advertised odds (M ~55%, XXL ~1%)');
  ok(SZ.sizeOf({ id: 'abc' }) === 'M' && SZ.sizeOf({ id: 'abc', size: 'XL' }) === 'XL', 'sprites from before sizes are Medium; hatched ones keep their size');
  const g: any = newGame();
  ok(g.pets.every((p: any) => SZ.SIZES.includes(SZ.sizeOf(p))), 'every sprite has a size');
}
// --- garden lots ---
{
  const s: any = newGame();
  ok(YARD.lotsOf(s).length === 1 && YARD.lotsOf(s)[0] === 'litterbox', 'new gardens start with 1 lot holding the litter box');
  ok(YARD.placeItem(s, 'koi', 0) === s, 'you cannot place a decoration you do not own');
  // A level 12 garden: 4x4 with 14 open tiles.
  const g: any = { ...s, wardrobe: { ...s.wardrobe, koi: true, lantern: true, bench: true, picnic: true, teaset: true }, account: { floor: 12 }, yardItems: [] };
  ok(YARD.gridOf(g).n === 4 && YARD.gridOf(g).cells.length === 14, 'a level 12 garden is 4x4 with 14 open tiles');
  const a = YARD.placeItem(g, 'koi', YARD.cellAt(0, 0));
  ok(YARD.itemsOf(a).length === 1 && YARD.itemAt(a, YARD.cellAt(1, 1))?.id === 'koi', 'a koi pond covers 2x2 tiles');
  ok(YARD.placeItem(a, 'lantern', YARD.cellAt(1, 0)) === a, 'nothing else can stand on the pond');
  ok(YARD.placeItem(a, 'koi', YARD.cellAt(0, 3)) === a, 'a 2x2 piece can not hang off the edge');
  ok(YARD.placeItem(a, 'bench', YARD.cellAt(3, 3)) === a, 'locked tiles stay empty');
  const b = YARD.placeItem(a, 'koi', YARD.cellAt(2, 0));
  ok(YARD.itemAt(b, YARD.cellAt(0, 0)) === undefined && YARD.itemAt(b, YARD.cellAt(3, 1))?.id === 'koi', 'placing it again moves it');
  const c = YARD.placeItem(b, 'bench', YARD.cellAt(0, 2));
  const t = YARD.turnItem(c, 'bench');
  ok(t.ok && YARD.itemAt(t.state, YARD.cellAt(1, 2))?.id === 'bench' && YARD.itemAt(t.state, YARD.cellAt(0, 3)) === undefined, 'a bench turns from 2x1 to 1x2');
  const d = YARD.placeItem(YARD.placeItem(c, 'picnic', YARD.cellAt(1, 2)), 'teaset', YARD.cellAt(1, 3));
  ok(YARD.itemsOf(d).some((o: any) => o.id === 'picnic') && YARD.itemAt(d, YARD.cellAt(1, 3))?.id === 'teaset', 'a tea set can stand on a picnic blanket');
  ok(YARD.lotsOf(YARD.removeItem(d, 'koi')).indexOf('koi') === -1, 'decorations can be put away');
  const rugs: any = { ...c, wardrobe: { ...c.wardrobe, rug: true, stonepath: true, roundrug: true } };
  const r1 = YARD.placeItem(YARD.placeItem(rugs, 'rug', YARD.cellAt(2, 2)), 'lantern', YARD.cellAt(2, 3));
  ok(YARD.itemAt(r1, YARD.cellAt(2, 3))?.id === 'lantern' && YARD.itemsOf(r1).some((o: any) => o.id === 'rug'), 'a lantern can stand on a rug');
  ok(YARD.placeItem(r1, 'stonepath', YARD.cellAt(2, 2)) === r1, 'two flat pieces can not share a tile');
  ok(YARD.placeNear(c, 'bench', YARD.cellAt(0, 3)).ok, 'a big piece slides back a tile to fit near the edge');
  const old: any = { ...g, yardItems: undefined, yardLots: ['lantern', 'koi', null, 'bench'] };
  ok(JSON.stringify(YARD.lotsOf(old)) === JSON.stringify(['lantern', 'koi', 'bench']), 'old lot decorations move onto tiles in order');
  const shrunk: any = { ...g, yardItems: [{ id: 'lantern', at: YARD.cellAt(4, 4) }, { id: 'bench', at: YARD.cellAt(0, 0) }] };
  ok(YARD.itemsOf(shrunk).length === 2 && YARD.itemsOf(shrunk).every((o: any) => YARD.gridOf(shrunk).open.has(o.at)), 'a piece left outside a smaller garden moves to an open spot');
  ok(KOS.shopToday(s).some((c) => c.slot === 'decor'), 'the shop always has a garden decoration');
}
// --- sprites at play ---
{
  const PL: any = require('../src/game/play');
  let s: any = newGame();
  s = { ...s, pets: [{ id: 'a', speciesId: 'p01', xp: 0, shiny: false }, { id: 'b', speciesId: 'p02', xp: 0, shiny: false }], activePetId: 'a' };
  ok(PL.activityFor('bench') === 'sit' && PL.activityFor('koi') === 'splash' && PL.activityFor('rug') === 'nap' && PL.activityFor('sakura_tree') === 'petals' && PL.activityFor('gnome') === undefined, 'decorations know what sprites do with them');
  const f0 = (id: string, st: any) => st.pets.find((p: any) => p.id === id).friendship ?? 0;
  let r = PL.playTogether(s, 'a', 'b');
  ok(f0('a', r.state) === f0('a', s) + 1 && f0('b', r.state) === f0('b', s) + 1 && !r.newFriends, 'playing together gives both sprites a friendship point');
  r = PL.playTogether(PL.playTogether(r.state, 'b', 'a').state, 'a', 'b');
  ok(r.newFriends && PL.areFriends(r.state, 'b', 'a'), 'after 3 play moments two sprites become friends');
  let t = r.state;
  for (let i = 0; i < 6; i++) t = PL.playTogether(t, 'a', 'b').state;
  ok(f0('a', t) - f0('a', s) === 5, 'play gives at most 5 friendship a day per sprite');
}
// --- decorations + decor stall ---
{
  const decor = KOS.COSMETICS.filter((c) => c.slot === 'decor');
  ok(decor.length === 55 && new Set(decor.map((c) => c.id)).size === 55, '55 garden decorations, all with their own id');
  const sold = decor.filter((c) => c.price > 0);
  const n = (r: string) => sold.filter((c) => c.rarity === r).length;
  ok(n('common') === 22 && n('uncommon') === 15 && n('rare') === 8 && n('epic') === 5 && n('legendary') === 4, 'five rarities: 22 common, 15 uncommon, 8 rare, 5 epic, 4 legendary');
  const P: any = { common: 250, uncommon: 450, rare: 800, epic: 1500, legendary: 4000 };
  ok(sold.every((c) => c.price === P[c.rarity]), 'decor prices: 250 / 450 / 800 / 1,500 / 4,000');
  const s: any = newGame();
  ok(KOS.owns(s, 'litterbox') && !KOS.owns(s, 'bonsai'), 'new players get the litter box free, not the bonsai');
  let legend = 0, bad = false;
  for (let d = 0; d < 400; d++) {
    const g: any = { ...s, dayOffset: d };
    const st = KOS.decorToday(g);
    const r = st.map((c) => c.rarity);
    const star = r.filter((x) => x === 'rare' || x === 'epic' || x === 'legendary').length;
    if (r.includes('legendary')) legend++;
    if (st.length < 5 || st.length > 6 || star !== 1 || r.filter((x) => x === 'uncommon').length !== 2 || st.some((c) => c.id === 'litterbox') || KOS.shopToday(g).some((c) => st.includes(c))) bad = true;
  }
  ok(!bad, 'every stall has 1 star piece, 2 uncommon and 2 or 3 common, no repeats with the shop');
  ok(legend > 4 && legend < 45, `a Legendary turns up about 1 day in 20 (${legend} of 400 days)`);
  ok(JSON.stringify(KOS.decorToday(s)) === JSON.stringify(KOS.decorToday({ ...s })), 'everyone sees the same stall that day');
  const pick = KOS.decorToday(s)[0];
  const bought = KOS.buy({ ...s, coins: 5000 }, pick.id);
  ok(bought.ok && KOS.owns((bought as any).state, pick.id), 'stall pieces can be bought');
  const old: any = { ...newGame(), decorV2: undefined, careV2: undefined, pets: [{ id: 'p1', speciesId: 'sprout' }] };
  const moved = A.cleanSave(old);
  ok(KOS.owns(moved, 'bonsai') && YARD.lotsOf(moved).includes('bonsai') && !!moved.decorV2, 'players from before keep their bonsai where it was');
  ok(!KOS.owns(A.cleanSave({ ...newGame(), decorV2: undefined }), 'bonsai'), 'brand new saves do not get a free bonsai');
}
// --- care retired: one-time trade-in ---
{
  const old: any = { ...newGame(), careV2: undefined, decorV2: true, coins: 100, pets: [{ id: 'p1', speciesId: 'p01', xp: 0, shiny: false, hatchedOn: '' }], activePetId: 'p1',
    wardrobe: { yarn: true, kite: true, tophat: true }, foods: { berries: 2, sushi: 1 }, items: { 'Moon Mochi': 3, medicine: 1 } };
  const r = A.cleanSave(old);
  // yarn 80 + kite 150 = 230 -> 115; berries 2x30 + sushi 300 = 360 -> 180; 3 snacks x 20 = 60 -> 30
  ok(r.coins === 100 + 115 + 180 + 30 + 8, 'old toys, food, snacks and medicine trade in for half their value in coins');
  ok(!!(!r.wardrobe?.yarn && !r.wardrobe?.kite && r.wardrobe?.tophat && Object.keys(r.foods ?? {}).length === 0 && !r.items['Moon Mochi'] && !r.items.medicine), 'toys, food, snacks and medicine are gone; other looks stay');
  ok(!!r.careV2 && r.careNote?.total === 333 && r.partnerId === 'p1', 'it happens once, leaves a note and sets your Partner');
  ok(A.cleanSave(r).coins === r.coins, 'the trade-in never happens twice');
  ok(!A.cleanSave({ ...newGame() } as any).careNote, 'brand new players see no note');
}
// --- Hang in there! (friendship 5) ---
{
  const weak = { id: 'w', speciesId: 'p01', nickname: 'Weak', xp: 0, shiny: false, friendship: 220 };
  const strong = { id: 's', speciesId: 'p65', nickname: 'Strong', xp: 200000, shiny: false };
  ok(!!B.makeFighter(weak as any, 'a').hangOn && !B.makeFighter({ ...weak, friendship: 100 } as any, 'b').hangOn, 'friendship level 5 sprites can hang on');
  const Rn = require('../src/game/random');
  let hung = 0;
  for (let i = 0; i < 20; i++) {
    const b = B.startBattle([weak as any], [strong as any]);
    const act = (f: any) => ({ type: 'move', moveId: f.moves[0].id }) as any;
    const frames = B.playTurn(b, act(b.mine[0]), act(b.theirs[0]), Rn.seededRng('hang' + i));
    if (frames.some((f: any) => /hung on for you/.test(f.event.text)) && frames.some((f: any) => f.battle.mine[0].hp === 1)) hung++;
  }
  ok(hung > 0, `a would-be knockout leaves it at 1 HP instead (${hung}/20 turns)`);
}
// --- garden levels ---
{
  const G = require('../src/game/garden');
  ok(G.gardenSize(1).lots === 4 && G.gardenSize(1).n === 3 && G.gardenSize(1).sprites === 1 && G.gardenSize(8).n === 4 && G.gardenSize(20).sprites === 8 && G.gardenSize(16).n === 4 && G.gardenSize(30).lots === 25 && G.gardenSize(30).n === 5, 'garden grows from 3x3 to 5x5 (4 open tiles and 1 sprite at level 1, 4x4 at level 16, up to 25 tiles and 8 sprites)');
  const n: any = newGame();
  ok(G.lotCount(n) === 4 && G.lotCount({ ...n, lotFloor: 5 }) === 5, 'players from before keep at least the 5 lots they had');
  const g: any = { ...n, pets: [{ id: 'a', speciesId: 'p01', xp: 0, shiny: false }, { id: 'b', speciesId: 'p02', xp: 0, shiny: false }, { id: 'c', speciesId: 'p03', xp: 0, shiny: false }], activePetId: 'a', account: { floor: 5 } };
  ok(G.gardenPets(g).map((p: any) => p.id)[0] === 'a' && G.gardenPets(g).length === Math.min(3, G.spriteRoom(g)), 'your Partner is always in the garden, spare room fills with your sprites');
  const picked = G.setGardenPets(g, ['c', 'a', 'zzz']);
  ok(JSON.stringify(G.gardenPets(picked).map((p: any) => p.id)) === JSON.stringify(['a', 'c']), 'you can pick who lives there (Partner first, no unknown sprites)');
  ok(G.gardenGrowth(G.markGardenSeen(g)) === null && !!G.gardenGrowth({ ...G.markGardenSeen(n), account: { floor: 5 } }), 'levelling up shows the garden growing once');
}
// --- idle walks ---
{
  const Ex2: any = require('../src/game/expedition');
  ok(Ex2.PLACES.map((p: any) => p.risk).join() === 'calm,steady,steady,wild' && Ex2.PLACE_BY_ID.meadow.hours === 4 && Ex2.PLACE_BY_ID.mountain.hours === 8, 'walks are Calm, Steady or Wild, 4 to 8 hours');
  const base: any = { ...newGame(), pets: [{ id: 'w1', speciesId: 'p01', xp: 20000, shiny: false, hpPct: 30 }], activePetId: 'w1', items: { 'Small Potion': 3 } };
  let usedAuto = 0;
  for (let i = 0; i < 30; i++) usedAuto += Ex2.planFights({ ...base, autoPotion: true }, 'w1', Ex2.PLACE_BY_ID.mountain, 'ap' + i).filter((f: any) => f.potion).length;
  let usedOff = 0;
  for (let i = 0; i < 30; i++) usedOff += Ex2.planFights(base, 'w1', Ex2.PLACE_BY_ID.mountain, 'ap' + i).filter((f: any) => f.potion).length;
  ok(usedAuto > 0 && usedOff === 0, 'auto-potion uses a potion when HP drops under 25% (only when switched on)');
  const T = Date.now();
  let w: any = Ex2.start({ ...base, pets: [{ ...base.pets[0], hpPct: 100 }] }, 'w1', 'meadow', T);
  w = { ...w, expedition: { ...w.expedition, fights: [], koAt: undefined } };
  const done = Ex2.finish(w, () => 0.5, T + 4 * 3_600_000 + 1000)!;
  ok(done.loot.hearts === 3 && (done.state.pets[0].friendship ?? 0) === 3, 'finishing a walk gives 3 hearts');
  ok(A.today(w).tripStarted === true, 'sending a sprite out counts for the daily quest');
}
// --- garden perks (Legendary decorations) ---
{
  const Pk: any = require('../src/game/perks');
  const base: any = { ...newGame(), lotFloor: 5, wardrobe: { luckycat: true, foxshrine: true, torii: true, crystals: true } };
  ok(Pk.activePerkPieces(base).length === 0, 'owning a Legendary does nothing until it stands on a lot');
  const all: any = { ...base, yardLots: ['luckycat', 'foxshrine', 'torii', 'crystals', null] };
  ok(Pk.activePerkPieces(all).length === 3 && !Pk.perkOn(all, 'shiny'), 'up to 3 perks work at a time (the first 3 placed by default)');
  const swapped = Pk.togglePerk(Pk.togglePerk(all, 'torii'), 'crystals');
  ok(Pk.perkOn(swapped, 'shiny') && !Pk.perkOn(swapped, 'egg') && Pk.togglePerk(swapped, 'torii') === swapped || Pk.activePerkPieces(Pk.togglePerk(swapped, 'torii')).length <= 3, 'you choose which perks are on, never more than 3');
  // Shiny luck: about 1 in 80 instead of 1 in 100
  const egg = { id: 'e', rarity: 'common', stepsWalked: 999999, incubating: true, foundOn: '' };
  const Rn: any = require('../src/game/random');
  const shinies = (st: any) => { let n = 0; for (let i = 0; i < 20000; i++) { const h = A.hatch({ ...st, eggs: [egg] }, 'e', Rn.seededRng('sh' + i)); if (h?.pet.shiny) n++; } return n / 20000; };
  const plain = shinies(base), lucky = shinies(swapped);
  ok(lucky > plain * 1.1 && Math.abs(lucky - 1 / 80) < 0.004, `Shiny luck makes shinies about 25% more common (${(plain * 100).toFixed(2)}% to ${(lucky * 100).toFixed(2)}%)`);
}
// --- coins in trades ---
{
  const Tm: any = require('../src/game/trade');
  const low: any = { ...TR, coins: 5000, account: { floor: 1 } };
  const hi: any = { ...TR, coins: 5000, account: { floor: 6 } };
  ok(!Tm.canAddCoins(low, 500).ok && Tm.canAddCoins(hi, 500).ok && !Tm.canAddCoins(hi, 2500).ok && !Tm.canAddCoins({ ...hi, coins: 100 }, 500).ok, 'coins in trades: from level 5, up to 2,000, only what you have');
  const give = TR.pets.find((p) => p.id !== TR.activePetId)!;
  const get = { id: 'zz', speciesId: 'p05', nickname: 'Got', xp: 10, shiny: false };
  const r = Tm.applyTradeMulti({ ...hi }, 'tc1', [give.id], [get], { pay: 300, get: 1000 })!;
  ok(r.state.coins === 5000 - 300 + 900 && r.coinsIn === 900, 'you pay what you add and get theirs less the 10% fee');
  const fresh = { ...hi, pets: [...hi.pets, { id: 'new1', speciesId: 'p06', nickname: 'Newbie', xp: 0, shiny: false, hatchedOn: A.todayKey(hi) }] };
  ok(!Tm.canOffer(fresh, 'new1', new Set()).ok, 'a sprite can’t be traded on the day it hatched');
}

// --- real-time battles, builds, sister types, Move Charms ---
{
  const RT: any = require('../src/game/rt');
  const Ch: any = require('../src/game/charms');
  const Rn: any = require('../src/game/random');
  const iv = { hp: 0, atk: 0, def: 0, spd: 0 };
  const statOf = (sid: string) => St.statsFor({ speciesId: sid, xp: 500, personality: 'lucky', ivs: iv, id: 'x' } as any);
  const tank = statOf('p50'), bruiser = statOf('p05');
  ok(St.buildOf('p35') === 'speedy' && St.buildOf('p65') === 'tank' && St.buildOf('p70') === 'bruiser' && St.buildOf('p27') === 'balanced', 'every species has a build (Dash Speedy, Daruma Tank, Aka Oni Bruiser, Tama Balanced)');
  ok(tank.def > bruiser.def && tank.spd < bruiser.spd && bruiser.atk > tank.atk, 'builds push stats: a Tank has more defense and less speed, a Bruiser more attack');
  ok(St.canLearnMove('p27', 'shard') && St.canLearnMove('p27', 'beam') && !St.canLearnMove('p27', 'zap') && St.canLearnMove('p27', 'block') && !St.canLearnMove('p27', 'sig_p15'), 'a Tide sprite can learn Tide, Frost, Moon, normal and defense moves, never Spark or signatures');
  ok([1, 2, 3, 4, 5].every((c) => Object.values(St.MOVES).some((m: any) => St.rtCost(m) === c) || c === 5), 'moves cost 1 to 5 bolts');
  ok(St.rtPower(St.MOVES.inferno) / St.rtCost(St.MOVES.inferno) > St.rtPower(St.MOVES.quick) / St.rtCost(St.MOVES.quick) * 1.15, 'saving up pays: big moves do more damage per bolt than quick ones');
  // Teaching a charm
  const pet = TR.pets.find((p) => St.canLearnMove(p.speciesId, 'block') && !St.learned(p.speciesId, p.xp, p.learned).some((m: any) => m.id === 'evade'))!;
  let g: any = Ch.addCharm({ ...TR }, 'evade');
  ok(Ch.charmsOf(g).some((c: any) => c.moveId === 'evade'), 'Move Charms sit in your bag');
  const taught = Ch.teachCharm(g, pet.id, 'evade');
  ok(!!taught && !Ch.charmsOf(taught.state).some((c: any) => c.moveId === 'evade') && St.learned(pet.speciesId, pet.xp, taught.pet.learned).some((m: any) => m.id === 'evade'), 'teaching uses up the charm and the sprite knows the move for good');
  ok(!Ch.teachCharm(taught.state, pet.id, 'evade'), "you can't teach a move with no charm left (or one it already knows)");
  const full = { ...taught.pet, xp: require('../src/game/scoring').xpForLevel(16) + 5 }; full.moves = St.learned(full.speciesId, full.xp).map((m: any) => m.id).filter((id: string) => id !== 'evade').slice(0, 4);
  const swapped = St.equipMove(full, 'evade', full.moves[1]);
  ok(!!swapped.moves?.includes('evade') && !swapped.moves?.includes(full.moves[1]) && swapped.moves?.length === 4, 'with 4 moves, a new move swaps one out');
  const tp = T.toTradePet({ ...taught.pet });
  ok((tp.learned ?? []).includes('evade'), 'charm moves go with a sprite in a trade');
  const m1: any = mergeSaves(TR, { ...TR, pets: TR.pets.map((p) => (p.id === pet.id ? { ...p, learned: ['evade'] } : p)) }, { ...TR, pets: TR.pets.map((p) => (p.id === pet.id ? { ...p, xp: p.xp + 50 } : p)) });
  ok((m1.pets.find((p: any) => p.id === pet.id).learned ?? []).includes('evade'), 'taught moves survive a sync with another device');
  ok(Ch.charmStock('2026-12-10').length === 3 && Ch.charmStock('2026-12-10').filter(Ch.isRareCharm).length === 1, 'the charm stall has 3 charms a day, one of them rare');
  // Real-time engine
  const mk = (sid: string, i: number, moves?: string[]) => ({ id: 'rt' + i, speciesId: sid, nickname: 'P' + i, xp: require('../src/game/scoring').xpForLevel(16) + 5, shiny: false, moves, learned: moves?.includes('evade') ? ['evade'] : undefined });
  let st: any = RT.rtStart(B.startBattle([mk('p35', 1, ['gust', 'quick', 'evade', 'block'])], [mk('p65', 2, ['tackle'])]));
  st.en.me = 0;
  RT.rtTick(st, 1000, Rn.seededRng('a'), false);
  const dashRate = RT.fillRate(st, 'me'), darumaRate = RT.fillRate(st, 'them');
  ok(st.en.me > 0.6 && dashRate > darumaRate * 1.2, `energy fills on its own, faster for speedy sprites (${(1 / dashRate).toFixed(1)}s vs ${(1 / darumaRate).toFixed(1)}s a bolt)`);
  st.en.me = 0.5;
  ok(RT.rtAct(st, 'me', { type: 'move', moveId: 'gust' }).length === 0, "a move can't be used without enough energy");
  st.en.me = 5; st.en.them = 3;
  const hp0 = B.active(st.b, 'them').hp;
  RT.rtAct(st, 'me', { type: 'move', moveId: 'quick' }, Rn.seededRng('q'));
  ok(st.en.me === 4 && st.en.them < 3 && B.active(st.b, 'them').hp <= hp0, 'a quick hit costs 1 bolt and knocks energy off the foe');
  // Block and Dodge
  let s2: any = RT.rtStart(B.startBattle([mk('p27', 3, ['tidal', 'block'])], [mk('p60', 4, ['tidal', 'block', 'evade'])]));
  s2.en.me = 5; s2.en.them = 5;
  RT.rtAct(s2, 'them', { type: 'move', moveId: 'evade' });
  RT.rtAct(s2, 'me', { type: 'move', moveId: 'tidal' }, Rn.seededRng('t'));
  ok(!!s2.windup, 'big moves glow before they land');
  const before = B.active(s2.b, 'them').hp;
  RT.rtTick(s2, 1000, Rn.seededRng('t2'), false);
  ok(!s2.windup && B.active(s2.b, 'them').hp === before && !B.active(s2.b, 'them').buffs.evade, 'Dodge makes the next attack miss, then wears off');
  let s3: any = RT.rtStart(B.startBattle([mk('p27', 5, ['tidal'])], [mk('p60', 6, ['block'])]));
  let s4: any = RT.rtStart(B.startBattle([mk('p27', 5, ['tidal'])], [mk('p60', 6, ['block'])]));
  s3.en.me = s4.en.me = 5; s3.en.them = s4.en.them = 5;
  RT.rtAct(s4, 'them', { type: 'move', moveId: 'block' });
  RT.rtAct(s3, 'me', { type: 'move', moveId: 'tidal' }); RT.rtAct(s4, 'me', { type: 'move', moveId: 'tidal' });
  RT.rtTick(s3, 1000, Rn.seededRng('same'), false); RT.rtTick(s4, 1000, Rn.seededRng('same'), false);
  const d3 = B.active(s3.b, 'them').maxHp - B.active(s3.b, 'them').hp, d4 = B.active(s4.b, 'them').maxHp - B.active(s4.b, 'them').hp;
  ok(d4 > 0 && d4 < d3 * 0.45, `Block takes most of the next hit (${d3} vs ${d4})`);
  // Whole fights: about a minute, never stuck
  const lens: number[] = [];
  for (let i = 0; i < 20; i++) {
    const rng = Rn.seededRng('f' + i);
    const pick = () => SPECIES[Math.floor(rng() * SPECIES.length)].id;
    const r = RT.rtSimulate(B.startBattle([0, 1, 2].map((k) => mk(pick(), k)), [0, 1, 2].map((k) => mk(pick(), k + 3))), rng);
    lens.push(r.seconds);
  }
  lens.sort((a, b) => a - b);
  // Heals fade: the same pet healing again and again gets less each time (no endless boss heals)
  {
    const hb = B.startBattle([mk('p01', 0)], [mk('p01', 1)]);
    const hs = RT.rtStart(hb);
    const f = B.active(hs.b, 'them');
    const got: number[] = [];
    const heal = { id: 'snack' };
    for (let i = 0; i < 3; i++) {
      f.hp = 1; hs.en.them = 5; hs.moveAt = { me: 0, them: 0 }; hs.t += 5000;
      if (!f.moves.some((m: any) => m.id === heal.id)) f.moves = [...f.moves.slice(0, 3), St.MOVES.snack] as any;
      RT.rtAct(hs, 'them', { type: 'move', moveId: 'snack' });
      got.push(f.hp - 1);
    }
    ok(got[0] > got[1] && got[1] > got[2] && got[2] > 0, `each heal by the same pet heals less (${got.join(', ')} HP)`);
  }
  ok(lens.every((x) => x < 181) && lens[10] > 25 && lens[10] < 120, `3 vs 3 real-time fights end in about a minute (median ${lens[10].toFixed(0)}s)`);
}
// --- Move Charms in trades ---
{
  const Ch: any = require('../src/game/charms');
  const mine: any = Ch.addCharm(Ch.addCharm({ ...TR }, 'shard', 3), 'block', 1);
  ok(T.canAddCharms(mine, [{ id: 'shard', n: 2 }]).ok && !T.canAddCharms(mine, [{ id: 'shard', n: 2 }], { shard: 2 }).ok && !T.canAddCharms(mine, [{ id: 'zap', n: 1 }]).ok, "you can only trade charms you have that aren't in another open trade");
  ok(T.readCharms([{ id: 'shard', n: 2 }, { id: 'sig_p15', n: 1 }, { id: 'nope', n: 1 }, { id: 'block', n: 50 }]).length === 1, 'bad charm lists are cleaned up (no signatures, no unknown moves, 1 to 10 each)');
  const give = mine.pets.find((p: any) => p.id !== mine.activePetId);
  const r = T.applyTradeMulti(mine, 'tch1', [give.id], [{ id: 'g1', speciesId: 'p05', nickname: 'Got', xp: 10, shiny: false }], { pay: 0, get: 0 }, { pay: [{ id: 'shard', n: 2 }], get: [{ id: 'evade', n: 1 }] })!;
  ok(r.state.items['charm:shard'] === 1 && r.state.items['charm:evade'] === 1 && r.state.items['charm:block'] === 1, 'charms move with a finished trade: you hand over yours and get theirs');
  ok(T.applyTradeMulti(r.state, 'tch1', [], [{ id: 'g1', speciesId: 'p05', nickname: 'Got', xp: 10, shiny: false }]) === null, 'a trade (and its charms) is never applied twice');
}
// --- live real-time battles: the host's fight, copied to the other phone ---
{
  const RT: any = require('../src/game/rt');
  const Rn: any = require('../src/game/random');
  const team = (sids: string[]) => ({ pets: sids.map((sid, i) => ({ id: sid + i, speciesId: sid, nickname: 'N' + i, xp: 4000, shiny: false })), buffs: [], care: 1, streak: 0 });
  const c = team(['p35', 'p65']), o = team(['p27', 'p70']);
  const host = Object.assign(RT.rtStart(B.liveStart(c, o)), { pvp: true });
  const guest = Object.assign(RT.rtStart(B.liveStart(c, o)), { pvp: true });
  const rng = Rn.seededRng('live');
  for (let i = 0; i < 3000 && !host.b.over; i++) {
    RT.rtTick(host, 100, rng, false);
    if (host.b.choose?.length) host.b.choose.forEach((sd: any) => RT.rtLead(host, B.team(host.b, sd).findIndex((f: any) => f.hp > 0), sd));
    for (const side of ['me', 'them']) { const f = B.active(host.b, side as any); const m = B.allMoves(f).find((x: any) => RT.canRt(host, side, x)); if (m) RT.rtAct(host, side as any, { type: 'move', moveId: m.id }, rng); }
  }
  RT.rtApply(guest, JSON.parse(JSON.stringify(RT.rtSnap(host))));
  const g = RT.rtFlip(guest);
  ok(!!host.b.over && g.b.over === (host.b.over === 'win' ? 'lose' : 'win') && g.b.mine.map((f: any) => f.hp).join() === host.b.theirs.map((f: any) => f.hp).join() && Math.abs(g.en.me - host.en.them) < 0.01, 'a live fight looks the same on both phones, from each side');
  ok(JSON.stringify(RT.rtSnap(host)).length < 3000, `live snapshots stay small (${JSON.stringify(RT.rtSnap(host)).length} bytes)`);
  const paused = Object.assign(RT.rtStart(B.liveStart(c, o)), { pvp: true, hold: true });
  const t0 = paused.t; RT.rtTick(paused, 500, rng, false);
  ok(paused.t === t0 && RT.rtAct(paused, 'me', { type: 'move', moveId: 'tackle' }).length === 0, 'a live fight pauses while the other player is away');
}

// Frozen Titan raid
{
  ok(RAID.attacksEarned(0) === 1 && RAID.attacksEarned(2000) === 2 && RAID.attacksEarned(99999) === 8, 'raid attacks: 1 free, +1 per 2,000 steps, max 8');
  ok(RAID.tierFor(4999, 0) === null && RAID.tierFor(5000, 0) === 'bronze' && RAID.tierFor(12000, 5) === 'silver' && RAID.tierFor(25000, 10) === 'gold' && RAID.tierFor(25000, 4) === 'bronze', 'Titan Egg tiers need the right steps and attacks');
  ok(xpMult('2026-12-17') === 2 && xpMult('2026-12-21') === 1, '2X XP only during the event');
  const g = RAID.addTitanEgg(newGame(), 'silver', () => 0.9);
  ok(g.eventEggs?.[RAID.RAID_ID] === 'silver', 'a claimed Frost Egg is remembered so it can only be claimed once');
  const egg = g.eggs[g.eggs.length - 1];
  ok(egg.skin === 'glacier' && (egg.rarity === 'epic' || egg.rarity === 'legendary') && egg.titan === 'silver', 'a Silver Frost Egg is Epic or Legendary and hatches in Glacier');
  const g2 = RAID.addTitanEgg(newGame(), 'gold', () => 0.99);
  ok(RAID.BABY_TITANS.includes(g2.eggs[g2.eggs.length - 1].species ?? ''), 'a Gold Frost Egg always hatches a Baby Titan');
  const b2 = RAID.addTitanEgg(newGame(), 'bronze', () => 0.9);
  ok(['uncommon', 'rare'].includes(b2.eggs[b2.eggs.length - 1].rarity) && !b2.eggs[b2.eggs.length - 1].species, 'an unlucky Bronze Frost Egg is Uncommon or Rare');
  const gold = RAID.addTitanEgg(newGame(), 'gold', () => 0.01);
  const ge = { ...gold.eggs[gold.eggs.length - 1], stepsWalked: 1e9, incubating: true };
  const h = A.hatch({ ...gold, eggs: [ge] }, ge.id);
  ok(!!h && RAID.BABY_TITANS.includes(h.pet.speciesId) && h.pet.skin === 'glacier', 'a lucky Gold Titan Egg hatches a Baby Titan in Glacier');
  const pets = SPECIES.slice(0, 3).map((sp, i) => ({ id: 'rp' + i, speciesId: sp.id, nickname: sp.name, xp: 3000, hatchedOn: '2026-01-01' })) as any;
  ok(RAID.formFor(0, 100) === 'frost' && RAID.formFor(30, 100) === 'storm' && RAID.formFor(60, 100) === 'toxic' && RAID.formFor(80, 100) === 'ember', 'the boss changes form each quarter of its health');
  ok(RAID.typeBonus('ember', 'frost') > 1 && RAID.typeBonus('frost', 'storm') > 1 && RAID.typeBonus('frost', 'ember') < 1, 'each form is weak to what beats its type');
  ok(RAID.freedCount(1499) === 0 && RAID.freedCount(1500) === 1 && RAID.stepsToFree(2000) === 1000, 'every 1,500 of your steps frees one garden sprite');
  const sw0 = RAID.startTurn(pets, 'frost');
  const sw1 = RAID.act(sw0, { type: 'swap', to: 1 });
  ok(sw1.active === 1 && sw1.movesLeft === sw0.movesLeft && sw1.charge === sw0.charge, 'swapping a teammate is free');
  let t = RAID.startTurn(pets, 'frost');
  let n = 0;
  while (!t.done && n++ < 20) t = RAID.act(t, { type: 'attack', move: 0 });
  ok(t.done && t.movesLeft === 0 && t.total > 0, `a raid turn lasts ${RAID.TURN_MOVES} moves and deals damage (${t.total})`);
  const bit = RAID.startTurn(pets, 'frost', { frostbitten: ['rp0'] });
  ok(bit.team.length === 2 && !bit.team.some((x) => x.petId === 'rp0'), 'frostbitten sprites sit out');
  const struck = RAID.startTurn(pets, 'frost', { struck: true });
  ok(struck.team.every((x) => x.hp < x.maxHp), 'a struck team starts hurt');
}
console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
