import { MOVES } from '../game/stats';
import CharmIcon from './CharmIcon';
import { AdBonusButton } from './Ads';
import type { Skin } from '../game/types';
import { speedUpTrip } from '../game/adBonus';
import { CoinText } from './Coin';
import React, { useEffect, useRef, useState } from 'react';
import * as H from '../game/hp';
import { PixelHeart } from './PixelHeart';
import { Animated, Easing, Pressable, StyleSheet, View, ScrollView } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import { Text } from './ScaledText';
import { Icon } from './Icon';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import PetPicker from './PetPicker';
import PetSprite from './PetSprite';
import Coin from './Coin';
import EggSprite from './EggSprite';
import { ItemIcon } from './Cosmetics';
import { FitSheet, Button } from './ui';
import { buzz, Confetti, PopIn, Rays } from './fx';
import { colors, font, space } from '../theme';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import { COSMETIC_BY_ID } from '../game/cosmetics';
import { RARITY_INFO } from '../game/rarity';
import * as Ex from '../game/expedition';
import ChestIcon from './ChestIcon';
import { statsFor } from '../game/stats';
import { ELEMENT_COLOR, ELEMENT_LABEL } from '../game/battle';
import PotionIcon from './PotionIcon';

/** Each place has its own look on the Home card. */
const THEME: Record<string, { sky: [string, string]; ground: string; ink: string; sub: string; deco: (w: number) => React.ReactNode }> = {
  meadow: {
    sky: ['#9FE0B6', '#5DB57A'], ground: '#3F8F5A', ink: '#FFFFFF', sub: '#E6FFEF',
    deco: (w) => [0.12, 0.3, 0.7, 0.88].map((x, i) => <Circle key={i} cx={w * x} cy={112 - (i % 2) * 6} r={5} fill={['#FFE27A', '#FF9EB5', '#FFFFFF', '#FFE27A'][i]} />),
  },
  caves: {
    sky: ['#2B2050', '#4A3A86'], ground: '#1C1538', ink: '#FFFFFF', sub: '#E6DEFF',
    deco: (w) => [
      <Path key="a" d="M20 116l8-30 8 30z" fill="#7FE7FF" stroke="#2AA7D6" strokeWidth={2} />,
      <Path key="b" d="M40 118l5-18 5 18z" fill="#B9A6FF" stroke="#7A5FD6" strokeWidth={2} />,
      <Path key="c" d={`M${w - 70} 112l9-34 9 34z`} fill="#FF9EE0" stroke="#D65FB0" strokeWidth={2} />,
      <Path key="d" d={`M${w - 46} 114l6-20 6 20z`} fill="#7FE7FF" stroke="#2AA7D6" strokeWidth={2} />,
      <Path key="e" d={`M0 0h${w}v24c-30 10-50 24-90 16s-50-16-90-6-60 18-100 10S40 22 0 30z`} fill="#1C1538" />,
    ],
  },
  shrine: {
    sky: ['#FFD6E6', '#F59AB8'], ground: '#B8607E', ink: '#4A1730', sub: '#6E2A48',
    deco: (w) => [
      <Rect key="a" x={w - 96} y={52} width={66} height={8} rx={2} fill="#D93C3C" />,
      <Rect key="b" x={w - 102} y={44} width={78} height={8} rx={3} fill="#D93C3C" />,
      <Rect key="c" x={w - 88} y={52} width={7} height={58} fill="#D93C3C" />,
      <Rect key="d" x={w - 50} y={52} width={7} height={58} fill="#D93C3C" />,
      ...[0.1, 0.42, 0.6].map((x, i) => <Circle key={'p' + i} cx={w * x} cy={20 + i * 18} r={4} fill="#FFFFFF" opacity={0.8} />),
    ],
  },
  mountain: {
    sky: ['#1E2A5A', '#3E4E9A'], ground: '#2A2F5E', ink: '#FFFFFF', sub: '#DDE3FF',
    deco: (w) => [
      <Circle key="m" cx={w - 60} cy={34} r={18} fill="#FFF6D6" />,
      <Path key="mt" d={`M${w * 0.45} 120 L${w * 0.68} 50 L${w * 0.9} 120z`} fill="#4A5AA8" />,
      <Path key="snow" d={`M${w * 0.62} 68 L${w * 0.68} 50 L${w * 0.74} 68 L${w * 0.7} 64 L${w * 0.66} 70z`} fill="#FFFFFF" />,
      ...[0.1, 0.25, 0.4].map((x, i) => <Circle key={'s' + i} cx={w * x} cy={20 + (i % 2) * 22} r={1.8} fill="#FFFFFF" />),
    ],
  },
};

/** The place as a picture behind the pet on the return screen (same look as the Home card). */
function PlaceHeader({ placeId, children, height = 170, radius }: { placeId: string; children?: React.ReactNode; height?: number; radius?: number }) {
  const [w, setW] = useState(0);
  const t = THEME[placeId] ?? THEME.meadow;
  return (
    <View onLayout={(e) => setW(Math.ceil(e.nativeEvent.layout.width))} style={[styles.placeHead, { backgroundColor: t.sky[1], height }, radius !== undefined && { borderRadius: radius }]}>
      {w > 0 ? (
        <Svg width={w} height={height} viewBox={`0 0 ${w} 170`} preserveAspectRatio="xMidYMax slice" style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`home-${placeId}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.sky[0]} />
              <Stop offset="1" stopColor={t.sky[1]} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={170} fill={`url(#home-${placeId})`} />
          {t.deco(w)}
          <Path d={`M0 170V128c${w * 0.1}-8 ${w * 0.2} 4 ${w * 0.3}-2s${w * 0.18}-14 ${w * 0.3}-8 ${w * 0.2} 12 ${w * 0.4} 6V170z`} fill={t.ground} />
        </Svg>
      ) : null}
      <View style={{ alignItems: 'center', justifyContent: 'flex-end', height, paddingBottom: 6 }}>{children}</View>
    </View>
  );
}

/** The trip as a little scene: the place's colors, its landmarks, and the pet walking the trail home. */
function TripScene({ placeId, speciesId, xp, hat, skin, shiny, pct, title, pill, foot, onPress, label, done }: { placeId: string; speciesId: string; xp: number; hat?: string; skin?: Skin; shiny?: boolean; pct: number; title: string; pill: string; foot: string; onPress: () => void; label: string; done?: boolean }) {
  const [w, setW] = useState(0);
  const t = THEME[placeId] ?? THEME.meadow;
  const step = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(step, { toValue: 1, duration: 260, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.timing(step, { toValue: 0, duration: 260, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  const sp = SPECIES_BY_ID[speciesId];
  const x = 20 + Math.min(0.9, pct) * Math.max(0, w - 90);
  return (
    <Pressable onPress={onPress} onLayout={(e) => setW(Math.ceil(e.nativeEvent.layout.width))} style={({ pressed }) => [styles.scene, { backgroundColor: t.sky[1] }, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel={label}>
      {w > 0 ? (
        <Svg width={w} height={150} style={StyleSheet.absoluteFill}>
          <Defs>
            <LinearGradient id={`trip-${placeId}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={t.sky[0]} />
              <Stop offset="1" stopColor={t.sky[1]} />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={w} height={150} fill={`url(#trip-${placeId})`} />
          {t.deco(w)}
          <Path d={`M0 150V116c${w * 0.1}-8 ${w * 0.2} 4 ${w * 0.3}-2s${w * 0.18}-14 ${w * 0.3}-8 ${w * 0.2} 12 ${w * 0.4} 6V150z`} fill={t.ground} />
          <Path d={`M20 126 Q${w * 0.35} 108 ${w * 0.55} 122 T${w - 26} 118`} fill="none" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={3} strokeDasharray="2 9" strokeLinecap="round" />
          <Circle cx={w - 26} cy={118} r={9} fill="#FFE27A" stroke="#FFFFFF" strokeWidth={2} />
        </Svg>
      ) : null}
      {w > 0 ? (
        <Animated.View style={{ position: 'absolute', left: done ? w - 96 : x, top: 62, transform: [{ translateY: step.interpolate({ inputRange: [0, 1], outputRange: [0, done ? -10 : -6] }) }] }}>
          <PetSprite species={sp} stage={stageFor(xp)} size={58} hat={hat} skin={skin} shiny={shiny} mood={done ? 'joy' : undefined} />
        </Animated.View>
      ) : null}
      <View style={styles.sceneHead}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[styles.sceneKicker, { color: t.sub }]}>ADVENTURE</Text>
          <Text style={[styles.sceneTitle, { color: t.ink }]} numberOfLines={1}>{title}</Text>
        </View>
        <View style={[styles.scenePill, done && { backgroundColor: '#FFE27A' }]}>
          <Text style={[styles.scenePillText, done && { color: '#5A2A0A' }]}>{pill}</Text>
        </View>
      </View>
      <Text style={[styles.sceneFoot, { color: t.sub }]} numberOfLines={1}>{foot}</Text>
    </Pressable>
  );
}

/** The pet walking along the trail while it explores. */
function Walker({ speciesId, xp, hat, pct }: { speciesId: string; xp: number; hat?: string; pct: number }) {
  const step = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(step, { toValue: 1, duration: 320, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(step, { toValue: 0, duration: 320, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, []);
  const sp = SPECIES_BY_ID[speciesId];
  return (
    <View style={styles.trail}>
      <View style={styles.path} />
      <View style={[styles.pathDone, { width: `${Math.round(pct * 100)}%` }]} />
      <Animated.View style={{ position: 'absolute', bottom: 6, left: `${Math.min(86, pct * 100)}%`, marginLeft: -4, transform: [{ translateY: step.interpolate({ inputRange: [0, 1], outputRange: [0, -6] }) }, { rotate: step.interpolate({ inputRange: [0, 1], outputRange: ['-4deg', '4deg'] }) }] }}>
        <PetSprite species={sp} stage={stageFor(xp)} size={58} hat={hat} />
      </Animated.View>
    </View>
  );
}

function ReturnSheet({ loot, onClose }: { loot: Ex.ExpeditionLoot; onClose: () => void }) {
  const { width, height } = useScreenSize();
  const sp = SPECIES_BY_ID[loot.speciesId];
  // Shorter phones (SE, mini, big text): a smaller scene so the button stays close.
  const short = height < 760;
  return (
    <View style={styles.backdrop}>
      {loot.knockedOut ? null : <Confetti amount={60} width={width} height={height} />}
      <FitSheet center>
      <View style={styles.sheet}>
        <Text style={[font.title, { textAlign: 'center' }]}>{loot.knockedOut ? `${loot.petName} was knocked out` : `Welcome home, ${loot.petName}!`}</Text>
        <PlaceHeader placeId={loot.placeId} height={short ? 124 : 170}>
          {loot.knockedOut ? null : <View pointerEvents="none" style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}><Rays color={colors.gold} size={short ? 180 : 240} /></View>}
          <PopIn from={0.2}>
            <View style={loot.knockedOut ? { opacity: 0.6 } : undefined}>
              <PetSprite species={sp} stage="adult" size={(loot.knockedOut ? 120 : 140) * (short ? 0.75 : 1)} skin={loot.skin} shiny={loot.shiny} mood={loot.knockedOut ? 'sleepy' : 'joy'} />
            </View>
          </PopIn>
        </PlaceHeader>
        <PopIn delay={250}>
          <Text style={styles.story}>{loot.story}</Text>
        </PopIn>
        {loot.fights.length ? (
          <View style={styles.fights}>
            <Text style={styles.fightsHead}>{loot.placeName.toUpperCase()}</Text>
            {loot.fights.map((f, i) => (
              <View key={i} style={styles.fightRow}>
                <Text style={styles.fightName}>Fight {i + 1} · {f.name}</Text>
                <Text style={[styles.fightRes, { color: f.won ? colors.mintDark : '#C4562F' }]}>{f.won ? `Won · ${f.hpAfter}% HP` : 'Knocked out'}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={styles.lootRow}>
          {loot.coins > 0 ? <PopIn delay={400}><View style={styles.loot}><CoinText size={22} style={styles.lootBig}>+{loot.coins}</CoinText></View></PopIn> : null}
          {loot.xp > 0 ? <PopIn delay={500}><View style={styles.loot}><Text style={styles.lootBig}>+{loot.xp} XP</Text></View></PopIn> : null}
          {loot.chest ? <PopIn delay={600}><View style={styles.loot}><View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><ChestIcon kind={loot.chest} size={28} /><Text style={styles.lootBig}>{loot.chest[0].toUpperCase() + loot.chest.slice(1)} chest</Text></View></View></PopIn> : null}
          {loot.egg ? (
            <PopIn delay={700}>
              <View style={[styles.loot, { flexDirection: 'row', gap: 4, alignItems: 'center' }]}>
                <EggSprite rarity={loot.egg} size={26} />
                <Text style={[styles.lootBig, { color: RARITY_INFO[loot.egg].color }]}>{RARITY_INFO[loot.egg].label} egg</Text>
              </View>
            </PopIn>
          ) : null}
          {loot.hearts ? <PopIn delay={750}><View style={[styles.loot, { flexDirection: 'row', gap: 4, alignItems: 'center' }]}><PixelHeart size={18} /><Text style={styles.lootBig}>+{loot.hearts}</Text></View></PopIn> : null}
          {loot.gift ? <PopIn delay={780}><View style={styles.loot}><Text style={styles.lootBig}>Gift: {loot.gift}</Text></View></PopIn> : null}
          {loot.charm && MOVES[loot.charm] ? <PopIn delay={790}><View style={[styles.loot, { flexDirection: 'row', gap: 4, alignItems: 'center' }]}><CharmIcon moveId={loot.charm} size={22} /><Text style={styles.lootBig}>{MOVES[loot.charm].name} charm</Text></View></PopIn> : null}
          {loot.item ? <PopIn delay={800}><View style={styles.loot}><Text style={styles.lootBig}>✦ {loot.item}</Text></View></PopIn> : null}
          {loot.cosmetic && COSMETIC_BY_ID[loot.cosmetic] ? (
            <PopIn delay={900}>
              <View style={[styles.loot, { flexDirection: 'row', gap: 4, alignItems: 'center' }]}>
                <ItemIcon id={loot.cosmetic} size={30} />
                <Text style={styles.lootBig}>{COSMETIC_BY_ID[loot.cosmetic].name}</Text>
              </View>
            </PopIn>
          ) : null}
        </View>
        {loot.potionsUsed?.length ? <Text style={[font.small, { textAlign: 'center' }]}>Used {loot.potionsUsed.length} potion{loot.potionsUsed.length === 1 ? '' : 's'} on the way.</Text> : null}
        {loot.knockedOut ? <Text style={[font.small, { textAlign: 'center' }]}>{loot.petName} is resting. Its HP comes back by itself over the next few hours.</Text> : null}
        <Button primary label={loot.knockedOut ? 'OK' : 'Yay!'} onPress={onClose} />
      </View>
      </FitSheet>
    </View>
  );
}

/** Choose where to send a pet. */
function PlaceSheet({ onPick, onClose }: { onPick: (place: Ex.Place) => void; onClose: () => void }) {
  const { state, apply } = useGame();
  const [msg, setMsg] = useState<string | null>(null);
  const best = Math.max(1, ...state.pets.map((p) => levelFor(p.xp)));
  return (
    <View style={styles.dim}>
      <FitSheet onClose={onClose}>
      <View style={styles.bottomSheet}>
        <View style={styles.grab} />
        <Text style={font.title}>Choose an adventure</Text>
        <Text style={font.small}>Send a sprite off on its own. It fights wild sprites, finds loot and comes home with a story. Your steps bring it home sooner.</Text>
        <View style={styles.places}>
          {Ex.PLACES.map((pl) => {
            const locked = best < pl.minLevel;
            // Places unlock with your best pet, but only pets at the level can go: say how many can.
            const canGo = state.pets.filter((p) => levelFor(p.xp) >= pl.minLevel && !H.isKnockedOut(p)).length;
            const sub = locked
              ? `Level ${pl.minLevel}+`
              : `${pl.hours}h · faster with steps`;
            const who = locked ? null : canGo === 0 ? `Lv ${pl.minLevel}+ · sprites resting` : `Lv ${pl.minLevel}+ · ${canGo} ${canGo === 1 ? 'sprite' : 'sprites'} can go`;
            return (
              <Pressable
                key={pl.id}
                onPress={() => (locked ? setMsg(`Reach level ${pl.minLevel} with a pet to unlock ${pl.name}.`) : onPick(pl))}
                style={({ pressed }) => [styles.place, locked && { opacity: 0.5 }, pressed && !locked && { transform: [{ scale: 0.97 }] }]}
                accessibilityRole="button"
                accessibilityLabel={`${pl.name}${locked ? `, unlocks at level ${pl.minLevel}` : ''}`}
              >
                {locked ? <Icon name="lock" size={26} color={colors.muted} /> : <Text style={{ fontSize: 28 }}>{pl.emoji}</Text>}
                <Text style={styles.placeName}>{pl.name}</Text>
                <View style={[styles.risk, { backgroundColor: Ex.RISK_INFO[pl.risk].color }]}><Text style={styles.riskText}>{Ex.RISK_INFO[pl.risk].label}</Text></View>
                <Text style={styles.placeSub}>{sub}</Text>
                {who ? <Text style={[styles.placeWho, canGo === 0 && { color: '#C4562F' }]}>{who}</Text> : null}
              </Pressable>
            );
          })}
        </View>
        <Pressable onPress={() => { buzz('light'); apply((st) => ({ ...st, autoPotion: !st.autoPotion })); }} style={styles.autoRow} accessibilityRole="switch" accessibilityState={{ checked: !!state.autoPotion }} accessibilityLabel="Auto-potion when HP is under 25%">
          <View style={{ flex: 1 }}>
            <Text style={styles.autoTitle}>Auto-potion when HP is under 25%</Text>
            <Text style={styles.autoSub}>Calm adventures have a few easy battles. Wild ones have more, tougher battles and better finds. You have {H.potionsOf(state, 'small')} Small, {H.potionsOf(state, 'full')} Full.</Text>
          </View>
          <View style={[styles.switch, state.autoPotion && styles.switchOn]}><View style={[styles.knob, state.autoPotion && { alignSelf: 'flex-end' }]} /></View>
        </Pressable>
        {msg ? <Text style={[font.small, { color: '#C4562F' }]}>{msg}</Text> : null}
        <Button label="Close" onPress={onClose} />
      </View>
      </FitSheet>
    </View>
  );
}

/** Where your pet is right now, with the option to call it home early. */
function TripSheet({ onClose }: { onClose: () => void }) {
  const { state, apply } = useGame();
  const [confirmRecall, setConfirmRecall] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const prog = Ex.progress(state);
  const pet = state.expedition ? state.pets.find((p) => p.id === state.expedition!.petId) : undefined;
  if (!prog || !pet) return null;
  return (
    <View style={styles.dim}>
      <FitSheet onClose={onClose}>
      <View style={styles.bottomSheet}>
        <View style={styles.grab} />
        <Text style={font.title}>{pet.nickname} at {prog.place.name}</Text>
        <Walker speciesId={pet.speciesId} xp={pet.xp} hat={pet.look?.hat} pct={prog.pct} />
        {(() => {
          // What has happened so far (fights ahead stay a surprise), and the pet's HP right now.
          const now = Ex.tripNow(state);
          const reached = now?.reached ?? [];
          const hp = now?.hp ?? H.hpPct(pet);
          const out = reached.some((f) => !f.won);
          const st = statsFor(pet);
          const sp = SPECIES_BY_ID[pet.speciesId];
          const won = reached.filter((f) => f.won).length;
          const hpColor = hp > 50 ? '#2EB88A' : hp > 20 ? '#F2A23C' : '#E5533D';
          return (
            <View style={styles.tripStats}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Text style={styles.tripLv}>Lv {levelFor(pet.xp)}</Text>
                <View style={[styles.tripEl, { backgroundColor: ELEMENT_COLOR[sp.element] }]}><Text style={styles.tripElText}>{ELEMENT_LABEL[sp.element]}</Text></View>
                <View style={{ flex: 1 }} />
                <Text style={[styles.tripHpText, { color: hpColor }]}>HP {hp}%</Text>
              </View>
              <View style={styles.tripHpBar}><View style={{ width: `${hp}%`, height: '100%', borderRadius: 6, backgroundColor: hpColor }} /></View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {([['MAX HP', st.hp], ['ATK', st.atk], ['DEF', st.def], ['SPD', st.spd]] as const).map(([k, v]) => (
                  <View key={k} style={styles.tripStat}><Text style={styles.tripStatK}>{k}</Text><Text style={styles.tripStatV}>{v}</Text></View>
                ))}
              </View>
              <Text style={font.small}>
                {reached.length ? `So far: ${won} fight${won === 1 ? '' : 's'} won${reached.length > won ? `, ${reached.length - won} lost` : ''}.` : 'No fights yet. Wild pets may be waiting along the way.'}
              </Text>
              {!out && hp < 100 ? (
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {(['small', 'full'] as const).map((k) => {
                    const n = H.potionsOf(state, k);
                    return (
                      <Pressable
                        key={k}
                        disabled={!n}
                        onPress={() => {
                          const r = Ex.tripPotion(state, k);
                          if (!r.ok) { setMsg(r.reason); return; }
                          apply(() => r.state);
                          buzz('success', 'bubbles');
                          setMsg(`${pet.nickname} drank it: +${r.healed}% HP for the fights ahead.`);
                        }}
                        style={[styles.tripPotion, !n && { opacity: 0.4 }]}
                        accessibilityRole="button"
                        accessibilityLabel={`Give ${pet.nickname} a ${H.POTION_ITEM[k]}. ${n} left`}
                      >
                        <PotionIcon kind={k} size={30} />
                        <View><Text style={styles.tripPotionName}>{k === 'small' ? 'Small Potion' : 'Full Potion'}</Text><Text style={styles.tripPotionSub}>{k === 'small' ? '+50% HP' : 'Full HP'} · {n} left</Text></View>
                      </Pressable>
                    );
                  })}
                </View>
              ) : null}
              {msg ? <Text style={[font.small, { color: colors.mintDark, fontWeight: '800' }]}>{msg}</Text> : null}
            </View>
          );
        })()}
        <Text style={font.body}>
          Home in {Ex.formatLeft(prog.msLeft)}, or walk {prog.stepsLeft.toLocaleString()} more steps to bring {pet.nickname} back sooner.
        </Text>
        <Pressable
          onPress={() => {
            if (!confirmRecall) {
              setConfirmRecall(true);
              setTimeout(() => setConfirmRecall(false), 3000);
              return;
            }
            apply(Ex.recall);
            onClose();
          }}
        >
          <Text style={styles.recall}>{confirmRecall ? 'Tap again to call them home (no loot)' : 'Call home early'}</Text>
        </Pressable>
        <Button primary label="OK" onPress={onClose} />
      </View>
      </FitSheet>
    </View>
  );
}

/** One compact row on Home: who's out exploring, or a way to send someone. */
/** Pick which sprite goes on a walk to a place (used by the walk card and the garden's walk chip). */
export function usePickWalker() {
  const { state, apply } = useGame();
  const { open, close } = useOverlay();
  const pickPet = (place: Ex.Place) =>
    open(
      <PetPicker
        title={`Adventure to ${place.name}`}
        subtitle={`${Ex.RISK_INFO[place.risk].label} adventure, ${place.hours} hours. Every 1,000 steps you walk brings them home 20 minutes sooner. ${place.fights[0] === 0 ? 'Up to' : `${place.fights[0]} to`} ${place.fights[1]} wild fights on the way. If your pet is knocked out, it comes home early. Pets need level ${place.minLevel}+.`}
        pets={[...state.pets]
          .sort((a, b) => b.xp - a.xp)
          .map((p) => ({
            pet: p,
            showHp: true,
            disabled:
              levelFor(p.xp) < place.minLevel
                ? `${p.nickname} needs to be level ${place.minLevel} for ${place.name}.`
                : H.isKnockedOut(p)
                  ? `${p.nickname} is knocked out and resting. Its HP starts coming back within a few minutes.`
                  : undefined,
          }))}
        confirmLabel={() => 'Off you go!'}
        onConfirm={([id]) => {
          buzz('success');
          apply((s) => Ex.start(s, id, place.id));
          close();
        }}
        onClose={close}
      />,
    );

  return pickPet;
}

/** The garden tag's taps: open the adventure's details, or collect the loot once it's home. */
export function useAdventureTag() {
  const { state, apply } = useGame();
  const { open, close } = useOverlay();
  return {
    details: () => open(<TripSheet onClose={close} />),
    collect: () => {
      const r = Ex.finish(state);
      if (!r) return;
      buzz('success');
      apply(() => r.state);
      open(<ReturnSheet loot={r.loot} onClose={close} />);
    },
  };
}

/** Start a walk: pick a place, then a sprite. */
export function useStartWalk() {
  const { open, close } = useOverlay();
  const pickPet = usePickWalker();
  return () => open(<PlaceSheet onPick={pickPet} onClose={close} />);
}

export default function ExpeditionCard() {
  const { state, apply } = useGame();
  const { open, close } = useOverlay();
  const [, tick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30_000);
    return () => clearInterval(t);
  }, []);

  const prog = Ex.progress(state);
  const pet = state.expedition ? state.pets.find((p) => p.id === state.expedition!.petId) : undefined;

  const pickPet = usePickWalker();

  const collect = () => {
    const r = Ex.finish(state);
    if (!r) return;
    buzz('success');
    apply(() => r.state);
    open(<ReturnSheet loot={r.loot} onClose={close} />);
  };

  if (prog && pet) {
    const ex = state.expedition!;
    const fights = ex.fights ?? [];
    const spots = fights.map((f, i) => f.at ?? (i + 1) / (fights.length + 1));
    const passed = fights.filter((_, i) => spots[i] <= prog.pct + 1e-9);
    const last = passed[passed.length - 1];
    if (prog.done) {
      const won = fights.filter((f) => f.won).length;
      const ko = !!ex.koAt;
      return (
        <PopIn>
          <View style={[styles.tripCard, styles.tripCardDone]}>
            <Text style={styles.doneKicker}>{ko ? 'CAME HOME EARLY' : `BACK FROM ${prog.place.name.toUpperCase()}`}</Text>
            <Text style={styles.tripTitle}>{ko ? `${pet.nickname} needs a rest` : `${pet.nickname} is home!`}</Text>
            <TripScene
              placeId={prog.place.id}
              speciesId={pet.speciesId}
              xp={pet.xp}
              hat={pet.look?.hat}
              skin={pet.skin}
              shiny={pet.shiny}
              pct={1}
              done
              title={prog.place.name}
              pill={ko ? 'Knocked out' : 'Home'}
              foot={ko ? 'It still brought back what it found first.' : 'It brought something back!'}
              onPress={collect}
              label={`${pet.nickname} is back from ${prog.place.name}. See what they found`}
            />
            <View style={styles.tripChips}>
              <Text style={styles.tripChip}>{fights.length} stop{fights.length === 1 ? '' : 's'}</Text>
              {fights.length ? <Text style={styles.tripChip}>{won} fight{won === 1 ? '' : 's'} won</Text> : null}
              <Text style={styles.tripChip}>Something shiny</Text>
            </View>
            <GlowButton label="See what it found" onPress={collect} />
          </View>
        </PopIn>
      );
    }
    return (
      <View style={styles.tripCard}>
        <Pressable onPress={() => open(<TripSheet onClose={close} />)} style={styles.tripHead} accessibilityRole="button" accessibilityLabel="Adventure details">
          <View style={{ flexShrink: 1 }}>
            <Text style={styles.advKicker}>ADVENTURE</Text>
            <Text style={styles.tripTitle} numberOfLines={1}>{pet.nickname} is on an adventure</Text>
          </View>
          <Text style={styles.tripMore}>Details ›</Text>
        </Pressable>
        <TripScene
          placeId={prog.place.id}
          speciesId={pet.speciesId}
          xp={pet.xp}
          hat={pet.look?.hat}
          skin={pet.skin}
          shiny={pet.shiny}
          pct={prog.pct}
          title={prog.place.name}
          pill={`Home in ${Ex.formatLeft(prog.msLeft)}`}
          foot={`Might bring back: ${[prog.place.chest ? `a ${prog.place.chest.kind} chest` : null, prog.place.egg ? 'an egg' : null, 'coins'].filter(Boolean).join(', ')}`}
          onPress={() => open(<TripSheet onClose={close} />)}
          label={`${pet.nickname} is at ${prog.place.name}, home in ${Ex.formatLeft(prog.msLeft)}`}
        />
        <View style={styles.stopsWrap}>
          <View style={styles.stopsTrack} />
          <View style={[styles.stopsFill, { width: `${Math.min(100, prog.pct * 100)}%` }]} />
          {spots.map((at, i) => {
            const reached = at <= prog.pct + 1e-9;
            return <View key={i} style={[styles.stop, { left: `${at * 100}%` }, reached && (fights[i].won ? styles.stopWon : styles.stopLost)]} />;
          })}
          <View style={styles.stopEnd}><Text style={styles.stopEndText}>?</Text></View>
        </View>
        <Text style={styles.tripNews}>
          {last ? (last.won ? `Won a fight against ${last.name}.` : `Lost a fight to ${last.name}.`) : fights.length ? `${fights.length} wild fight${fights.length === 1 ? '' : 's'} ahead.` : 'A calm adventure so far.'}{' '}
          {passed.length < fights.length ? 'Next stop coming up.' : 'Almost home.'}
        </Text>
        <Text style={styles.tripSub}>Every 1,000 steps you walk brings it home 20 minutes sooner (up to 3x faster).</Text>
        {prog.msLeft > 3600_000 ? <AdBonusButton title="Speed up: 1 hour off" onReward={speedUpTrip} /> : null}
      </View>
    );
  }

  const best = Math.max(1, ...state.pets.map((p) => levelFor(p.xp)));
  return (
    <View>
      <View style={[styles.tripCard, styles.advCard]}>
        <View style={{ gap: 2 }}>
          <Text style={styles.advKicker}>ADVENTURE</Text>
          <Text style={styles.tripTitle}>Send a sprite on an adventure</Text>
          <Text style={[styles.tripHint, { textAlign: 'left' }]}>It goes off on its own while you&apos;re busy, fights, and brings back loot.</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingBottom: 2 }}>
          {Ex.PLACES.map((pl) => {
            const locked = best < pl.minLevel;
            return (
              <Pressable
                key={pl.id}
                onPress={() => (locked ? undefined : (buzz('light'), pickPet(pl)))}
                style={({ pressed }) => [styles.placeCard, pressed && !locked && { transform: [{ scale: 0.97 }] }]}
                accessibilityRole="button"
                accessibilityLabel={locked ? `${pl.name}, opens at level ${pl.minLevel}` : `Send a sprite to ${pl.name}`}
              >
                <PlaceHeader placeId={pl.id} height={82} radius={0} />
                <View style={{ padding: 8, gap: 1 }}>
                  <Text style={styles.placeCardName} numberOfLines={1}>{pl.name}</Text>
                  <Text style={styles.placeCardSub}>{pl.hours}h · or {pl.steps.toLocaleString()} steps</Text>
                  <View style={styles.placeCardLoot}>
                    <Coin size={16} />
                    {pl.chest ? <ChestIcon kind={pl.chest.kind} size={20} /> : <Text style={styles.placeCardSub}>snacks</Text>}
                    {pl.egg ? <EggSprite rarity="rare" size={18} /> : null}
                    {pl.fights[1] > 0 && pl.fights[0] > 0 ? <Text style={styles.fightTag}>Wild fights</Text> : null}
                  </View>
                </View>
                {locked ? (
                  <View style={styles.placeLock}><Text style={styles.placeLockText}>Level {pl.minLevel}</Text></View>
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
        <Pressable onPress={() => { buzz('light'); open(<PlaceSheet onPick={pickPet} onClose={close} />); }} style={({ pressed }) => [styles.advBtn, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button">
          <Text style={styles.advBtnText}>Choose an adventure</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** A gold button that gently pulses. */
function GlowButton({ label, onPress }: { label: string; onPress: () => void }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 800, useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 800, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, []);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>
      <Animated.View style={[styles.glowBtn, { transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }] }]}>
        <Text style={styles.glowBtnText}>{label}</Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tripCard: { backgroundColor: '#FFFFFF', borderWidth: 1.5, borderColor: '#D9C9F5', borderRadius: 20, padding: 14, gap: 10 },
  advCard: { backgroundColor: '#FBF8FF' },
  advKicker: { fontSize: 11, fontWeight: '900', letterSpacing: 1, color: '#7B4FD0' },
  advBtn: { backgroundColor: '#8A56D6', borderRadius: 16, paddingVertical: 14, alignItems: 'center', shadowColor: '#5E35A8', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 4 } },
  advBtnText: { fontSize: 17, fontWeight: '900', color: '#FFFFFF' },
  tripCardDone: { borderWidth: 2, borderColor: '#F5C451' },
  tripHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 },
  tripTitle: { fontSize: 18, fontWeight: '900', color: colors.ink, flexShrink: 1 },
  tripHint: { fontSize: 12, fontWeight: '700', color: colors.muted, flexShrink: 1, textAlign: 'right' },
  tripMore: { fontSize: 13, fontWeight: '900', color: '#7B4FD0' },
  doneKicker: { fontSize: 12, fontWeight: '900', letterSpacing: 0.8, color: '#B9770E', marginBottom: -8 },
  tripChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tripChip: { backgroundColor: '#F6F9F8', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, fontSize: 12, fontWeight: '800', color: colors.ink, overflow: 'hidden' },
  glowBtn: { backgroundColor: '#FFC93C', borderRadius: 16, paddingVertical: 14, alignItems: 'center', shadowColor: '#E0A21A', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: 0, height: 4 } },
  glowBtnText: { fontSize: 17, fontWeight: '900', color: '#4A2F00' },
  stopsWrap: { height: 26, marginHorizontal: 8, marginRight: 22, justifyContent: 'center' },
  stopsTrack: { position: 'absolute', left: 0, right: 0, height: 6, borderRadius: 3, backgroundColor: '#E9F0ED' },
  stopsFill: { position: 'absolute', left: 0, height: 6, borderRadius: 3, backgroundColor: '#A67EE8' },
  stop: { position: 'absolute', width: 18, height: 18, marginLeft: -9, borderRadius: 9, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: '#CFD8D4' },
  stopWon: { backgroundColor: colors.mint, borderColor: colors.mint },
  stopLost: { backgroundColor: '#E5484D', borderColor: '#E5484D' },
  stopEnd: { position: 'absolute', right: -22, width: 30, height: 30, borderRadius: 9, backgroundColor: '#FFF3CC', borderWidth: 2, borderColor: '#F0A43A', alignItems: 'center', justifyContent: 'center' },
  stopEndText: { fontSize: 14, fontWeight: '900', color: '#B9770E' },
  tripNews: { fontSize: 13, fontWeight: '800', color: colors.ink },
  tripSub: { fontSize: 12, fontWeight: '700', color: colors.muted, marginTop: -6 },
  placeCard: { width: 150, borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, backgroundColor: '#FFFFFF' },
  placeCardName: { fontSize: 14, fontWeight: '900', color: colors.ink },
  placeCardSub: { fontSize: 11, fontWeight: '700', color: colors.muted },
  placeCardLoot: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 },
  fightTag: { fontSize: 10, fontWeight: '900', color: '#C0392B', backgroundColor: '#FDECEC', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
  placeLock: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,28,40,0.55)', alignItems: 'center', justifyContent: 'center' },
  placeLockText: { color: '#FFFFFF', fontSize: 13, fontWeight: '900' },
  tripPotion: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FFFFFF', borderRadius: 12, padding: 8, borderWidth: 1.5, borderColor: colors.line },
  tripPotionName: { fontSize: 13, fontWeight: '600', color: colors.ink },
  tripPotionSub: { fontSize: 12, fontWeight: '600', color: colors.muted },
  tripStats: { backgroundColor: '#F4F8F6', borderRadius: 16, padding: 12, gap: 8 },
  tripLv: { fontSize: 15, fontWeight: '700', color: colors.ink },
  tripEl: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  tripElText: { color: '#FFFFFF', fontSize: 12, fontWeight: '600' },
  tripHpText: { fontSize: 15, fontWeight: '700' },
  tripHpBar: { height: 10, borderRadius: 6, backgroundColor: '#E3ECE7', overflow: 'hidden' },
  tripStat: { alignItems: 'center', minWidth: 56 },
  tripStatK: { fontSize: 12, fontWeight: '600', color: colors.muted },
  tripStatV: { fontSize: 16, fontWeight: '700', color: colors.ink },
  scene: { height: 150, borderRadius: 22, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 0, shadowOffset: { width: 0, height: 4 }, elevation: 3 },
  sceneHead: { position: 'absolute', left: 14, right: 14, top: 12, flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  sceneKicker: { fontSize: 12, fontWeight: '600', letterSpacing: 1.2 },
  sceneTitle: { fontSize: 19, fontWeight: '800' },
  scenePill: { backgroundColor: 'rgba(0,0,0,0.28)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  scenePillText: { fontSize: 13, fontWeight: '600', color: '#FFFFFF' },
  sceneFoot: { position: 'absolute', left: 14, bottom: 10, right: 14, fontSize: 12, fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14 },
  rowDone: { backgroundColor: '#FFF6DD', borderColor: colors.gold, borderWidth: 2 },
  rowTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  rowSub: { fontSize: 12, fontWeight: '600', color: colors.muted },
  bar: { height: 6, borderRadius: 999, backgroundColor: '#E8EEEC', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 999, backgroundColor: '#3D8FD6' },
  left: { fontSize: 13, fontWeight: '600', color: colors.muted },
  chev: { fontSize: 24, fontWeight: '800', color: colors.muted, marginTop: -2 },
  openBtn: { backgroundColor: '#E8590C', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 8 },
  openText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.5)', justifyContent: 'flex-end', alignItems: 'center', zIndex: 50 },
  bottomSheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: space.lg, paddingTop: 10, gap: space.sm, width: '100%', maxWidth: 520, alignSelf: 'center' },
  grab: { width: 44, height: 5, borderRadius: 999, backgroundColor: colors.line, alignSelf: 'center', marginBottom: 4 },
  trail: { height: 76, justifyContent: 'flex-end' },
  path: { position: 'absolute', left: 0, right: 0, bottom: 8, height: 8, borderRadius: 4, backgroundColor: '#E7EEEA' },
  pathDone: { position: 'absolute', left: 0, bottom: 8, height: 8, borderRadius: 4, backgroundColor: '#BDE5CF' },
  recall: { fontSize: 12, fontWeight: '600', color: colors.muted, textDecorationLine: 'underline' },
  places: { flexDirection: 'row', flexWrap: 'wrap', gap: '3%', rowGap: space.sm },
  place: { width: '48.5%', alignItems: 'center', gap: 2, padding: space.sm, borderRadius: 16, borderWidth: 1.5, borderColor: colors.line, backgroundColor: '#FAFCFB' },
  placeName: { fontWeight: '700', fontSize: 14, color: colors.ink },
  placeWho: { fontSize: 12, fontWeight: '600', color: '#1E8A68', marginTop: 2 },
  placeSub: { fontWeight: '600', fontSize: 12, color: colors.muted },
  risk: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 },
  riskText: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900' },
  autoRow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F6F9F7', borderRadius: 14, padding: 10 },
  autoTitle: { fontSize: 13, fontWeight: '900', color: colors.ink },
  autoSub: { fontSize: 11, fontWeight: '700', color: colors.muted },
  switch: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#CFD8D4', padding: 3, justifyContent: 'center' },
  switchOn: { backgroundColor: '#2FB58A' },
  knob: { width: 20, height: 20, borderRadius: 10, backgroundColor: '#FFFFFF' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(22,28,46,0.92)', justifyContent: 'center', alignItems: 'center', padding: space.lg },
  sheet: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: space.lg, gap: space.sm, width: '100%', maxWidth: 420, alignSelf: 'center' },
  placeHead: { alignSelf: 'stretch', height: 170, borderRadius: 18, overflow: 'hidden' },
  fights: { alignSelf: 'stretch', backgroundColor: '#F6F1E7', borderRadius: 14, padding: 10, gap: 6 },
  fightsHead: { fontSize: 12, fontWeight: '600', letterSpacing: 0.6, color: colors.muted },
  fightRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  fightName: { fontSize: 14, fontWeight: '700', color: colors.ink, flex: 1 },
  fightRes: { fontSize: 13, fontWeight: '700', flexShrink: 0, textAlign: 'right' },
  story: { fontSize: 16, fontWeight: '700', color: colors.ink, textAlign: 'center', lineHeight: 22 },
  lootRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center', marginVertical: space.xs },
  loot: { backgroundColor: '#FFF6DD', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, borderWidth: 1.5, borderColor: colors.gold },
  lootBig: { fontWeight: '700', fontSize: 14, color: '#5A3E00' },
});
