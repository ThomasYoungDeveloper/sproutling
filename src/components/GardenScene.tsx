import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Pattern, Rect, SvgXml } from 'react-native-svg';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { PixelHeart } from './PixelHeart';
import { DecorView } from './DecorMotion';
import { DECOR_ART } from './decorArt';
import { LotSheet } from './YardLots';
import { HomeAmbient, homeScene, sceneGround } from './PetScene';
import { HOME_ART } from './homeArt';
import { useOverlay } from './Overlay';
import BagSheet from './BagSheet';
import PetSheet from './PetSheet';
import { Icon } from './Icon';
import { buzz, PopIn, RollingNumber } from './fx';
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
import * as H from '../game/hp';
import * as Ex from '../game/expedition';
import { accountProgress } from '../game/account';
import type { OwnedPet } from '../game/types';
import type { PublicCard } from '../game/card';
import { GardenCard, GardenPicker, NoChoresNote } from './GardenSheets';

/**
 * The home garden, seen flat from above (like a Chao Garden): the scene's backdrop at the top, a flat floor below,
 * decoration lots in two rows and the sprites that live here wandering around. Bigger gardens scroll sideways
 * and you can pinch to zoom. Hold a sprite to pick it up and move it; tap it for its card.
 */
export const GARDEN_H = 560;
const COIN_PILE = require('../../assets/items/coin_pile.png');
const BAND = 200; // backdrop height
const LOT_W = 112;
const LOT_H = 78;
const GAP = 16;
const ROW_Y = [232, 340];
const FLOOR_MIN = 290;
const FLOOR_MAX = 482;
const PET = 92;

function lotRect(i: number, n: number, worldW: number) {
  const back = Math.ceil(n / 2);
  const row = i < back ? 0 : 1;
  const inRow = row === 0 ? back : n - back;
  const col = row === 0 ? i : i - back;
  const rowW = inRow * LOT_W + (inRow - 1) * GAP;
  const x0 = (worldW - rowW) / 2 + (row === 1 && inRow < back ? (LOT_W + GAP) / 2 : 0) * 0;
  return { x: x0 + col * (LOT_W + GAP), y: ROW_Y[row], w: LOT_W, h: LOT_H };
}

function Floor({ w, scene }: { w: number; scene: string }) {
  const ground = sceneGround(scene);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: BAND, width: w, height: GARDEN_H - BAND, backgroundColor: ground }}>
      <Svg width={w} height={GARDEN_H - BAND}>
        <Defs>
          <Pattern id="dots" x="0" y="0" width="40" height="40" patternUnits="userSpaceOnUse">
            <Circle cx="10" cy="14" r="2.2" fill="#000000" fillOpacity={0.06} />
            <Circle cx="30" cy="34" r="2.2" fill="#000000" fillOpacity={0.06} />
          </Pattern>
        </Defs>
        <Rect x="0" y="0" width={w} height={5} fill="#000000" fillOpacity={0.08} />
        <Rect x="0" y="5" width={w} height={GARDEN_H - BAND} fill="url(#dots)" />
      </Svg>
    </View>
  );
}

function Backdrop({ w, scene }: { w: number; scene: string }) {
  const id = homeScene(scene);
  const tiles = Math.ceil(w / 390);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: BAND, overflow: 'hidden', backgroundColor: sceneGround(scene) }}>
      {Array.from({ length: tiles }, (_, i) => (
        <SvgXml key={i} xml={HOME_ART[id]} width={390} height={600} style={{ position: 'absolute', left: i * 390, top: BAND - 212 }} />
      ))}
      <View style={{ position: 'absolute', left: 0, top: 0, width: w, height: BAND }}>
        <HomeAmbient scene={id} h={BAND} />
      </View>
    </View>
  );
}

/** One sprite living in the garden: wanders on its own, tap for its card, hold to carry it. */
type Box = { x: number; y: number; w: number; h: number };
const inside = (b: Box[], x: number, y: number) => b.some((r) => x > r.x - 14 && x < r.x + r.w + 14 && y > r.y + 10 && y < r.y + r.h + 18);
/** A spot on the floor that isn't on a decoration lot. */
function freeSpot(b: Box[], worldW: number, near?: { x: number; y: number }) {
  for (let i = 0; i < 12; i++) {
    const x = near ? near.x + (Math.random() - 0.5) * 160 : 60 + Math.random() * (worldW - 120);
    const y = near ? near.y + (Math.random() - 0.5) * 70 : FLOOR_MIN + Math.random() * (FLOOR_MAX - FLOOR_MIN);
    const cx = Math.max(56, Math.min(worldW - 56, x));
    const cy = Math.max(FLOOR_MIN, Math.min(FLOOR_MAX, y));
    if (!inside(b, cx, cy)) return { x: cx, y: cy };
  }
  return near ?? { x: worldW / 2, y: FLOOR_MAX };
}

function GardenPet({ pet, partner, home, worldW, blocked, onTap, onCarry, onDrop }: { pet: OwnedPet; partner: boolean; home: { x: number; y: number }; worldW: number; blocked: Box[]; onTap: () => void; onCarry: (on: boolean) => void; onDrop: (x: number, y: number) => void }) {
  const sp = SPECIES_BY_ID[pet.speciesId];
  const scale = Math.min(1.45, SIZE_INFO[sizeOf(pet)].scale);
  const size = PET * scale;
  const [pos] = useState(() => new Animated.ValueXY(home));
  const [lift] = useState(() => new Animated.Value(0));
  // Toca-style feel: a swing that follows how fast you move it, and a squish (negative stretches).
  const [swing] = useState(() => new Animated.Value(0));
  const [squash] = useState(() => new Animated.Value(0));
  const lastMove = useRef({ x: 0, t: 0 });
  const settle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [z, setZ] = useState(Math.round(home.y));
  const [flip, setFlip] = useState(false);
  const [carrying, setCarrying] = useState(false);
  const at = useRef(home);
  const held = useRef(false);
  const pickUpRef = useRef<(() => void) | null>(null);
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

  // Wander a little every few seconds.
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const step = () => {
      t = setTimeout(() => {
        if (!held.current) {
          const { x: nx, y: ny } = freeSpot(blocked, worldW, at.current);
          setFlip(nx < at.current.x);
          at.current = { x: nx, y: ny };
          setZ(Math.round(ny));
          Animated.timing(pos, { toValue: at.current, duration: 1600 + Math.random() * 900, easing: Easing.inOut(Easing.quad), useNativeDriver: false }).start();
        }
        step();
      }, 3500 + Math.random() * 5000);
    };
    step();
    return () => clearTimeout(t);
  }, [pos, worldW, blocked]);

  // Keep the latest callbacks in a ref so the gesture never gets rebuilt mid-drag.
  const cb = useRef({ onTap, onCarry, onDrop, worldW });
  cb.current = { onTap, onCarry, onDrop, worldW };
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
            if (held.current) return;
            if (timer.current) { clearTimeout(timer.current); timer.current = null; }
            held.current = true;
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
            at.current = { x: Math.max(40, Math.min(cb.current.worldW - 40, at.current.x + dx)), y: Math.max(FLOOR_MIN, Math.min(FLOOR_MAX, at.current.y + dy)) };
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
            cb.current.onTap();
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
      {...pan.panHandlers}
      accessible
      accessibilityRole="button"
      accessibilityLabel={`${pet.nickname}${partner ? ', your Partner' : ''}. Tap for its card, hold to pick it up`}
      onAccessibilityTap={onTap}
      style={{ position: 'absolute', left: Animated.subtract(pos.x, size / 2), top: Animated.subtract(y, size), width: size, height: size + 22, zIndex: carrying ? 1000 : z, alignItems: 'center' }}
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
          ],
        }}
      >
        <PetSprite species={sp} stage={stageFor(pet.xp)} size={size} shiny={pet.shiny} skin={pet.skin} hat={pet.look?.hat} aura={pet.look?.aura} mood={carrying ? (mood === 'dance' ? 'joy' : 'sleepy') : 'happy'} rays={false} noShadow={carrying} />
      </Animated.View>
      </Animated.View>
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

export default function GardenScene({ onShop, onDressUp, onAccount, account }: { onShop?: () => void; onDressUp?: () => void; onAccount?: () => void; account?: { initial: string; label: string; warn?: boolean; name?: string | null } }) {
  const { state, apply } = useGame();
  const overlay = useOverlay();
  const { width: screenW } = useWindowDimensions();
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
  const n = lots.length;
  const back = Math.ceil(n / 2);
  const worldW = Math.max(screenW, back * (LOT_W + GAP) + GAP * 2);
  const pets = G.gardenPets(state);
  const partner = Fr.partnerOf(state);
  const growth = G.gardenGrowth(state);
  const ap = accountProgress(state);
  const trip = Ex.progress(state);
  const startWalk = useStartWalk();
  const advTag = useAdventureTag();
  const tripPet = state.expedition ? state.pets.find((p) => p.id === state.expedition!.petId) : undefined;
  // Level 1 is close up; you can pinch out as the garden grows.
  const startZoom = n <= 2 ? 1.18 : 1;
  // Pinching out never goes past the whole garden's width, or below 0.6 so the top bar still fits.
  const minZoom = Platform.OS === 'ios' ? Math.min(1, Math.max(0.6, screenW / worldW)) : 1;
  // While zoomed out, the garden box gets shorter with the picture, so there's no empty floor under it.
  const [zoom, setZoom] = useState(startZoom);
  const boxH = Math.round(GARDEN_H * Math.min(1, Math.max(minZoom, zoom)));
  // Level-up moment: the camera starts a little closer and eases back over about 2 seconds.
  const [cam] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!growth) return;
    cam.setValue(1.14);
    buzz('success', 'chime');
    Animated.timing(cam, { toValue: 1, duration: 2000, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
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

  // Where each sprite starts: spread across the floor in front of the lots.
  const blocked = useMemo(() => Array.from({ length: n }, (_, i) => lotRect(i, n, worldW)), [n, worldW]);
  const homes = useMemo(() => pets.map(() => freeSpot(blocked, worldW)), [pets.length, worldW, blocked]); // eslint-disable-line react-hooks/exhaustive-deps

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
    <View style={{ height: boxH, backgroundColor: sceneGround(state.scene), overflow: 'hidden' }}>
      <ScrollView
        horizontal
        scrollEnabled={scrollOn}
        showsHorizontalScrollIndicator={worldW > screenW}
        bounces={false}
        bouncesZoom={false}
        maximumZoomScale={Platform.OS === 'ios' ? 1.6 : 1}
        minimumZoomScale={minZoom}
        zoomScale={startZoom}
        scrollEventThrottle={32}
        onScroll={(e) => {
          const z = (e.nativeEvent as { zoomScale?: number }).zoomScale;
          if (z && Math.abs(z - zoom) > 0.01) setZoom(Math.round(z * 100) / 100);
        }}
        contentContainerStyle={{ width: worldW, height: GARDEN_H }}
        accessibilityLabel={`Your garden: ${pets.length} sprite${pets.length === 1 ? '' : 's'}, ${n} lot${n === 1 ? '' : 's'}`}
      >
        <Animated.View style={{ width: worldW, height: GARDEN_H, transform: [{ scale: cam }] }}>
        <Backdrop w={worldW} scene={state.scene ?? 'meadow'} />
        <Floor w={worldW} scene={state.scene ?? 'meadow'} />
        {lots.map((id, i) => {
          const r = lotRect(i, n, worldW);
          const d = id ? DECOR_ART[id] : null;
          const dw = d ? Math.min(r.w * 1.02, d.vb[2] * 0.82 * (r.w / 97), (r.h * 2.3) / d.aspect) : 0;
          const isNew = !!growth && i >= n - growth.lots;
          return (
            <Pressable
              key={i}
              disabled={!decorating && !isNew}
              onPress={() => { buzz('light'); setLotFor(i); }}
              style={[styles.lot, { left: r.x, top: r.y, width: r.w, height: r.h, zIndex: i < back ? 2 : 3 }, decorating && (id ? styles.lotOn : styles.lotEmpty), isNew && styles.lotNew]}
              accessibilityRole={decorating ? 'button' : undefined}
              accessibilityLabel={`${Y.LOT_NAMES[i]}: ${id ? Y.ownedDecor(state).find((c) => c.id === id)?.name ?? 'decoration' : 'empty'}`}
            >
              {d ? (
                <View pointerEvents="none" style={{ position: 'absolute', bottom: r.h * 0.18, left: (r.w - dw) / 2 }}>
                  <DecorView id={id!} width={dw} />
                </View>
              ) : decorating ? (
                <Text style={styles.plus}>+</Text>
              ) : null}
              {isNew ? <View style={styles.newTag}><Text style={styles.newTagText}>New lot</Text></View> : null}
            </Pressable>
          );
        })}
        {pets.map((p, i) => (
          <GardenPet
            key={p.id}
            pet={p}
            partner={p.id === partner?.id}
            home={homes[i] ?? { x: worldW / 2, y: FLOOR_MIN + 60 }}
            worldW={worldW}
            blocked={blocked}
            onTap={() => { buzz('light', 'pop'); openCard(p); }}
            onCarry={(on) => { setScrollOn(!on); if (on) petOnce(p); }}
            onDrop={() => {}}
          />
        ))}
        </Animated.View>
      </ScrollView>

      {/* Top bar: garden level, coins, account */}
      <View style={styles.hud} pointerEvents="box-none">
        <View style={styles.levelCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={styles.lv}><Text style={styles.lvText}>Lv {ap.level}</Text></View>
            <Text style={styles.gardenName} numberOfLines={1}>{account?.name ? `${account.name}'s garden` : 'Your garden'}</Text>
          </View>
          <View style={styles.xpTrack}><View style={[styles.xpFill, { width: `${Math.round((ap.into / Math.max(1, ap.need)) * 100)}%` }]} /></View>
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
          style={[styles.walkChip, trip.done && styles.walkChipDone]}
          accessibilityRole="button"
          accessibilityLabel={trip.done ? `${tripPet.nickname} is home. See the loot` : `${tripPet.nickname} is on an adventure at ${trip.place.name}, home in ${Ex.formatLeft(trip.msLeft)}`}
        >
          <PetSprite species={SPECIES_BY_ID[tripPet.speciesId]} stage={stageFor(tripPet.xp)} size={26} rays={false} noShadow />
          <View>
            <Text style={[styles.walkText, trip.done && { color: '#5A3E00' }]} numberOfLines={1}>{trip.done ? `${tripPet.nickname} is home! Tap to see the loot` : `${tripPet.nickname} is on an adventure · home in ${Ex.formatLeft(trip.msLeft)}`}</Text>
            {!trip.done ? <View style={styles.walkTrack}><View style={[styles.walkFill, { width: `${Math.round(trip.pct * 100)}%`, backgroundColor: '#A67EE8' }]} /></View> : null}
          </View>
        </Pressable>
      ) : (
        <Pressable onPress={() => { buzz('light'); startWalk(); }} style={styles.walkChip} accessibilityRole="button" accessibilityLabel="Send a sprite on an adventure">
          <View style={styles.walkDot} />
          <Text style={styles.walkText}>Send a sprite on an adventure</Text>
        </Pressable>
      )}

      {growth ? (
        <PopIn>
          <Pressable onPress={() => apply((s) => G.markGardenSeen(s))} style={styles.grew} accessibilityRole="button" accessibilityLabel="Your garden grew. Tap to close">
            <Text style={styles.grewTitle}>Your garden grew!</Text>
            <Text style={styles.grewSub}>{[growth.lots ? `${growth.lots} new lot${growth.lots === 1 ? '' : 's'}` : '', growth.sprites ? `room for ${growth.sprites} more sprite${growth.sprites === 1 ? '' : 's'}` : ''].filter(Boolean).join(' and ')}</Text>
          </Pressable>
        </PopIn>
      ) : null}

      {decorating ? (
        <View style={styles.decoBar}>
          <Text style={styles.decoText}>Tap a lot to place a decoration</Text>
          <Pressable onPress={() => { buzz('success'); setDecorating(false); }} style={styles.doneBtn} accessibilityRole="button"><Text style={styles.doneText}>Done</Text></Pressable>
        </View>
      ) : (
        <View style={styles.dock}>
          <DockButton label="Style" icon="palette" color="#7A55E0" bg="#F1EBFC" onPress={() => onDressUp?.()} />
          <DockButton label="Bag" icon="bag" color="#D9732E" bg="#FDEFE3" onPress={() => overlay.open(<BagSheet onClose={overlay.close} />)} />
          <DockButton
            label="Garden"
            icon="sprout"
            color="#1F8A64"
            bg="#E3F6EE"
            badge={growth ? growth.lots + growth.sprites : lots.some((x) => !x) && Y.ownedDecor(state).some((c) => !lots.includes(c.id)) ? 1 : 0}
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
      )}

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
                    ? `You’re level ${ap.level}, so ${G.spriteRoom(state)} sprite${G.spriteRoom(state) === 1 ? '' : 's'} can live here. Pick the ones you want to show off. Level up for more sprites and more lots.`
                    : 'Tap a glowing lot, then pick a decoration. Find more in the shop’s daily Decor stall and in chests.'}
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
          onPick={(id) => { apply((s) => G.markGardenSeen(Y.placeDecor(s, lotFor, id))); setLotFor(null); }}
          onShop={() => { setLotFor(null); onShop?.(); }}
        />
      ) : null}
    </View>
  );
}

/** A friend's garden, read only: their scene, decorations and the sprites who live there. */
export function GardenVisit({ card, height = 500 }: { card: PublicCard; height?: number }) {
  const { width: screenW } = useWindowDimensions();
  const g = card.garden;
  const lots = g?.lots ?? [];
  const n = lots.length;
  const back = Math.ceil(n / 2);
  const worldW = Math.max(screenW, back * (LOT_W + GAP) + GAP * 2);
  const blocked = useMemo(() => Array.from({ length: n }, (_, i) => lotRect(i, n, worldW)), [n, worldW]);
  const pets = (g?.pets ?? []).map((id) => card.team.find((p) => p.id === id)).filter(Boolean).map((p) => ({ ...p!, id: p!.id!, hatchedOn: '', look: { hat: p!.hat, aura: p!.aura } })) as unknown as OwnedPet[];
  const homes = useMemo(() => pets.map(() => freeSpot(blocked, worldW)), [pets.length, worldW, blocked]); // eslint-disable-line react-hooks/exhaustive-deps
  const scene = card.scene ?? 'meadow';
  return (
    <View style={{ height, overflow: 'hidden', backgroundColor: sceneGround(scene) }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={worldW > screenW} bounces={false} contentContainerStyle={{ width: worldW, height: GARDEN_H }} style={{ marginTop: height - GARDEN_H + 40 }}>
        <Backdrop w={worldW} scene={scene} />
        <Floor w={worldW} scene={scene} />
        {lots.map((id, i) => {
          const r = lotRect(i, n, worldW);
          const d = id ? DECOR_ART[id] : null;
          const dw = d ? Math.min(r.w * 1.02, d.vb[2] * 0.82 * (r.w / 97), (r.h * 2.3) / d.aspect) : 0;
          return (
            <View key={i} style={[styles.lot, { left: r.x, top: r.y, width: r.w, height: r.h, zIndex: i < back ? 2 : 3 }]}>
              {d ? <View pointerEvents="none" style={{ position: 'absolute', bottom: r.h * 0.18, left: (r.w - dw) / 2 }}><DecorView id={id!} width={dw} /></View> : null}
            </View>
          );
        })}
        {pets.map((p, i) => (
          <GardenPet key={p.id} pet={p} partner={p.id === g?.partner} home={homes[i]} worldW={worldW} blocked={blocked} onTap={() => buzz('light', 'pop')} onCarry={() => {}} onDrop={() => {}} />
        ))}
      </ScrollView>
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
  dock: { position: 'absolute', bottom: 22, alignSelf: 'center', flexDirection: 'row', gap: 10, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 22, padding: 6 },
  dockBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14 },
  dockText: { fontWeight: '900', fontSize: 13 },
  badge: { backgroundColor: '#E5534B', borderRadius: 9, paddingHorizontal: 5, minWidth: 18, alignItems: 'center' },
  badgeText: { color: '#FFFFFF', fontSize: 10, fontWeight: '900' },
  decoBar: { position: 'absolute', bottom: 22, left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(36,50,58,0.85)', borderRadius: 18, padding: 8, paddingLeft: 14 },
  decoText: { flex: 1, color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  doneBtn: { backgroundColor: '#2FB58A', borderRadius: 12, paddingHorizontal: 16, paddingVertical: 8 },
  doneText: { color: '#FFFFFF', fontWeight: '900' },
});

