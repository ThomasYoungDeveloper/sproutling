import React from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import PetSprite from './PetSprite';
import ChestIcon from './ChestIcon';
import Coin from './Coin';
import { FriendHearts } from './FriendHearts';
import { buzz } from './fx';
import { colors, font } from '../theme';
import * as A from '../game/actions';
import { SPECIES_BY_ID } from '../game/species';
import { stageFor } from '../game/scoring';
import { FAVORITE_TREAT } from '../game/bond';
import { ELEMENT_LABEL } from '../game/battle';
import * as T from '../game/trails';
import * as Fr from '../game/friendship';
import { stickers } from '../game/journal';
import { momentText } from '../game/adventure';

/** Today's walk: who walks with you, the trail and its stops, and the journal. Lives on the adventure screen. */
export function WalkPanel() {
  const { state, apply } = useGame();
  const overlay = useOverlay();
  const steps = A.today(state).steps;
  const trail = T.trailToday(state);
  const reached = T.stopsReached(steps);
  const canChange = T.canChangeTrail(state);
  const buddy = Fr.buddyOf(state);
  const bsp = buddy ? SPECIES_BY_ID[buddy.speciesId] : undefined;
  const fav = bsp ? FAVORITE_TREAT[bsp.element] : undefined;
  const nextStop = reached < T.STOPS ? (reached + 1) * T.STOP_EVERY - steps : 0;
  const closeTop = () => overlay.setTop(null);

  return (
    <View style={{ gap: 12 }}>
      {buddy && bsp ? (
        <View style={styles.card}>
          <View style={styles.row}>
            <View style={styles.art}><PetSprite species={bsp} stage={stageFor(buddy.xp)} size={52} skin={buddy.skin} shiny={buddy.shiny} noShadow rays={false} /></View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.title}>Walk buddy: {buddy.nickname}</Text>
              <FriendHearts pet={buddy} />
              <Text style={styles.sub}>
                {ELEMENT_LABEL[bsp.element]} buddies sniff out {fav}. +1 friendship every 2,000 steps.
              </Text>
            </View>
            <Pressable onPress={() => overlay.setTop(<BuddyPicker onClose={closeTop} />)} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change walk buddy">
              <Text style={styles.link}>Change</Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Trail stops</Text>
          <Text style={styles.sub}>{reached >= T.STOPS ? 'All done today!' : `${nextStop.toLocaleString()} steps to stop ${reached + 1}`}</Text>
        </View>
        <View style={styles.stops}>
          <View style={styles.stopLine} />
          <View style={[styles.stopLineOn, { width: `${(Math.min(steps, T.STOPS * T.STOP_EVERY) / (T.STOPS * T.STOP_EVERY)) * 100}%` }]} />
          {T.STOP_REWARDS.map((r, i) => {
            const done = i < reached;
            return (
              <View key={i} style={[styles.stopWrap, { left: `${((i + 1) / T.STOPS) * 100}%` }]}>
                <View style={[styles.stop, done && styles.stopOn]}>{r.chest ? <ChestIcon kind={r.chest} size={22} /> : <View style={{ alignItems: 'center' }}><Coin size={13} /><Text style={[styles.stopText, done && { color: '#FFFFFF' }]}>{r.coins}</Text></View>}</View>
                <Text style={styles.stopLbl}>{((i + 1) * T.STOP_EVERY).toLocaleString()}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>{canChange ? "Today's trail" : `Today's trail: ${T.TRAILS[trail].label}`}</Text>
        <View style={styles.chips}>
          {T.TRAIL_IDS.map((id) => {
            const on = id === trail;
            return (
              <Pressable
                key={id}
                disabled={!canChange}
                onPress={() => { buzz('light'); apply((s) => T.setTrail(s, id)); }}
                style={[styles.chip, { backgroundColor: T.TRAILS[id].tint }, on && styles.chipOn, !canChange && !on && { opacity: 0.45 }]}
                accessibilityRole="radio"
                accessibilityState={{ selected: on, disabled: !canChange }}
                accessibilityLabel={`${T.TRAILS[id].label}: ${T.TRAILS[id].blurb}`}
              >
                <Text style={styles.chipText}>{T.TRAILS[id].label}</Text>
              </Pressable>
            );
          })}
        </View>
        <Text style={styles.sub}>{T.TRAILS[trail].blurb}. {canChange ? 'You can switch until your first stop.' : 'Set for today. Pick a new one tomorrow.'}</Text>
      </View>

      <Pressable onPress={() => overlay.setTop(<JournalScreen onClose={closeTop} />)} style={({ pressed }) => [styles.card, styles.rowBetween, pressed && { opacity: 0.8 }]} accessibilityRole="button" accessibilityLabel="Open the walk journal">
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>Walk journal</Text>
          <Text style={styles.sub}>{state.journal?.length ? `${state.journal.length} page${state.journal.length === 1 ? '' : 's'} · ${stickers(state).filter((x) => x.done).length} stickers` : 'Each walk becomes a page here tomorrow'}</Text>
        </View>
        <Text style={styles.link}>Open ›</Text>
      </Pressable>
    </View>
  );
}

function BuddyPicker({ onClose }: { onClose: () => void }) {
  const { state, apply } = useGame();
  const insets = useSafeAreaInsets();
  const buddy = Fr.buddyOf(state);
  return (
    <View style={[StyleSheet.absoluteFill, styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.head}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back"><Text style={styles.link}>‹ Back</Text></Pressable>
        <Text style={styles.headTitle}>Pick a walk buddy</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 8, paddingBottom: insets.bottom + 24 }}>
        <Text style={styles.sub}>{"Your buddy walks with you, sniffs out its type's favorite treat and grows closer every 2,000 steps."}</Text>
        {state.pets.map((p) => {
          const sp = SPECIES_BY_ID[p.speciesId];
          const on = p.id === buddy?.id;
          return (
            <Pressable key={p.id} onPress={() => { buzz('light'); apply((s) => Fr.setBuddy(s, p.id)); onClose(); }} style={[styles.card, styles.row, on && { borderColor: colors.mint, borderWidth: 2 }]} accessibilityRole="button" accessibilityLabel={`Walk with ${p.nickname}`}>
              <View style={styles.art}><PetSprite species={sp} stage={stageFor(p.xp)} size={48} skin={p.skin} shiny={p.shiny} noShadow rays={false} /></View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.title}>{p.nickname}</Text>
                <FriendHearts pet={p} />
                <Text style={styles.sub}>Finds {FAVORITE_TREAT[sp.element]}</Text>
              </View>
              <Text style={styles.link}>{on ? 'Walking' : 'Pick'}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function JournalScreen({ onClose }: { onClose: () => void }) {
  const { state } = useGame();
  const insets = useSafeAreaInsets();
  const pages = state.journal ?? [];
  const st = stickers(state);
  const pretty = (day: string) => new Date(day + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return (
    <View style={[StyleSheet.absoluteFill, styles.screen, { paddingTop: insets.top + 8 }]}>
      <View style={styles.head}>
        <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel="Back"><Text style={styles.link}>‹ Back</Text></Pressable>
        <Text style={styles.headTitle}>Walk journal</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 24 }}>
        <View style={styles.card}>
          <Text style={styles.title}>Stickers</Text>
          <View style={styles.stickers}>
            {st.map((x) => (
              <View key={x.id} style={[styles.sticker, x.done && styles.stickerOn]} accessibilityLabel={`${x.label}: ${x.done ? 'earned' : x.progress}`}>
                <View style={[styles.stickerDot, x.done && { backgroundColor: '#F5B82E' }]}>{x.done ? <StarMark /> : null}</View>
                <Text style={styles.stickerLbl}>{x.label}</Text>
                <Text style={styles.stickerSub}>{x.done ? 'Earned' : x.progress}</Text>
              </View>
            ))}
          </View>
        </View>
        {pages.length === 0 ? <Text style={[font.small, { textAlign: 'center' }]}>{"Today's walk turns into your first page tomorrow."}</Text> : null}
        {pages.map((pg, i) => {
          const sp = pg.buddy ? SPECIES_BY_ID[pg.buddy.speciesId] : undefined;
          return (
            <View key={pg.day} style={[styles.page, { transform: [{ rotate: i % 2 ? '0.6deg' : '-0.6deg' }] }]}>
              <View style={[styles.pageTop, { backgroundColor: T.TRAILS[pg.trail].tint }]}>
                {sp ? <PetSprite species={sp} stage="adult" size={54} noShadow rays={false} /> : null}
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>{pretty(pg.day)} · {T.TRAILS[pg.trail].label}</Text>
                  <Text style={styles.sub}>{pg.steps.toLocaleString()} steps{pg.buddy ? ` with ${pg.buddy.name}` : ''}</Text>
                </View>
              </View>
              {pg.moments.map((m) => (
                <Text key={`${m.kind}${m.at}`} style={styles.pageLine}>• {momentText(m, pg.buddy?.name ?? 'Your sprite')}</Text>
              ))}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}

function StarMark() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Path d="M12 2l3 7 7 .6-5.3 4.6L18.5 21 12 17.3 5.5 21l1.8-6.8L2 9.6 9 9z" fill="#FFFFFF" />
    </Svg>
  );
}

export function FlagIcon() {
  return (
    <Svg width={26} height={26} viewBox="0 0 24 24">
      <Rect x={5} y={3} width={2.4} height={19} rx={1.2} fill="#8A5A2B" />
      <Path d="M7.4 4h11l-3 4 3 4h-11z" fill="#5BC59A" stroke="#2E8A62" strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, borderWidth: 1, borderColor: colors.line, padding: 14, gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  art: { width: 56, height: 56, borderRadius: 14, backgroundColor: '#E6F2FF', alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 16, fontWeight: '900', color: colors.ink },
  sub: { fontSize: 12, fontWeight: '700', color: colors.muted, lineHeight: 17 },
  link: { fontSize: 14, fontWeight: '900', color: '#7C5CE0' },
  stops: { height: 62, marginTop: 6, marginHorizontal: 18, marginRight: 22 },
  stopLine: { position: 'absolute', left: 0, right: 0, top: 18, height: 6, borderRadius: 3, backgroundColor: '#E6EEEA' },
  stopLineOn: { position: 'absolute', left: 0, top: 18, height: 6, borderRadius: 3, backgroundColor: colors.mint },
  stopWrap: { position: 'absolute', top: 0, marginLeft: -21, alignItems: 'center', width: 42 },
  stop: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: '#DCE7E2', alignItems: 'center', justifyContent: 'center' },
  stopOn: { backgroundColor: colors.mint, borderColor: colors.mint },
  stopText: { fontSize: 10, fontWeight: '900', color: colors.ink, marginTop: -1 },
  stopLbl: { fontSize: 10, fontWeight: '800', color: colors.muted, marginTop: 3 },
  chips: { flexDirection: 'row', gap: 6, marginTop: 2 },
  chip: { flex: 1, borderRadius: 12, paddingVertical: 9, alignItems: 'center', borderWidth: 2, borderColor: 'transparent' },
  chipOn: { borderColor: colors.ink },
  chipText: { fontSize: 13, fontWeight: '900', color: colors.ink },
  screen: { backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingBottom: 6 },
  headTitle: { fontSize: 24, fontWeight: '900', color: colors.ink },
  stickers: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  sticker: { width: '31%', flexGrow: 1, backgroundColor: '#F4F7F6', borderRadius: 14, padding: 8, alignItems: 'center', gap: 3 },
  stickerOn: { backgroundColor: '#FFF4D6' },
  stickerDot: { width: 30, height: 30, borderRadius: 15, backgroundColor: '#E1E8E5', alignItems: 'center', justifyContent: 'center' },
  stickerLbl: { fontSize: 11, fontWeight: '900', color: colors.ink, textAlign: 'center' },
  stickerSub: { fontSize: 10, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  page: { backgroundColor: '#FFFDF6', borderRadius: 16, padding: 12, gap: 6, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 0, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
  pageTop: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 12, padding: 8 },
  pageLine: { fontSize: 13, fontWeight: '700', color: colors.ink, lineHeight: 19 },
});
