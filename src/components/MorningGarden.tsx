import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { Button } from './ui';
import { buzz } from './fx';
import { useGame } from '../state/GameContext';
import { colors } from '../theme';
import { boostedTotal } from '../game/care';
import { COINS_PER_XP } from '../game/scoring';
import { xpMult } from '../game/raidDates';
import { dateKey } from '../game/dates';
import { eggSteps } from '../game/rarity';
import { eggArt } from './eggArt';
import * as A from '../game/actions';
import * as Fr from '../game/friendship';
import type { GameState } from '../game/types';

const yesterdayKey = (s: GameState) => dateKey(s.dayOffset - 1);
export const yesterdaySteps = (s: GameState) => s.days[yesterdayKey(s)]?.steps ?? 0;
/** The first open of a new day, after a day with steps: time for the morning recap. */
export const morningDue = (s: GameState) => !!s.tutorialDone && s.pets.length > 0 && s.morningShown !== A.todayKey(s) && yesterdaySteps(s) > 0;

/** Counts up to a number. */
function useCount(to: number, ms = 1100) {
  const v = useRef(new Animated.Value(0)).current;
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = v.addListener(({ value }) => setN(Math.round(value)));
    Animated.timing(v, { toValue: to, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start();
    return () => v.removeListener(id);
  }, [to]);
  return n;
}

/** Morning Garden: yesterday's walk counted up, then today's reason to walk. Once a day, about 10 seconds. */
export function MorningGarden() {
  const { state, apply } = useGame();
  const [beat, setBeat] = useState<0 | 1>(0);
  const key = yesterdayKey(state);
  const day = state.days[key];
  const steps = day?.steps ?? 0;
  const el = A.activeElement(state);
  const xp = day ? Math.round(boostedTotal(day, el) * xpMult(key)) : 0;
  const coins = day ? Math.floor(boostedTotal(day, el) * COINS_PER_XP) : 0;
  const shown = useCount(steps);
  const partner = Fr.partnerOf(state);
  const rise = useRef(new Animated.Value(0)).current;
  const wob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    rise.setValue(0);
    Animated.spring(rise, { toValue: 1, friction: 7, useNativeDriver: true }).start();
    if (beat === 1) {
      const l = Animated.loop(Animated.sequence([
        Animated.timing(wob, { toValue: 1, duration: 400, useNativeDriver: true }),
        Animated.timing(wob, { toValue: -1, duration: 400, useNativeDriver: true }),
      ]));
      l.start();
      return () => l.stop();
    }
  }, [beat]);
  useEffect(() => { buzz('light', 'chime'); }, []);
  const done = () => apply((s) => ({ ...s, morningShown: A.todayKey(s) }));

  // Today's hook: the incubating egg closest to hatching.
  const eggs = state.eggs.filter((e) => e.incubating).map((e) => ({ e, left: Math.max(0, eggSteps(e) - e.stepsWalked), need: eggSteps(e) })).sort((a, b) => a.left - b.left);
  const egg = eggs[0];

  const card = { opacity: rise, transform: [{ translateY: rise.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] };
  return (
    <View style={[StyleSheet.absoluteFill, styles.dim]}>
      {beat === 0 ? (
        <Animated.View style={[styles.card, card]}>
          <Text style={styles.kicker}>WHILE YOU WERE AWAY</Text>
          <Text style={styles.big} numberOfLines={1} adjustsFontSizeToFit>{shown.toLocaleString()}</Text>
          <Text style={styles.sub}>steps yesterday</Text>
          <View style={styles.chips}>
            {xp > 0 && partner ? <View style={[styles.chip, { backgroundColor: '#DDF5EA' }]}><Text style={[styles.chipText, { color: '#1E7A55' }]} numberOfLines={1}>+{xp.toLocaleString()} XP for {partner.nickname}</Text></View> : null}
            {coins > 0 ? <View style={[styles.chip, { backgroundColor: '#FFF1DC' }]}><Text style={[styles.chipText, { color: '#B07A00' }]}>+{coins.toLocaleString()} coins</Text></View> : null}
          </View>
          <View style={{ alignSelf: 'stretch', marginTop: 18 }}><Button primary label="Good morning!" onPress={() => { buzz('light'); setBeat(1); }} /></View>
        </Animated.View>
      ) : (
        <Animated.View style={[styles.card, card]}>
          <Text style={[styles.kicker, { color: '#7B4FD0' }]}>TODAY</Text>
          {egg ? (
            <>
              <Animated.View style={{ marginTop: 10, transform: [{ rotate: wob.interpolate({ inputRange: [-1, 1], outputRange: ['-6deg', '6deg'] }) }] }}>
                <Image source={eggArt(egg.e.rarity, egg.e.id)} style={{ width: 96, height: 96 }} resizeMode="contain" />
              </Animated.View>
              <Text style={styles.title}>{egg.left === 0 ? 'An egg is ready to hatch!' : egg.left < egg.need * 0.35 ? 'Your egg is wobbling' : 'Your egg is warming'}</Text>
              <Text style={styles.sub}>{egg.left === 0 ? 'Open the Eggs tab to hatch it' : `${egg.left.toLocaleString()} more steps`}</Text>
              {egg.left > 0 ? <View style={styles.track}><View style={[styles.fill, { width: `${Math.round((1 - egg.left / Math.max(1, egg.need)) * 100)}%` }]} /></View> : null}
            </>
          ) : (
            <>
              <Text style={styles.title}>Your incubator is empty</Text>
              <Text style={styles.sub}>Put an egg in it and walk to hatch it</Text>
            </>
          )}
          <View style={{ alignSelf: 'stretch', marginTop: 18 }}><Button primary label="Let’s walk" onPress={() => { buzz('success'); done(); }} /></View>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  dim: { backgroundColor: 'rgba(30,40,40,0.55)', alignItems: 'center', justifyContent: 'center', zIndex: 305, padding: 20 },
  card: { alignSelf: 'stretch', maxWidth: 420, width: '100%', marginHorizontal: 'auto', backgroundColor: '#FFFFFF', borderRadius: 26, padding: 22, alignItems: 'center' },
  kicker: { fontSize: 12, fontWeight: '900', letterSpacing: 2, color: '#E5A800' },
  big: { fontSize: 46, fontWeight: '900', color: colors.ink, marginTop: 4 },
  sub: { fontSize: 15, fontWeight: '800', color: colors.muted, textAlign: 'center' },
  title: { fontSize: 20, fontWeight: '900', color: colors.ink, marginTop: 10, textAlign: 'center' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 16 },
  chip: { borderRadius: 14, paddingHorizontal: 12, paddingVertical: 8, maxWidth: '100%' },
  chipText: { fontSize: 14, fontWeight: '900' },
  track: { alignSelf: 'stretch', height: 9, backgroundColor: '#EEF1F6', borderRadius: 9, overflow: 'hidden', marginTop: 10 },
  fill: { height: '100%', backgroundColor: '#7B4FD0', borderRadius: 9 },
});
