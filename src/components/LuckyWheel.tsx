import * as U from '../game/unlocks';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';

const COIN_PILE = require('../../assets/items/coin_pile.png');
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { useScreenSize } from '../lib/screenSize';
import { useResetIn } from '../lib/useResetIn';
import { dailyQuests } from '../game/scoring';
import * as A from '../game/actions';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import { Button, FitSheet } from './ui';
import { buzz, Confetti, PopIn } from './fx';
import { colors, space } from '../theme';
import { ItemIcon } from './Cosmetics';
import { DyeIcon } from './Dyes';
import EggSprite from './EggSprite';
import PotionIcon from './PotionIcon';
import Coin from './Coin';
import * as Wh from '../game/wheel';
import * as Dy from '../game/dyes';
import { SKIN_INFO } from '../game/skins';
import { RARITY_INFO } from '../game/rarity';
import CrystalIcon from './CrystalIcon';
import CoinBundle from './CoinBundle';

const N = Wh.SLOTS.length;
const SEG = 360 / N;
const MYSTERY_EGG = require('../../assets/eggs/egg_13.png');
const BULBS = 24;

const rad = (deg: number) => ((deg - 90) * Math.PI) / 180;
const wedge = (c: number, r: number, i: number) => {
  const a0 = rad(i * SEG - SEG / 2);
  const a1 = rad(i * SEG + SEG / 2);
  return `M${c},${c} L${c + r * Math.cos(a0)},${c + r * Math.sin(a0)} A${r},${r} 0 0 1 ${c + r * Math.cos(a1)},${c + r * Math.sin(a1)} Z`;
};

/** The spinning disc: 16 slices, slice 0 at the top, going clockwise. The jackpot slice is shiny gold. */
function WheelDisc({ size }: { size: number }) {
  const c = size / 2;
  return (
    <Svg width={size} height={size}>
      <Defs>
        <LinearGradient id="gold" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#FFF6C8" />
          <Stop offset="0.35" stopColor="#FFD84D" />
          <Stop offset="0.6" stopColor="#E8A100" />
          <Stop offset="0.8" stopColor="#FFF3B0" />
          <Stop offset="1" stopColor="#C98400" />
        </LinearGradient>
      </Defs>
      {Wh.SLOTS.map((sl, i) => (
        <Path key={i} d={wedge(c, c, i)} fill={sl.jackpot ? 'url(#gold)' : sl.color} stroke="#FFFFFF" strokeWidth={2} />
      ))}
    </Svg>
  );
}

/** The picture in each slice, laid over the wheel and turning with it (the top of each picture faces outward). */
function SlotArt({ sl, box }: { sl: (typeof Wh.SLOTS)[number]; box: number }) {
  const s = box * (sl.kind === 'coins' ? 0.62 : 0.88);
  if (sl.kind === 'coins') return sl.jackpot ? <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}><CoinBundle size={s * 0.95} /><View style={{ marginLeft: -s * 0.3 }}><DyeIcon skin="rainbow" size={s * 0.55} /></View></View> : <Image source={COIN_PILE} style={{ width: s, height: s }} resizeMode="contain" />;
  if (sl.kind === 'potion') return <PotionIcon kind="small" size={s} />;
  if (sl.kind === 'crystal') return <CrystalIcon size={s * 0.85} />;
  if (sl.kind === 'outfit') return <ItemIcon id="wizard" size={s} />;
  if (sl.kind === 'dye') return <DyeIcon skin="galaxy" size={s * 0.8} />;
  return <Image source={MYSTERY_EGG} style={{ width: s, height: s }} resizeMode="contain" />;
}

function WheelPictures({ size }: { size: number }) {
  const c = size / 2;
  const box = size * 0.17;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}>
      {Wh.SLOTS.map((sl, i) => {
        const a = rad(i * SEG);
        const rr = c * 0.7;
        return (
          <View key={i} style={{ position: 'absolute', left: c + rr * Math.cos(a) - box / 2, top: c + rr * Math.sin(a) - box / 2, width: box, height: box, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: `${i * SEG}deg` }] }}>
            <SlotArt sl={sl} box={box} />
            {sl.kind === 'coins' ? <Text style={[styles.slotNum, { fontSize: size * (sl.jackpot ? 0.034 : 0.045) }, sl.jackpot && { color: '#7A2A08', letterSpacing: 0.5 }]} numberOfLines={1}>{sl.label}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

/** A light glint that sweeps across the jackpot slice, plus a few twinkles. Turns with the wheel. */
function JackpotShine({ size }: { size: number }) {
  const glint = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.sequence([
      Animated.timing(glint, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(glint, { toValue: 0, duration: 700, useNativeDriver: true }),
    ]));
    l.start();
    return () => l.stop();
  }, []);
  const j = Wh.SLOTS.findIndex((x) => x.jackpot);
  if (j < 0) return null;
  const c = size / 2;
  const spark = (rr: number, off: number, phase: number, k: number) => {
    const a = rad(j * SEG + off);
    return (
      <Animated.View
        key={k}
        style={[styles.sparkle, { left: c + c * rr * Math.cos(a) - 5, top: c + c * rr * Math.sin(a) - 5, opacity: glint.interpolate({ inputRange: [0, 1], outputRange: phase ? [1, 0.1] : [0.1, 1] }) }]}
      />
    );
  };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', opacity: glint.interpolate({ inputRange: [0, 1], outputRange: [0, 0.75] }) }}>
        <Svg width={size} height={size}><Path d={wedge(c, c * 0.98, j)} fill="#FFFFFF" /></Svg>
      </Animated.View>
      {spark(0.9, -6, 0, 0)}
      {spark(0.45, 7, 1, 1)}
      {spark(0.3, -4, 0, 2)}
    </View>
  );
}

/** The carnival rim: gold ring with chasing lights. Faster while spinning. */
function Rim({ size, fast }: { size: number; fast: boolean }) {
  const chase = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    chase.setValue(0);
    const l = Animated.loop(Animated.timing(chase, { toValue: 3, duration: fast ? 300 : 1200, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, [fast]);
  const c = size / 2;
  const r = c - size * 0.035;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <LinearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor="#FFD84D" />
            <Stop offset="0.55" stopColor="#E8590C" />
            <Stop offset="1" stopColor="#B23A0A" />
          </LinearGradient>
        </Defs>
        <Circle cx={c} cy={c} r={c - 1} fill="url(#rim)" stroke="#7A2A08" strokeWidth={2} />
      </Svg>
      {Array.from({ length: BULBS }, (_, k) => {
        const a = (k * 2 * Math.PI) / BULBS;
        const ph = k % 3;
        // Each bulb is lit for one third of the loop, so the light chases round the rim.
        const lit = chase.interpolate({ inputRange: [0, 0.999, 1, 1.999, 2, 2.999, 3], outputRange: [ph === 0 ? 1 : 0.25, ph === 0 ? 1 : 0.25, ph === 1 ? 1 : 0.25, ph === 1 ? 1 : 0.25, ph === 2 ? 1 : 0.25, ph === 2 ? 1 : 0.25, ph === 0 ? 1 : 0.25] });
        return <Animated.View key={k} style={[styles.bulb, { left: c + r * Math.cos(a) - 5, top: c + r * Math.sin(a) - 5, opacity: lit }]} />;
      })}
    </View>
  );
}

function PrizeArt({ prize }: { prize: Wh.Prize }) {
  if (prize.kind === 'coins') return prize.jackpot || prize.coins >= 150 ? <CoinBundle size={140} /> : <Image source={COIN_PILE} style={{ width: 120, height: 120 }} resizeMode="contain" />;
  if (prize.kind === 'potion') return <PotionIcon kind="small" size={110} />;
  if (prize.kind === 'crystal') return <CrystalIcon size={110} />;
  if (prize.kind === 'outfit') return <ItemIcon id={prize.item.id} size={130} />;
  if (prize.kind === 'dye') return <DyeIcon skin={prize.dye.skin} size={prize.jackpot ? 120 : 96} />;
  return <EggSprite rarity={prize.rarity} size={130} />;
}

function prizeText(p: Wh.Prize): { kicker: string; title: string; body?: string; tag?: { text: string; color: string } } {
  if (p.kind === 'coins') return { kicker: p.jackpot ? 'JACKPOT!' : 'YOU WON', title: `+${p.coins.toLocaleString('en-US')}`, body: 'coins' };
  if (p.kind === 'potion') return { kicker: 'YOU WON', title: 'Small Potion', body: 'It’s in your Bag.' };
  if (p.kind === 'crystal') return { kicker: 'YOU WON', title: 'Training Crystal', body: 'Use it from a pet’s page.' };
  if (p.kind === 'outfit') return { kicker: 'NEW LOOK', title: p.item.name, body: 'Put it on from Style.', tag: { text: p.item.rarity.toUpperCase(), color: '#5C6F69' } };
  if (p.kind === 'dye' && p.jackpot) return { kicker: 'JACKPOT!', title: Dy.dyeName(p.dye.skin), body: 'The rarest look in the game. It’s in your Bag.', tag: { text: 'MYTHIC', color: Dy.DYE_RARITY_COLOR.mythic } };
  if (p.kind === 'dye') return { kicker: 'YOU WON A DYE', title: Dy.dyeName(p.dye.skin), body: 'It’s in your Bag.', tag: { text: Dy.DYE_RARITY_LABEL[p.dye.rarity].toUpperCase(), color: Dy.DYE_RARITY_COLOR[p.dye.rarity] } };
  return { kicker: 'MYSTERY EGG', title: `${RARITY_INFO[p.rarity].label} egg!`, body: p.overflow ? 'Your basket is full. Pick an egg to leave behind on the Eggs tab.' : 'It’s in your Eggs tab.', tag: { text: RARITY_INFO[p.rarity].label.toUpperCase(), color: RARITY_INFO[p.rarity].color } };
}

/** Spinning rays behind a prize (rainbow for the jackpot). */
function Rays({ size, rainbow }: { size: number; rainbow?: boolean }) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const l = Animated.loop(Animated.timing(spin, { toValue: 1, duration: rainbow ? 6000 : 9000, easing: Easing.linear, useNativeDriver: true }));
    l.start();
    return () => l.stop();
  }, []);
  const c = size / 2;
  const n = rainbow ? 20 : 16;
  const cols = ['#FF5A5A', '#FFDC50', '#50DC8C', '#50A0FF', '#B46EFF'];
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
      <Svg width={size} height={size}>
        {Array.from({ length: n }, (_, i) => {
          const a0 = (i * 2 * Math.PI) / n;
          const a1 = a0 + Math.PI / n;
          return <Path key={i} d={`M${c},${c} L${c + c * Math.cos(a0)},${c + c * Math.sin(a0)} L${c + c * Math.cos(a1)},${c + c * Math.sin(a1)} Z`} fill={rainbow ? cols[i % cols.length] : '#FFE27A'} opacity={rainbow ? 0.38 : 0.28} />;
        })}
      </Svg>
    </Animated.View>
  );
}

/** Coins raining down the screen. */
function CoinRain({ amount, width, height }: { amount: number; width: number; height: number }) {
  const drops = useMemo(() => Array.from({ length: amount }, () => ({ x: Math.random() * (width - 30), size: 24 + Math.random() * 18, delay: Math.random() * 1400, dur: 1300 + Math.random() * 900, v: new Animated.Value(0) })), []);
  useEffect(() => {
    const anims = drops.map((d) => Animated.loop(Animated.sequence([Animated.delay(d.delay), Animated.timing(d.v, { toValue: 1, duration: d.dur, easing: Easing.in(Easing.quad), useNativeDriver: true })])));
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, []);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {drops.map((d, i) => (
        <Animated.Image key={i} source={COIN_PILE} style={{ position: 'absolute', left: d.x, top: -50, width: d.size, height: d.size, transform: [{ translateY: d.v.interpolate({ inputRange: [0, 1], outputRange: [0, height + 80] }) }, { rotate: d.v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '400deg'] }) }] }} />
      ))}
    </View>
  );
}

/** The win screen: the prize pops out of a glowing burst. Coins rain and count up; the jackpot goes all out. */
function WinScreen({ prize, left, onAgain, onClose }: { prize: Wh.Prize; left: number; onAgain: () => void; onClose: () => void }) {
  const { width, height } = useScreenSize();
  const t = prizeText(prize);
  const jackpot = (prize.kind === 'coins' || prize.kind === 'dye') && !!prize.jackpot;
  const coins = prize.kind === 'coins';
  const rare = jackpot || prize.kind === 'dye' || prize.kind === 'egg';
  const pop = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(jackpot ? 1 : 0)).current;
  const count = useRef(new Animated.Value(0)).current;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 90, useNativeDriver: true }).start();
    const l = Animated.loop(Animated.sequence([Animated.timing(pulse, { toValue: 1, duration: jackpot ? 500 : 800, useNativeDriver: true }), Animated.timing(pulse, { toValue: 0, duration: jackpot ? 500 : 800, useNativeDriver: true })]));
    l.start();
    if (jackpot) Animated.timing(flash, { toValue: 0, duration: 900, useNativeDriver: true }).start();
    let id: string | undefined;
    if (coins) {
      id = count.addListener(({ value }) => setShown(Math.round(value)));
      Animated.timing(count, { toValue: prize.coins, duration: jackpot ? 1800 : 900, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    }
    if (jackpot) setTimeout(() => buzz('heavy', 'levelup'), 300);
    return () => { l.stop(); if (id) count.removeListener(id); };
  }, []);
  const glow = Math.min(220, width * 0.55);
  return (
    <View style={[StyleSheet.absoluteFill, styles.winRoot]}>
      <View style={{ position: 'absolute', top: height * 0.38 - glow * 2.2, left: width / 2 - glow * 2.2 }}>
        <Rays size={glow * 4.4} rainbow={jackpot} />
      </View>
      {coins ? <CoinRain amount={jackpot ? 40 : prize.coins >= 75 ? 18 : 10} width={width} height={height} /> : null}
      {!coins || jackpot ? <View pointerEvents="none" style={StyleSheet.absoluteFill}><Confetti amount={rare ? 90 : 50} width={width} height={height} /></View> : null}
      <View style={styles.winCol}>
        <Animated.Text style={[styles.winKicker, jackpot && styles.jackpotTitle, { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, jackpot ? 1.08 : 1.03] }) }] }]}>{t.kicker}</Animated.Text>
        {t.tag ? <View style={[styles.tag, { backgroundColor: t.tag.color }]}><Text style={styles.tagText}>{t.tag.text}</Text></View> : null}
        <Animated.View style={[styles.prizeGlow, { width: glow, height: glow, borderRadius: glow / 2 }, jackpot && styles.prizeGlowJackpot, { transform: [{ scale: Animated.multiply(pop, pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] })) }] }]}>
          <PrizeArt prize={prize} />
        </Animated.View>
        <Text style={[styles.prizeTitle, coins && { fontSize: jackpot ? 56 : 44, color: '#FFE27A' }]} numberOfLines={2} adjustsFontSizeToFit>{coins ? `+${shown.toLocaleString('en-US')}` : t.title}</Text>
        {t.body ? <Text style={styles.prizeBody}>{t.body}</Text> : null}
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 18 }}>
          {left > 0 ? <BigButton label="Spin again!" onPress={onAgain} /> : null}
          <BigButton label="Collect" onPress={onClose} quiet={left > 0} />
        </View>
      </View>
      {jackpot ? <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: flash }]} /> : null}
    </View>
  );
}

function BigButton({ label, onPress, disabled, bounce, quiet }: { label: string; onPress: () => void; disabled?: boolean; bounce?: boolean; quiet?: boolean }) {
  const b = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!bounce) return;
    const l = Animated.loop(Animated.sequence([Animated.timing(b, { toValue: 1, duration: 500, useNativeDriver: true }), Animated.timing(b, { toValue: 0, duration: 500, useNativeDriver: true })]));
    l.start();
    return () => l.stop();
  }, [bounce]);
  return (
    <Animated.View style={{ transform: [{ scale: b.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }}>
      <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.bigBtn, quiet && styles.bigBtnQuiet, disabled && { opacity: 0.6 }, pressed && { transform: [{ translateY: 3 }] }]} accessibilityRole="button" accessibilityLabel={label}>
        <Text style={[styles.bigBtnText, quiet && { color: '#FFFFFF' }]}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

/** The wheel screen: spin, hear it clack past every slice, watch it land, see the prize burst out. */
export function WheelSheet({ onClose }: { onClose: () => void }) {
  const { state, apply } = useGame();
  const { width, height } = useScreenSize();
  const rot = useRef(new Animated.Value(0)).current;
  const kick = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const hit = useRef(new Animated.Value(0)).current;
  const [spinning, setSpinning] = useState(false);
  const [landing, setLanding] = useState(false);
  const [showOdds, setShowOdds] = useState(false);
  const [prize, setPrize] = useState<Wh.Prize | null>(null);
  const turns = useRef(0);
  const lastSlice = useRef(0);
  const lastTick = useRef(0);
  const left = Wh.spinsLeft(state);
  const size = Math.min(width - 48, height * 0.46, 380);

  useEffect(() => {
    const l = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 900, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 900, useNativeDriver: true })]));
    l.start();
    // The pointer clacks (with a tiny buzz) each time a slice passes under it.
    const id = rot.addListener(({ value }) => {
      const slice = Math.floor((value + SEG / 2) / SEG);
      if (slice === lastSlice.current) return;
      lastSlice.current = slice;
      kick.setValue(1);
      Animated.timing(kick, { toValue: 0, duration: 90, useNativeDriver: true }).start();
      const now = Date.now();
      if (now - lastTick.current > 85) { lastTick.current = now; buzz('light', 'tap'); }
    });
    return () => { l.stop(); rot.removeListener(id); };
  }, []);

  const go = () => {
    const r = Wh.spin(state);
    if (!r) return;
    buzz('medium', 'whoosh');
    setSpinning(true);
    // Land the winning slice under the pointer at the top, after a few full turns.
    const jitter = (Math.random() - 0.5) * SEG * 0.6;
    const base = turns.current - (turns.current % 360);
    const target = base + 360 * 6 + ((360 - r.slot * SEG) % 360) + jitter;
    turns.current = target;
    Animated.timing(rot, { toValue: target, duration: 4600, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => {
      apply(() => r.state);
      setSpinning(false);
      setLanding(true);
      buzz('success', r.prize.kind === 'coins' && !r.prize.jackpot ? 'coin' : 'win');
      // The winning slice flashes a few times, then the prize bursts out.
      hit.setValue(0);
      Animated.sequence([
        ...[0, 1, 2].flatMap(() => [Animated.timing(hit, { toValue: 1, duration: 140, useNativeDriver: true }), Animated.timing(hit, { toValue: 0.15, duration: 140, useNativeDriver: true })]),
      ]).start(() => { setLanding(false); setPrize(r.prize); });
    });
  };

  if (prize) return <WinScreen prize={prize} left={Wh.spinsLeft(state)} onAgain={() => setPrize(null)} onClose={onClose} />;

  const rim = size * 0.07;
  const disc = size - rim * 2;
  return (
    <View style={[StyleSheet.absoluteFill, styles.winRoot]}>
      <ScrollView contentContainerStyle={styles.wheelScroll} showsVerticalScrollIndicator={false} bounces={false}>
        <Text style={styles.wheelTitle}>Lucky Wheel</Text>
        <View style={{ width: size, height: size + 20, marginTop: 18 }}>
          <Animated.View pointerEvents="none" style={[styles.halo, { width: size + 40, height: size + 40, borderRadius: (size + 40) / 2, left: -20, top: 0, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0.9] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.05] }) }] }]} />
          <View style={{ position: 'absolute', top: 20, width: size, height: size }}>
            <Rim size={size} fast={spinning} />
            <Animated.View style={{ position: 'absolute', left: rim, top: rim, width: disc, height: disc, borderRadius: disc / 2, overflow: 'hidden', transform: [{ rotate: rot.interpolate({ inputRange: [0, 360], outputRange: ['0deg', '360deg'] }) }] }}>
              <WheelDisc size={disc} />
              <JackpotShine size={disc} />
              <WheelPictures size={disc} />
            </Animated.View>
            {landing ? (
              <Animated.View pointerEvents="none" style={{ position: 'absolute', left: rim, top: rim, opacity: hit }}>
                <Svg width={disc} height={disc}><Path d={wedge(disc / 2, disc / 2, 0)} fill="#FFFFFF" /></Svg>
              </Animated.View>
            ) : null}
            <View style={[styles.hub, { width: size * 0.17, height: size * 0.17, borderRadius: size * 0.085, left: size / 2 - size * 0.085, top: size / 2 - size * 0.085 }]} />
          </View>
          <Animated.View style={{ position: 'absolute', top: 0, left: size / 2 - 18, transform: [{ rotate: kick.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-18deg'] }) }] }}>
            <Svg width={36} height={46}>
              <Path d="M3 3 L33 3 L18 43 Z" fill="#F2617A" stroke="#7A2A08" strokeWidth={3} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        </View>
        <View style={{ alignSelf: 'stretch', gap: 10, marginTop: 26 }}>
          <BigButton label={spinning || landing ? 'Here it goes...' : left > 0 ? 'SPIN!' : 'No spins left today'} onPress={go} disabled={spinning || landing || left < 1} bounce={!spinning && !landing && left > 0} />
          {!spinning && !landing ? <BigButton label="Close" onPress={onClose} quiet /> : null}
        </View>
        <Pressable onPress={() => setShowOdds((v) => !v)} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.oddsLink}>{showOdds ? 'Hide odds' : 'Odds'}</Text>
        </Pressable>
        {showOdds ? <Text style={styles.odds}>Coins 59.9% · jackpot 0.1% (9,999 coins or a Rainbow Dye) · potion 12% · outfit 10% · crystal 9% · dye 6% · egg 3%. Dye and egg rarity are rolled after the spin.</Text> : null}
      </ScrollView>
    </View>
  );
}

/** The garden's wheel button. Grey with a ring that fills as you finish today's goals; lights up when a spin is ready. */
export function WheelButton({ top }: { top: number }) {
  const { state } = useGame();
  return U.unlocked(state, 'wheel') ? <WheelButtonOpen top={top} /> : null;
}

function WheelButtonOpen({ top }: { top: number }) {
  const { state } = useGame();
  const overlay = useOverlay();
  const left = Wh.spinsLeft(state);
  const quests = dailyQuests(A.today(state));
  const done = quests.filter((q) => q.done).length;
  /** Today's spin is earned and used: the wheel rests until tomorrow. */
  const spun = left < 1 && Wh.spinsEarned(state) > 0;
  const resetIn = useResetIn();
  const [tip, setTip] = useState(false);
  const glow = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (left < 1) return;
    const l = Animated.loop(Animated.sequence([Animated.timing(glow, { toValue: 1, duration: 700, useNativeDriver: true }), Animated.timing(glow, { toValue: 0, duration: 700, useNativeDriver: true })]));
    l.start();
    return () => l.stop();
  }, [left > 0]);
  useEffect(() => {
    if (!tip) return;
    const t = setTimeout(() => setTip(false), 3500);
    return () => clearTimeout(t);
  }, [tip]);
  const press = () => {
    buzz('light');
    if (left > 0) overlay.open(<WheelSheet onClose={overlay.close} />);
    else setTip((v) => !v);
  };
  const S = 56;
  const ringR = S / 2 + 4;
  const circ = 2 * Math.PI * ringR;
  return (
    <View style={[styles.wbWrap, { top }]} pointerEvents="box-none">
      <Pressable onPress={press} hitSlop={6} accessibilityRole="button" accessibilityLabel={left > 0 ? `Lucky Wheel: ${left} ${left === 1 ? 'spin' : 'spins'} ready` : spun ? `Lucky Wheel: resting, back in ${resetIn}` : `Lucky Wheel: ${done} of ${quests.length} goals done for a free spin`} style={{ alignItems: 'center' }}>
        <View style={{ width: S + 12, height: S + 12, alignItems: 'center', justifyContent: 'center' }}>
          {left > 0 ? (
            <Animated.View style={[styles.wbGlow, { width: S + 12, height: S + 12, borderRadius: (S + 12) / 2, opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }), transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1.08] }) }] }]} />
          ) : spun ? null : (
            <Svg width={S + 12} height={S + 12} style={StyleSheet.absoluteFill}>
              <Circle cx={(S + 12) / 2} cy={(S + 12) / 2} r={ringR} stroke="rgba(255,255,255,0.75)" strokeWidth={5} fill="none" />
              <Circle cx={(S + 12) / 2} cy={(S + 12) / 2} r={ringR} stroke="#2EB88A" strokeWidth={5} fill="none" strokeLinecap="round" strokeDasharray={`${(circ * done) / Math.max(1, quests.length)} ${circ}`} transform={`rotate(-90 ${(S + 12) / 2} ${(S + 12) / 2})`} />
            </Svg>
          )}
          <View style={[{ width: S, height: S, borderRadius: S / 2, overflow: 'hidden' }, left < 1 && { opacity: spun ? 0.4 : 0.55 }]}>
            <Rim size={S} fast={false} />
            <View style={{ position: 'absolute', left: S * 0.07, top: S * 0.07 }}><WheelDisc size={S * 0.86} /></View>
            <View style={[styles.hub, { width: S * 0.2, height: S * 0.2, borderRadius: S * 0.1, left: S * 0.4, top: S * 0.4, borderWidth: 2 }]} />
          </View>
          {spun ? (
            <View style={styles.wbDone}>
              <Svg width={12} height={12} viewBox="0 0 12 12"><Path d="M2 6.5 L5 9 L10 3" stroke="#FFFFFF" strokeWidth={2.2} fill="none" strokeLinecap="round" strokeLinejoin="round" /></Svg>
            </View>
          ) : null}
          {left > 1 ? <View style={styles.wbBadge}><Text style={styles.wbBadgeText}>{left}</Text></View> : null}
        </View>
        <View style={[styles.wbTag, left > 0 && { backgroundColor: '#E8590C' }]}>
          <Text style={styles.wbTagText} numberOfLines={1}>{left > 0 ? 'Spin!' : spun ? resetIn : `${done} of ${quests.length}`}</Text>
        </View>
      </Pressable>
      {tip ? (
        <PopIn>
          <View style={styles.wbTip}>
            <Text style={styles.wbTipText}>{spun ? 'The wheel is resting. Back tomorrow.' : 'Finish today’s goals for a free spin.'}</Text>
          </View>
        </PopIn>
      ) : null}
    </View>
  );
}

/** Banner on the Today card: lights up once the day's 3 habits are done. */
export function WheelBanner() {
  const { state } = useGame();
  const overlay = useOverlay();
  const left = Wh.spinsLeft(state);
  if (left < 1) return null;
  return (
    <Pressable onPress={() => { buzz('light'); overlay.open(<WheelSheet onClose={overlay.close} />); }} style={({ pressed }) => [styles.banner, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel="Spin the Lucky Wheel">
      <View style={styles.bannerWheel}><WheelDisc size={54} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.bannerTitle}>Spin the Lucky Wheel</Text>
        <Text style={styles.bannerSub}>You earned it by finishing your goals</Text>
      </View>
      <View style={styles.bannerBtn}><Text style={styles.bannerBtnText}>Spin</Text></View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  winRoot: { backgroundColor: '#1A1440', zIndex: 90, overflow: 'hidden' },
  winCol: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 8 },
  winKicker: { fontSize: 16, fontWeight: '900', letterSpacing: 3, color: '#FFE27A', textAlign: 'center' },
  jackpotTitle: { fontSize: 44, letterSpacing: 2, color: '#FFE27A', textShadowColor: '#FFFFFF', textShadowRadius: 18, textShadowOffset: { width: 0, height: 0 } },
  prizeGlowJackpot: { backgroundColor: '#FFB547', shadowColor: '#FFD84D', shadowOpacity: 1, shadowRadius: 40 },
  wheelScroll: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 40 },
  wheelTitle: { fontSize: 30, fontWeight: '900', color: '#FFE27A', letterSpacing: 1, textShadowColor: '#B23A0A', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 },
  halo: { position: 'absolute', backgroundColor: 'rgba(255,214,77,0.35)', shadowColor: '#FFD84D', shadowOpacity: 1, shadowRadius: 30 },
  hub: { position: 'absolute', backgroundColor: '#FFE9A8', borderWidth: 4, borderColor: '#7A2A08' },
  bulb: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#FFF6C8', shadowColor: '#FFE27A', shadowOpacity: 1, shadowRadius: 6 },
  sparkle: { position: 'absolute', width: 10, height: 10, borderRadius: 2, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  bigBtn: { backgroundColor: '#FFD24D', borderRadius: 999, paddingVertical: 15, alignItems: 'center', minHeight: 52, justifyContent: 'center', borderBottomWidth: 5, borderBottomColor: '#B23A0A' },
  bigBtnQuiet: { backgroundColor: 'rgba(255,255,255,0.14)', borderBottomColor: 'rgba(0,0,0,0.25)' },
  bigBtnText: { fontSize: 20, fontWeight: '900', color: '#7A2A08', letterSpacing: 1 },
  wbWrap: { position: 'absolute', right: 10, alignItems: 'flex-end', zIndex: 5 },
  wbGlow: { position: 'absolute', backgroundColor: 'rgba(255,214,77,0.55)', shadowColor: '#FFD84D', shadowOpacity: 1, shadowRadius: 14 },
  wbBadge: { position: 'absolute', top: -2, right: -2, minWidth: 22, height: 22, borderRadius: 11, backgroundColor: '#E5484D', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  wbDone: { position: 'absolute', right: 0, bottom: 2, width: 24, height: 24, borderRadius: 12, backgroundColor: '#2EB88A', borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  wbBadgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  wbTag: { marginTop: 2, backgroundColor: 'rgba(36,50,58,0.82)', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  wbTagText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  wbTip: { marginTop: 8, width: 180, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10, elevation: 6 },
  wbTipText: { fontSize: 13, fontWeight: '800', color: '#1B2E5A' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(16,18,38,0.92)', zIndex: 90, alignItems: 'center', justifyContent: 'center', padding: space.lg },
  full: { width: '100%', maxWidth: 420, alignItems: 'center', gap: 6, borderRadius: 28, padding: space.lg, backgroundColor: '#1E2240' },
  kicker: { fontSize: 12, fontWeight: '600', letterSpacing: 2, color: '#FFE27A' },
  title: { fontSize: 26, fontWeight: '800', color: '#FFFFFF' },
  odds: { fontSize: 12, fontWeight: '600', color: '#C9CDE8', textAlign: 'center', marginTop: 8 },
  prizeGlow: { width: 190, height: 190, borderRadius: 95, backgroundColor: '#3A3470', alignItems: 'center', justifyContent: 'center' },
  prizeTitle: { fontSize: 28, fontWeight: '800', color: '#FFFFFF', textAlign: 'center' },
  prizeBody: { fontSize: 14, fontWeight: '700', color: '#D8CEFF', textAlign: 'center', maxWidth: 300 },
  tag: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  slotNum: { fontWeight: '800', color: '#1F2A2E', marginTop: -2 },
  oddsLink: { fontSize: 14, fontWeight: '700', color: '#FFFFFF', opacity: 0.8, textAlign: 'center', marginTop: 12, textDecorationLine: 'underline' },
  tagText: { fontSize: 12, fontWeight: '600', color: '#FFFFFF', letterSpacing: 1 },
  crystal: { width: 60, height: 84, backgroundColor: '#7FD3F0', borderRadius: 10, transform: [{ rotate: '45deg' }], borderWidth: 3, borderColor: '#3B9CC2' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18, padding: 12, backgroundColor: '#FF8A4C', borderWidth: 3, borderColor: '#FFE7B0' },
  bannerWheel: { width: 54, height: 54 },
  bannerTitle: { fontSize: 18, fontWeight: '800', color: '#FFFFFF' },
  bannerSub: { fontSize: 12, fontWeight: '600', color: '#FFF3E0' },
  bannerBtn: { backgroundColor: '#FFFFFF', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  bannerBtnText: { fontSize: 15, fontWeight: '700', color: '#E8590C' },
});
