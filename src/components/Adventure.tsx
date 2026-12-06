import React, { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import PetSprite from './PetSprite';
import EggSprite from './EggSprite';
import ChestIcon from './ChestIcon';
import PotionIcon from './PotionIcon';
import Coin from './Coin';
import SnackIcon from './SnackIcon';
import { WalkPanel, FlagIcon } from './WalkPanel';
import { TRAILS, trailToday } from '../game/trails';
import { buddyOf } from '../game/friendship';
import { Icon } from './Icon';
import { Button } from './ui';
import { buzz, PopIn } from './fx';
import { LogSheet } from './TodayCard';
import { useWild } from './WildCard';
import { HIDDEN } from '../game/features';
import { colors, font } from '../theme';
import * as A from '../game/actions';
import { dailyQuests, stageFor } from '../game/scoring';
import { SPECIES_BY_ID } from '../game/species';
import { RARITY_INFO, eggSteps } from '../game/rarity';
import { comingUp, momentReward, momentText, momentsToday, type Moment } from '../game/adventure';
import type { WildEncounter } from '../game/walkFinds';

const isWeb = typeof document !== 'undefined';

/* ---------------- Trail scene: your sprite strolling along today's path ---------------- */

export function TrailScene({ height, walker = 60, label, moments }: { height: number; walker?: number; label?: string; moments: Moment[] }) {
  const { state } = useGame();
  const pet = buddyOf(state);
  const sp = pet ? SPECIES_BY_ID[pet.speciesId] : undefined;
  const walk = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  const [w, setW] = React.useState(320);
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(walk, { toValue: 1, duration: 7000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(walk, { toValue: 0, duration: 7000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    const b = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 260, useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 260, useNativeDriver: true }),
    ]));
    a.start();
    b.start();
    return () => {
      a.stop();
      b.stop();
    };
  }, []);
  const props = moments.filter((m) => m.kind === 'chest' || m.kind === 'wild' || m.kind === 'egg').slice(0, 3);
  const ground = height * 0.6;
  const t = TRAILS[trailToday(state)];
  return (
    <View style={[styles.scene, { height, backgroundColor: t.sky }]} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={[styles.cloud, { left: 18, top: height * 0.12 }]} />
      <View style={[styles.cloud, { left: '62%', top: height * 0.2, width: 44 }]} />
      <View style={[styles.grass, { top: ground, backgroundColor: t.ground }]} />
      <View style={[styles.path, { top: ground + height * 0.08, height: height * 0.16, backgroundColor: t.path }]} />
      {[0.06, 0.32, 0.78, 0.9].map((x) => (
        <View key={x} style={[styles.bush, { left: `${x * 100}%`, top: ground - 22 }]} />
      ))}
      {props.map((m, i) => {
        const left = w * (0.45 + i * 0.18);
        const top = ground - 14;
        return (
          <View key={`${m.kind}${m.at}`} style={{ position: 'absolute', left, top }}>
            {m.kind === 'chest' ? <ChestIcon kind={m.chest} size={28} /> : m.kind === 'egg' ? <EggSprite rarity={m.rarity} size={26} /> : SPECIES_BY_ID[m.speciesId] ? <PetSprite species={SPECIES_BY_ID[m.speciesId]} stage="adult" size={34} noShadow rays={false} /> : null}
          </View>
        );
      })}
      {sp && pet ? (
        <Animated.View style={{ position: 'absolute', top: ground - walker * 0.75, left: 0, transform: [{ translateX: walk.interpolate({ inputRange: [0, 1], outputRange: [w * 0.06, w * 0.5] }) }, { translateY: bob.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }}>
          <PetSprite species={sp} stage={stageFor(pet.xp)} size={walker} shiny={pet.shiny} skin={pet.skin} noShadow rays={false} />
        </Animated.View>
      ) : null}
      {label ? <View style={styles.sceneLabel}><Text style={styles.sceneLabelText}>{label}</Text></View> : null}
    </View>
  );
}

/* ---------------- Moment rows ---------------- */

function MomentIcon({ m }: { m: Moment }) {
  if (m.kind === 'chest') return <ChestIcon kind={m.chest} size={30} />;
  if (m.kind === 'egg') return <EggSprite rarity={m.rarity} size={30} />;
  if (m.kind === 'potion') return <PotionIcon kind="small" size={26} />;
  if (m.kind === 'coins') return <Coin size={24} />;
  if (m.kind === 'snack') return <SnackIcon name={m.item} size={30} />;
  if (m.kind === 'stop') return m.chest ? <ChestIcon kind={m.chest} size={30} /> : <FlagIcon />;
  if (m.kind === 'wild') return SPECIES_BY_ID[m.speciesId] ? <PetSprite species={SPECIES_BY_ID[m.speciesId]} stage="adult" size={34} noShadow rays={false} /> : null;
  return <Icon name="bowl" size={22} color="#E8803C" />;
}

/** A wild sprite still in your yard (from a moment or an earlier day). */
function wildFor(state: ReturnType<typeof useGame>['state'], m: Moment): WildEncounter | undefined {
  return m.kind === 'wild' ? (state.wildPending ?? []).find((w) => w.id === m.wildId) : undefined;
}

export function MomentRow({ m, showSteps, onBefore }: { m: Moment; showSteps?: boolean; onBefore?: () => void }) {
  const { state } = useGame();
  const { meet } = useWild();
  const pet = A.activePet(state);
  const wild = wildFor(state, m);
  const gone = m.kind === 'wild' && !wild;
  const action = m.kind === 'wild' ? (wild ? (HIDDEN.catching ? 'Battle' : 'Befriend') : 'Gone home') : momentReward(m);
  const color = m.kind === 'wild' ? (wild ? '#E5609A' : colors.muted) : colors.mintDark;
  const body = (
    <View style={styles.moment}>
      <View style={styles.momentIcon}><MomentIcon m={m} /></View>
      <Text style={[styles.momentText, gone && { color: colors.muted }]} numberOfLines={3}>
        {showSteps ? <Text style={styles.momentSteps}>{m.at.toLocaleString()} steps: </Text> : null}
        {momentText(m, pet?.nickname ?? 'Your sprite')}
      </Text>
      <Text style={[styles.momentAction, { color }]}>{action}{wild ? ' ›' : ''}</Text>
    </View>
  );
  return wild ? (
    <Pressable onPress={() => { buzz('light'); onBefore?.(); meet(wild); }} accessibilityRole="button" accessibilityLabel={`${HIDDEN.catching ? 'Battle' : 'Befriend'} wild ${SPECIES_BY_ID[wild.speciesId]?.name}`}>
      {body}
    </Pressable>
  ) : body;
}

/** Wild sprites from earlier days still in your yard, shown as moments too. */
function olderWild(state: ReturnType<typeof useGame>['state'], today: Moment[]): Moment[] {
  const ids = new Set(today.filter((m) => m.kind === 'wild').map((m) => (m as Extract<Moment, { kind: 'wild' }>).wildId));
  return (state.wildPending ?? []).filter((w) => !ids.has(w.id)).map((w) => ({ kind: 'wild', at: w.at, wildId: w.id, speciesId: w.speciesId, rarity: w.rarity }) as Moment);
}

/* ---------------- Home: the steps card ---------------- */

export function StepsCard({ onEggs }: { onEggs: () => void }) {
  const { state } = useGame();
  const overlay = useOverlay();
  const d = A.today(state);
  const quests = dailyQuests(d);
  const done = quests.filter((q) => q.done).length;
  // Show the egg closest to hatching: ready ones first, then fewest steps left.
  const warming = state.eggs.filter((e) => e.incubating);
  const left = (e: (typeof warming)[number]) => (A.isReady(e) ? -1 : Math.max(0, eggSteps(e) - e.stepsWalked));
  const egg = warming.length ? warming.reduce((a, b) => (left(b) < left(a) ? b : a)) : undefined;
  const readyCount = warming.filter((e) => A.isReady(e)).length;
  const others = warming.length - 1;
  const need = egg ? eggSteps(egg) : 0;
  const ready = egg ? A.isReady(egg) : false;
  const frac = egg ? Math.min(1, egg.stepsWalked / need) : 0;
  return (
    <View style={styles.card}>
      <View style={styles.rowBetween}>
        <Text style={styles.kicker}>Today</Text>
        <Pressable onPress={() => overlay.open(<QuestsSheet onClose={overlay.close} />)} style={styles.questChip} accessibilityRole="button" accessibilityLabel={`Quests: ${done} of 3 done`}>
          <Text style={styles.questChipText}>Quests {done} of 3 ›</Text>
        </Pressable>
      </View>
      <Pressable disabled={!isWeb} onPress={() => overlay.open(<LogSheet habit="steps" onClose={overlay.close} />)} accessibilityLabel={`${d.steps} steps today`}>
        <Text style={styles.steps}>
          {d.steps.toLocaleString()} <Text style={styles.stepsUnit}>steps</Text>
        </Text>
      </Pressable>
      <Pressable onPress={() => { buzz('light'); onEggs(); }} style={({ pressed }) => [styles.egg, ready && styles.eggReady, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button">
        {egg ? <EggSprite id={egg.id} rarity={egg.rarity} size={48} /> : <View style={styles.noEgg}><Icon name="egg" size={24} color={colors.muted} /></View>}
        <View style={{ flex: 1 }}>
          <Text style={styles.eggTitle}>{egg ? (ready ? (readyCount > 1 ? `${readyCount} eggs ready!` : 'Ready to hatch!') : `${RARITY_INFO[egg.rarity].label} egg`) : 'No egg warming'}</Text>
          {egg && !ready ? (
            <>
              <View style={styles.bar}><View style={[styles.barFill, { width: `${frac * 100}%` }]} /></View>
              <Text style={styles.eggSub}>Hatches in {Math.max(0, need - egg.stepsWalked).toLocaleString()} steps{others > 0 ? ` · ${others} more warming` : ''}</Text>
            </>
          ) : (
            <Text style={styles.eggSub}>{egg ? 'Tap to hatch it' : 'Put an egg in your incubator'}</Text>
          )}
        </View>
        {ready ? <View style={styles.hatchBtn}><Text style={styles.hatchBtnText}>Hatch!</Text></View> : <Text style={styles.chev}>›</Text>}
      </Pressable>
    </View>
  );
}

function QuestsSheet({ onClose }: { onClose: () => void }) {
  const { state } = useGame();
  const quests = dailyQuests(A.today(state));
  return (
    <View style={styles.dim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <View style={styles.sheet}>
        <View style={styles.grab} />
        <Text style={font.title}>Today's quests</Text>
        <Text style={font.small}>Finish all 3 for a Bronze chest.</Text>
        {quests.map((q) => (
          <View key={q.id} style={styles.quest}>
            <View style={[styles.check, q.done && styles.checkOn]}>{q.done ? <Icon name="check" size={14} color="#FFFFFF" /> : null}</View>
            <Text style={[font.body, { flex: 1, fontWeight: '800' }]}>{q.label}</Text>
            <Text style={[font.small, { fontWeight: '800', color: q.done ? colors.mintDark : colors.muted }]}>{q.done ? 'Done' : q.progress}</Text>
          </View>
        ))}
        <Button label="Close" onPress={onClose} />
      </View>
    </View>
  );
}

/* ---------------- Home: today's adventure card ---------------- */

export function AdventureCard() {
  const { state } = useGame();
  const overlay = useOverlay();
  const today = momentsToday(state);
  const all = [...olderWild(state, today), ...today];
  const finds = today.length;
  const open = () => overlay.open(<AdventureScreen onClose={overlay.close} />);
  return (
    <View style={styles.card}>
      <Pressable onPress={open} style={styles.rowBetween} accessibilityRole="button" accessibilityLabel="Open today's adventure">
        <Text style={styles.cardTitle}>Today's adventure</Text>
        <Text style={styles.seeAll}>See all ›</Text>
      </Pressable>
      <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open today's adventure">
        <TrailScene height={112} walker={56} moments={today} label={`${TRAILS[trailToday(state)].label} · ${finds ? `${finds} find${finds === 1 ? '' : 's'} today` : 'walk to find things'}`} />
      </Pressable>
      {all.length ? (
        all.slice(0, 2).map((m) => <MomentRow key={`${m.kind}${m.at}${m.kind === 'wild' ? m.wildId : ''}`} m={m} />)
      ) : (
        <Text style={[font.small, { marginTop: 10 }]}>Every 1,000 steps, {A.activePet(state)?.nickname ?? 'your sprite'} might find a chest, an egg, a snack, coins or a wild sprite to battle.</Text>
      )}
    </View>
  );
}

/* ---------------- The full adventure ---------------- */

export function AdventureScreen({ onClose }: { onClose: () => void }) {
  const { state } = useGame();
  const insets = useSafeAreaInsets();
  const today = momentsToday(state);
  const all = [...olderWild(state, today), ...today];
  const pet = buddyOf(state);
  const steps = A.today(state).steps;
  const next = comingUp(state);
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg, zIndex: 400 }]}>
      <View>
        <TrailScene height={300 + insets.top} walker={110} moments={today} />
        <Pressable onPress={onClose} hitSlop={12} style={[styles.back, { top: insets.top + 12 }]} accessibilityRole="button" accessibilityLabel="Back">
          <Text style={styles.backText}>‹</Text>
        </Pressable>
        <View style={[styles.place, { top: insets.top + 14 }]}><Text style={styles.placeText}>{TRAILS[trailToday(state)].label} Trail</Text></View>
        <View style={styles.walkWith}>
          <Text style={styles.walkWithK}>Walking with</Text>
          <Text style={styles.walkWithV}>{pet?.nickname ?? 'Your sprite'}</Text>
        </View>
        <View style={styles.todaySteps}>
          <Text style={styles.todayK}>Today</Text>
          <Text style={styles.todayV}>{steps.toLocaleString()} steps</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 14, gap: 12, paddingBottom: insets.bottom + 24 }}>
        <WalkPanel />
        <View style={styles.card}>
          <Text style={styles.cardTitle}>What happened</Text>
          {all.length ? all.map((m) => <MomentRow key={`${m.kind}${m.at}${m.kind === 'wild' ? m.wildId : ''}`} m={m} showSteps />) : <Text style={[font.small, { marginTop: 8 }]}>Nothing yet today. Head out for a walk!</Text>}
        </View>
        <View>
          <Text style={styles.comingK}>Coming up</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            {next.map((n, i) => (
              <View key={n} style={styles.coming}>
                <Text style={styles.comingSteps}>{n.toLocaleString()}</Text>
                <Text style={styles.comingWhat}>{i === 0 ? 'Next find' : i === 1 ? 'Mystery find' : 'Rare chance'}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

/* ---------------- Back from a walk: the recap ---------------- */

export function WalkRecap({ moments, steps, onClose }: { moments: Moment[]; steps: number; onClose: () => void }) {
  const { state } = useGame();
  const insets = useSafeAreaInsets();
  const pet = A.activePet(state);
  const hasWild = moments.some((m) => m.kind === 'wild');
  return (
    <View style={styles.dim}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
      <PopIn from={0.9}>
        <View style={[styles.sheet, { paddingBottom: insets.bottom + 18 }]}>
          <Text style={styles.recapKicker}>WELCOME BACK</Text>
          <Text style={styles.recapTitle}>While you walked {steps.toLocaleString()} steps…</Text>
          <TrailScene height={140} walker={72} moments={moments} label={`${pet?.nickname ?? 'Your sprite'} went exploring`} />
          <View>{moments.slice(0, 5).map((m) => <MomentRow key={`${m.kind}${m.at}`} m={m} onBefore={onClose} />)}</View>
          <Button primary label="Collect all" onPress={() => { buzz('success', 'chest'); onClose(); }} />
          {hasWild ? <Text style={[font.small, { textAlign: 'center' }]}>{HIDDEN.catching ? 'Wild sprites wait in your yard until you battle them.' : 'Wild sprites wait in your yard until you befriend them.'}</Text> : null}
        </View>
      </PopIn>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 },
  kicker: { fontSize: 13, fontWeight: '800', color: colors.muted },
  cardTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  seeAll: { fontSize: 13, fontWeight: '900', color: colors.mintDark },
  questChip: { backgroundColor: colors.mintSoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  questChipText: { fontSize: 12, fontWeight: '900', color: colors.mintDark },
  steps: { fontSize: 38, fontWeight: '900', color: colors.ink, lineHeight: 44 },
  stepsUnit: { fontSize: 16, fontWeight: '800', color: colors.muted },
  egg: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 10, backgroundColor: '#FFF8EC', borderRadius: 16, padding: 10 },
  eggReady: { backgroundColor: '#FFE9A8' },
  noEgg: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#F2F7F5', alignItems: 'center', justifyContent: 'center' },
  eggTitle: { fontSize: 15, fontWeight: '900', color: colors.ink },
  eggSub: { fontSize: 12, fontWeight: '700', color: colors.muted },
  bar: { height: 8, borderRadius: 4, backgroundColor: '#F1E4CC', marginVertical: 5, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#F0A43A' },
  chev: { fontSize: 22, fontWeight: '800', color: colors.muted },
  hatchBtn: { backgroundColor: '#E8590C', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  hatchBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  scene: { borderRadius: 16, overflow: 'hidden', backgroundColor: '#CDEBFA' },
  cloud: { position: 'absolute', width: 60, height: 16, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.85)' },
  grass: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: '#B5DDBE' },
  path: { position: 'absolute', left: '-10%', right: '-10%', borderRadius: 999, backgroundColor: '#E9D9B4' },
  bush: { position: 'absolute', width: 22, height: 28, borderTopLeftRadius: 11, borderTopRightRadius: 11, borderBottomLeftRadius: 4, borderBottomRightRadius: 4, backgroundColor: '#6FBF73' },
  sceneLabel: { position: 'absolute', left: 10, bottom: 8, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
  sceneLabelText: { fontSize: 11, fontWeight: '900', color: colors.ink },
  moment: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line },
  momentIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: '#F2F7F5', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  momentText: { flex: 1, fontSize: 13, fontWeight: '800', color: colors.ink, lineHeight: 18 },
  momentSteps: { color: colors.muted },
  momentAction: { fontSize: 12, fontWeight: '900' },
  back: { position: 'absolute', left: 14, width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' },
  backText: { fontSize: 26, fontWeight: '800', color: colors.ink, marginTop: -3 },
  place: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 },
  placeText: { fontSize: 13, fontWeight: '900', color: colors.ink },
  walkWith: { position: 'absolute', left: 14, bottom: 14, backgroundColor: 'rgba(255,255,255,0.95)', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6 },
  walkWithK: { fontSize: 11, fontWeight: '800', color: colors.muted },
  walkWithV: { fontSize: 14, fontWeight: '900', color: colors.ink },
  todaySteps: { position: 'absolute', right: 14, bottom: 14, backgroundColor: colors.ink, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 6, alignItems: 'flex-end' },
  todayK: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.7)' },
  todayV: { fontSize: 16, fontWeight: '900', color: '#FFFFFF' },
  comingK: { fontSize: 13, fontWeight: '900', color: colors.muted },
  coming: { flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 8, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  comingSteps: { fontSize: 11, fontWeight: '900', color: colors.muted },
  comingWhat: { fontSize: 13, fontWeight: '900', color: colors.ink },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.5)', justifyContent: 'flex-end', alignItems: 'center', zIndex: 50 },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingTop: 12, gap: 10, width: '100%', maxWidth: 520 },
  grab: { width: 44, height: 5, borderRadius: 999, backgroundColor: colors.line, alignSelf: 'center', marginBottom: 4 },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.mint, borderColor: colors.mint },
  recapKicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1, color: colors.mintDark, textAlign: 'center' },
  recapTitle: { fontSize: 22, fontWeight: '900', color: colors.ink, textAlign: 'center' },
});
