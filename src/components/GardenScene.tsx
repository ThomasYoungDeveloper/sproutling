import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import Svg, { Circle, Defs, Path, Pattern, Rect, SvgXml } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { PixelHeart } from './PixelHeart';
import { DecorView } from './DecorMotion';
import { DECOR_ART } from './decorArt';
import { LotSheet } from './YardLots';
import { HomeAmbient, homeScene, sceneGround } from './PetScene';
import { HOME_ART } from './homeArt';
import { BlizzardSky, GardenFrost, IceFloor, Snow } from './raid/RaidArt';
import { freedCount, FREE_STEPS } from '../game/raid';
import { useRaid } from '../lib/raid';
import { useOverlay } from './Overlay';
import BagSheet from './BagSheet';
import { WheelButton } from './LuckyWheel';
import { PowerHour } from './PowerHour';
import { PartnerCard, PartnerPicker } from './PartnerCard';
import * as Dy from '../game/dyes';
import PetSheet from './PetSheet';
import { Icon } from './Icon';
import { buzz, PopIn, RollingNumber } from './fx';
import { GardenWeather, StepsChip, TapHeart } from './GardenFx';
import * as A from '../game/actions';
import { useCoinTarget } from './CoinFly';
import { useGame } from '../state/GameContext';
import { setScrollLock } from '../lib/scrollLock';
import { useAdventureTag, useStartWalk } from './ExpeditionCard';
import { colors } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { stageFor } from '../game/scoring';
import { sizeOf, SIZE_INFO } from '../game/size';
import * as Fr from '../game/friendship';
import * as G from '../game/garden';
import * as Y from '../game/yard';
import * as PL from '../game/play';
import * as H from '../game/hp';
import * as Ex from '../game/expedition';
import { accountProgress } from '../game/account';
import type { OwnedPet } from '../game/types';
import type { PublicCard } from '../game/card';
import { GardenCard, GardenPicker, NoChoresNote } from './GardenSheets';

/**
 * The home garden, seen flat from above (like a Chao Garden): the scene's backdrop at the top, then a square
 * plot of tiles that always fits the screen, with decorations on the tiles and the sprites that live here
 * wandering around. Hold a sprite to pick it up and move it; tap it for its card. Pinch to zoom in.
 */
const COIN_PILE = require('../../assets/items/coin_pile.png');
const BAND = 200; // backdrop height
const PLOT_TOP = BAND; // the tiled floor starts right where the backdrop ends
const PET = 92;
/** A few decorations get a nudge on the shared scale. */
const DECOR_SCALE: Record<string, number> = { luckycat: 1.25, gnome: 0.9, daruma: 1.1, litterbox: 0.8, teaset: 0.8, mailbox: 1.05 };
/** Sprites are sized from the tiles too, so they match the decorations (a tile is about one sprite). */
const petUnit = (t: number) => Math.max(58, Math.min(100, t * 0.8));

/** The whole floor is the square plot: edge to edge on a phone (centered on wider screens), n tiles across. */
export function plotLayout(screenW: number, n: number, top = PLOT_TOP) {
  const P = Math.round(screenW);
  const x0 = Math.round((screenW - P) / 2);
  const t = P / n;
  const H = top + P;
  // Sprites stand anywhere on the plot (their feet), keeping a little in from the edges.
  const area: Area = { x0: x0 + 26, x1: x0 + P - 26, y0: top + Math.min(54, t * 0.7), y1: top + P - 8 };
  return { P, x0, y0: top, t, H, area };
}
export type Area = { x0: number; x1: number; y0: number; y1: number };
/** A tile's box on screen. */
const tileBox = (L: ReturnType<typeof plotLayout>, cell: number, w = 1, h = 1) => {
  const { r, c } = Y.cellRC(cell);
  return { x: L.x0 + c * L.t, y: L.y0 + r * L.t, w: w * L.t, h: h * L.t };
};
/** Spots sprites walk around: tiles with something standing on them. */
function blockedOf(L: ReturnType<typeof plotLayout>, items: Y.YardItem[]): Box[] {
  return items.filter((it) => !Y.isGround(it.id)).map((it) => { const [w, h] = Y.sizeOf(it.id, it.turn); return tileBox(L, it.at, w, h); });
}

/** During the raid (until the boss falls) every garden is snowed in. */
function useSnowy() {
  const r = useRaid();
  return r?.phase === 'ice' || r?.phase === 'fight';
}
/** While the frost holds (before the ice breaks), gardens are frozen solid; your own steps crack yours. */
function useFrozen(): { on: boolean; steps: number } {
  const r = useRaid();
  if (r?.phase !== 'ice') return { on: false, steps: 0 };
  return { on: true, steps: Math.max(r.st?.me?.steps ?? 0, r.daySteps ?? 0) };
}
const ICE_GROUND = '#D3E8F7';
/** In the days before it arrives, a few slow flurries drift over the (still green) garden. */
function useFlurries() {
  return useRaid()?.phase === 'teaser';
}
/** Teaser days: frost creeps in over the garden's edges, a little more the closer it gets. */
function useTeaserFrost() {
  const r = useRaid();
  if (r?.phase !== 'teaser' || !r.st) return 0;
  return Math.max(0.35, 1 - (Date.parse(r.st.startsAt) - Date.now()) / (3 * 86_400_000));
}
const SNOW_GROUND = '#EDF5FB';

function Floor({ w, h: H, scene, band = BAND }: { w: number; h: number; scene: string; band?: number }) {
  const snowy = useSnowy();
  const frozen = useFrozen();
  const ground = frozen.on ? ICE_GROUND : snowy ? SNOW_GROUND : sceneGround(scene);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: band, width: w, height: H - band, backgroundColor: ground }}>
      {frozen.on ? <IceFloor w={w} h={H - band} cracked={frozen.steps / (FREE_STEPS * 4)} /> : null}
      <Svg width={w} height={H - band}>
        <Defs>
          <Pattern id="dots" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
            <Circle cx="10" cy="14" r="2.2" fill={snowy ? '#5B8DB8' : '#000000'} fillOpacity={snowy ? 0.1 : 0.06} />
            <Circle cx="30" cy="34" r="2.2" fill={snowy ? '#5B8DB8' : '#000000'} fillOpacity={snowy ? 0.1 : 0.06} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width={w} height={5} fill="#000000" fillOpacity={0.08} />
        <Rect x="0" y="5" width={w} height={H - band} fill="url(#dots)" />
      </Svg>
    </View>
  );
}

function Backdrop({ w, scene, band: BAND_H = BAND }: { w: number; scene: string; band?: number }) {
  const snowy = useSnowy();
  const raidPhase = useRaid()?.phase;
  const id = homeScene(scene);
  const tiles = Math.ceil(w / 390);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: BAND_H, overflow: 'hidden', backgroundColor: sceneGround(scene) }}>
      {Array.from({ length: tiles }, (_, i) => (
        <SvgXml key={i} xml={HOME_ART[id]} width={390} height={600} style={{ position: 'absolute', left: i * 390, top: BAND_H - 212 }} />
      ))}
      <View style={{ position: 'absolute', left: 0, top: 0, width: w, height: BAND_H }}>
        <HomeAmbient scene={id} h={BAND_H} />
      </View>
      {snowy ? (
        <>
          <BlizzardSky w={w} h={BAND_H} titan={raidPhase === 'ice'} />
          <View style={{ position: 'absolute', left: -10, right: -10, bottom: -8, height: 22, borderRadius: 14, backgroundColor: '#F6FBFF' }} />
        </>
      ) : null}
    </View>
  );
}

/** One sprite living in the garden: wanders on its own, tap for its card, hold to carry it. */
type Box = { x: number; y: number; w: number; h: number };
const inside = (b: Box[], x: number, y: number) => b.some((r) => x > r.x + 4 && x < r.x + r.w - 4 && y > r.y + 8 && y < r.y + r.h + 10);
/** A spot on the plot that isn't on a decoration. */
function freeSpot(b: Box[], area: Area, near?: { x: number; y: number }) {
  for (let i = 0; i < 12; i++) {
    const x = near ? near.x + (Math.random() - 0.5) * 160 : area.x0 + Math.random() * (area.x1 - area.x0);
    const y = near ? near.y + (Math.random() - 0.5) * 90 : area.y0 + Math.random() * (area.y1 - area.y0);
    const cx = Math.max(area.x0, Math.min(area.x1, x));
    const cy = Math.max(area.y0, Math.min(area.y1, y));
    if (!inside(b, cx, cy)) return { x: cx, y: cy };
  }
  return near ?? { x: (area.x0 + area.x1) / 2, y: area.y1 };
}

function GardenPet({ pet, partner, home, area, blocked, frozen, iced = false, unit = PET, cmd, onPos, onTap, onCarry, onDrop }: { pet: OwnedPet; partner: boolean; home: { x: number; y: number }; area: Area; frozen?: boolean; /** Trapped in an ice block (The Big Freeze): stays put, can still be tapped. */ iced?: boolean; unit?: number; cmd?: PetCmd; onPos?: (x: number, y: number) => void; blocked: Box[]; onTap: () => void; onCarry: (on: boolean) => void; onDrop: (x: number, y: number) => void }) {
  const sp = SPECIES_BY_ID[pet.speciesId];
  const scale = Math.min(1.45, SIZE_INFO[sizeOf(pet)].scale);
  const size = unit * scale;
  const [pos] = useState(() => new Animated.ValueXY(home));
  const [lift] = useState(() => new Animated.Value(0));
  // Toca-style feel: a swing that follows how fast you move it, and a squish (negative stretches).
  const [swing] = useState(() => new Animated.Value(0));
  const [squash] = useState(() => new Animated.Value(0));
  // Tapped: a happy hop and a heart before the card opens.
  const [boop] = useState(() => new Animated.Value(0));
  const [hearts, setHearts] = useState<number[]>([]);
  const doBoop = () => {
    buzz('light', 'pop');
    setHearts((h) => [...h, Date.now()]);
    boop.setValue(0);
    Animated.timing(boop, { toValue: 1, duration: 520, easing: Easing.linear, useNativeDriver: false }).start();
  };
  const boopRef = useRef(doBoop);
  boopRef.current = doBoop;
  const lastMove = useRef({ x: 0, t: 0 });
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [z, setZ] = useState(Math.round(home.y));
  const [flip, setFlip] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const at = useRef(home);
  const held = useRef(false);
  const pickUpRef = useRef<(() => void) | null>(null);
  const icedRef = useRef(iced);
  icedRef.current = iced;
  const [mood, setMood] = useState<'dance' | 'sweat'>('dance');
  // While held: a happy little dance, or a nervous wobble with sweat drops (like picking up a Mii).
  const [wig] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!carrying) { wig.setValue(0); return; }
    const loop = Animated.loop(Animated.timing(wig, { toValue: 1, duration: mood === 'dance' ? 520 : 260, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [carrying, mood, wig]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef({ x: 0, y: 0 });

  // Play moments: walk somewhere (a decoration, a friend), then do something there for a while.
  const busy = useRef(false);
  const [act, setAct] = useState<PL.Activity | null>(null);
  const [actv] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!act) { actv.setValue(0); return; }
    const l = Animated.loop(Animated.timing(actv, { toValue: 1, duration: act === 'nap' ? 2400 : act === 'petals' ? 2000 : 900, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [act, actv]);
  useEffect(() => {
    if (!cmd || held.current || icedRef.current) return;
    busy.current = true;
    setAct(null);
    const from = at.current;
    const dist = Math.hypot(cmd.x - from.x, cmd.y - from.y);
    const dur = Math.max(260, dist / (cmd.fast ? 0.32 : 0.12));
    setFlip(cmd.x < from.x);
    at.current = { x: cmd.x, y: cmd.y };
    setZ(Math.round(cmd.z ?? cmd.y));
    Animated.timing(pos, { toValue: at.current, duration: dur, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start(({ finished }) => {
      if (!finished || held.current) return;
      if (cmd.face) setFlip(cmd.face === 'left');
      if (cmd.kind !== 'run') setAct(cmd.kind);
      onPos?.(cmd.x, cmd.y);
    });
    const t = setTimeout(() => { setAct(null); busy.current = false; }, dur + cmd.ms);
    return () => clearTimeout(t);
  }, [cmd?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wander a little every few seconds.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      t = setTimeout(() => {
        if (!held.current && !busy.current && !icedRef.current) {
          const { x: nx, y: ny } = freeSpot(blocked, area, at.current);
          setFlip(nx < at.current.x);
          at.current = { x: nx, y: ny };
          setZ(Math.round(ny));
          Animated.timing(pos, { toValue: at.current, duration: 1600 + Math.random() * 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
          onPos?.(nx, ny);
        }
        step();
      }, 3500 + Math.random() * 5000);
    };
    step();
    return () => clearTimeout(t);
  }, [pos, area, blocked]);

  // Keep the latest callbacks in a ref so the gesture never gets rebuilt mid-drag.
  const cb = useRef({ onTap, onCarry, onDrop, area });
  cb.current = { onTap, onCarry, onDrop, area };
  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => held.current,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          start.current = { x: e.nativeEvent.pageX, y: e.nativeEvent.pageY };
          // Touching a sprite stops the page scrolling right away, so dragging it never scrolls.
          setScrollLock(true);
          cb.current.onCarry(true);
          const pickUp = () => {
            if (icedRef.current) return;
            if (held.current) return;
            if (timer.current) { clearTimeout(timer.current); timer.current = null; }
            held.current = true;
            busy.current = false;
            setAct(null);
            pos.stopAnimation((v) => { at.current = { x: v.x, y: v.y }; });
            setMood(Math.random() < 0.5 ? 'dance' : 'sweat');
            setCarrying(true);
            buzz('medium', 'whoosh');
            // Pops up into your hand with a little stretch.
            squash.setValue(-1);
            Animated.parallel([
              Animated.spring(lift, { toValue: 1, friction: 5, tension: 90, useNativeDriver: false }),
              Animated.spring(squash, { toValue: 0, friction: 3.5, tension: 120, useNativeDriver: false }),
            ]).start();
            lastMove.current = { x: start.current.x, t: Date.now() };
          };
          pickUpRef.current = pickUp;
          timer.current = setTimeout(pickUp, 220);
        },
        onPanResponderMove: (e) => {
          const dx = e.nativeEvent.pageX - start.current.x;
          const dy = e.nativeEvent.pageY - start.current.y;
          // Like Toca Boca: start dragging and it's in your hand.
          if (!held.current && Math.abs(dx) + Math.abs(dy) > 6) pickUpRef.current?.();
          if (!held.current) return;
          pos.setValue({ x: at.current.x + dx, y: at.current.y + dy });
          setFlip(dx < 0);
          // It dangles from your finger: moving fast swings it the other way, then it sways back.
          const now = Date.now();
          const vx = (e.nativeEvent.pageX - lastMove.current.x) / Math.max(8, now - lastMove.current.t);
          lastMove.current = { x: e.nativeEvent.pageX, t: now };
          const tilt = Math.max(-24, Math.min(24, -vx * 30));
          Animated.spring(swing, { toValue: tilt, friction: 6, tension: 140, useNativeDriver: false }).start();
          if (settle.current) clearTimeout(settle.current);
          settle.current = setTimeout(() => Animated.spring(swing, { toValue: 0, friction: 2.2, tension: 60, useNativeDriver: false }).start(), 70);
        },
        onPanResponderRelease: (e) => {
          if (timer.current) { clearTimeout(timer.current); timer.current = null; }
          setScrollLock(false);
          cb.current.onCarry(false);
          const dx = e.nativeEvent.pageX - start.current.x;
          const dy = e.nativeEvent.pageY - start.current.y;
          if (held.current) {
            held.current = false;
            setCarrying(false);
            const A = cb.current.area;
            at.current = { x: Math.max(A.x0, Math.min(A.x1, at.current.x + dx)), y: Math.max(A.y0, Math.min(A.y1, at.current.y + dy)) };
            if (settle.current) clearTimeout(settle.current);
            // Drops down, squishes on landing, then a happy little hop.
            Animated.spring(pos, { toValue: at.current, friction: 6, useNativeDriver: false }).start();
            Animated.spring(swing, { toValue: 0, friction: 3, useNativeDriver: false }).start();
            Animated.sequence([
              Animated.timing(lift, { toValue: 0, duration: 130, easing: Easing.in(Easing.quad), useNativeDriver: false }),
              Animated.timing(squash, { toValue: 1, duration: 70, easing: Easing.out(Easing.quad), useNativeDriver: false }),
              Animated.parallel([
                Animated.spring(squash, { toValue: 0, friction: 3, tension: 140, useNativeDriver: false }),
                Animated.sequence([
                  Animated.timing(lift, { toValue: 0.3, duration: 150, easing: Easing.out(Easing.quad), useNativeDriver: false }),
                  Animated.timing(lift, { toValue: 0, duration: 170, easing: Easing.in(Easing.quad), useNativeDriver: false }),
                ]),
              ]),
            ]).start(({ finished }) => finished && buzz('light'));
            setTimeout(() => buzz('medium', 'thud'), 130);
            setZ(Math.round(at.current.y));
            cb.current.onDrop(at.current.x, at.current.y);
          } else if (Math.abs(dx) + Math.abs(dy) < 10) {
            boopRef.current();
            setTimeout(() => cb.current.onTap(), 300);
          }
        },
        onPanResponderTerminate: () => {
          if (timer.current) clearTimeout(timer.current);
          setScrollLock(false);
          cb.current.onCarry(false);
          if (held.current) { held.current = false; setCarrying(false); cb.current.onCarry(false); pos.setValue(at.current); lift.setValue(0); swing.setValue(0); squash.setValue(0); }
        },
      }),
    [lift, pos], // eslint-disable-line react-hooks/exhaustive-deps
  );

  // Held up above your finger (so you can still see it), not under it.
  const HOLD = 62;
  const liftPx = lift.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 0, -HOLD] });
  const y = Animated.add(pos.y, liftPx);
  return (
    <Animated.View
      {...(frozen ? {} : pan.panHandlers)}
      pointerEvents={frozen ? 'none' : 'auto'}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${pet.nickname}${partner ? ', your Partner' : ''}. Tap for its card, hold to pick it up`}
      onAccessibilityTap={onTap}
      style={{ position: 'absolute', left: Animated.subtract(pos.x, size / 2), top: Animated.subtract(y, size), width: size, height: size + 22, zIndex: carrying ? 1000 : z, alignItems: 'center', ...(frozen ? { pointerEvents: 'none' as const, opacity: 0.6 } : null) }}
    >
      {/* Its shadow stays on the ground and shrinks the higher it's lifted. */}
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute',
          top: size - size * 0.09,
          width: size * 0.62,
          height: size * 0.16,
          borderRadius: size,
          backgroundColor: '#1E2A2A',
          opacity: lift.interpolate({ inputRange: [-1, 0, 0.05, 1], outputRange: [0, 0, 0.2, 0.12], extrapolate: 'clamp' }),
          transform: [{ translateY: Animated.multiply(liftPx, -1) }, { scale: lift.interpolate({ inputRange: [-1, 0, 1], outputRange: [1, 1, 0.55], extrapolate: 'clamp' }) }],
        }}
      />
      {partner ? (
        <View style={{ position: 'absolute', top: -14, zIndex: 2 }} pointerEvents="none">
          <PixelHeart size={22} />
        </View>
      ) : null}
      <Animated.View
        style={{
          transform: [
            // Swing from the top, like it's hanging from your finger; squish from the feet.
            { translateY: -size / 2 },
            { rotate: swing.interpolate({ inputRange: [-30, 30], outputRange: ['-30deg', '30deg'] }) },
            { translateY: size / 2 },
            { translateY: squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [-size * 0.06, 0, size * 0.14] }) },
            { scaleY: squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [1.12, 1, 0.72] }) },
            { scaleX: squash.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.9, 1, 1.22] }) },
            // The tap hop: squish, jump, land, settle.
            { translateY: boop.interpolate({ inputRange: [0, 0.12, 0.4, 0.65, 0.8, 1], outputRange: [0, 0, -size * 0.22, 0, -size * 0.04, 0] }) },
            { scaleY: boop.interpolate({ inputRange: [0, 0.12, 0.35, 0.65, 0.75, 1], outputRange: [1, 0.85, 1.06, 0.92, 1.02, 1] }) },
            { scaleX: boop.interpolate({ inputRange: [0, 0.12, 0.35, 0.65, 0.75, 1], outputRange: [1, 1.12, 0.95, 1.08, 0.99, 1] }) },
          ],
        }}
      >
      <Animated.View
        style={{
          transform: [
            { scaleX: flip ? -1 : 1 },
            { rotate: carrying ? wig.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: mood === 'dance' ? ['0deg', '-14deg', '0deg', '14deg', '0deg'] : ['0deg', '-5deg', '0deg', '5deg', '0deg'] }) : '0deg' },
            { translateY: carrying && mood === 'dance' ? wig.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, -6, 0, -6, 0] }) : 0 },
            { scaleY: carrying && mood === 'dance' ? wig.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.94, 1] }) : 1 },
            // Play poses: lying down for a nap, perched on a seat, a happy bob while splashing or waving.
            { translateY: act === 'sit' ? -size * 0.16 : act === 'nap' ? size * 0.22 : act === 'splash' || act === 'wave' || act === 'snack' ? actv.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -size * 0.07, 0] }) : 0 },
            { rotate: act === 'nap' ? '-78deg' : act === 'sit' ? actv.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-3deg', '3deg', '-3deg'] }) : '0deg' },
          ],
        }}
      >
        <PetSprite species={sp} stage={stageFor(pet.xp)} size={size} shiny={pet.shiny} skin={pet.skin} hat={pet.look?.hat} aura={pet.look?.aura} mood={carrying ? (mood === 'dance' ? 'joy' : 'sleepy') : 'happy'} rays={false} noShadow={carrying} />
      </Animated.View>
      </Animated.View>
      {hearts.map((id) => (
        <TapHeart key={id} size={size} onDone={() => setHearts((h) => h.filter((x) => x !== id))}>
          <PixelHeart size={20} />
        </TapHeart>
      ))}
      {iced ? <IceBlock size={size} /> : null}
      {act ? <PlayFx act={act} size={size} v={actv} /> : null}
      {carrying && mood === 'sweat' ? <Sweat size={size} /> : null}
      {carrying && mood === 'dance' ? <Notes size={size} /> : null}
      {H.hpPct(pet) < 100 ? (
        <View style={styles.restPill} pointerEvents="none">
          <Text style={styles.restText}>{H.isKnockedOut(pet) ? 'Napping' : `Resting · ${Math.round(H.hpPct(pet))}% HP`}</Text>
        </View>
      ) : null}
    </Animated.View>
  );
}

/** The ice block a sprite is trapped in during The Big Freeze: see-through, with a shine and a little shiver. */
function IceBlock({ size }: { size: number }) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.delay(2200 + Math.random() * 2500),
      Animated.timing(v, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.timing(v, { toValue: -1, duration: 90, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.6, duration: 90, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0, duration: 90, useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, [v]);
  const w = size * 1.04;
  const h = size * 1.08;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', top: size - h + size * 0.04, width: w, height: h, borderRadius: Math.max(10, size * 0.16), backgroundColor: 'rgba(170,220,255,0.45)', borderWidth: 2.5, borderColor: 'rgba(255,255,255,0.95)', overflow: 'hidden', transform: [{ rotate: v.interpolate({ inputRange: [-1, 1], outputRange: ['-2.5deg', '2.5deg'] }) }] }}>
      <Svg width={w} height={h}>
        <Path d={`M${w * 0.1},${h * 0.08} L${w * 0.34},${h * 0.08} L${w * 0.12},${h * 0.48} Z`} fill="#FFFFFF" fillOpacity={0.55} />
        <Path d={`M${w * 0.82},${h * 0.14} l-${w * 0.08},${h * 0.2} l${w * 0.06},${h * 0.14}`} stroke="#FFFFFF" strokeOpacity={0.85} strokeWidth={2} fill="none" />
      </Svg>
    </Animated.View>
  );
}

export type PetCmd = { id: number; kind: PL.Activity; x: number; y: number; ms: number; fast?: boolean; face?: 'left' | 'right'; /** Draw order while there (in front of the bench it sits on). */ z?: number };

/** The little effects around a sprite at play: zzz, a splash, falling petals, a warm glow, a heart. */
function PlayFx({ act, size, v }: { act: PL.Activity; size: number; v: Animated.Value }) {
  if (act === 'nap') {
    return (
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: size * 0.05, right: -size * 0.1, opacity: v.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, -16] }) }] }}>
        <Text style={{ fontSize: 13, fontWeight: '900', color: '#5B6BA8' }}>z<Text style={{ fontSize: 17 }}>z</Text><Text style={{ fontSize: 22 }}>Z</Text></Text>
      </Animated.View>
    );
  }
  if (act === 'splash') {
    return (
      <>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: size * 0.82, width: size * 1.1, height: size * 0.36, borderRadius: size, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)', opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1.25] }) }] }} />
        {[-0.34, 0.3, -0.06].map((dx, i) => (
          <Animated.View key={i} pointerEvents="none" style={[styles.drop, { top: size * 0.3, left: size / 2 + dx * size, opacity: v.interpolate({ inputRange: [0, 0.6, 1], outputRange: [1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -size * (0.25 + i * 0.06), size * 0.1] }) }] }]} />
        ))}
      </>
    );
  }
  if (act === 'petals') {
    return (
      <>
        {[-0.35, 0.05, 0.38].map((dx, i) => (
          <Animated.View key={i} pointerEvents="none" style={{ position: 'absolute', top: -size * 0.1, left: size / 2 + dx * size, width: 9, height: 6, borderRadius: 5, backgroundColor: '#F9B8CB', opacity: v.interpolate({ inputRange: [0, 0.15, 0.85, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [i * 6, size * 0.9] }) }, { rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${180 + i * 60}deg`] }) }] }} />
        ))}
      </>
    );
  }
  if (act === 'warm') {
    return <Animated.View pointerEvents="none" style={{ position: 'absolute', top: size * 0.05, width: size * 1.2, height: size * 1.2, borderRadius: size, backgroundColor: 'rgba(255,214,120,0.32)', zIndex: -1, transform: [{ scale: v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.92, 1.05, 0.92] }) }] }} />;
  }
  if (act === 'wave' || act === 'snack') {
    return (
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -size * 0.18, opacity: v.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [6, -10] }) }] }}>
        <PixelHeart size={18} />
      </Animated.View>
    );
  }
  return null;
}

/** Sweat drops flying off a nervous sprite. */
function Sweat({ size }: { size: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const l = Animated.loop(Animated.timing(t, { toValue: 1, duration: 700, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [t]);
  return (
    <>
      {[-1, 1].map((d) => (
        <Animated.View
          key={d}
          pointerEvents="none"
          style={[styles.drop, { top: size * 0.12, left: size / 2 + d * size * 0.32 - 4, opacity: t.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateX: t.interpolate({ inputRange: [0, 1], outputRange: [0, d * 14] }) }, { translateY: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -8, 10] }) }, { rotate: d < 0 ? '-20deg' : '20deg' }] }]}
        />
      ))}
    </>
  );
}

/** Little music notes popping off a dancing sprite. */
function Notes({ size }: { size: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const l = Animated.loop(Animated.timing(t, { toValue: 1, duration: 1100, easing: Easing.out(Easing.quad), useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [t]);
  return (
    <Animated.Text
      pointerEvents="none"
      style={{ position: 'absolute', top: size * 0.05, left: size * 0.82, fontSize: 18, fontWeight: '900', color: '#7A55E0', opacity: t.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -22] }) }, { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-10deg', '15deg'] }) }] }}
    >
      ♪
    </Animated.Text>
  );
}

/** The garden level bar: when XP comes in it fills over a pale ghost bar, then glints. */
function XpBar({ level, frac }: { level: number; frac: number }) {
  const w = useRef(new Animated.Value(frac)).current;
  const glint = useRef(new Animated.Value(0)).current;
  const [ghost, setGhost] = useState<number | null>(null);
  const prev = useRef({ level, frac });
  useEffect(() => {
    const was = prev.current;
    prev.current = { level, frac };
    if (level === was.level && frac > was.frac + 0.001) {
      setGhost(frac);
      Animated.timing(w, { toValue: frac, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
        setGhost(null);
        glint.setValue(0.7);
        Animated.timing(glint, { toValue: 0, duration: 360, useNativeDriver: false }).start();
      });
    } else w.setValue(frac);
  }, [level, frac]);
  return (
    <View style={styles.xpTrack}>
      {ghost != null ? <View style={[styles.xpFill, { position: 'absolute', left: 0, top: 0, width: `${Math.round(ghost * 100)}%`, backgroundColor: 'rgba(240,162,30,0.35)' }]} /> : null}
      <Animated.View style={[styles.xpFill, { width: w.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: glint }]} />
    </View>
  );
}

export default function GardenScene({ onShop, onDressUp, onAccount, account }: { onShop?: () => void; onDressUp?: () => void; onAccount?: () => void; account?: { initial: string; label: string; warn?: boolean; name?: string | null } }) {
  const snowy = useSnowy();
  const frozenG = useFrozen();
  const freed = freedCount(frozenG.steps);
  const flurries = useFlurries();
  const teaserFrost = useTeaserFrost();
  const { state, apply } = useGame();
  const overlay = useOverlay();
  const { width: screenW } = useScreenSize();
  const coinT = useCoinTarget(state.coins);
  const [decorating, setDecorating] = useState(false);
  const [lotFor, setLotFor] = useState<number | null>(null);
  const [scrollOn, setScrollOn] = useState(true);
  // Garden setup guide: 0 welcome, 1 who lives here, 2 place a decoration.
  const [guide, setGuide] = useState<0 | 1 | 2 | null>(null);
  useEffect(() => {
    if (!state.gardenGuided && !state.careNote && state.tutorialDone && state.pets.length && guide === null) setGuide(0);
  }, [state.gardenGuided, state.careNote, state.tutorialDone, state.pets.length, guide]);
  const endGuide = () => { setGuide(null); apply((s) => ({ ...s, gardenGuided: true })); };
  const lots = Y.lotsOf(state);
  const grid = Y.gridOf(state);
  const items = Y.itemsOf(state);
  // The space we really get (foldables can report a wider window than the app is shown in), measured on layout.
  const [boxW, setBoxW] = useState(0);
  // On wide screens (an unfolded phone, a tablet) the garden stays plot-sized and centered, like the cards under it.
  const gardenW = Math.min(boxW || screenW, 520);
  // The top bar sits just under the status bar. Phones with no status bar on top (a foldable on its side)
  // get no empty sky: the whole scene moves up by what isn't needed.
  const insets = useSafeAreaInsets();
  const hudTop = insets.top > 0 ? insets.top + 2 : 10;
  const band = BAND - (44 - hudTop);
  const L = plotLayout(gardenW, grid.n, band);
  const worldW = gardenW;
  const pets = G.gardenPets(state);
  // Decorate mode: the picked item, and whether the next tap moves it.
  const [sel, setSel] = useState<string | null>(null);
  const [moving, setMoving] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const say = (t: string) => { setNote(t); setTimeout(() => setNote((x) => (x === t ? null : x)), 2600); };
  const partner = Fr.partnerOf(state);
  const growth = G.gardenGrowth(state);
  const ap = accountProgress(state);
  const trip = Ex.progress(state);
  const startWalk = useStartWalk();
  const advTag = useAdventureTag();
  const tripPet = state.expedition ? state.pets.find((p) => p.id === state.expedition!.petId) : undefined;
  // Level-up moment: the camera starts a little closer and eases back over about 2 seconds.
  const [cam] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!growth) return;
    cam.setValue(1.14);
    buzz('success', 'chime');
    Animated.timing(cam, { toValue: 1, duration: 2000, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    // The new tiles glow for a moment so you notice them, then go back to normal on their own.
    // (They used to stay yellow until you placed something on them.)
    const t = setTimeout(() => apply((s) => G.markGardenSeen(s)), 6000);
    return () => clearTimeout(t);
  }, [growth?.lots, growth?.sprites, cam]); // eslint-disable-line react-hooks/exhaustive-deps

  // First look after the update: remember the size so later level-ups can show the garden growing.
  useEffect(() => {
    if (!state.gardenSeen) apply((s) => G.markGardenSeen(s));
  }, [state.gardenSeen, apply]);
  useEffect(() => {
    if (state.careNote) overlay.open(<NoChoresNote note={state.careNote} onClose={() => { overlay.close(); apply((s) => ({ ...s, careNote: undefined })); }} />);
    // Only when the note first appears.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!state.careNote]);

  // Where each sprite starts: anywhere on the plot that isn't under a decoration.
  const itemKey = items.map((o) => `${o.id}@${o.at}${o.turn ? 't' : ''}`).join(',');
  const blocked = useMemo(() => blockedOf(L, items), [itemKey, screenW, grid.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const area = useMemo(() => L.area, [screenW, grid.n]); // eslint-disable-line react-hooks/exhaustive-deps
  const homes = useMemo(() => pets.map(() => freeSpot(blocked, area)), [pets.length, area, blocked]); // eslint-disable-line react-hooks/exhaustive-deps
  // Tiles that just opened with a level-up glow until you look.
  const newCells = new Set(growth?.lots ? grid.cells.slice(-growth.lots) : []);

  /* ---------- Sprites at play ---------- */
  // Where each decoration can be used, and where each sprite is now.
  const spots = items
    .map((it) => {
      const kind = PL.activityFor(it.id);
      if (!kind) return null;
      const [w, h] = Y.sizeOf(it.id, it.turn);
      const b = tileBox(L, it.at, w, h);
      const cx = b.x + b.w / 2;
      const y = kind === 'sit' ? b.y + b.h - L.t * 0.22 : kind === 'petals' ? b.y + b.h + L.t * 0.12 : kind === 'warm' ? b.y + b.h - L.t * 0.05 : b.y + b.h / 2 + L.t * 0.18;
      const x = kind === 'warm' ? cx + L.t * 0.42 : cx;
      return { id: it.id, kind, x, y, box: b, wide: w > 1 || h > 1, z: Math.round(b.y + b.h + 2) };
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  const stateRef = useRef(state);
  stateRef.current = state;
  const spotsRef = useRef(spots);
  spotsRef.current = spots;
  const petPos = useRef<Record<string, { x: number; y: number }>>({});
  const [cmds, setCmds] = useState<Record<string, PetCmd>>({});
  const cmdN = useRef(1);
  const send = (id: string, c: Omit<PetCmd, 'id'>) => setCmds((m) => ({ ...m, [id]: { ...c, id: cmdN.current++ } }));
  const [friendNote, setFriendNote] = useState<string | null>(null);
  const clampX = (x: number) => Math.max(area.x0, Math.min(area.x1, x));
  const clampY = (y: number) => Math.max(area.y0, Math.min(area.y1, y));

  // Dropped on a decoration: it uses it right away.
  const onDropPet = (p: OwnedPet, x: number, y: number) => {
    petPos.current[p.id] = { x, y };
    const hit = spotsRef.current.find((sp) => x > sp.box.x && x < sp.box.x + sp.box.w && y > sp.box.y - L.t * 0.3 && y < sp.box.y + sp.box.h + L.t * 0.3);
    if (!hit) return;
    send(p.id, { kind: hit.kind, x: hit.x, y: hit.y, ms: 6000, z: hit.z });
    apply((s) => PL.enjoyDecor(s, p.id));
    buzz('light', hit.kind === 'splash' ? 'bubbles' : 'pop');
  };

  // Every 20 to 40 seconds, one little moment: a sprite uses a decoration, or two sprites play.
  const playRef = useRef<() => void>(() => {});
  playRef.current = () => {
    if (decorating || !pets.length) return;
    const ps = pets.filter((p) => petPos.current[p.id]);
    if (!ps.length) return;
    const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
    const together = (a: OwnedPet, b: OwnedPet) => {
      const r = PL.playTogether(stateRef.current, a.id, b.id);
      apply((s) => PL.playTogether(s, a.id, b.id).state);
      if (r.newFriends) { setFriendNote(`${a.nickname} and ${b.nickname} are friends!`); setTimeout(() => setFriendNote(null), 4200); buzz('success', 'chime'); }
    };
    if (ps.length >= 2 && (Math.random() < 0.55 || !spotsRef.current.length)) {
      // Friends find each other more often.
      const pairs: [OwnedPet, OwnedPet][] = [];
      for (let i = 0; i < ps.length; i++) for (let j = i + 1; j < ps.length; j++) pairs.push([ps[i], ps[j]]);
      const friendly = pairs.filter(([a, b]) => PL.areFriends(stateRef.current, a.id, b.id));
      const [a, b] = friendly.length && Math.random() < 0.6 ? pick(friendly) : pick(pairs);
      const naps = spotsRef.current.filter((sp) => sp.kind === 'nap' && sp.wide);
      const picnic = spotsRef.current.find((sp) => sp.id === 'picnic');
      const kinds = ['wave', 'tag', ...(picnic ? ['snack'] : []), ...(naps.length ? ['nap'] : [])];
      const kind = pick(kinds);
      const pa = petPos.current[a.id];
      const off = L.t * 0.28;
      if (kind === 'wave') {
        const side = pa.x > (area.x0 + area.x1) / 2 ? -1 : 1;
        send(b.id, { kind: 'wave', x: clampX(pa.x + side * L.t * 0.7), y: clampY(pa.y), ms: 2600, face: side > 0 ? 'left' : 'right' });
        send(a.id, { kind: 'wave', x: pa.x, y: pa.y, ms: 3200, face: side > 0 ? 'right' : 'left' });
      } else if (kind === 'tag') {
        // A few quick laps: one runs, the other chases, then they wave.
        let k = 0;
        const lap = () => {
          const to = { x: area.x0 + Math.random() * (area.x1 - area.x0), y: area.y0 + Math.random() * (area.y1 - area.y0) };
          const run = k % 2 === 0 ? a : b;
          const chase = k % 2 === 0 ? b : a;
          send(run.id, { kind: 'run', x: to.x, y: to.y, ms: 150, fast: true });
          setTimeout(() => send(chase.id, { kind: k < 3 ? 'run' : 'wave', x: clampX(to.x + L.t * 0.55 * (Math.random() < 0.5 ? -1 : 1)), y: clampY(to.y), ms: k < 3 ? 150 : 2400, fast: true }), 350);
          k++;
          if (k < 4) setTimeout(lap, 1500);
        };
        lap();
      } else if (kind === 'snack' && picnic) {
        send(a.id, { kind: 'snack', x: picnic.x - off, y: picnic.y, ms: 5500, face: 'right' });
        send(b.id, { kind: 'snack', x: picnic.x + off, y: picnic.y, ms: 5500, face: 'left' });
      } else {
        const sp = pick(naps);
        send(a.id, { kind: 'nap', x: sp.x - off, y: sp.y, ms: 7500 });
        send(b.id, { kind: 'nap', x: sp.x + off, y: sp.y, ms: 7500 });
      }
      together(a, b);
      return;
    }
    if (!spotsRef.current.length) return;
    const p = pick(ps);
    const sp = pick(spotsRef.current);
    send(p.id, { kind: sp.kind, x: sp.x, y: sp.y, ms: 6500, z: sp.z });
    apply((s) => PL.enjoyDecor(s, p.id));
  };
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const next = (first = false) => { t = setTimeout(() => { playRef.current(); next(); }, first ? 7000 : 20000 + Math.random() * 20000); };
    next(true);
    return () => clearTimeout(t);
  }, []);

  /** Decorate mode taps: move the picked item here, pick what's here, or add something to an empty tile. */
  const onTile = (cell: number) => {
    buzz('light');
    if (!decorating) { setLotFor(cell); return; }
    if (moving && sel) {
      const r = Y.placeNear(state, sel, cell);
      if (r.ok) { apply(() => r.state); setMoving(false); buzz('success', 'pop'); }
      else say('That doesn’t fit there. Try an open spot with more room.');
      return;
    }
    const here = Y.itemAt(state, cell);
    if (here && !(Y.isGround(here.id) && sel === here.id && Y.topFree(state, cell))) { setSel(here.id === sel ? null : here.id); setMoving(false); return; }
    setSel(null);
    setLotFor(cell);
  };

  const openCard = (p: OwnedPet) =>
    overlay.open(
      <GardenCard
        petId={p.id}
        onClose={overlay.close}
        onDetails={() => { overlay.close(); overlay.open(<PetSheet petId={p.id} onClose={overlay.close} />); }}
      />,
    );
  const petOnce = (p: OwnedPet) => apply((s) => Fr.careFriendship(s, 'petted', p.id));

  return (
    <View style={{ alignItems: 'center', width: '100%' }} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && Math.abs(w - boxW) > 1) setBoxW(w); }}>
    <View style={{ width: worldW, height: L.H, backgroundColor: frozenG.on ? ICE_GROUND : snowy ? SNOW_GROUND : sceneGround(state.scene), overflow: 'hidden' }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        bounces={false}
        bouncesZoom={false}
        scrollEnabled={false}
        contentContainerStyle={{ width: worldW, height: L.H }}
        accessibilityLabel={`Your garden: ${pets.length} sprite${pets.length === 1 ? '' : 's'}, ${items.length} decoration${items.length === 1 ? '' : 's'}`}
      >
        <Animated.View style={{ width: worldW, height: L.H, transform: [{ scale: cam }] }}>
        <Backdrop w={worldW} scene={state.scene ?? 'meadow'} band={band} />
        <Floor w={worldW} h={L.H} scene={state.scene ?? 'meadow'} band={band} />
        <PlotView L={L} n={grid.n} open={grid.open} items={items} decorating={decorating} sel={decorating ? sel : null} moving={moving} newCells={newCells} onTile={onTile} />
        {pets.map((p, i) => (
          <GardenPet
            key={p.id}
            pet={p}
            partner={p.id === partner?.id}
            home={homes[i] ?? { x: (area.x0 + area.x1) / 2, y: area.y1 }}
            area={area}
            unit={petUnit(L.t)}
            cmd={cmds[p.id]}
            onPos={(x, y) => { petPos.current[p.id] = { x, y }; }}
            frozen={decorating}
            iced={frozenG.on && i >= freed}
            blocked={blocked}
            onTap={() => openCard(p)}
            onCarry={(on) => { setScrollOn(!on); if (on) petOnce(p); }}
            onDrop={(x, y) => onDropPet(p, x, y)}
          />
        ))}
        </Animated.View>
        {snowy ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><Snow width={worldW} height={L.H} count={34} onLight /></View> : null}
        {flurries ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: 0.85 }]}><Snow width={worldW} height={L.H} count={12} duration={20000} /></View> : null}
        {!snowy && !flurries && !frozenG.on ? <GardenWeather width={worldW} height={L.H} top={band} scene={homeScene(state.scene ?? 'meadow')} /> : null}
      </ScrollView>
      {teaserFrost > 0 ? <GardenFrost w={worldW} h={L.H} strength={teaserFrost} top={band} /> : null}

      {/* Top bar: garden level, coins, account */}
      <View style={[styles.hud, { top: hudTop }]} pointerEvents="box-none">
        <View style={styles.levelCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.lv}><Text style={styles.lvText}>Lv {ap.level}</Text></View>
            <Text style={styles.gardenName} numberOfLines={1}>{account?.name ? `${account.name}'s garden` : 'Your garden'}</Text>
          </View>
          <XpBar level={ap.level} frac={ap.into / Math.max(1, ap.need)} />
          <Text style={styles.xpText} numberOfLines={1}>{ap.into.toLocaleString()} / {ap.need.toLocaleString()} XP to level {ap.level + 1}</Text>
        </View>
        <Animated.View ref={coinT.ref} style={coinT.bumpStyle}>
          <Pressable style={styles.coins} hitSlop={8} onPress={() => onShop?.()} accessibilityRole="button" accessibilityLabel={`${state.coins} coins, open shop`}>
            <Image source={COIN_PILE} style={{ width: 22, height: 22 }} resizeMode="contain" />
            <RollingNumber value={coinT.value} short style={styles.coinsText} />
          </Pressable>
        </Animated.View>
        <Pressable style={[styles.avatar, account?.warn && { backgroundColor: '#E8590C' }]} hitSlop={8} onPress={onAccount} accessibilityRole="button" accessibilityLabel={account?.label ?? 'Account'}>
          <Text style={styles.avatarText}>{account?.warn ? '!' : account?.initial ?? '?'}</Text>
        </Pressable>
      </View>

      {trip && tripPet ? (
        <Pressable
          onPress={() => { buzz('light'); if (trip.done) advTag.collect(); else advTag.details(); }}
          style={[styles.walkChip, { top: hudTop + 70, maxWidth: screenW - 104 }, trip.done && styles.walkChipDone]}
          accessibilityRole="button"
          accessibilityLabel={trip.done ? `${tripPet.nickname} is home. See the loot` : `${tripPet.nickname} is on an adventure at ${trip.place.name}, home in ${Ex.formatLeft(trip.msLeft)}`}
        >
          <PetSprite species={SPECIES_BY_ID[tripPet.speciesId]} stage={stageFor(tripPet.xp)} size={26} rays={false} noShadow />
          <View style={{ flexShrink: 1 }}>
            <Text style={[styles.walkText, trip.done && { color: '#5A3E00' }]} numberOfLines={1}>{trip.done ? `${tripPet.nickname} is home! Tap to see the loot` : `${tripPet.nickname} is on an adventure · home in ${Ex.formatLeft(trip.msLeft)}`}</Text>
            {!trip.done ? <View style={styles.walkTrack}><View style={[styles.walkFill, { width: `${Math.round(trip.pct * 100)}%`, backgroundColor: '#A67EE8' }]} /></View> : null}
          </View>
        </Pressable>
      ) : (
        <Pressable onPress={() => { buzz('light'); startWalk(); }} style={[styles.walkChip, { top: hudTop + 70, maxWidth: screenW - 104 }]} accessibilityRole="button" accessibilityLabel="Send a sprite on an adventure">
          <View style={styles.walkDot} />
          <Text style={[styles.walkText, { flexShrink: 1 }]} numberOfLines={1}>Send a sprite on an adventure</Text>
        </Pressable>
      )}

      <StepsChip day={A.todayKey(state)} steps={A.today(state).steps} top={hudTop + 112} />
      <WheelButton top={hudTop + 64} />
      <PowerHour top={hudTop + 106} />

      {friendNote ? (
        <PopIn>
          <View style={[styles.grew, { top: L.y0 + 12, flexDirection: 'row', gap: 8 }]} pointerEvents="none">
            <PixelHeart size={18} />
            <Text style={styles.grewTitle}>{friendNote}</Text>
          </View>
        </PopIn>
      ) : null}

      {growth ? (
        <PopIn>
          <Pressable onPress={() => apply((s) => G.markGardenSeen(s))} style={styles.grew} accessibilityRole="button" accessibilityLabel="Your garden grew. Tap to close">
            <Text style={styles.grewTitle}>Your garden grew!</Text>
            <Text style={styles.grewSub}>{[growth.lots ? `${growth.lots} new tile${growth.lots === 1 ? '' : 's'}` : '', growth.sprites ? `room for ${growth.sprites} more sprite${growth.sprites === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}</Text>
          </Pressable>
        </PopIn>
      ) : null}

      {guide !== null ? (
        <View style={styles.coachWrap} pointerEvents="box-none">
          <PopIn key={guide}>
            <View style={styles.coach}>
              <Text style={styles.coachStep}>{guide === 0 ? 'NEW' : `STEP ${guide} OF 2`}</Text>
              <Text style={styles.coachTitle}>{guide === 0 ? 'Meet your garden!' : guide === 1 ? 'Who lives in your garden?' : 'Place a decoration'}</Text>
              <Text style={styles.coachBody}>
                {guide === 0
                  ? 'This is your garden: a home where your sprites hang out, play and nap. Fill it with decorations and watch it grow as you level up. Let’s set it up in two quick steps.'
                  : guide === 1
                    ? `You’re level ${ap.level}, so ${G.spriteRoom(state)} sprite${G.spriteRoom(state) === 1 ? '' : 's'} can live here. Pick the ones you want to show off. Level up for more sprites and a bigger garden.`
                    : 'Tap an open tile, then pick a decoration. Bigger pieces take two tiles. Find more in the shop’s daily Decor stall and in chests.'}
              </Text>
              <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
                <Pressable onPress={endGuide} style={styles.coachLater} accessibilityRole="button"><Text style={styles.coachLaterText}>Later</Text></Pressable>
                <Pressable
                  onPress={() => {
                    buzz('light');
                    if (guide === 0) setGuide(1);
                    else if (guide === 1) overlay.open(<GardenPicker onClose={() => { overlay.close(); setGuide(2); }} onDecorate={() => { overlay.close(); setGuide(2); }} />);
                    else { endGuide(); setDecorating(true); }
                  }}
                  style={styles.coachNext}
                  accessibilityRole="button"
                >
                  <Text style={styles.coachNextText}>{guide === 2 ? 'Show me' : guide === 1 ? 'Pick sprites' : 'Next'}</Text>
                </Pressable>
              </View>
            </View>
          </PopIn>
        </View>
      ) : null}

      {lotFor !== null ? (
        <LotSheet
          state={state}
          lot={lotFor}
          onClose={() => { setLotFor(null); if (growth) apply((s) => G.markGardenSeen(s)); }}
          onPick={(id) => {
            const cell = lotFor;
            setLotFor(null);
            if (!id) return;
            const r = Y.placeNear(state, id, cell);
            if (r.ok) { apply(() => G.markGardenSeen(r.state)); setSel(id); }
            else say(`${Y.ownedDecor(state).find((c) => c.id === id)?.name ?? 'That'} needs ${Y.sizeLabel(id)} tiles of open space there.`);
          }}
          onShop={() => { setLotFor(null); onShop?.(); }}
        />
      ) : null}
    </View>
      {decorating ? (
      <View style={styles.decoBar}>
        {sel ? (
          <>
            <Text style={styles.decoText} numberOfLines={2}>{note ?? (moving ? 'Tap where it should go' : Y.ownedDecor(state).find((c) => c.id === sel)?.name ?? 'Decoration')}</Text>
            <Pressable onPress={() => { buzz('light'); setMoving((m) => !m); }} style={[styles.decoBtn, moving && styles.decoBtnOn]} accessibilityRole="button"><Text style={styles.decoBtnText}>{moving ? 'Cancel' : 'Move'}</Text></Pressable>
            {Y.canTurn(sel) ? (
              <Pressable onPress={() => { const r = Y.turnItem(state, sel); if (r.ok) { buzz('light', 'whoosh'); apply(() => r.state); } else say('No room to turn it here.'); }} style={styles.decoBtn} accessibilityRole="button"><Text style={styles.decoBtnText}>Turn</Text></Pressable>
            ) : null}
            <Pressable onPress={() => { buzz('light'); apply((s) => Y.removeItem(s, sel)); setSel(null); setMoving(false); }} style={styles.decoBtn} accessibilityRole="button"><Text style={styles.decoBtnText}>Put away</Text></Pressable>
          </>
        ) : (
          <Text style={styles.decoText} numberOfLines={2}>{note ?? 'Tap an open tile to add a decoration, or tap one to move it'}</Text>
        )}
        <Pressable onPress={() => { buzz('success'); setDecorating(false); setSel(null); setMoving(false); }} style={styles.doneBtn} accessibilityRole="button"><Text style={styles.doneText}>Done</Text></Pressable>
      </View>
    ) : (
      <>
      <PartnerCard width={Math.min(gardenW, 520) - 24} onOpen={() => overlay.open(<PartnerPicker onClose={overlay.close} onDetails={(id) => { overlay.close(); overlay.open(<PetSheet petId={id} onClose={overlay.close} />); }} />)} />
      <View style={styles.dock}>
        <DockButton label="Style" icon="palette" color="#7A55E0" bg="#F1EBFC" onPress={() => onDressUp?.()} />
        <DockButton label="Bag" icon="bag" color="#D9732E" bg="#FDEFE3" badge={Dy.ownedDyes(state).reduce((n, d) => n + Dy.dyesOwned(state, d.skin), 0) || undefined} onPress={() => overlay.open(<BagSheet onClose={overlay.close} />)} />
        <DockButton
          label="Garden"
          icon="sprout"
          color="#1F8A64"
          bg="#E3F6EE"
          badge={growth ? growth.lots + growth.sprites : grid.cells.some((c) => Y.topFree(state, c)) && Y.ownedDecor(state).some((c) => !lots.includes(c.id)) ? 1 : 0}
          onPress={() =>
            overlay.open(
              <GardenPicker
                onClose={overlay.close}
                onDecorate={() => { overlay.close(); setDecorating(true); }}
              />,
            )
          }
        />
      </View>
      </>
    )}
    </View>
  );
}

/** The square plot: its tiles, then flat pieces, then everything standing on them. */
function PlotView({ L, n, open, items, decorating = false, sel = null, moving = false, newCells, onTile }: { L: ReturnType<typeof plotLayout>; n: number; open: Set<number>; items: Y.YardItem[]; decorating?: boolean; sel?: string | null; moving?: boolean; newCells?: Set<number>; onTile?: (cell: number) => void }) {
  const tiles: React.ReactNode[] = [];
  const covered = new Set<number>();
  for (const it of items) if (!Y.isGround(it.id)) for (const c of Y.coverOf(it, n) ?? []) covered.add(c);
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const cell = Y.cellAt(r, c);
      const b = tileBox(L, cell);
      const isOpen = open.has(cell);
      const isNew = !!newCells?.has(cell);
      const tap = !!onTile && isOpen && (decorating || isNew);
      // The grid only shows while decorating (and new tiles glow after a level-up); otherwise it's just floor.
      if (!decorating && !isNew) continue;
      tiles.push(
        <Pressable
          key={cell}
          disabled={!tap}
          onPress={() => onTile?.(cell)}
          style={[styles.tile, { left: b.x + 3, top: b.y + 3, width: b.w - 6, height: b.h - 6, borderRadius: Math.max(8, L.t * 0.16) }, !isOpen && styles.tileLocked, decorating && isOpen && styles.tileEdit, (isNew || (moving && isOpen && !covered.has(cell))) && styles.tileNew]}
          accessibilityRole={tap ? 'button' : undefined}
          accessibilityLabel={isOpen ? (covered.has(cell) ? 'Tile with a decoration' : 'Open tile') : 'Locked tile, opens as you level up'}
        >
          {!isOpen && L.t > 46 ? <Icon name="lock" size={14} color="rgba(0,0,0,0.22)" /> : decorating && isOpen && !covered.has(cell) && !moving ? <Text style={styles.plus}>+</Text> : null}
        </Pressable>,
      );
    }
  }
  const art = [...items].sort((a, b) => Number(Y.isGround(b.id)) - Number(Y.isGround(a.id))).map((it) => {
    const d = DECOR_ART[it.id];
    if (!d) return null;
    const [w, h] = Y.sizeOf(it.id, it.turn);
    const b = tileBox(L, it.at, w, h);
    const ground = Y.isGround(it.id);
    // Everything is drawn to one shared scale (a tile is about 100 drawing units), so a gnome stays
    // smaller than a torii gate and both sit right next to the sprites.
    const k = L.t / 100;
    const want = d.vb[2] * k * (DECOR_SCALE[it.id] ?? 1);
    const dw = ground ? Math.min(b.w * 0.95, want * 1.1) : Math.min(b.w * 0.98, want, (b.h + L.t * 0.9) / d.aspect);
    const dh = dw * d.aspect;
    const left = b.x + (b.w - dw) / 2;
    // Tall pieces stand at the back of their tiles; low, wide ones (a pond) sit in the middle of them.
    const top = ground || dh < b.h * 0.8 ? b.y + (b.h - dh) / 2 : b.y + b.h - L.t * 0.1 - dh;
    const picked = sel === it.id;
    return (
      <React.Fragment key={it.id}>
        {picked ? <View pointerEvents="none" style={[styles.selRing, { left: b.x + 1, top: b.y + 1, width: b.w - 2, height: b.h - 2, borderRadius: Math.max(10, L.t * 0.18), zIndex: 1 }]} /> : null}
        <View pointerEvents="none" style={{ position: 'absolute', left, top, width: dw, height: dh, zIndex: ground ? 1 : Math.round(b.y + b.h - L.t * 0.1), opacity: picked && moving ? 0.55 : 1 }}>
          <DecorView id={it.id} width={dw} />
        </View>
      </React.Fragment>
    );
  });
  return (
    <>
      {tiles}
      {art}
    </>
  );
}

/** A friend's garden, read only: their scene, decorations and the sprites who live there. */
export function GardenVisit({ card, height = 500 }: { card: PublicCard; height?: number }) {
  const { width: screenW } = useScreenSize();
  const g = card.garden;
  // Newer apps send the grid; older ones only the list, laid out in order here.
  const n = g?.grid?.n ?? Math.max(3, Math.ceil(Math.sqrt(Math.max(1, (g?.lots ?? []).filter(Boolean).length * 1.5))));
  const items = useMemo(() => g?.grid?.items ?? Y.autoPlace((g?.lots ?? []).filter((x): x is string => !!x), n), [g, n]);
  const openN = g?.grid?.open ?? n * n;
  const open = useMemo(() => new Set(Y.openCells(n, openN)), [n, openN]);
  const [boxW, setBoxW] = useState(0);
  const gardenW = Math.min(boxW || screenW, 520);
  const L = plotLayout(gardenW, n, 60);
  const blocked = useMemo(() => blockedOf(L, items), [items, screenW, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const area = useMemo(() => L.area, [screenW, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const pets = (g?.pets ?? []).map((id) => card.team.find((p) => p.id === id)).filter(Boolean).map((p) => ({ ...p!, id: p!.id!, hatchedOn: '', look: { hat: p!.hat, aura: p!.aura } })) as unknown as OwnedPet[];
  const homes = useMemo(() => pets.map(() => freeSpot(blocked, area)), [pets.length, area, blocked]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = card.scene ?? 'meadow';
  const H = L.H;
  return (
    <View style={{ height: Math.max(height, H), overflow: 'hidden', alignItems: 'center', width: '100%' }} onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w && Math.abs(w - boxW) > 1) setBoxW(w); }}>
      <View style={{ width: gardenW, height: H, backgroundColor: sceneGround(scene) }}>
        <Floor w={gardenW} h={H} scene={scene} />
        <PlotView L={L} n={n} open={open} items={items} />
        {pets.map((p, i) => (
          <GardenPet key={p.id} pet={p} partner={p.id === g?.partner} home={homes[i]} area={area} unit={petUnit(L.t)} blocked={blocked} onTap={() => buzz('light', 'pop')} onCarry={() => {}} onDrop={() => {}} />
        ))}
      </View>
    </View>
  );
}

function DockButton({ label, icon, color, bg, badge, onPress }: { label: string; icon: React.ComponentProps<typeof Icon>['name']; color: string; bg: string; badge?: number; onPress: () => void }) {
  return (
    <Pressable onPress={() => { buzz('light'); onPress(); }} style={({ pressed }) => [styles.dockBtn, { backgroundColor: bg }, pressed && { transform: [{ scale: 0.95 }] }]} accessibilityRole="button" accessibilityLabel={badge ? `${label}, ${badge} new` : label}>
      <Icon name={icon} size={18} color={color} />
      <Text style={[styles.dockText, { color }]}>{label}</Text>
      {badge ? <View style={styles.badge}><Text style={styles.badgeText}>{badge}</Text></View> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  plot: { position: 'absolute', borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.14)', borderWidth: 3, borderColor: 'rgba(0,0,0,0.10)' },
  tile: { position: 'absolute', backgroundColor: 'rgba(255,255,255,0.20)', alignItems: 'center', justifyContent: 'center', zIndex: 0 },
  tileLocked: { backgroundColor: 'rgba(0,0,0,0.06)' },
  tileEdit: { borderWidth: 2, borderStyle: 'dashed', borderColor: 'rgba(255,255,255,0.85)' },
  tileNew: { borderWidth: 3, borderStyle: 'solid', borderColor: '#FFC83D', backgroundColor: 'rgba(255,216,77,0.22)' },
  selRing: { position: 'absolute', borderWidth: 3, borderColor: '#FFC83D', backgroundColor: 'rgba(255,216,77,0.18)' },
  lot: { position: 'absolute', borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.07)', borderWidth: 2.5, borderColor: 'rgba(0,0,0,0.12)', alignItems: 'center', justifyContent: 'center' },
  lotOn: { borderColor: '#FFC83D', backgroundColor: 'rgba(255,216,77,0.18)' },
  lotEmpty: { borderColor: '#FFFFFF', borderStyle: 'dashed', backgroundColor: 'rgba(255,255,255,0.3)' },
  lotNew: { borderColor: '#FFC83D', borderWidth: 3.5, backgroundColor: 'rgba(255,216,77,0.25)' },
  plus: { fontSize: 28, fontWeight: '900', color: '#FFFFFF' },
  newTag: { position: 'absolute', top: -12, backgroundColor: '#FFC83D', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 },
  newTagText: { fontSize: 11, fontWeight: '900', color: '#5A3A00' },
  drop: { position: 'absolute', width: 8, height: 11, borderTopLeftRadius: 4, borderTopRightRadius: 4, borderBottomLeftRadius: 5, borderBottomRightRadius: 5, backgroundColor: '#8FD3F4', borderWidth: 1.5, borderColor: '#2E6E8E' },
  restPill: { position: 'absolute', bottom: 0, backgroundColor: 'rgba(255,246,214,0.95)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 },
  restText: { fontSize: 10, fontWeight: '900', color: '#8A5A00' },
  hud: { position: 'absolute', top: 44, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 8 },
  levelCard: { flex: 1, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 },
  lv: { backgroundColor: '#F2C94C', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 },
  lvText: { fontSize: 11, fontWeight: '900', color: '#5A3A00' },
  gardenName: { fontSize: 15, fontWeight: '900', color: colors.ink, flex: 1, flexShrink: 1 },
  xpTrack: { height: 6, borderRadius: 3, backgroundColor: '#EFE6D2', marginTop: 5, overflow: 'hidden' },
  xpFill: { height: '100%', borderRadius: 3, backgroundColor: '#F0A21E' },
  xpText: { fontSize: 10, fontWeight: '800', color: '#8A7A5C', marginTop: 2 },
  coins: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 8 },
  coinsText: { fontSize: 14, fontWeight: '900', color: colors.ink },
  avatar: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#2FB58A', borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
  walkChip: { position: 'absolute', top: 114, left: 10, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(36,50,58,0.82)', borderRadius: 999, paddingLeft: 4, paddingRight: 12, paddingVertical: 4 },
  walkChipDone: { backgroundColor: '#FFC93C' },
  walkDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#C9A8FF', marginLeft: 8 },
  walkText: { color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' },
  walkTrack: { width: 120, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.25)', marginTop: 2, overflow: 'hidden' },
  walkFill: { height: '100%', borderRadius: 3 },
  grew: { position: 'absolute', top: 150, alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.97)', borderRadius: 18, paddingHorizontal: 18, paddingVertical: 10, alignItems: 'center' },
  grewTitle: { fontSize: 18, fontWeight: '900', color: '#2FB58A' },
  grewSub: { fontSize: 12.5, fontWeight: '800', color: colors.muted },
  coachWrap: { position: 'absolute', left: 16, right: 16, top: 150 },
  coach: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 16, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 6 },
  coachStep: { fontSize: 11, fontWeight: '900', color: '#2FB58A', letterSpacing: 0.3 },
  coachTitle: { fontSize: 17, fontWeight: '900', color: colors.ink, marginTop: 2 },
  coachBody: { fontSize: 13, fontWeight: '700', color: colors.muted, marginTop: 4, lineHeight: 19 },
  coachLater: { flex: 1, alignItems: 'center', borderWidth: 2, borderColor: '#DCE7E2', borderRadius: 14, paddingVertical: 9 },
  coachLaterText: { fontWeight: '900', color: colors.ink },
  coachNext: { flex: 1.4, alignItems: 'center', backgroundColor: '#2FB58A', borderRadius: 14, paddingVertical: 9 },
  coachNextText: { fontWeight: '900', color: '#FFFFFF' },
  dock: { marginTop: 10, alignSelf: 'center', flexDirection: 'row', gap: 10, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 22, padding: 6 },
  dockBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  dockText: { fontWeight: '900', fontSize: 13 },
  badge: { backgroundColor: '#E5534B', borderRadius: 9, paddingHorizontal: 5, minWidth: 18, alignItems: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  decoBar: { marginTop: 10, marginHorizontal: 12, maxWidth: 496, width: '94%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(36,50,58,0.85)', borderRadius: 18, padding: 8, paddingLeft: 14 },
  decoText: { flex: 1, color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  decoBtn: { backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 8 },
  decoBtnOn: { backgroundColor: '#FFC83D' },
  decoBtnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
  doneBtn: { backgroundColor: '#2FB58A', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8 },
  doneText: { color: '#FFFFFF', fontWeight: '900' },
});

