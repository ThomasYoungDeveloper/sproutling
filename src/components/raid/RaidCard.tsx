import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, Pressable, StyleSheet, View } from 'react-native';
import { FROST_EGG_ART } from '../eggArt';
import { Text } from '../ScaledText';
import { buzz, PopIn } from '../fx';
import { Button } from '../ui';
import { useOverlay } from '../Overlay';
import { useGame } from '../../state/GameContext';
import { useRaid } from '../../lib/raid';
import * as A from '../../game/actions';
import { FORMS, RAID_FALLBACK, RAID_ID, RAID_TITLE, attacksReady, formFor, freedCount, isTierUpgrade, stepsToFree, upgradeTitanEgg, addTitanEgg, type EggTier } from '../../game/raid';
import { BossReveal, BossShift } from './BossMoments';
import { IceShatter, SpriteFreed, StormIntro } from './StoryMoments';
import * as G from '../../game/garden';
import { ColdWind, FrozenTitan, TitanArt } from './RaidArt';
import RaidScreen from './RaidScreen';
import { localDayKey } from '../../game/raidDates';

const fmt = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

/** The raid's spot on Home: the teaser before it starts, then the one thing to do right now. */
export default function RaidCard() {
  const raid = useRaid();
  const overlay = useOverlay();
  const { state } = useGame();
  if (!raid) return null;
  const { st, phase, daySteps } = raid;
  if (phase === 'before') return null;
  // Once your Frost Egg is in your basket the event card has done its job, so it goes away
  // (and a few days after the event it goes for everyone).
  const claimed = !!state.eventEggs?.[RAID_ID] || !!raid.local.eggAdded;
  if ((phase === 'over' || phase === 'fallen') && (claimed || Date.now() > Date.parse('2026-12-23T05:00:00Z'))) return null;

  const open = () => {
    buzz('light');
    if (phase === 'teaser') overlay.open(<TeaserWindow onClose={overlay.close} />);
    else overlay.open(<RaidScreen onClose={overlay.close} />);
  };

  if (phase === 'teaser') {
    return (
      <PopIn>
        <Pressable onPress={open} style={({ pressed }) => [styles.card, styles.mystCard, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel="Something is coming">
          <View style={styles.art}><ColdWind size={58} /></View>
          <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
            <Text style={styles.mystLine} numberOfLines={2}>{whisper()}</Text>
            <Countdown to={st?.startsAt ?? RAID_FALLBACK.startsAt} small />
          </View>
        </Pressable>
      </PopIn>
    );
  }

  let kicker = 'HOLIDAY EVENT';
  let title = RAID_TITLE;
  let line = '';
  let pct: number | null = null;
  if (phase === 'ice' && st) {
    // Your part: how many of your garden sprites you've freed, and the next one.
    const mine = Math.max(st.me?.steps ?? 0, 0);
    const garden = G.gardenPets(state).length;
    const freed = Math.min(garden, freedCount(mine));
    title = 'Save your garden';
    line = garden > 0 && freed < garden
      ? `${freed} of ${garden} sprites free · next one in ${fmt(stepsToFree(mine))} steps`
      : 'Your sprites are free! Help everyone break the frost.';
    pct = (st.iceMax - st.iceDmg) / st.iceMax;
  } else if (phase === 'fight' && st) {
    title = FORMS[formFor(st.bossDmg, st.bossMax)].name;
    const ready = attacksReady(st.me, daySteps);
    line = ready > 0 ? `${ready} ${ready === 1 ? 'attack' : 'attacks'} ready. Battle it together!` : 'Walk 2,000 steps for your next attack';
    pct = (st.bossMax - st.bossDmg) / st.bossMax;
  } else if (phase === 'fallen' || phase === 'over') {
    kicker = phase === 'fallen' ? 'YOU DID IT' : 'THE RAID IS OVER';
    title = phase === 'fallen' ? 'It fell!' : RAID_TITLE;
    line = raid.local.eggAdded ? 'Your Frost Egg is in your basket' : 'Claim your Frost Egg';
  }

  return (
    <PopIn>
      <Pressable onPress={open} style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel={`${title}. ${line}`}>
        <View style={styles.art}>
          {phase === 'fight' || phase === 'fallen' || phase === 'over' ? <TitanArt size={76} form={st ? formFor(st.bossDmg, st.bossMax) : 'frost'} /> : <ColdWind size={58} />}
        </View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <View style={styles.kickRow}>
            <Text style={styles.kicker} numberOfLines={1}>{kicker}</Text>
            {phase === 'ice' || phase === 'fight' ? <Text style={styles.xp}>2X XP</Text> : null}
          </View>
          <Text style={styles.title} numberOfLines={1}>{title}</Text>
          {line ? <Text style={styles.line} numberOfLines={2}>{line}</Text> : null}
          {pct != null ? <View style={styles.barBg}><View style={[styles.barFill, { width: `${pct * 100}%`, backgroundColor: phase === 'ice' ? '#8FC8FF' : '#3B7DD8' }]} /></View> : null}
        </View>
        <Text style={styles.go}>›</Text>
      </Pressable>
    </PopIn>
  );
}

/** The line shown with the countdown. Never says what's coming. */
const WHISPERS = ['There’s a chill in the air...'];
function whisper() {
  const d = Math.floor(Date.now() / 86_400_000);
  return WHISPERS[d % WHISPERS.length];
}

/** One digit box: a soft icy flash and a little bump every time its number changes. */
function CdBox({ n, label, small }: { n: number; label: string; small?: boolean }) {
  const flash = useRef(new Animated.Value(0)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    flash.setValue(1);
    Animated.timing(flash, { toValue: 0, duration: 650, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  }, [n, flash]);
  return (
    <Animated.View style={[styles.cdBox, small && styles.cdBoxSmall, { transform: [{ scale: flash.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) }] }]}>
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.cdFlash, { opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.45] }) }]} />
      <Text style={[styles.cdNum, small && styles.cdNumSmall]}>{String(n).padStart(2, '0')}</Text>
      <Text style={[styles.cdLabel, small && { fontSize: 8.5 }]}>{label}</Text>
    </Animated.View>
  );
}

/** Ticking days / hours / minutes / seconds until `to`, with a frosty shimmer sweeping across now and then. */
export function Countdown({ to, small }: { to: string; small?: boolean }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const sweep = useRef(new Animated.Value(0)).current;
  const [rowW, setRowW] = useState(0);
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.delay(2600),
      Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(sweep, { toValue: 0, duration: 0, useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [sweep]);
  const left = Math.max(0, Date.parse(to) - now);
  const parts: [number, string][] = [
    [Math.floor(left / 86_400_000), 'DAYS'], [Math.floor(left / 3_600_000) % 24, 'HRS'],
    [Math.floor(left / 60_000) % 60, 'MIN'], [Math.floor(left / 1000) % 60, 'SEC'],
  ];
  return (
    <View onLayout={(e) => setRowW(e.nativeEvent.layout.width)} style={[styles.cdRow, small && { gap: 5 }]} accessibilityLabel={`${parts[0][0]} days ${parts[1][0]} hours ${parts[2][0]} minutes`}>
      {parts.map(([n, l]) => <CdBox key={l} n={n} label={l} small={small} />)}
      {rowW > 0 ? (
        <Animated.View pointerEvents="none" style={[styles.cdSweep, { transform: [{ translateX: sweep.interpolate({ inputRange: [0, 1], outputRange: [-60, rowW + 20] }) }, { skewX: '-20deg' }] }]} />
      ) : null}
    </View>
  );
}

/** Shown once a day before the event (for everyone, notifications or not). */
export function TeaserWindow({ onClose }: { onClose: () => void }) {
  const raid = useRaid();
  const to = raid?.st?.startsAt ?? RAID_FALLBACK.startsAt;
  return (
    <View style={[styles.dim, { backgroundColor: 'rgba(8,14,32,0.82)' }]}>
      <View style={[styles.window, styles.mystWindow]}>
        <View style={{ alignItems: 'center', marginVertical: 8 }}><ColdWind size={150} /></View>
        <Text style={styles.mystTitle}>{whisper()}</Text>
        <Countdown to={to} />
        <Button primary label="I’ll be ready" onPress={onClose} style={{ alignSelf: 'stretch', marginTop: 10 }} />
      </View>
    </View>
  );
}

/** The "it's here" card, shown the first time the app opens during the event. */
export function RaidNews({ onGo, onClose }: { onGo: () => void; onClose: () => void }) {
  return (
    <View style={styles.dim}>
      <View style={styles.window}>
        <View style={styles.newsRow}>
          <Text style={styles.newsTag}>HAPPENING NOW</Text>
          <Text style={styles.xp}>2X XP</Text>
        </View>
        <View style={{ alignItems: 'center', marginVertical: 6 }}><FrozenTitan size={130} /></View>
        <Text style={styles.winKicker}>HOLIDAY EVENT</Text>
        <Text style={styles.winTitle}>{RAID_TITLE}</Text>
        <Text style={styles.winWhen}>Wed Dec 16 to Sun Dec 20</Text>
        <Text style={styles.winBody}>The storm froze every garden. Walk with your sprites to break them free, and break the frost together.</Text>
        <View style={styles.goal}>
          <Text style={styles.goalKicker}>EVERY TRAINER, TOGETHER</Text>
          <Text style={styles.goalText}>Walk together to break the ice.</Text>
        </View>
        <Button primary label="Join the raid" onPress={onGo} style={{ alignSelf: 'stretch' }} />
        <Pressable onPress={onClose} style={styles.later} accessibilityRole="button"><Text style={styles.laterText}>Later</Text></Pressable>
      </View>
    </View>
  );
}

/** Opens the right raid window once per app open: teaser, news, the ice-break reveal, or your strike. */
export function RaidGate() {
  const raid = useRaid();
  const overlay = useOverlay();
  const { state, apply } = useGame();
  const done = useRef(false);
  // After the event: if your Frost Egg's tier went up on the server, swap in the better egg (once).
  const upgrading = useRef(false);
  useEffect(() => {
    if (!raid?.st || upgrading.current) return;
    const { phase, local, setLocal, claimEgg } = raid;
    const had = state.eventEggs?.[RAID_ID];
    if ((phase !== 'fallen' && phase !== 'over') || local.upgradeChecked) return;
    upgrading.current = true;
    claimEgg().then((tier) => {
      if (!tier) { upgrading.current = false; return; }
      setLocal((l) => ({ ...l, upgradeChecked: true, eggAdded: tier !== 'none' ? true : l.eggAdded }));
      // Never claimed: hand over the Frost Egg now (everyone who helped gets one).
      if (!had) {
        if (tier !== 'none') {
          apply((s) => (s.eventEggs?.[RAID_ID] ? s : addTitanEgg(s, tier as EggTier)));
          buzz('success', 'chest');
          overlay.open(<EggUpgrade tier={tier} fresh onClose={overlay.close} />);
        }
        return;
      }
      if (tier !== 'none' && isTierUpgrade(had, tier)) {
        apply((s) => upgradeTitanEgg(s, tier as EggTier));
        buzz('success', 'chest');
        overlay.open(<EggUpgrade tier={tier} onClose={overlay.close} />);
      }
    });
  }, [raid?.st, raid?.phase]);
  useEffect(() => {
    if (!raid || done.current || !raid.st) return;
    const { phase, local, setLocal } = raid;
    const today = A.todayKey(state) || localDayKey();
    const openRaid = () => overlay.open(<RaidScreen onClose={overlay.close} />);
    if (phase === 'teaser' && local.teaserDay !== today) {
      done.current = true;
      setLocal((l) => ({ ...l, teaserDay: today }));
      overlay.open(<TeaserWindow onClose={overlay.close} />);
    } else if (phase === 'ice' && !local.newsShown) {
      // The storm hits: the blizzard, then your garden freezes underneath it.
      done.current = true;
      setLocal((l) => ({ ...l, newsShown: true, breakShown: false, freedSeen: freedCount(raid.st?.me?.steps ?? 0) }));
      overlay.open(<StormIntro onGo={() => { overlay.close(); openRaid(); }} onClose={overlay.close} />);
    } else if (phase === 'fight' && (!local.breakShown || !local.newsShown)) {
      // Everyone broke the frost: the ice shatters, then the thing that froze it steps out of the storm.
      done.current = true;
      const form = formFor(raid.st.bossDmg, raid.st.bossMax);
      setLocal((l) => ({ ...l, newsShown: true, breakShown: true, formSeen: form }));
      overlay.open(<IceShatter onDone={() => { overlay.close(); overlay.open(<BossReveal form={form} onGo={() => { overlay.close(); openRaid(); }} />); }} />);
    } else if ((phase === 'ice' || phase === 'fight') && local.strikeDmg > 0) {
      done.current = true;
      openRaid();
    }
  }, [raid?.st, raid?.phase]);
  // Your own steps freed another of your garden sprites from the ice: celebrate it (once each).
  const freed = raid?.st && raid.phase === 'ice' ? freedCount(Math.max(raid.st.me?.steps ?? 0, 0)) : null;
  useEffect(() => {
    if (!raid || freed == null || !raid.local.newsShown) return;
    const seen = raid.local.freedSeen ?? 0;
    if (freed <= seen) return;
    const garden = G.gardenPets(state);
    raid.setLocal((l) => ({ ...l, freedSeen: freed }));
    const pet = garden[seen];
    if (!pet) return;
    const more = Math.max(0, Math.min(garden.length, freed) - seen - 1);
    overlay.open(<SpriteFreed pet={pet} more={more} onClose={overlay.close} />);
  }, [freed, raid?.local.newsShown]); // eslint-disable-line react-hooks/exhaustive-deps
  // The boss changed form since this phone last saw it: play the change (once), even mid-session.
  const form = raid?.st && raid.phase === 'fight' ? formFor(raid.st.bossDmg, raid.st.bossMax) : null;
  useEffect(() => {
    if (!raid || !form || !raid.local.breakShown) return;
    const seen = raid.local.formSeen ?? 'frost';
    if (seen === form) return;
    raid.setLocal((l) => ({ ...l, formSeen: form }));
    overlay.open(<BossShift from={seen} to={form} onGo={() => { overlay.close(); overlay.open(<RaidScreen onClose={overlay.close} />); }} />);
  }, [form, raid?.local.breakShown]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

function EggUpgrade({ tier, fresh, onClose }: { tier: string; fresh?: boolean; onClose: () => void }) {
  const name = tier[0].toUpperCase() + tier.slice(1);
  return (
    <View style={styles.upBackdrop}>
      <PopIn>
        <View style={styles.upCard}>
          <Image source={FROST_EGG_ART[tier] ?? FROST_EGG_ART.bronze} style={{ width: 120, height: 120 }} resizeMode="contain" />
          <Text style={styles.upKicker}>{fresh ? 'THANKS FOR HELPING' : 'A GIFT FOR YOUR TEAM'}</Text>
          <Text style={styles.upTitle}>{fresh ? `A ${name} Frost Egg for you!` : `Your Frost Egg is now ${name}!`}</Text>
          <Text style={styles.upBody}>{fresh ? 'You helped bring it down. It’s waiting in your egg basket.' : 'You hit it harder than anyone. It’s waiting in your egg basket.'}</Text>
          <Button primary label="Yay!" onPress={onClose} style={{ alignSelf: 'stretch' }} />
        </View>
      </PopIn>
    </View>
  );
}

const styles = StyleSheet.create({
  upBackdrop: { flex: 1, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(16,24,48,0.7)', padding: 24 },
  upCard: { width: '100%', maxWidth: 380, backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, gap: 8, alignItems: 'center' },
  upKicker: { fontSize: 12, fontWeight: '900', letterSpacing: 1.5, color: '#B07A00' },
  upTitle: { fontSize: 22, fontWeight: '900', color: '#1B2E5A', textAlign: 'center' },
  upBody: { fontSize: 14.5, fontWeight: '700', color: '#3C4A63', textAlign: 'center', marginBottom: 6 },
  mystCard: { backgroundColor: '#142342', borderColor: '#5E8FD0', shadowColor: '#0A1428' },
  mystLine: { fontSize: 14.5, fontWeight: '900', color: '#DCEBFF' },
  mystWindow: { backgroundColor: '#142342', borderWidth: 2, borderColor: '#5E8FD0' },
  mystTitle: { fontSize: 22, fontWeight: '900', color: '#FFFFFF', textAlign: 'center', marginBottom: 6 },
  cdRow: { flexDirection: 'row', gap: 8, justifyContent: 'center', overflow: 'hidden', borderRadius: 12 },
  cdFlash: { backgroundColor: '#CFF0FF', borderRadius: 12 },
  cdSweep: { position: 'absolute', top: 0, bottom: 0, left: 0, width: 34, backgroundColor: 'rgba(220,245,255,0.28)' },
  cdBox: { overflow: 'hidden', minWidth: 62, flexShrink: 1, alignItems: 'center', backgroundColor: 'rgba(143,200,255,0.12)', borderWidth: 1.5, borderColor: 'rgba(143,200,255,0.45)', borderRadius: 12, paddingVertical: 6, paddingHorizontal: 4 },
  cdBoxSmall: { minWidth: 0, flex: 1, borderRadius: 9, paddingVertical: 3 },
  cdNum: { fontSize: 28, fontWeight: '900', color: '#FFFFFF', fontVariant: ['tabular-nums'] },
  cdNumSmall: { fontSize: 17 },
  cdLabel: { fontSize: 10, fontWeight: '900', color: '#8FC8FF', letterSpacing: 1 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#DDF0FF', borderRadius: 20, borderWidth: 2, borderColor: '#FFFFFF', padding: 10, shadowColor: '#7FB3E0', shadowOpacity: 0.5, shadowRadius: 0, shadowOffset: { width: 0, height: 4 } },
  art: { width: 80, height: 70, alignItems: 'center', justifyContent: 'center' },
  kickRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  kicker: { fontSize: 11, fontWeight: '900', color: '#7B4FD0', letterSpacing: 0.5, flexShrink: 1 },
  xp: { backgroundColor: '#E5A800', color: '#2A1E00', fontSize: 10.5, fontWeight: '900', borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2, overflow: 'hidden' },
  title: { fontSize: 18, fontWeight: '900', color: '#1B2E5A' },
  line: { fontSize: 12.5, fontWeight: '700', color: '#3D5578' },
  barBg: { height: 8, borderRadius: 4, backgroundColor: '#FFFFFF', overflow: 'hidden', marginTop: 2 },
  barFill: { height: '100%' },
  go: { fontSize: 26, fontWeight: '800', color: '#3D5578' },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,30,60,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  window: { width: '100%', maxWidth: 380, backgroundColor: '#F2FAFF', borderRadius: 26, padding: 18, gap: 6, alignItems: 'center' },
  winKicker: { fontSize: 12, fontWeight: '900', color: '#7B4FD0', letterSpacing: 2, textAlign: 'center' },
  winTitle: { fontSize: 24, fontWeight: '900', color: '#1B2E5A', textAlign: 'center' },
  winBody: { fontSize: 14, fontWeight: '700', color: '#3D5578', textAlign: 'center' },
  winWhen: { fontSize: 13, fontWeight: '900', color: '#3B7DD8', textAlign: 'center', marginBottom: 6 },
  newsRow: { flexDirection: 'row', justifyContent: 'space-between', alignSelf: 'stretch' },
  newsTag: { backgroundColor: '#D62839', color: '#FFFFFF', fontSize: 11.5, fontWeight: '900', borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3, overflow: 'hidden' },
  goal: { alignSelf: 'stretch', backgroundColor: '#E2F0FF', borderRadius: 14, padding: 10, marginVertical: 6 },
  goalKicker: { fontSize: 11, fontWeight: '900', color: '#7B4FD0', letterSpacing: 0.5 },
  goalText: { fontSize: 15, fontWeight: '900', color: '#1B2E5A' },
  later: { minHeight: 40, justifyContent: 'center' },
  laterText: { fontSize: 13.5, fontWeight: '800', color: '#6C7A90' },
  revealKicker: { color: '#BFF4FF', fontSize: 16, fontWeight: '900', letterSpacing: 2 },
  revealSmall: { color: '#BFF4FF', fontSize: 12, fontWeight: '900', letterSpacing: 3 },
  revealName: { color: '#FFFFFF', fontSize: 32, fontWeight: '900', textAlign: 'center' },
  revealBody: { color: '#DDEBFF', fontSize: 14, fontWeight: '700', textAlign: 'center', marginBottom: 8 },
});
