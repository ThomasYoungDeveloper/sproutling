import { CoinText } from './Coin';
import { HIDDEN } from '../game/features';
import React, { useEffect, useRef, useState } from 'react';
import * as H from '../game/hp';
import PotionIcon, { POTION_COLOR } from './PotionIcon';
import { Animated, AppState, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import { Text } from './ScaledText';
import { Icon } from './Icon';
import { supabase } from '../lib/supabase';
import { useGame } from '../state/GameContext';
import { useTeam } from '../state/TeamContext';
import { useRanked } from '../state/RankedContext';
import { useLive } from '../state/LiveBattleContext';
import { tierFor } from '../game/ranked';
import { raidBoss } from '../game/team';
import PetSprite from './PetSprite';
import PetPicker from './PetPicker';
import PowerGlow from './PowerGlow';
import { Backdrop, skyNow } from './PetScene';
import { ARENA } from './Cosmetics';
import { InfoPop, type Tip } from './InfoTip';
import type { Element } from '../game/types';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from './ui';
import { Confetti, PopIn, buzz } from './fx';
import { colors, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { stageFor } from '../game/scoring';
import * as B from '../game/battle';
import { GESTURE_LABEL, gestureFor, rtCost, rtPower, type MoveDef } from '../game/stats';
import * as RT from '../game/rt';
import { useLiveRt, dropHostFight } from './useLiveRt';
import Svg, { Circle } from 'react-native-svg';
import { moveTint, moveTypeLabel } from './CharmIcon';
import { GestureGame } from './GestureGame';
import type { GameState } from '../game/types';
import ChestIcon from './ChestIcon';
import { HealFx, ImpactStar, SweatDrops } from './BattleFx';

export interface Opponent {
  name: string;
  team: B.PetLike[];
  /** Set for a friend's team; wild battles have none. */
  friendId?: string;
}

type Phase = 'pick' | 'fight' | 'result';
type Pop = { id: number; side: B.Side; text: string; color: string };

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** How long a battle line stays up: enough to read it comfortably (about 1.6 to 3 seconds). */
const readMs = (text: string) => Math.min(1900, Math.max(950, 400 + text.length * 26));
/** Mini type chart for one type: what to hit it with and what it beats. */
const typeTip = (e: Element): Tip => ({
  title: `${B.ELEMENT_LABEL[e]} type`,
  text: `Hit it with: ${B.weakTo(e).map((x) => B.ELEMENT_LABEL[x]).join(' or ')} (2× damage).\nCareful, it beats: ${B.BEATS[e].map((x) => B.ELEMENT_LABEL[x]).join(' and ')}.\nIts own moves do ½ damage to: ${B.weakTo(e).map((x) => B.ELEMENT_LABEL[x]).join(' and ')}.`,
});
/** 2×, ½ or nothing for one type hitting another. */
const effTag = (eff: number) => (eff > 1 ? '2×' : eff < 1 ? '½' : '');
const STATUS_COLOR: Record<string, string> = { burn: '#E8590C', soak: '#3D8FD6', drowsy: '#7F77DD', sleep: '#7F77DD', stun: '#E3A800', chill: '#3FB8C9', poison: '#B04FC0' };
const moveColor = (m: MoveDef) => (m.element === 'normal' ? B.NORMAL_COLOR : B.ELEMENT_COLOR[m.element]);

/** A line on the result screen for special battles (wild pets, the Sky Tower). */
export type ResultLine = { label: string; value: string; color?: string };

/** Battles that use your pets' real HP and pay out their own way. */
export interface SpecialBattle {
  /** Called once when the battle ends (or you run away, which counts as a loss). Returns lines for the result screen. */
  onEnd: (won: boolean, b: B.Battle, teamIds: string[]) => ResultLine[];
  /** Extra fighter changes, e.g. Sky Tower blessings. */
  tweak?: (b: B.Battle) => B.Battle;
  /** How many of your pets can fight (default 3). */
  teamSize?: number;
  title?: string;
  /** Heading on the result screen when you win / lose. */
  winText?: string;
  loseText?: string;
  /** A boss-style banner when the fight starts. */
  intro?: { kicker: string; name: string };
}

export const REACTIONS = ['😤', '😂', '👏', '😱', '🔥', '🙏'];

export default function BattleScreen({ opponent, onClose, onResult, live, special }: { opponent: Opponent; onClose: () => void; onResult?: (won: boolean) => void; /** Id of a live battle against a real friend. */ live?: string; special?: SpecialBattle }) {
  const insets = useSafeAreaInsets();
  const { state, apply } = useGame();
  const L = useLive();
  const stateRef = useRef<GameState>(state);
  stateRef.current = state;
  const [phase, setPhase] = useState<Phase>(live ? 'fight' : 'pick');
  const [team, setTeam] = useState<string[]>(B.defaultTeam(state));
  const [battle, setBattle] = useState<B.Battle | null>(() => (live ? L.get(live)?.battle ?? null : null));
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState('');
  const [reward, setReward] = useState<B.BattleReward | null>(null);
  const [switching, setSwitching] = useState(false);
  const [tip, setTip] = useState<Tip | null>(null);
  const [cutin, setCutin] = useState<{ id: number; name: string; pet: string; color: string; small?: string } | null>(null);
  /** After one of your pets faints: the pet you picked to go in next (sent with your next move). */
  const [lead, setLead] = useState<number | null>(null);
  const [peek, setPeek] = useState<string | null>(null);
  /** The move being played as a gesture right now (see GestureGame). */
  const [game, setGame] = useState<MoveDef | null>(null);
  const [arenaW, setArenaW] = useState(390);
  /** Real-time battles (everything except turn-by-turn live battles with a friend). */
  const lbNow = live ? L.get(live) : undefined;
  const liveRt = !!live && lbNow?.mode === 'rt';
  const rtOn = !live || liveRt;
  const rt = useRef<RT.RtState | null>(null);
  const [, setTick] = useState(0);
  const rtDone = useRef(false);

  // While a live battle is open, tell the server you're here (every 20 seconds), so your friend's moves
  // don't send you notifications you'd see on screen anyway. Leaving or backgrounding the app says you've gone.
  useEffect(() => {
    if (!live) return;
    const seen = (here: boolean) => {
      supabase.rpc('live_seen', { battle: live, here }).then(() => {}, () => {});
    };
    seen(AppState.currentState === 'active');
    const t = setInterval(() => AppState.currentState === 'active' && seen(true), 20_000);
    const sub = AppState.addEventListener('change', (st) => seen(st === 'active'));
    return () => {
      clearInterval(t);
      sub.remove();
      seen(false);
    };
  }, [live]);
  const [sky] = useState(skyNow);
  const [lines, setLines] = useState<ResultLine[] | null>(null);
  const { team: guild, raidHit } = useTeam();
  const [raid, setRaid] = useState<{ dmg: number; boss: string } | null>(null);
  const { report, ranked } = useRanked();
  const [rp, setRp] = useState<number | null>(null);
  const setup = B.myBattleSetup(state);
  const lb = live ? L.get(live) : undefined;
  const shownTurn = useRef<number>(lb?.turn ?? 0);
  const [reactAt, setReactAt] = useState<string | null>(lb?.theirReact?.at ?? null);
  const [bubble, setBubble] = useState<string | null>(null);
  const [myBubble, setMyBubble] = useState<string | null>(null);
  const buffs = lb?.myTeam?.buffs ?? setup.buffs;

  const lunge = { me: useRef(new Animated.Value(0)).current, them: useRef(new Animated.Value(0)).current };
  const hit = { me: useRef(new Animated.Value(0)).current, them: useRef(new Animated.Value(0)).current };
  const faint = { me: useRef(new Animated.Value(1)).current, them: useRef(new Animated.Value(1)).current };
  const [pops, setPops] = useState<Pop[]>([]);
  // Battle drama: screen shake, element bursts, big callouts and a slow-motion final knockout.
  const shake = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const [bursts, setBursts] = useState<{ id: number; side: B.Side; color: string; big: boolean }[]>([]);
  const [callout, setCallout] = useState<{ id: number; text: string; color: string } | null>(null);
  const doShake = (power: number) => {
    shake.setValue(0);
    Animated.sequence(
      [1, -1, 0.7, -0.6, 0.3, 0].map((k) => Animated.timing(shake, { toValue: k * power, duration: 45, useNativeDriver: true })),
    ).start();
  };
  const burst = (side: B.Side, color: string, big: boolean) => setBursts((b) => [...b, { id: Date.now() + Math.random(), side, color, big }]);
  const pop = (side: B.Side, text: string, color: string) => setPops((p) => [...p, { id: Date.now() + Math.random(), side, text, color }]);
  // Hit, heal and sting effects: a colored flash on the sprite, knockback and squash, hops, stars and pluses.
  const tint = { me: useRef(new Animated.Value(0)).current, them: useRef(new Animated.Value(0)).current };
  const hop = { me: useRef(new Animated.Value(0)).current, them: useRef(new Animated.Value(0)).current };
  const [tintColor, setTintColor] = useState<Record<B.Side, string>>({ me: '#FF4B4B', them: '#FF4B4B' });
  const [fx, setFx] = useState<{ id: number; side: B.Side; kind: 'heal' | 'bigHeal' | 'star' | 'sweat' }[]>([]);
  const addFx = (side: B.Side, kind: 'heal' | 'bigHeal' | 'star' | 'sweat') => setFx((l) => [...l, { id: Date.now() + Math.random(), side, kind }]);
  const flashTint = (side: B.Side, color: string) => {
    setTintColor((c) => (c[side] === color ? c : { ...c, [side]: color }));
    tint[side].setValue(0);
    Animated.sequence([
      Animated.timing(tint[side], { toValue: 0.85, duration: 40, useNativeDriver: true }),
      Animated.timing(tint[side], { toValue: 0, duration: 110, useNativeDriver: true }),
      Animated.timing(tint[side], { toValue: 0.55, duration: 40, useNativeDriver: true }),
      Animated.timing(tint[side], { toValue: 0, duration: 200, useNativeDriver: true }),
    ]).start();
  };
  /** A hit: knockback, squash and a red flash. Big hits freeze for a split second first and flash a star. */
  const hurt = (side: B.Side, big: boolean, duration: number) => {
    const go = () => {
      hit[side].setValue(0);
      Animated.timing(hit[side], { toValue: 1, duration: duration + 160, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      flashTint(side, '#FF4B4B');
    };
    if (!big) return go();
    addFx(side, 'star');
    setTimeout(go, 90);
  };
  /** A burn or poison tick: a little hop and drops flung off. */
  const sting = (side: B.Side, color: string) => {
    hop[side].setValue(0);
    Animated.timing(hop[side], { toValue: 1, duration: 520, easing: Easing.linear, useNativeDriver: true }).start();
    addFx(side, 'sweat');
    flashTint(side, color);
  };
  /** The winner bounces a few times once the last knockout lands. */
  const victory = (side: B.Side) => {
    setTimeout(() => {
      hop[side].setValue(0);
      Animated.loop(Animated.timing(hop[side], { toValue: 1, duration: 560, easing: Easing.linear, useNativeDriver: true }), { iterations: 4 }).start();
    }, 700);
  };
  const healFx = (side: B.Side, big: boolean) => {
    addFx(side, big ? 'bigHeal' : 'heal');
    flashTint(side, '#7CF0B5');
  };

  const start = (ids: string[]) => {
    const mine = ids.map((id) => state.pets.find((p) => p.id === id)!).filter(Boolean);
    setTeam(ids);
    let b = B.startBattle(mine, opponent.team, setup.buffs, { care: setup.care, streak: setup.streak });
    if (special) {
      b = { ...b, mine: b.mine.map((f, i) => H.atSavedHp(f, H.hpPct(mine[i]))) };
      if (special.tweak) b = special.tweak(b);
    }
    setBattle(b);
    if (rtOn) {
      rt.current = RT.rtStart(b);
      rtDone.current = false;
    }
    faint.me.setValue(1);
    faint.them.setValue(1);
    setLine(rtOn ? 'Fight! Tap a move as soon as it lights up.' : opponent.friendId ? `${opponent.name} wants to battle!` : 'Wild pets appeared!');
    setReward(null);
    setSwitching(false);
    setPhase('fight');
    buzz('medium', 'whoosh');
    if (special?.intro) {
      // Boss intro: a purple banner with the Guardian's name. The fight waits for it to clear.
      const intro = special.intro;
      setCutin({ id: Date.now(), name: intro.name, pet: '', color: '#7B4FD0', small: intro.kicker });
      if (rt.current) rt.current.hold = true;
      setTimeout(() => { setCutin(null); if (rt.current) rt.current.hold = false; }, 1500);
    }
  };

  /** Plays one step and keeps its line of text on screen long enough to read. */
  const playFrame = async (f: B.Frame) => {
    const text = f.event.kind === 'end' ? '' : f.event.text ?? '';
    await Promise.all([playStep(f), text ? wait(readMs(text)) : null]);
  };

  /** Animates one step of the turn, then shows the battle as it is after that step. */
  const playStep = async (f: B.Frame) => {
    const ev = f.event;
    if (ev.kind === 'end') {
      setBattle(f.battle);
      return;
    }
    setLine(ev.text);
    const att = ev.side;
    const tgt = ev.target ?? (att === 'me' ? 'them' : 'me');
    if (ev.kind === 'move' || ev.kind === 'miss') {
      if (ev.kind === 'move' && ev.damage === undefined) {
        // A signature splash: the whole enemy team takes a hit.
        doShake(10);
        setCallout({ id: Date.now(), text: 'HITS THE WHOLE TEAM!', color: '#FFD84D' });
        setBattle(f.battle);
        await wait(900);
        return;
      }
      if (ev.move?.signature && ev.kind === 'move' && ev.damage !== undefined) {
        buzz('heavy', 'special');
        setCutin({ id: Date.now(), name: ev.move.name, pet: B.active(f.battle, ev.side).nickname, color: ev.move.element === 'normal' ? '#FFD84D' : B.ELEMENT_COLOR[ev.move.element] });
        await wait(1300);
        setCutin(null);
      }
      Animated.sequence([
        Animated.timing(lunge[att], { toValue: 1, duration: 160, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(lunge[att], { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start();
      await wait(150);
      if (ev.kind === 'miss') {
        buzz('light', 'whoosh');
        pop(tgt, 'Dodged!', '#FFFFFF');
      } else {
        const big = (ev.move?.power ?? 0) >= 100 || ev.crit;
        const superEff = (ev.effect ?? 1) > 1;
        buzz(big || superEff ? 'heavy' : 'medium', big || superEff ? 'special' : 'hit');
        const elColor = ev.move && ev.move.element !== 'normal' ? B.ELEMENT_COLOR[ev.move.element] : '#FFFFFF';
        burst(tgt, elColor, big || superEff);
        if (big || superEff) doShake(superEff && big ? 12 : 8);
        if (superEff) setCallout({ id: Date.now(), text: `${ev.crit ? 'CRITICAL! ' : ''}SUPER EFFECTIVE! 2×\n-${ev.damage}`, color: '#5CE08A' });
        else if (ev.crit) setCallout({ id: Date.now(), text: `CRITICAL HIT!\n-${ev.damage}`, color: '#FFD84D' });
        else if ((ev.effect ?? 1) < 1) setCallout({ id: Date.now(), text: `NOT VERY EFFECTIVE ½\n-${ev.damage}`, color: '#D6DCF5' });
        hurt(tgt, !!(big || superEff), 420);
        pop(tgt, `-${ev.damage}`, (ev.effect ?? 1) > 1 || ev.crit ? '#FFD84D' : '#FFFFFF');
      }
      setBattle(f.battle);
      await wait(650);
    } else if (ev.kind === 'burn') {
      buzz('light', 'hit');
      sting(tgt, /poison/.test(ev.text) ? '#D58BE6' : '#FF8A4C');
      pop(tgt, `-${ev.damage}`, /poison/.test(ev.text) ? '#D58BE6' : '#FF8A4C');
      setBattle(f.battle);
      await wait(650);
    } else if (ev.kind === 'heal') {
      buzz('light', 'chime');
      if (ev.healed) healFx(att, /Full Potion/.test(ev.text) || ev.healed >= B.active(f.battle, att).maxHp * 0.5);
      pop(att, `+${ev.healed} HP`, '#7CF0B5');
      setBattle(f.battle);
      await wait(600);
    } else if (ev.kind === 'buff' || ev.kind === 'energy') {
      buzz('light', ev.kind === 'energy' ? 'pop' : 'guard');
      pop(att, ev.kind === 'energy' ? '+⚡⚡' : (ev.move?.emoji ?? '⬆'), '#FFE27A');
      setBattle(f.battle);
      await wait(600);
    } else if (ev.kind === 'status') {
      const st = B.active(f.battle, ev.side).status?.type;
      buzz('medium', 'hit');
      if (st) setCallout({ id: Date.now(), text: `${B.STATUS_INFO[st].label.toUpperCase()}!`, color: STATUS_COLOR[st] ?? '#FFFFFF' });
      setBattle(f.battle);
      await wait(900);
    } else if (ev.kind === 'faint') {
      // The last knockout plays in slow motion with a flash.
      const final = !!f.battle.over;
      if (final) {
        doShake(14);
        flash.setValue(0.9);
        Animated.timing(flash, { toValue: 0, duration: 900, useNativeDriver: true }).start();
        buzz('heavy', 'special');
        victory(ev.side === 'me' ? 'them' : 'me');
      }
      // The last one to fall slumps and dims instead of vanishing.
      Animated.timing(faint[ev.side], { toValue: final ? 0.4 : 0, duration: final ? 1300 : 450, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      await wait(final ? 1400 : 500);
      setBattle(f.battle);
      // When you get to pick who goes next, the field stays empty until you do.
      if (!f.battle.over && !(ev.side === 'me' && (f.battle.choose ?? []).includes('me') && !live)) faint[ev.side].setValue(1);
      await wait(500);
    } else {
      // Switches, dozing and statuses wearing off.
      buzz('light', ev.kind === 'switch' ? 'whoosh' : 'tap');
      setBattle(f.battle);
      await wait(650);
    }
  };

  /** Rewards, ranked points and the result screen once a battle ends. */
  const ended = useRef(false);
  const [sureQuit, setSureQuit] = useState(false);
  // The outcome itself, so the result screen is right even when there's no fight to look at (a finished live battle reopened later).
  const [outcome, setOutcome] = useState<boolean | null>(null);
  const endBattle = async (won: boolean, after: B.Battle | null) => {
    setOutcome((o) => o ?? won);
    if (live) {
      if (ended.current) return;
      ended.current = true;
    }
    if (special) {
      if (ended.current) return;
      ended.current = true;
      setLines(special.onEnd(won, after ?? battle!, team));
    } else if (live && lb) {
      // Only collect rewards for a live battle once, even across phones.
      if (!(stateRef.current.liveDone ?? []).includes(live)) {
        const r = B.finishBattle(stateRef.current, won, true);
        apply(() => ({ ...r.state, liveDone: [...(r.state.liveDone ?? []), live].slice(-200) }));
        setReward(r.reward);
        report(lb.friendId, won).then(setRp);
      }
      if (lb.status === 'active') L.finish(live, lb.iChallenged ? won : !won);
    } else {
      const r = B.finishBattle(stateRef.current, won, !!opponent.friendId);
      apply(() => r.state);
      setReward(r.reward);
      report(opponent.friendId ?? null, won).then(setRp);
      // The guild boss is beaten by walking only; battles don't hit it.
    }
    onResult?.(won);
    buzz(won ? 'success' : 'medium', won ? 'win' : 'lose');
    await wait(400);
    setPhase('result');
  };

  const mustChoose = !!battle && !battle.over && !busy && lead === null && (battle.choose ?? []).includes('me') && !(live && lb?.iMoved);

  const act = async (action0: B.Action) => {
    if (!battle || busy || battle.over) return;
    setSwitching(false);
    const action: B.Action = lead !== null ? { ...action0, lead } : action0;
    setLead(null);
    if (live && lb) {
      setBusy(true);
      const res = await L.move(live, lb.turn, action);
      if (!res.ok) {
        setLine(res.text);
        setBusy(false);
      } else if (res.text === 'waiting') {
        setLine(`Move locked in! Waiting for ${opponent.name}…`);
      }
      // When both moves are in, the turn plays out from the effect below.
      return;
    }
    setBusy(true);
    const frames = B.playTurn(battle, action, B.aiAction(battle, 'them'));
    for (const f of frames) await playFrame(f);
    const after = frames[frames.length - 1].battle;
    setBattle(after);
    if (after.over) await endBattle(after.over === 'win', after);
    else setLine(`What will ${B.active(after, 'me').nickname} do?`);
    setBusy(false);
  };

  // Live battles: play each new turn as soon as it arrives.
  useEffect(() => {
    if (!live || !lb || phase === 'result') return;
    if (liveRt) {
      if (!battle && lb.battle) setBattle(lb.battle);
      // Real time: the fight runs over the live channel. Here we only catch a give-up or a claimed win.
      if (lb.status === 'done' && !rtDone.current) {
        rtDone.current = true;
        dropHostFight(live);
        endBattle(lb.won ?? false, lrt.view?.b ?? lb.battle);
      }
      return;
    }
    if (lb.theirReact && lb.theirReact.at !== reactAt) {
      setReactAt(lb.theirReact.at);
      setBubble(lb.theirReact.e);
      buzz('light', 'pop');
      setTimeout(() => setBubble(null), 2600);
    }
    if (!lb.battle) return;
    if (lb.turn > shownTurn.current) {
      shownTurn.current = lb.turn;
      (async () => {
        setBusy(true);
        for (const f of lb.last) await playFrame(f);
        setBattle(lb.battle);
        if (lb.battle!.over) await endBattle(lb.battle!.over === 'win', lb.battle);
        else setLine(`What will ${B.active(lb.battle!, 'me').nickname} do?`);
        setBusy(false);
      })();
      return;
    }
    if (busy) return;
    if (lb.battle.over || lb.status === 'done') {
      // Opened after it ended, or someone gave up / ran out of time.
      setBattle(lb.battle);
      endBattle(lb.won ?? false, lb.battle);
      return;
    }
    if (lb.iMoved) setLine(`Move locked in! Waiting for ${opponent.name}…`);
    else if (!line || line.startsWith('Move locked')) setLine(lb.turn === 0 ? (lb.theyMoved ? `${opponent.name} picked a move. Your turn!` : `${opponent.name} is ready. Pick your first move!`) : `What will ${B.active(lb.battle, 'me').nickname} do?`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lb?.turn, lb?.status, lb?.iMoved, lb?.theirReact?.at, lb?.battle]);

  const sendReact = (e: string) => {
    if (!live) return;
    L.react(live, e);
    setMyBubble(e);
    buzz('light', 'pop');
    setTimeout(() => setMyBubble(null), 2000);
  };
  const late = !!lb && lb.status === 'active' && lb.iMoved && !lb.theyMoved && new Date(lb.deadline).getTime() < Date.now();


  /** Real-time: shows one thing that happened, right away (nothing waits on it). */
  const fxEvent = (ev: B.BattleEvent, b: B.Battle) => {
    if (ev.kind === 'end') return;
    if (ev.text) setLine(ev.text);
    const att = ev.side;
    const tgt = ev.target ?? (att === 'me' ? 'them' : 'me');
    if (ev.kind === 'charge') {
      buzz('medium', 'whoosh');
      if (ev.move?.signature) setCutin({ id: Date.now(), name: ev.move.name, pet: B.active(b, att).nickname, color: ev.move.element === 'normal' ? '#FFD84D' : B.ELEMENT_COLOR[ev.move.element] });
      return;
    }
    if (ev.kind === 'move' || ev.kind === 'miss') {
      setCutin(null);
      if (ev.kind === 'move' && ev.damage === undefined) {
        doShake(10);
        setCallout({ id: Date.now(), text: 'HITS THE WHOLE TEAM!', color: '#FFD84D' });
        return;
      }
      Animated.sequence([
        Animated.timing(lunge[att], { toValue: 1, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.timing(lunge[att], { toValue: 0, duration: 200, useNativeDriver: true }),
      ]).start();
      if (ev.kind === 'miss') {
        buzz('light', 'whoosh');
        pop(tgt, 'Dodged!', '#FFFFFF');
        return;
      }
      const big = (ev.move ? rtCost(ev.move) >= 4 : false) || ev.crit;
      const superEff = (ev.effect ?? 1) > 1;
      buzz(big || superEff ? 'heavy' : 'medium', big || superEff ? 'special' : 'hit');
      burst(tgt, ev.move ? moveTint(ev.move) : '#FFFFFF', !!(big || superEff));
      if (big || superEff) doShake(superEff && big ? 12 : 8);
      if (superEff) setCallout({ id: Date.now(), text: `${ev.crit ? 'CRITICAL! ' : ''}SUPER EFFECTIVE! 2×`, color: '#5CE08A' });
      else if (ev.crit) setCallout({ id: Date.now(), text: 'CRITICAL HIT!', color: '#FFD84D' });
      hurt(tgt, !!(big || superEff), 380);
      pop(tgt, `-${ev.damage}`, (ev.effect ?? 1) > 1 || ev.crit ? '#FFD84D' : '#FFFFFF');
    } else if (ev.kind === 'burn') {
      buzz('light', 'hit');
      sting(tgt, /poison/.test(ev.text) ? '#D58BE6' : '#FF8A4C');
      pop(tgt, `-${ev.damage}`, /poison/.test(ev.text) ? '#D58BE6' : '#FF8A4C');
    } else if (ev.kind === 'heal') {
      buzz('light', 'chime');
      if (ev.healed) {
        healFx(att, /Full Potion/.test(ev.text) || ev.healed >= B.active(b, att).maxHp * 0.5);
        pop(att, `+${ev.healed} HP`, '#7CF0B5');
      }
    } else if (ev.kind === 'buff') {
      buzz('light', 'guard');
      pop(att, ev.move?.name ?? 'Blocked!', '#FFE27A');
    } else if (ev.kind === 'status') {
      const st = B.active(b, ev.side).status?.type;
      buzz('medium', 'hit');
      if (st) setCallout({ id: Date.now(), text: `${B.STATUS_INFO[st].label.toUpperCase()}!`, color: STATUS_COLOR[st] ?? '#FFFFFF' });
    } else if (ev.kind === 'faint') {
      const final = !!b.over;
      if (final) {
        doShake(14);
        flash.setValue(0.9);
        Animated.timing(flash, { toValue: 0, duration: 900, useNativeDriver: true }).start();
        buzz('heavy', 'special');
        victory(ev.side === 'me' ? 'them' : 'me');
      } else buzz('medium', 'hit');
      Animated.timing(faint[ev.side], { toValue: final ? 0.4 : 0, duration: final ? 1300 : 450, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
      if (!final && !(ev.side === 'me' && (b.choose ?? []).includes('me'))) setTimeout(() => faint[ev.side].setValue(1), 600);
    } else if (ev.kind === 'switch') {
      buzz('light', 'whoosh');
      faint[ev.side].setValue(1);
    }
  };
  const fxRef = useRef(fxEvent);
  fxRef.current = fxEvent;
  const endRef = useRef<(won: boolean, after: B.Battle | null) => Promise<void>>(async () => {});
  endRef.current = endBattle;
  const lrt = useLiveRt(lbNow, liveRt && phase !== 'result', (evs, v) => evs.forEach((e) => fxRef.current(e, v.b)));
  // A live real-time fight ends when the snapshot says so (on both phones).
  const liveOver = liveRt ? lrt.view?.b.over ?? null : null;
  useEffect(() => {
    if (!liveRt || !liveOver || rtDone.current) return;
    rtDone.current = true;
    const after = lrt.view!.b;
    setTimeout(() => {
      endRef.current(liveOver === 'win', after);
      if (live) dropHostFight(live);
    }, 1500);
  }, [liveOver]);

  // Real-time: the clock runs while you fight.
  useEffect(() => {
    if (!rtOn || liveRt || phase !== 'fight') return;
    let last = Date.now();
    const id = setInterval(() => {
      const st = rt.current;
      if (!st) return;
      const now = Date.now();
      const dt = Math.min(250, now - last);
      last = now;
      if (st.b.over) return;
      const evs = RT.rtTick(st, dt);
      evs.forEach((e) => fxRef.current(e, st.b));
      setTick((n) => (n + 1) % 1_000_000);
      if (st.b.over && !rtDone.current) {
        rtDone.current = true;
        const after = st.b;
        setTimeout(() => endRef.current(after.over === 'win', after), 1500);
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, rtOn]);

  const rtDo = (a: RT.RtAction) => {
    if (liveRt) {
      setSwitching(false);
      lrt.act(a);
      return;
    }
    const st = rt.current;
    if (!st || st.b.over) return;
    const evs = RT.rtAct(st, 'me', a);
    if (!evs.length) {
      buzz('light', 'tap');
      return;
    }
    setSwitching(false);
    evs.forEach((e) => fxEvent(e, st.b));
    setTick((n) => (n + 1) % 1_000_000);
    if (st.b.over && !rtDone.current) {
      rtDone.current = true;
      const after = st.b;
      setTimeout(() => endRef.current(after.over === 'win', after), 1500);
    }
  };
  const rtSendIn = (i: number) => {
    if (liveRt) {
      lrt.lead(i);
      faint.me.setValue(1);
      return;
    }
    const st = rt.current;
    if (!st) return;
    RT.rtLead(st, i).forEach((e) => fxEvent(e, st.b));
    faint.me.setValue(1);
    setTick((n) => (n + 1) % 1_000_000);
  };

  if (phase === 'pick') {
    const theirNames = opponent.team.slice(0, B.TEAM_SIZE).map((p) => `${p.nickname} (Lv ${Math.max(1, B.makeFighter(p, 'x').level)})`).join(', ');
    const buffText = setup.buffs.length ? ` Today’s habit buffs: ${setup.buffs.map((b) => `${b.emoji} ${b.label}`).join(', ')}.` : (HIDDEN.healthHabits ? ' Tip: reach your step goal and care for your pet for battle buffs!' : ' Tip: sleep 7+ hours, drink 6 glasses and walk 8,000 steps for battle buffs!');
    return (
      <PetPicker
        title={special?.title ?? "Pick your battle team"}
        subtitle={`${(special?.teamSize ?? B.TEAM_SIZE) === 1 ? 'Pick 1 pet' : `Up to ${special?.teamSize ?? B.TEAM_SIZE} pets`} vs ${opponent.name}: ${theirNames}.${special ? ' Your pets fight with the HP they have now, and lost HP stays down until you use a potion.' : ''}${buffText}`}
        pets={state.pets.map((p) => (special ? { pet: p, showHp: true, disabled: H.isKnockedOut(p) ? `${p.nickname} is knocked out and resting. Its HP starts coming back within a few minutes.` : undefined } : { pet: p }))}
        max={special?.teamSize ?? B.TEAM_SIZE}
        confirmLabel={(n) => (n ? `Battle with ${n} pet${n > 1 ? 's' : ''}!` : 'Pick at least 1 pet')}
        onConfirm={start}
        onClose={onClose}
      />
    );
  }

  // A live challenge that hasn't started: the battle room waits for them to accept and come in.
  if (live && lbNow && (lbNow.status === 'invited' || lbNow.status === 'declined' || lbNow.status === 'cancelled')) {
    return <LiveRoom lb={lbNow} name={opponent.name} sky={sky} onCancel={() => L.forfeit(lbNow.id)} onClose={onClose} />;
  }
  const st = liveRt ? lrt.view : rtOn ? rt.current : null;
  const view0 = st ? st.b : battle;
  if (!view0) return null;
  const view: B.Battle = view0;
  const battle1 = battle ?? view;
  const me = B.active(view, 'me');
  const them = B.active(view, 'them');

  return (
    <View style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <Animated.View style={[styles.arena, { transform: [{ translateX: shake }] }]} onLayout={(e) => setArenaW(e.nativeEvent.layout.width)}>
        <Backdrop element={them.element} sky={sky} scene={ARENA[them.element]} />
        <TeamDots fighters={view.theirs} index={view.ti} style={{ top: 10, right: 12 }} />
        <TeamDots fighters={view.mine} index={view.mi} style={{ bottom: 32, left: 16 }} />
        {st ? <Shield f={them} side="them" /> : null}
        {st ? <Shield f={me} side="me" /> : null}
        <FighterCard f={them} label={opponent.name} style={{ top: 34, left: 12 }} onType={() => setTip(typeTip(them.element))} rt={st ? { en: st.en.them, rate: RT.fillRate(st, 'them') } : undefined} />
        <FighterCard f={me} label="You" style={{ bottom: 40, right: 12 }} buffs={buffs} onType={() => setTip(typeTip(me.element))} rt={st ? { en: st.en.me, rate: RT.fillRate(st, 'me') } : undefined} />
        <FighterSprite f={them} side="them" lunge={lunge.them} hit={hit.them} faint={faint.them} hop={hop.them} tint={tint.them} tintColor={tintColor.them} style={{ top: 78, right: 24 }} />
        <FighterSprite f={me} side="me" lunge={lunge.me} hit={hit.me} faint={faint.me} hop={hop.me} tint={tint.me} tintColor={tintColor.me} style={{ bottom: 56, left: 20 }} glow={buffs.length} />
        {st ? <EffectChips f={them} maxMs={st.maxMs} style={{ top: 150, left: 12 }} /> : null}
        {st ? <EffectChips f={me} maxMs={st.maxMs} style={{ bottom: 168, right: 12, alignItems: 'flex-end' }} /> : null}
        {st?.windup ? <Windup st={st} /> : null}
        {st && !view.over && st.t >= RT.RT_TIME_LIMIT - RT.RT_CLOCK_SHOW ? (
          <View pointerEvents="none" style={styles.clockWrap}>
            <View style={styles.clock}><Text style={styles.clockText}>{`0:${String(Math.max(0, Math.ceil((RT.RT_TIME_LIMIT - st.t) / 1000))).padStart(2, '0')}`}</Text></View>
          </View>
        ) : null}
        {bubble ? <View style={[styles.bubble, { top: 64, right: 120 }]}><PopIn from={0.3}><Text style={styles.bubbleText}>{bubble}</Text></PopIn></View> : null}
        {myBubble ? <View style={[styles.bubble, { bottom: 150, left: 110 }]}><PopIn from={0.3}><Text style={styles.bubbleText}>{myBubble}</Text></PopIn></View> : null}
        {live ? <View style={styles.liveTag}><Text style={styles.liveTagText}>{liveRt ? '● LIVE' : `● LIVE · Turn ${(lb?.turn ?? 0) + 1}`}</Text></View> : null}
        {pops.map((p) => (
          <DamagePop key={p.id} side={p.side} text={p.text} color={p.color} onDone={() => setPops((list) => list.filter((x) => x.id !== p.id))} />
        ))}
        {bursts.map((b) => (
          <HitBurst key={b.id} side={b.side} color={b.color} big={b.big} onDone={() => setBursts((list) => list.filter((x) => x.id !== b.id))} />
        ))}
        {fx.map((e) => {
          const done = () => setFx((l) => l.filter((x) => x.id !== e.id));
          if (e.kind === 'star') return <ImpactStar key={e.id} side={e.side} onDone={done} />;
          if (e.kind === 'sweat') return <SweatDrops key={e.id} side={e.side} color="#9FE8FF" onDone={done} />;
          return <HealFx key={e.id} side={e.side} big={e.kind === 'bigHeal'} onDone={done} />;
        })}
        {callout ? <Callout key={callout.id} text={callout.text} color={callout.color} onDone={() => setCallout(null)} /> : null}
        {cutin ? <SignatureCutIn key={cutin.id} {...cutin} /> : null}
        <Animated.View pointerEvents="none" style={[styles.flash, { opacity: flash }]} />
        {game ? (
          <View style={[StyleSheet.absoluteFill, { zIndex: 250 }]}>
            <GestureGame
              gesture={gestureFor(game) as Exclude<ReturnType<typeof gestureFor>, 'instant'>}
              move={game}
              color={moveColor(game)}
              foe={{ x: arenaW - 24 - 64, y: 78 + 74 }}
              onDone={(grade) => { const m = game; setGame(null); act({ type: 'move', moveId: m.id, grade }); }}
            />
          </View>
        ) : null}
      </Animated.View>
      {tip ? <View style={[StyleSheet.absoluteFill, { zIndex: 300 }]}><InfoPop tip={tip} onClose={() => setTip(null)} /></View> : null}

      <View style={styles.panel}>
        {phase === 'fight' && liveRt && st && !st.b.over && !lrt.together ? (
          <LiveWait
            name={opponent.name}
            first={lrt.awayMs === Infinity}
            awayMs={lrt.awayMs}
            onClaim={async () => {
              if (!live || rtDone.current) return;
              rtDone.current = true;
              await L.finish(live, lrt.host);
              dropHostFight(live);
              endRef.current(true, st.b);
            }}
            onGiveUp={() => { if (live) { L.forfeit(live); dropHostFight(live); } }}
            onClose={onClose}
          />
        ) : phase === 'fight' && st ? (
          <RtPanel
            st={st}
            line={line}
            switching={switching}
            setSwitching={setSwitching}
            onAct={rtDo}
            onSendIn={rtSendIn}
            special={!!special}
            potions={special ? (['small', 'full'] as const).map((k) => ({ k, n: H.potionsOf(state, k) })) : []}
            onPotion={(k) => {
              const cur = rt.current;
              if (!cur || cur.t < cur.cool.me) return;
              const f = B.active(cur.b, 'me');
              if (f.hp >= f.maxHp) return;
              const after = H.takePotion(stateRef.current, k);
              if (!after) return;
              apply(() => after);
              rtDo({ type: 'potion', heal: H.POTION_HEAL[k], label: H.POTION_ITEM[k] });
            }}
            runLabel={liveRt ? (sureQuit ? 'Tap again to give up' : 'Give up') : 'Run away'}
            onRun={() => {
              if (liveRt) {
                if (!sureQuit) {
                  setSureQuit(true);
                  setTimeout(() => setSureQuit(false), 4000);
                } else if (live) {
                  L.forfeit(live);
                  dropHostFight(live);
                }
                return;
              }
              if (special && rt.current && !ended.current) {
                ended.current = true;
                special.onEnd(false, rt.current.b, team);
              }
              onClose();
            }}
          />
        ) : phase === 'fight' ? (
          <>
            <Text style={styles.line} numberOfLines={2}>{line}</Text>
            {mustChoose ? (
              <View style={{ gap: 8 }}>
                <View>
                  <Text style={styles.pickKicker}>YOUR PET FAINTED</Text>
                  <Text style={styles.pickTitle}>Who goes in next?</Text>
                  <Text style={[styles.tip, { textAlign: 'left' }]}>{them.nickname} is {B.ELEMENT_LABEL[them.element]} type. Switching in is free.</Text>
                </View>
                <View style={{ gap: 8 }}>
                  {battle1.mine.map((f, i) => {
                    if (f.hp <= 0) return null;
                    const sp = SPECIES_BY_ID[f.speciesId];
                    const pct = f.maxHp ? f.hp / f.maxHp : 0;
                    return (
                      <Pressable key={f.key} onPress={() => { setLead(i); setBattle(B.previewLead(battle1, 'me', i)); faint.me.setValue(1); setLine(`Go, ${f.nickname}! What will ${f.nickname} do?`); buzz('light', 'whoosh'); }} style={[styles.swCard, B.effectiveness(f.element, them.element) > 1 && styles.swGood]} accessibilityRole="button" accessibilityLabel={`Send in ${f.nickname}, ${f.hp} of ${f.maxHp} HP`}>
                        <View style={styles.swHead}>
                          <PetSprite species={sp} stage={stageFor(f.xp)} size={46} skin={f.skin} hat={f.hat} />
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={styles.switchName} numberOfLines={1}>{f.nickname} <Text style={styles.swLv}>Lv {f.level}</Text></Text>
                            <View style={styles.swTags}>
                              <View style={[styles.el, { backgroundColor: B.ELEMENT_COLOR[f.element] }]}><Text style={styles.elText}>{B.ELEMENT_LABEL[f.element]}</Text></View>
                              <Text style={styles.switchHp}>{`${f.hp}/${f.maxHp} HP`}</Text>
                              <Matchup f={f} foe={them} />
                            </View>
                            <View style={styles.swBar}><View style={[styles.swFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: pct > 0.5 ? '#2EB88A' : pct > 0.2 ? '#F2A23C' : '#E5533D' }]} /></View>
                          </View>
                          <Text style={styles.swGo}>Send in</Text>
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ) : switching ? (
              <View style={{ gap: 8 }}>
                <Text style={styles.tip}>Switching uses your turn. Tap a pet to see its moves.</Text>
                <ScrollView style={{ maxHeight: 340 }} contentContainerStyle={{ gap: 8 }}>
                  {battle1.mine.map((f, i) => {
                    const sp = SPECIES_BY_ID[f.speciesId];
                    const out = i === battle1.mi;
                    const down = f.hp <= 0;
                    const open = peek === f.key;
                    const pct = f.maxHp ? f.hp / f.maxHp : 0;
                    return (
                      <View key={f.key} style={[styles.swCard, open && { borderColor: colors.mint }, (out || down) && { opacity: 0.5 }]}>
                        <Pressable
                          onPress={() => setPeek(open ? null : f.key)}
                          style={styles.swHead}
                          accessibilityRole="button"
                          accessibilityLabel={`${f.nickname}, ${B.ELEMENT_LABEL[f.element]}, ${down ? 'knocked out' : `${f.hp} of ${f.maxHp} HP`}. Show moves`}
                        >
                          <PetSprite species={sp} stage={stageFor(f.xp)} size={46} skin={f.skin} hat={f.hat} />
                          <View style={{ flex: 1, gap: 3 }}>
                            <Text style={styles.switchName} numberOfLines={1}>
                              {f.nickname} <Text style={styles.swLv}>Lv {f.level}{out ? ' · out now' : ''}</Text>
                            </Text>
                            <View style={styles.swTags}>
                              <View style={[styles.el, { backgroundColor: B.ELEMENT_COLOR[f.element] }]}><Text style={styles.elText}>{B.ELEMENT_LABEL[f.element]}</Text></View>
                              <Text style={styles.switchHp}>{down ? 'Knocked out' : `${f.hp}/${f.maxHp} HP`}</Text>
                              {!down ? <Matchup f={f} foe={them} /> : null}
                            </View>
                            <View style={styles.swBar}><View style={[styles.swFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: pct > 0.5 ? '#2EB88A' : pct > 0.2 ? '#F2A23C' : '#E5533D' }]} /></View>
                          </View>
                          <Text style={styles.swChevron}>{open ? '⌃' : '⌄'}</Text>
                        </Pressable>
                        {open ? (
                          <View style={{ gap: 2, marginTop: 6 }}>
                            {!out && !down ? <Button primary label={`Send in ${f.nickname}`} onPress={() => { setPeek(null); act({ type: 'switch', index: i }); }} style={{ marginBottom: 4 }} /> : null}
                            {f.moves.map((m) => (
                              <View key={m.id} style={styles.swMove}>
                                <View style={[styles.swMoveBar, { backgroundColor: moveColor(m) }]} />
                                <View style={{ flex: 1 }}>
                                  <Text style={styles.swMoveName}>
                                    {m.name} <Text style={{ color: moveColor(m) }}>{m.element === 'normal' ? 'Normal' : B.ELEMENT_LABEL[m.element]}</Text>
                                  </Text>
                                  <Text style={styles.swMoveDesc} numberOfLines={2}>{[m.power ? `${m.power} power` : null, m.desc].filter(Boolean).join(' · ')}</Text>
                                </View>
                                <Text style={styles.swCost}>{m.cost} energy</Text>
                              </View>
                            ))}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}
                </ScrollView>
                <Button small label="Back to moves" onPress={() => setSwitching(false)} />
              </View>
            ) : (
              <>
                <View style={styles.energyRow}>
                  <Text style={styles.energyLabel}>Energy</Text>
                  {Array.from({ length: B.MAX_ENERGY }, (_, i) => (
                    <View key={i} style={[styles.pip, i < me.energy && styles.pipOn]}>
                      <Icon name="bolt" size={11} color="#FFFFFF" filled strokeWidth={1.5} />
                    </View>
                  ))}
                  <Text style={styles.energyHint}>+1 each turn</Text>
                </View>
                <View style={styles.moves}>
                  {B.allMoves(me).map((m) => (
                    <MoveButton key={m.id} m={m} foe={them} energy={me.energy} disabled={busy || !!game || !!lb?.iMoved} onPress={() => (HIDDEN.gestures || gestureFor(m) === 'instant' ? act({ type: 'move', moveId: m.id }) : setGame(m))} />
                  ))}
                </View>
                {special ? (
                  <View style={styles.potionRow}>
                    {(['small', 'full'] as const).map((k) => {
                      const n = H.potionsOf(state, k);
                      const off = busy || !n || me.hp >= me.maxHp;
                      return (
                        <Pressable
                          key={k}
                          disabled={off}
                          onPress={() => {
                            const after = H.takePotion(stateRef.current, k);
                            if (!after) return;
                            apply(() => after);
                            act({ type: 'potion', heal: H.POTION_HEAL[k], label: H.POTION_ITEM[k] });
                          }}
                          style={[styles.potionBtn, { borderColor: POTION_COLOR[k] }, off && { opacity: 0.4 }]}
                          accessibilityRole="button"
                          accessibilityLabel={`Drink a ${H.POTION_ITEM[k]}, ${n} left. Uses your turn.`}
                        >
                          <PotionIcon kind={k} size={26} />
                          <Text style={styles.potionText}>{k === 'small' ? 'Small' : 'Full'} · {n}</Text>
                        </Pressable>
                      );
                    })}
                    <Text style={styles.potionHint}>Uses your turn</Text>
                  </View>
                ) : null}
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Pressable onPress={() => !busy && !lb?.iMoved && battle1.mine.filter((f) => f.hp > 0).length > 1 && setSwitching(true)} accessibilityRole="button" style={{ opacity: battle1.mine.filter((f) => f.hp > 0).length > 1 ? 1 : 0.4 }}>
                    <Text style={styles.link}>Switch pet</Text>
                  </Pressable>
                  {live ? (
                    <Pressable onPress={() => { if (!sureQuit) { setSureQuit(true); setTimeout(() => setSureQuit(false), 4000); } else if (live) L.forfeit(live); }} accessibilityRole="button">
                      <Text style={[styles.run, sureQuit && { color: '#C4562F' }]}>{sureQuit ? 'Tap again to give up' : 'Give up'}</Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    onPress={() => {
                      // Running from a wild pet or the tower keeps the HP you lost.
                      if (special && battle && !ended.current) {
                        ended.current = true;
                        special.onEnd(false, battle, team);
                      }
                      onClose();
                    }}
                    accessibilityRole="button"
                  >
                    <Text style={styles.run}>{live ? 'Close' : 'Run away'}</Text>
                  </Pressable>
                </View>
                {live ? (
                  <View style={styles.reactRow}>
                    {REACTIONS.map((e) => (
                      <Pressable key={e} onPress={() => sendReact(e)} style={styles.reactBtn} accessibilityRole="button" accessibilityLabel={`React ${e}`}>
                        <Text style={{ fontSize: 20 }}>{e}</Text>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {late ? <Button small primary label={`${opponent.name} ran out of time. Claim the win`} onPress={() => live && L.claimTimeout(live)} /> : null}
              </>
            )}
          </>
        ) : (
          <Result won={outcome ?? view.over === 'win'} timeUp={!!st?.timeUp} lines={lines} special={special} reward={reward} raid={raid} rp={rp} points={ranked?.points ?? null} name={opponent.name} onRematch={live || special ? undefined : () => { setRaid(null); setRp(null); setOutcome(null); setPhase('pick'); }} onClose={onClose} />
        )}
      </View>
    </View>
  );
}

function MoveButton({ m, foe, energy, disabled, onPress }: { m: MoveDef; foe: B.Fighter; energy: number; disabled?: boolean; onPress: () => void }) {
  const press = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!m.signature) return;
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 800, useNativeDriver: false }),
      Animated.timing(glow, { toValue: 0, duration: 800, useNativeDriver: false }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [m.signature]);
  const affordable = energy >= m.cost;
  const eff = m.kind === 'attack' ? B.effectiveness(m.element, foe.element) : 1;
  const off = disabled || !affordable;
  const c = m.signature ? '#E5A800' : moveColor(m);
  const g = gestureFor(m);
  const hint = m.kind === 'attack' ? `Power ${m.power}${m.priority ? ' · First' : ''}` : m.desc;
  // The badge: 2× or ½ for attacks; otherwise the one-word effect.
  const tag = m.kind === 'attack'
    ? effTag(eff) || (m.status && m.status.chance >= 0.6 ? B.STATUS_INFO[m.status.type].label : '')
    : m.kind === 'buff' ? B.BUFF_INFO[m.buff!].label : m.kind === 'heal' ? (m.cure ? 'Heal + cure' : 'Heal') : '';
  const tagColor = eff > 1 ? '#1E9E6A' : eff < 1 ? '#8A93A6' : m.status ? STATUS_COLOR[m.status.type] ?? c : c;
  const typeName = m.element === 'normal' ? 'Normal' : B.ELEMENT_LABEL[m.element];
  return (
    <Pressable
      style={{ width: m.signature ? '100%' : '48.5%' }}
      onPress={off ? undefined : onPress}
      onPressIn={() => !off && Animated.spring(press, { toValue: 0.93, friction: 6, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityState={{ disabled: off }}
      accessibilityLabel={`${m.name}${m.signature ? ', signature move, once per battle' : ''}, ${typeName}${eff > 1 ? ', 2 times damage' : eff < 1 ? ', half damage' : ''}, costs ${m.cost} energy`}
    >
      {/* The press bounce runs on the native driver and the signature glow on JS, so they live on separate views (mixing them on one view crashes). */}
      <Animated.View style={{ transform: [{ scale: press }] }}>
      <Animated.View
        style={[
          styles.move,
          { borderColor: c, backgroundColor: m.signature ? '#FFF8DC' : '#FFFFFF' },
          m.signature && { shadowColor: '#FFC400', shadowOpacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.8] }) as any, shadowRadius: 12, shadowOffset: { width: 0, height: 0 }, elevation: 6 },
          off && { opacity: 0.4 },
        ]}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={{ fontSize: 20 }}>{m.emoji}</Text>
          <Text style={[styles.moveName, { flex: 1 }]} numberOfLines={1}>{m.name}</Text>
          {tag ? <View style={[styles.effTag, { backgroundColor: tagColor }]}><Text style={styles.effTagText}>{tag}</Text></View> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <Text style={[styles.moveHint, { flexShrink: 1 }]} numberOfLines={1}>
            <Text style={{ color: m.signature ? '#B07D00' : moveColor(m), fontWeight: '800' }}>{m.signature ? 'Signature' : typeName}</Text> · {hint}
          </Text>
          {!HIDDEN.gestures && g !== 'instant' ? <Text style={styles.gestureTag}>{GESTURE_LABEL[g]}</Text> : null}
          <Text style={[styles.cost, { backgroundColor: m.cost ? '#FFF1C9' : '#EAF7F1' }]}>{m.signature ? 'Once' : m.cost ? `${m.cost}⚡` : 'Free'}</Text>
        </View>
      </Animated.View>
      </Animated.View>
    </Pressable>
  );
}

/** 2× / 1× / ½: how this pet's own type does against the opponent out now. */
function Matchup({ f, foe }: { f: B.Fighter; foe: B.Fighter }) {
  const eff = B.effectiveness(f.element, foe.element);
  const bg = eff > 1 ? '#1E9E6A' : eff < 1 ? '#7D879B' : '#9AA8A2';
  return (
    <View style={[styles.effTag, { backgroundColor: bg }]} accessibilityLabel={`${eff > 1 ? 'Double' : eff < 1 ? 'Half' : 'Normal'} damage against ${foe.nickname}`}>
      <Text style={styles.effTagText}>{eff > 1 ? '2×' : eff < 1 ? '½' : '1×'} vs {foe.nickname}</Text>
    </View>
  );
}

/** Full-screen gold flash when a pet uses its signature move. */
function SignatureCutIn({ name, pet, color, small }: { name: string; pet: string; color: string; small?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1250, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, []);
  const opacity = v.interpolate({ inputRange: [0, 0.1, 0.8, 1], outputRange: [0, 1, 1, 0] });
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cutin, { opacity }]}>
      <Animated.View style={[styles.cutBand, { backgroundColor: color, transform: [{ translateX: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [-400, 0, 30] }) }, { rotate: '-6deg' }] }]}>
        <Text style={styles.cutSmall}>{small ?? `${pet.toUpperCase()}'S SIGNATURE MOVE`}</Text>
        <Text style={styles.cutBig}>{name.toUpperCase()}!</Text>
      </Animated.View>
    </Animated.View>
  );
}

function Result({ won, timeUp, lines, special, reward, raid, rp, points, name, onRematch, onClose }: { won: boolean; timeUp?: boolean; lines?: ResultLine[] | null; special?: SpecialBattle; reward: B.BattleReward | null; raid: { dmg: number; boss: string } | null; rp: number | null; points: number | null; name: string; onRematch?: () => void; onClose: () => void }) {
  const { width, height } = useScreenSize();
  const nm = name === 'Wild pets' ? 'the wild pets' : name;
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      {won ? <Confetti width={width} height={height} amount={70} /> : null}
      <PopIn from={0.2}>
        <Text style={[styles.result, { color: won ? '#E5A800' : colors.ink }]}>{won ? 'YOU WIN!' : 'So close!'}</Text>
      </PopIn>
      {timeUp ? <Text style={styles.timeUp}>{won ? `Time's up! You had more health left than ${nm}.` : `Time's up! ${nm[0].toUpperCase() + nm.slice(1)} had more health left.`}</Text> : null}
      <Text style={styles.resultSub}>{special ? (won ? special.winText : special.loseText) ?? '' : won ? `You beat ${nm}!` : `${nm[0].toUpperCase() + nm.slice(1)} won this time. Train your pets and try new moves!`}</Text>
      {special ? (
        lines && lines.length ? (
          <PopIn delay={200}>
            <View style={styles.lines}>
              {lines.map((l, i) => (
                <View key={i} style={styles.lineRow}>
                  <Text style={styles.lineLabel}>{l.label}</Text>
                  <Text style={[styles.lineValue, l.color ? { color: l.color } : null]}>{l.value}</Text>
                </View>
              ))}
            </View>
          </PopIn>
        ) : null
      ) : reward && reward.rewarded ? (
        <PopIn delay={200}>
          <View style={styles.rewardRow}>
            <View style={styles.reward}><CoinText style={styles.rewardText}>+{reward.coins}</CoinText></View>
            {reward.chest ? <View style={styles.reward}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><ChestIcon kind="bronze" size={24} /><Text style={styles.rewardText}>Bronze chest</Text></View></View> : null}
          </View>
        </PopIn>
      ) : (
        <Text style={styles.tip}>Battle rewards are used up for today. You can still battle for fun!</Text>
      )}
      {rp ? (
        <PopIn delay={300}>
          <View style={[styles.reward, { backgroundColor: tierFor(points ?? 0).color }]}>
            <Text style={[styles.rewardText, { color: '#fff' }]}>{tierFor(points ?? 0).emoji} {rp > 0 ? '+' : ''}{rp} ranked points{points != null ? ` · ${points} total` : ''}</Text>
          </View>
        </PopIn>
      ) : null}
      {raid ? (
        <PopIn delay={400}>
          <View style={[styles.reward, { backgroundColor: '#2A1E3D' }]}><Text style={[styles.rewardText, { color: '#fff' }]}>🐉 {raid.dmg} damage to {raid.boss}!</Text></View>
        </PopIn>
      ) : null}
      <View style={{ flexDirection: 'row', gap: 10, alignSelf: 'stretch' }}>
        {onRematch ? <Button label="Rematch" onPress={onRematch} style={{ flex: 1 }} /> : null}
        <Button primary label="Done" onPress={onClose} style={{ flex: 1 }} />
      </View>
    </View>
  );
}

function TeamDots({ fighters, index, style }: { fighters: B.Fighter[]; index: number; style: any }) {
  return (
    <View style={[styles.dots, style]}>
      {fighters.map((f, i) => (
        <View key={f.key} style={[styles.ball, f.hp === 0 && styles.ballOut, i === index && f.hp > 0 && styles.ballOn]} />
      ))}
    </View>
  );
}

function FighterCard({ f, label, style, buffs, onType, rt }: { f: B.Fighter; label: string; style: any; buffs?: B.HabitBuff[]; onType?: () => void; rt?: { en: number; rate: number } }) {
  const pct = f.hp / f.maxHp;
  const hpColor = pct > 0.5 ? '#2FB58A' : pct > 0.2 ? '#FFC94D' : '#FF6B4A';
  const w = useRef(new Animated.Value(pct)).current;
  // Damage leaves a red chip that lingers, then drains. A heal fills over a pale ghost bar, then glints.
  const chip = useRef(new Animated.Value(pct)).current;
  const glint = useRef(new Animated.Value(0)).current;
  const [ghost, setGhost] = useState<number | null>(null);
  const prev = useRef({ pct, key: f.key });
  useEffect(() => {
    const was = prev.current;
    prev.current = { pct, key: f.key };
    if (was.key !== f.key) {
      // A new fighter came in: no chip or fill, just show its HP.
      w.setValue(pct);
      chip.setValue(pct);
      setGhost(null);
      return;
    }
    if (pct < was.pct) {
      Animated.timing(w, { toValue: pct, duration: 140, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
      Animated.sequence([Animated.delay(250), Animated.timing(chip, { toValue: pct, duration: 380, easing: Easing.in(Easing.quad), useNativeDriver: false })]).start();
    } else if (pct > was.pct) {
      chip.setValue(pct);
      setGhost(pct);
      Animated.timing(w, { toValue: pct, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
        setGhost(null);
        glint.setValue(0.8);
        Animated.timing(glint, { toValue: 0, duration: 320, useNativeDriver: false }).start();
      });
    }
  }, [pct, f.key]);
  const buffWords = (Object.keys(f.buffs) as (keyof typeof B.BUFF_INFO)[]).map((k) => B.BUFF_INFO[k].label);
  return (
    <View style={[styles.fcard, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Text style={styles.fname} numberOfLines={1}>{f.nickname}</Text>
        <Text style={styles.flv}>Lv {f.level}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Pressable onPress={onType} hitSlop={6} accessibilityRole="button" accessibilityLabel={`${B.ELEMENT_LABEL[f.element]} type. What beats it?`} style={[styles.el, { backgroundColor: B.ELEMENT_COLOR[f.element] }]}><Text style={styles.elText}>{B.ELEMENT_LABEL[f.element]}</Text></Pressable>
        <Text style={styles.flabel} numberOfLines={1}>{label}{buffs?.length ? ` · ${buffs.map((b) => b.emoji).join('')}` : ''}</Text>
      </View>
      <View style={styles.hpTrack}>
        <Animated.View style={[styles.hpLayer, { backgroundColor: '#FF5A5A', width: chip.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
        {ghost != null ? <View style={[styles.hpLayer, { backgroundColor: 'rgba(124,240,181,0.45)', width: `${Math.round(ghost * 100)}%` }]} /> : null}
        <Animated.View style={[styles.hpLayer, { borderRadius: 999, backgroundColor: hpColor, width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: glint }]} />
      </View>
      {rt ? (
        <>
          <Text style={styles.hpText}>{f.hp} / {f.maxHp} HP</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Icon name="bolt" size={12} color="#E5A800" filled strokeWidth={1.5} />
            <EnergyBar en={rt.en} width={120} height={8} />
            <Text style={styles.rateText}>{rt.rate <= 0 ? 'stopped' : `${(1 / rt.rate).toFixed(1)}s`}</Text>
          </View>
        </>
      ) : (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={styles.hpText}>{f.hp} / {f.maxHp} HP</Text>
          <Text style={styles.hpText}>⚡{f.energy}</Text>
        </View>
      )}
      {!rt && (f.status || buffWords.length) ? (
        <View style={{ flexDirection: 'row', gap: 4, flexWrap: 'wrap' }}>
          {f.status ? <View style={[styles.stTag, { backgroundColor: STATUS_COLOR[f.status.type] ?? '#888' }]}><Text style={styles.stText}>{B.STATUS_INFO[f.status.type].label}</Text></View> : null}
          {buffWords.map((w) => <View key={w} style={[styles.stTag, { backgroundColor: '#2FB58A' }]}><Text style={styles.stText}>{w}</Text></View>)}
        </View>
      ) : null}
    </View>
  );
}

function FighterSprite({ f, side, lunge, hit, faint, hop, tint, tintColor, style, glow = 0 }: { f: B.Fighter; side: B.Side; lunge: Animated.Value; hit: Animated.Value; faint: Animated.Value; hop: Animated.Value; tint: Animated.Value; tintColor: string; style: any; glow?: number }) {
  const sp = SPECIES_BY_ID[f.speciesId];
  const dir = side === 'me' ? 1 : -1;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(bob, { toValue: 1, duration: 700 + (side === 'me' ? 0 : 150), easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(bob, { toValue: 0, duration: 700 + (side === 'me' ? 0 : 150), easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <Animated.View
      style={[
        { position: 'absolute' },
        style,
        {
          opacity: Animated.multiply(faint, hit.interpolate({ inputRange: [0, 0.15, 0.3, 0.45, 0.6, 1], outputRange: [1, 0.55, 1, 0.55, 1, 1] })),
          transformOrigin: '50% 100%',
          transform: [
            // Knocked back, away from the attacker, then settles.
            { translateX: Animated.add(lunge.interpolate({ inputRange: [0, 1], outputRange: [0, 46 * dir] }), hit.interpolate({ inputRange: [0, 0.22, 0.6, 1], outputRange: [0, -34 * dir, -6 * dir, 0] })) },
            {
              translateY: Animated.add(
                Animated.add(Animated.add(lunge.interpolate({ inputRange: [0, 1], outputRange: [0, -24 * dir] }), bob.interpolate({ inputRange: [0, 1], outputRange: [0, -5] })), faint.interpolate({ inputRange: [0, 1], outputRange: [40, 0] })),
                hop.interpolate({ inputRange: [0, 0.3, 0.6, 0.8, 1], outputRange: [0, -14, 0, -4, 0] }),
              ),
            },
            { rotate: faint.interpolate({ inputRange: [0, 1], outputRange: [`${-12 * dir}deg`, '0deg'] }) },
            // A quick squash and wobble.
            { scaleX: hit.interpolate({ inputRange: [0, 0.12, 0.3, 0.45, 1], outputRange: [1, 1.16, 0.93, 1.03, 1] }) },
            { scaleY: hit.interpolate({ inputRange: [0, 0.12, 0.3, 0.45, 1], outputRange: [1, 0.78, 1.07, 0.98, 1] }) },
          ],
        },
      ]}
    >
      <PowerGlow count={glow} size={side === 'me' ? 150 : 128} />
      <PopIn key={f.key}>
        <PetSprite species={sp} stage={stageFor(f.xp)} size={side === 'me' ? 150 : 128} shiny={f.shiny} skin={f.skin} hat={f.hat} aura={f.aura} mood={f.status?.type === 'drowsy' ? 'sleepy' : 'happy'} flash={tint} flashColor={tintColor} />
      </PopIn>
    </Animated.View>
  );
}

/** A ring of color that bursts out where a hit lands. */
function HitBurst({ side, color, big, onDone }: { side: B.Side; color: string; big: boolean; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: big ? 600 : 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(onDone);
  }, []);
  const size = big ? 170 : 120;
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: big ? 10 : 6, borderColor: color },
        side === 'them' ? { top: 120 - size / 2 + 40, right: 84 - size / 2 + 40 } : { bottom: 120 - size / 2 + 40, left: 84 - size / 2 + 40 },
        { opacity: v.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.9, 0.8, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1.2] }) }] },
      ]}
    />
  );
}

/** Big text across the arena for critical and super effective hits. */
function Callout({ text, color, onDone }: { text: string; color: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(onDone);
  }, []);
  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        styles.callout,
        { color, opacity: v.interpolate({ inputRange: [0, 0.1, 0.75, 1], outputRange: [0, 1, 1, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 0.12, 0.25, 1], outputRange: [0.4, 1.25, 1, 1] }) }, { rotate: '-4deg' }] },
      ]}
    >
      {text}
    </Animated.Text>
  );
}

function DamagePop({ side, text, color, onDone }: { side: B.Side; text: string; color: string; onDone: () => void }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(onDone);
  }, []);
  return (
    <Animated.Text
      pointerEvents="none"
      style={[
        styles.pop,
        side === 'them' ? { top: 90, right: 70 } : { bottom: 150, left: 80 },
        { color, opacity: v.interpolate({ inputRange: [0, 0.1, 0.7, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [0, -50] }) }, { scale: v.interpolate({ inputRange: [0, 0.15, 1], outputRange: [0.5, 1.3, 1] }) }] },
      ]}
    >
      {text}
    </Animated.Text>
  );
}


/** A move's description for real-time battles (seconds instead of turns). */
function rtDesc(m: MoveDef): string {
  if (m.kind === 'energy') return 'Energy fills faster for 5s';
  const secs = Math.round(B.rtBuffMs(m) / 1000);
  return m.desc.replace(/for \d turns?/, `for ${secs}s`).replace(/,? ?(and|but)? ?(always )?goes first\.?/i, '.').replace(/^Weaker\.$/, 'A quick, light hit.');
}

/** Five bolts in a row; the one filling right now shows how far along it is. */
function EnergyBar({ en, width, height = 10 }: { en: number; width: number; height?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: 3, width }}>
      {Array.from({ length: RT.RT_MAX }, (_, i) => {
        const fill = Math.max(0, Math.min(1, en - i));
        return (
          <View key={i} style={{ flex: 1, height, borderRadius: height / 2, backgroundColor: '#ECE6D2', overflow: 'hidden' }}>
            <View style={{ width: `${Math.round(fill * 100)}%`, height: '100%', backgroundColor: fill >= 1 ? '#F2B233' : '#F6CF6E' }} />
          </View>
        );
      })}
    </View>
  );
}

const BUFF_COLOR: Record<string, string> = { atkUp: '#E5484D', defUp: '#3D8FD6', dodgeUp: '#7F77DD', guard: '#3D8FD6', spdUp: '#E5A800', block: '#5B6B8C', evade: '#4FB985', counter: '#C2365C', focus: '#E5A800' };
const GOOD_BUFFS = new Set(['atkUp', 'defUp', 'dodgeUp', 'guard', 'spdUp', 'block', 'evade', 'counter', 'focus']);

/** A small circle that empties as time runs out. */
function TimerRing({ left, color, size = 24 }: { left: number; color: string; size?: number }) {
  const r = size / 2 - 3;
  const c = 2 * Math.PI * r;
  return (
    <Svg width={size} height={size}>
      <Circle cx={size / 2} cy={size / 2} r={r} stroke="#E6ECE9" strokeWidth={3.5} fill="#FFFFFF" />
      <Circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={3.5} fill="none" strokeDasharray={`${c}`} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, left)))} strokeLinecap="round" transform={`rotate(-90 ${size / 2} ${size / 2})`} />
    </Svg>
  );
}

/** Every buff and debuff on a pet, each with its timer ring. */
function EffectChips({ f, maxMs, style }: { f: B.Fighter; maxMs: Record<string, number>; style: any }) {
  if (f.hp <= 0) return null;
  const chips: { id: string; label: string; ms: number; max: number; color: string; down?: boolean }[] = [];
  (Object.keys(f.buffs) as (keyof typeof B.BUFF_INFO)[]).forEach((k) => {
    const ms = f.buffs[k] ?? 0;
    const max = maxMs[`${f.key}:${k}`] ?? ms;
    chips.push({ id: k, label: k === 'guard' ? 'Shield' : B.BUFF_INFO[k].label, ms, max, color: BUFF_COLOR[k] ?? '#2FB58A', down: !GOOD_BUFFS.has(k) });
  });
  if (f.status) {
    const max = maxMs[`${f.key}:${f.status.type}`] ?? f.status.turns;
    chips.push({ id: f.status.type, label: B.STATUS_INFO[f.status.type].label, ms: f.status.turns, max, color: STATUS_COLOR[f.status.type] ?? '#888', down: true });
  }
  if (!chips.length) return null;
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', gap: 4, zIndex: 6 }, style]}>
      {chips.map((c) => (
        <PopIn key={c.id}>
          <View style={styles.chip}>
            <TimerRing left={c.max ? c.ms / c.max : 1} color={c.color} />
            <Text style={[styles.chipText, c.down && { color: '#B23B3B' }]}>{c.label}{c.ms < 60_000 ? ` ${Math.ceil(c.ms / 1000)}s` : ''}</Text>
          </View>
        </PopIn>
      ))}
    </View>
  );
}

/** A see-through bubble around a pet while Shield Wall (or a block) is up. */
function Shield({ f, side }: { f: B.Fighter; side: B.Side }) {
  if (f.hp <= 0 || !(f.buffs.guard || f.buffs.block || f.buffs.defUp)) return null;
  const size = side === 'me' ? 176 : 152;
  const pos = side === 'me' ? { bottom: 56 - 13, left: 20 - 13 } : { top: 78 - 12, right: 24 - 12 };
  const color = f.buffs.block ? '#9AA9C9' : '#8CCBFF';
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', zIndex: 3, width: size, height: size }, pos]}>
      <PopIn>
        <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderStyle: 'dashed', borderColor: color, backgroundColor: 'rgba(140,203,255,0.16)' }} />
      </PopIn>
    </View>
  );
}

/** A big move charging: a glowing ring on the pet and a warning tag. */
function Windup({ st }: { st: RT.RtState }) {
  const w = st.windup!;
  const f = B.active(st.b, w.side);
  const m = B.allMoves({ ...f, sigUsed: false }).find((x) => x.id === w.moveId);
  const color = m ? moveTint(m) : '#FFD84D';
  const left = Math.max(0, (w.at - st.t) / Math.max(1, w.at - w.from));
  const size = w.side === 'me' ? 170 : 148;
  const pos = w.side === 'me' ? { bottom: 56 - 10, left: 20 - 10 } : { top: 78 - 10, right: 24 - 10 };
  return (
    <>
      <View pointerEvents="none" style={[{ position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 6, borderColor: color, opacity: 0.4 + 0.6 * (1 - left), zIndex: 2 }, pos]} />
      <View pointerEvents="none" style={[styles.chargeTag, { backgroundColor: color }, w.side === 'me' ? { bottom: 214, left: 24 } : { top: 52, right: 30 }]}>
        <Text style={styles.chargeText}>{w.side === 'me' ? 'Charging' : 'Watch out!'} {m?.name}</Text>
      </View>
    </>
  );
}

/** One move: lights up when there's enough energy, and fills up while it charges. */
function RtMoveButton({ m, st, foe, onPress }: { m: MoveDef; st: RT.RtState; foe: B.Fighter; onPress: () => void }) {
  const press = useRef(new Animated.Value(1)).current;
  const cost = rtCost(m);
  const ready = RT.canRt(st, 'me', m);
  const fill = Math.min(1, st.en.me / cost);
  const eff = m.kind === 'attack' ? B.effectiveness(m.element, foe.element) : 1;
  const c = m.signature ? '#E5A800' : moveTint(m);
  const what = m.kind === 'attack' ? `${Math.round(rtPower(m) * RT.RT_DAMAGE)} power` : rtDesc(m);
  return (
    <Pressable
      style={{ width: m.signature ? '100%' : '48.5%' }}
      onPress={ready ? onPress : undefined}
      onPressIn={() => ready && Animated.spring(press, { toValue: 0.93, friction: 6, useNativeDriver: true }).start()}
      onPressOut={() => Animated.spring(press, { toValue: 1, friction: 4, useNativeDriver: true }).start()}
      accessibilityRole="button"
      accessibilityState={{ disabled: !ready }}
      accessibilityLabel={`${m.name}, ${moveTypeLabel(m)}, costs ${cost} energy${ready ? ', ready' : ''}`}
    >
      <Animated.View style={[styles.rtMove, { borderColor: ready ? c : '#DDE3E0', backgroundColor: ready ? (m.signature ? '#FFF8DC' : '#FFFFFF') : '#F4F6F5', transform: [{ scale: press }] }]}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={[styles.moveName, { flex: 1 }, !ready && { color: '#8A9AA0' }]} numberOfLines={1}>{m.name}</Text>
          {eff !== 1 ? <View style={[styles.effTag, { backgroundColor: eff > 1 ? '#1E9E6A' : '#8A93A6' }]}><Text style={styles.effTagText}>{effTag(eff)}</Text></View> : null}
          {ready ? <View style={[styles.readyTag, { backgroundColor: c }]}><Text style={styles.readyText}>READY</Text></View> : null}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          {Array.from({ length: cost }, (_, i) => <Icon key={i} name="bolt" size={11} color={i < Math.floor(st.en.me + 1e-6) ? '#E5A800' : '#C9D3CF'} filled strokeWidth={1.5} />)}
          <Text style={styles.moveHint} numberOfLines={1}> <Text style={{ color: c, fontWeight: '800' }}>{m.signature ? 'Signature' : moveTypeLabel(m)}</Text> · {what}</Text>
        </View>
        {!ready ? <View style={[styles.rtFill, { width: `${Math.round(fill * 100)}%` }]} /> : null}
      </Animated.View>
    </Pressable>
  );
}

/** The battle room after you send a live challenge: your team waits here until your friend accepts and comes in. */
function LiveRoom({ lb, name, sky, onCancel, onClose }: { lb: NonNullable<ReturnType<ReturnType<typeof useLive>['get']>>; name: string; sky: ReturnType<typeof skyNow>; onCancel: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const dots = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(dots, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, []);
  const mine = (lb.myTeam?.pets ?? []).slice(0, B.TEAM_SIZE);
  const over = lb.status !== 'invited';
  const head = lb.status === 'declined' ? `${name} can't battle right now` : lb.status === 'cancelled' ? 'Challenge ended' : lb.iChallenged ? `Waiting for ${name}…` : `${name} challenged you!`;
  const sub = lb.status === 'declined' ? 'Try again another time.' : lb.status === 'cancelled' ? 'This challenge was cancelled or ran out of time.' : `${name} got a notification. The battle starts here as soon as they accept and come in. You can close this and come back; the room stays open.`;
  return (
    <View style={[styles.full, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <View style={styles.arena}>
        <Backdrop element="moon" sky={sky} scene={ARENA.moon} />
        <View style={styles.liveTag}><Text style={styles.liveTagText}>● BATTLE ROOM</Text></View>
        <View style={{ position: 'absolute', top: 70, left: 0, right: 0, alignItems: 'center', gap: 6 }}>
          <View style={styles.roomSeat}>
            {over ? <Text style={styles.roomQ}>✕</Text> : <Animated.Text style={[styles.roomQ, { opacity: dots.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.35, 1, 0.35] }) }]}>?</Animated.Text>}
          </View>
          <Text style={styles.roomName}>{name}</Text>
        </View>
        <View style={{ position: 'absolute', bottom: 40, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
          {mine.map((p, i) => {
            const sp = SPECIES_BY_ID[p.speciesId];
            return sp ? <PopIn key={p.id ?? i} delay={i * 120}><PetSprite species={sp} stage={stageFor(p.xp)} size={i === 0 ? 120 : 90} shiny={p.shiny} skin={p.skin} hat={p.look?.hat} /></PopIn> : null;
          })}
        </View>
      </View>
      <View style={[styles.panel, { alignItems: 'center', gap: 10 }]}>
        <Text style={styles.pickTitle}>{head}</Text>
        <Text style={[styles.tip, { textAlign: 'center' }]}>{sub}</Text>
        {over ? (
          <Button primary label="Close" onPress={onClose} />
        ) : (
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Pressable onPress={onClose} accessibilityRole="button"><Text style={styles.link}>Close for now</Text></Pressable>
            {lb.iChallenged ? <Pressable onPress={onCancel} accessibilityRole="button"><Text style={styles.run}>Cancel challenge</Text></Pressable> : null}
          </View>
        )}
      </View>
    </View>
  );
}

/** A live real-time battle waiting for the other player (to open it, or to come back). */
function LiveWait({ name, first, awayMs, onClaim, onGiveUp, onClose }: { name: string; first: boolean; awayMs: number; onClaim: () => void; onGiveUp: () => void; onClose: () => void }) {
  const long = !first && awayMs > 60_000;
  return (
    <View style={{ gap: 10, alignItems: 'center', paddingVertical: 6 }}>
      <Text style={styles.pickTitle}>{first ? `Waiting for ${name}…` : `${name} left the battle`}</Text>
      <Text style={[styles.tip, { textAlign: 'center' }]}>
        {first ? `The fight starts as soon as ${name} opens it too. You can leave and come back; it waits for you both.` : long ? `They’ve been gone over a minute. You can claim the win, or keep waiting.` : 'The fight is paused until they’re back.'}
      </Text>
      {long ? <Button primary label="Claim the win" onPress={onClaim} /> : null}
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Pressable onPress={onClose} accessibilityRole="button"><Text style={styles.link}>Close for now</Text></Pressable>
        <Pressable onPress={onGiveUp} accessibilityRole="button"><Text style={styles.run}>Give up</Text></Pressable>
      </View>
    </View>
  );
}

function RtPanel({ st, line, switching, setSwitching, onAct, onSendIn, special, potions, onPotion, onRun, runLabel = 'Run away' }: {
  st: RT.RtState; line: string; switching: boolean; setSwitching: (v: boolean) => void; onAct: (a: RT.RtAction) => void; onSendIn: (i: number) => void;
  special: boolean; potions: { k: 'small' | 'full'; n: number }[]; onPotion: (k: 'small' | 'full') => void; onRun: () => void; runLabel?: string;
}) {
  const b = st.b;
  const me = B.active(b, 'me');
  const them = B.active(b, 'them');
  const choosing = (b.choose ?? []).includes('me');
  const cooling = st.t < st.cool.me;
  const pets = (onPress: (i: number) => void, label: string) => (
    <View style={{ gap: 8 }}>
      {b.mine.map((f, i) => {
        if (f.hp <= 0 || (!choosing && i === b.mi)) return null;
        const sp = SPECIES_BY_ID[f.speciesId];
        const pct = f.maxHp ? f.hp / f.maxHp : 0;
        return (
          <Pressable key={f.key} onPress={() => onPress(i)} style={[styles.swCard, B.effectiveness(f.element, them.element) > 1 && styles.swGood]} accessibilityRole="button" accessibilityLabel={`${label} ${f.nickname}, ${f.hp} of ${f.maxHp} HP`}>
            <View style={styles.swHead}>
              <PetSprite species={sp} stage={stageFor(f.xp)} size={46} skin={f.skin} hat={f.hat} />
              <View style={{ flex: 1, gap: 3 }}>
                <Text style={styles.switchName} numberOfLines={1}>{f.nickname} <Text style={styles.swLv}>Lv {f.level}</Text></Text>
                <View style={styles.swTags}>
                  <View style={[styles.el, { backgroundColor: B.ELEMENT_COLOR[f.element] }]}><Text style={styles.elText}>{B.ELEMENT_LABEL[f.element]}</Text></View>
                  <Text style={styles.switchHp}>{`${f.hp}/${f.maxHp} HP`}</Text>
                  <Matchup f={f} foe={them} />
                </View>
                <View style={styles.swBar}><View style={[styles.swFill, { width: `${Math.round(pct * 100)}%`, backgroundColor: pct > 0.5 ? '#2EB88A' : pct > 0.2 ? '#F2A23C' : '#E5533D' }]} /></View>
              </View>
              <Text style={styles.swGo}>{label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
  if (b.over) return <Text style={styles.line}>{line}</Text>;
  if (choosing) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={styles.pickKicker}>YOUR SPRITE FAINTED</Text>
        <Text style={styles.pickTitle}>Who goes in next?</Text>
        <Text style={[styles.tip, { textAlign: 'left' }]}>The fight is paused. {them.nickname} is {B.ELEMENT_LABEL[them.element]} type.</Text>
        {pets(onSendIn, 'Send in')}
      </View>
    );
  }
  if (switching) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={styles.tip}>The fight keeps going while you pick. Your energy stays with the team.</Text>
        <ScrollView style={{ maxHeight: 300 }} contentContainerStyle={{ gap: 8 }}>{pets((i) => onAct({ type: 'switch', index: i }), 'Swap in')}</ScrollView>
        <Button small label="Back to moves" onPress={() => setSwitching(false)} />
      </View>
    );
  }
  return (
    <>
      <Text style={styles.rtLine} numberOfLines={1}>{line}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={styles.rtHead}>Tap a move when it lights up</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Icon name="bolt" size={14} color="#E5A800" filled strokeWidth={1.5} />
          <Text style={styles.rtCount}>{st.en.me.toFixed(1)} / {RT.RT_MAX}</Text>
        </View>
      </View>
      <View style={styles.moves}>
        {B.allMoves(me).map((m) => <RtMoveButton key={m.id} m={m} st={st} foe={them} onPress={() => onAct({ type: 'move', moveId: m.id })} />)}
      </View>
      {special ? (
        <View style={styles.potionRow}>
          {potions.map(({ k, n }) => {
            const off = !n || me.hp >= me.maxHp || cooling;
            return (
              <Pressable key={k} disabled={off} onPress={() => onPotion(k)} style={[styles.potionBtn, { borderColor: POTION_COLOR[k] }, off && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel={`Drink a ${k === 'small' ? 'Small' : 'Full'} Potion, ${n} left`}>
                <PotionIcon kind={k} size={26} />
                <Text style={styles.potionText}>{k === 'small' ? 'Small' : 'Full'} · {n}</Text>
              </Pressable>
            );
          })}
          <Text style={styles.potionHint}>Free to use</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Pressable onPress={() => b.mine.filter((f) => f.hp > 0).length > 1 && !cooling && setSwitching(true)} accessibilityRole="button" style={{ opacity: b.mine.filter((f) => f.hp > 0).length > 1 && !cooling ? 1 : 0.4 }}>
          <Text style={styles.link}>Swap sprite</Text>
        </Pressable>
        <Pressable onPress={onRun} accessibilityRole="button">
          <Text style={styles.run}>{runLabel}</Text>
        </Pressable>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  roomSeat: { width: 110, height: 110, borderRadius: 55, borderWidth: 4, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.8)', backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  roomQ: { fontSize: 54, fontWeight: '900', color: '#FFFFFF' },
  roomName: { fontSize: 18, fontWeight: '900', color: '#FFFFFF', textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 4 },
  rateText: { fontSize: 11, fontWeight: '800', color: '#B07A0E' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#FFFFFF', borderRadius: 999, paddingLeft: 3, paddingRight: 9, paddingVertical: 2, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 5, elevation: 3 },
  chipText: { fontSize: 11.5, fontWeight: '800', color: colors.ink },
  chargeTag: { position: 'absolute', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, zIndex: 7 },
  chargeText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12.5 },
  rtMove: { padding: 9, borderRadius: 14, borderWidth: 2.5, gap: 4, minHeight: 58, overflow: 'hidden' },
  rtFill: { position: 'absolute', left: 0, bottom: 0, height: 4, backgroundColor: '#F2B233' },
  readyTag: { borderRadius: 7, paddingHorizontal: 5, paddingVertical: 1 },
  readyText: { color: '#FFFFFF', fontWeight: '900', fontSize: 9.5, letterSpacing: 0.3 },
  rtLine: { fontSize: 13.5, fontWeight: '700', color: colors.muted, textAlign: 'center', minHeight: 18 },
  rtHead: { fontSize: 15, fontWeight: '800', color: colors.ink },
  rtCount: { fontSize: 14, fontWeight: '900', color: '#B07A0E' },
  pickKicker: { fontSize: 12, fontWeight: '700', color: '#C2365C', letterSpacing: 0.4 },
  pickTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, marginBottom: 2 },
  swGood: { borderWidth: 2, borderColor: '#2EB88A' },
  effTag: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  effTagText: { color: '#FFFFFF', fontWeight: '600', fontSize: 12 },
  stTag: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  stText: { color: '#FFFFFF', fontWeight: '600', fontSize: 12 },
  cutin: { backgroundColor: 'rgba(20,14,0,0.55)', justifyContent: 'center', alignItems: 'center', zIndex: 50 },
  cutBand: { width: '130%', paddingVertical: 18, alignItems: 'center', borderTopWidth: 4, borderBottomWidth: 4, borderColor: '#FFD84D' },
  cutSmall: { color: '#FFF6D6', fontWeight: '600', fontSize: 13, letterSpacing: 1.5 },
  cutBig: { color: '#FFFFFF', fontWeight: '900', fontSize: 34, textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 } },
  swGo: { fontWeight: '700', fontSize: 14, color: colors.mintDark },
  potionRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  potionBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 2, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3, backgroundColor: '#FFFBF2' },
  potionText: { fontWeight: '600', fontSize: 13, color: colors.ink },
  potionHint: { fontSize: 12, fontWeight: '600', color: colors.muted, marginLeft: 'auto' },
  lines: { alignSelf: 'stretch', backgroundColor: '#F6F1E7', borderRadius: 14, padding: 12, gap: 6, minWidth: 260 },
  lineRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
  lineLabel: { fontSize: 15, fontWeight: '700', color: colors.ink, flexShrink: 1 },
  lineValue: { fontSize: 15, fontWeight: '700', color: colors.ink },
  bubble: { position: 'absolute', backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 10, paddingVertical: 4, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  bubbleText: { fontSize: 30 },
  liveTag: { position: 'absolute', top: 10, left: 12, backgroundColor: 'rgba(214,40,57,0.9)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  liveTagText: { color: '#fff', fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  reactRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  reactBtn: { width: 44, height: 40, borderRadius: 12, backgroundColor: '#F4F1EA', alignItems: 'center', justifyContent: 'center' },
  full: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#1B2240', zIndex: 90 },
  arena: { flex: 1, overflow: 'hidden', minHeight: 330 },
  flash: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFFFFF' },
  callout: { position: 'absolute', top: '42%', left: 0, right: 0, textAlign: 'center', fontSize: 30, fontWeight: '900', letterSpacing: 0.5, textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 6 },
  gestureTag: { fontSize: 11, fontWeight: '800', color: colors.muted, marginLeft: -2 },
  panel: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: space.md, gap: 8, marginTop: -20 },
  line: { fontSize: 15, fontWeight: '700', color: colors.ink, minHeight: 40, textAlign: 'center' },
  energyRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  energyLabel: { fontWeight: '600', fontSize: 12, color: colors.ink, marginRight: 4 },
  pip: { width: 24, height: 24, borderRadius: 7, backgroundColor: '#EEF1F0', alignItems: 'center', justifyContent: 'center' },
  pipOn: { backgroundColor: '#FFE27A' },
  pipText: { fontSize: 12 },
  energyHint: { fontSize: 12, fontWeight: '600', color: colors.muted, marginLeft: 'auto' },
  moves: { flexDirection: 'row', flexWrap: 'wrap', gap: '3%', rowGap: 8 },
  move: { padding: 9, borderRadius: 14, borderWidth: 2, backgroundColor: '#FAFCFB', gap: 3, minHeight: 66 },
  moveName: { fontWeight: '700', fontSize: 14, color: colors.ink, flexShrink: 1 },
  moveHint: { fontWeight: '600', fontSize: 12.5, color: colors.muted, flexShrink: 1 },
  cost: { fontWeight: '600', fontSize: 12, color: '#5A3E00', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden', flexShrink: 0, marginLeft: 4 },
  eff: { fontWeight: '600', fontSize: 12.5 },
  switchRow: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  swCard: { backgroundColor: '#fff', borderRadius: 16, padding: 10, borderWidth: 2, borderColor: colors.line },
  swHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  swLv: { fontWeight: '600', fontSize: 12, color: colors.muted },
  swTags: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  swBar: { height: 5, borderRadius: 3, backgroundColor: '#E3ECE7', overflow: 'hidden' },
  swFill: { height: '100%', borderRadius: 3 },
  swChevron: { fontSize: 18, fontWeight: '800', color: colors.muted, paddingHorizontal: 4 },
  swMove: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#EEF2F0' },
  swMoveBar: { width: 5, alignSelf: 'stretch', borderRadius: 3 },
  swMoveName: { fontSize: 13, fontWeight: '600', color: colors.ink },
  swMoveDesc: { fontSize: 12, fontWeight: '600', color: colors.muted },
  swCost: { fontSize: 12, fontWeight: '600', color: '#C98A12' },
  switchPet: { alignItems: 'center', width: 96, padding: 6, borderRadius: 14, borderWidth: 1.5, borderColor: colors.line, backgroundColor: '#FAFCFB' },
  switchName: { fontWeight: '700', fontSize: 14, color: colors.ink },
  switchHp: { fontWeight: '600', fontSize: 12, color: colors.muted },
  tip: { fontSize: 12, fontWeight: '600', color: colors.muted, textAlign: 'center' },
  link: { fontSize: 13, fontWeight: '600', color: colors.mintDark, paddingVertical: 4 },
  run: { fontSize: 13, fontWeight: '600', color: colors.muted, paddingVertical: 4, textDecorationLine: 'underline' },
  fcard: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 16, padding: 10, width: 196, gap: 4, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, elevation: 3, zIndex: 4 },
  fname: { fontWeight: '700', fontSize: 15, color: colors.ink, flexShrink: 1 },
  flv: { fontWeight: '600', fontSize: 12, color: '#5A3E00', backgroundColor: colors.gold, borderRadius: 7, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  flabel: { fontWeight: '600', fontSize: 12, color: colors.muted, flexShrink: 1 },
  el: { borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1 },
  elText: { color: '#fff', fontWeight: '600', fontSize: 12 },
  hpTrack: { height: 10, borderRadius: 999, backgroundColor: '#E7EEEA', overflow: 'hidden' },
  hpLayer: { position: 'absolute', left: 0, top: 0, bottom: 0 },
  hpText: { fontWeight: '600', fontSize: 12, color: colors.muted },
  dots: { position: 'absolute', flexDirection: 'row', gap: 5, zIndex: 4 },
  ball: { width: 14, height: 14, borderRadius: 7, backgroundColor: '#FFFFFF', borderWidth: 2, borderColor: colors.ink },
  ballOn: { backgroundColor: colors.gold },
  ballOut: { backgroundColor: '#9AA6A8', opacity: 0.6 },
  pop: { position: 'absolute', fontSize: 30, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 }, zIndex: 6 },
  result: { fontSize: 34, fontWeight: '800' },
  clockWrap: { position: 'absolute', top: 8, left: 0, right: 0, alignItems: 'center' },
  clock: { backgroundColor: 'rgba(28,34,64,0.85)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4 },
  clockText: { color: '#fff', fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  timeUp: { fontSize: 14, fontWeight: '700', color: '#B07A00', textAlign: 'center', paddingHorizontal: 12 },
  resultSub: { fontSize: 15, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  rewardRow: { flexDirection: 'row', gap: 8 },
  reward: { backgroundColor: '#FFF6DD', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, borderWidth: 1.5, borderColor: colors.gold },
  rewardText: { fontWeight: '700', fontSize: 15, color: '#5A3E00' },
});
