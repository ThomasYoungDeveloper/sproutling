import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../ScaledText';
import { Button } from '../ui';
import { buzz } from '../fx';
import { useScreenSize } from '../../lib/screenSize';
import { useGame } from '../../state/GameContext';
import { useRaid, frostbitten, frostbiteLeft } from '../../lib/raid';
import * as A from '../../game/actions';
import { defaultTeam, ELEMENT_LABEL, ELEMENT_COLOR } from '../../game/battle';
import {
  FORMS, EGG_TIERS, RAID_ID, RAID_TITLE, attacksReady, stepsToNextAttack, tierFor, formFor, formWeakTo, addTitanEgg, freedCount, stepsToFree, type EggTier, type FormId,
} from '../../game/raid';
import { ElementRain, FrozenTitan, Snow, TitanArt } from './RaidArt';
import RaidTurnScreen from './RaidTurnScreen';
import PetSprite from '../PetSprite';
import { SPECIES_BY_ID } from '../../game/species';
import * as G from '../../game/garden';

const fmt = (n: number) => Math.max(0, Math.round(n)).toLocaleString('en-US');

export default function RaidScreen({ onClose }: { onClose: () => void }) {
  const raid = useRaid();
  const { state, apply } = useGame();
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const [turn, setTurn] = useState(false);
  const [strike, setStrike] = useState(() => (raid?.local.strikeDmg ?? 0) > 0);
  const [eggMsg, setEggMsg] = useState<string | null>(null);

  useEffect(() => {
    raid?.setLive(true);
    return () => {
      raid?.setLive(false);
      raid?.setLocal((l) => ({ ...l, seenAt: new Date().toISOString() }));
    };
  }, []);

  if (!raid) return null;
  const { st, phase, local, daySteps } = raid;
  const dayKey = A.todayKey(state);
  const W = Math.min(width, 520);
  const art = Math.min(W - 40, height * 0.36, 360);

  if (turn && st) {
    // The sprites you saved from the ice (your garden team) fight first; your battle team fills any gaps.
    const ids = [...G.gardenPets(state).map((p) => p.id), ...defaultTeam(state)].filter((id, i, a) => a.indexOf(id) === i);
    const bitten = frostbitten(local, dayKey, daySteps);
    const pets = ids.map((id) => state.pets.find((p) => p.id === id)).filter(Boolean) as typeof state.pets;
    const struck = !!st.me?.struckAt && st.me.struckAt !== local.struckSeen;
    return (
      <RaidTurnScreen
        pets={pets}
        frostbitten={bitten}
        struck={struck}
        form={formFor(st.bossDmg, st.bossMax)}
        bossLeft={st.bossMax - st.bossDmg}
        bossMax={st.bossMax}
        onDone={async (dmg, knocked) => {
          raid.setLocal((l) => ({
            ...l,
            struckSeen: st.me?.struckAt ?? l.struckSeen,
            frostbite: { ...l.frostbite, ...Object.fromEntries(knocked.map((id) => [id, { day: dayKey, steps: daySteps }])) },
          }));
          const r = await raid.attack(dmg);
          return r;
        }}
        onClose={() => setTurn(false)}
      />
    );
  }

  const iceLeft = st ? st.iceMax - st.iceDmg : 1;
  const bossLeft = st ? st.bossMax - st.bossDmg : 1;
  const icePct = st ? iceLeft / st.iceMax : 1;
  const bossPct = st ? bossLeft / st.bossMax : 1;
  const ready = attacksReady(st?.me ?? null, daySteps);
  const toNext = stepsToNextAttack(Math.max(daySteps, st?.me?.daySteps ?? 0));
  const myTier = tierFor(st?.me?.steps ?? 0, st?.me?.attacksUsed ?? 0);
  const form = st ? formFor(st.bossDmg, st.bossMax) : 'frost';
  const weakList = formWeakTo(form);
  const bitten = frostbitten(local, dayKey, daySteps);
  const recentStrike = st?.me?.struckAt && Date.now() - Date.parse(st.me.struckAt) < 12 * 3600_000;
  const iceSteps = st ? st.iceMax * st.stepsPerDmg : 0;
  // Your part: your garden sprites, freed one by one by your own event steps (all free once the frost breaks).
  const garden = G.gardenPets(state);
  const myEventSteps = Math.max(st?.me?.steps ?? 0, 0);
  const freedNow = phase === 'ice' ? Math.min(garden.length, freedCount(myEventSteps)) : garden.length;
  const iceDoneSteps = st ? st.iceDmg * st.stepsPerDmg : 0;

  const claim = async () => {
    buzz('medium');
    const tier = await raid.claimEgg();
    if (!tier) return setEggMsg('Couldn’t reach the server. Try again in a moment.');
    if (tier === 'none') return setEggMsg('You needed 5,000 event steps for a Frost Egg. Thanks for helping!');
    // One Frost Egg per player: skip if this game already got it (even after a reinstall, via the cloud save).
    if (!local.eggAdded) {
      apply((s) => (s.eventEggs?.[RAID_ID] ? s : addTitanEgg(s, tier as EggTier)));
      raid.setLocal((l) => ({ ...l, eggAdded: true }));
    }
    setEggMsg(`Your ${tier[0].toUpperCase() + tier.slice(1)} Frost Egg is in your egg basket. Walk to hatch it!`);
  };

  const bg = phase === 'fight' ? ['#5F8FD0', '#BFE0FF'] : phase === 'fallen' || phase === 'over' ? ['#3B4FA8', '#1B2E5A'] : ['#BFE3FF', '#EAF6FF'];

  return (
    <View style={[styles.root, { backgroundColor: bg[1] }]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: bg[0], opacity: 0.6, bottom: '45%' }]} />
      <Snow width={width} height={height} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false}>
        <View style={[styles.col, { width: W }]}>
          <View style={styles.top}>
            <Pressable onPress={onClose} style={styles.close} accessibilityRole="button" accessibilityLabel="Close the raid">
              <Text style={[styles.closeText, (phase === 'fallen' || phase === 'over') && { color: '#FFFFFF' }]}>‹ Back</Text>
            </Pressable>
            {phase === 'ice' || phase === 'fight' ? (
              <View style={styles.chips}>
                {st?.weak ? <Chip text="It’s weakening!" bg="#2EB88A" /> : null}
                <Chip text="2X XP" bg="#E5A800" />
              </View>
            ) : null}
          </View>

          {strike && st ? (
            <Strike
              steps={local.strikeSteps}
              dmg={local.strikeDmg}
              phase={phase}
              left={phase === 'ice' ? iceLeft : bossLeft}
              max={phase === 'ice' ? st.iceMax : st.bossMax}
              away={st.away}
              awayN={st.awayN}
              form={form}
              onDone={() => {
                setStrike(false);
                raid.setLocal((l) => ({ ...l, strikeSteps: 0, strikeDmg: 0 }));
              }}
            />
          ) : (
            <>
              {phase === 'ice' || phase === 'teaser' || phase === 'before' ? (
                <>
                  <Text style={styles.title}>{phase === 'ice' ? 'Save your garden' : RAID_TITLE}</Text>
                  <Objective
                    label="RIGHT NOW"
                    text="Break the ice and save your sprites"
                    sub={`Your steps free your own sprites. Everyone together breaks the whole frost.`}
                    pct={Math.min(1, garden.length ? freedNow / garden.length : 1)}
                    ice
                  />
                  {garden.length ? (
                    <View style={styles.card}>
                      <Text style={styles.cardKicker}>YOUR TEAM</Text>
                      <View style={styles.teamRow}>
                        {garden.slice(0, 6).map((p, i) => {
                          const free = i < freedNow;
                          return (
                            <View key={p.id} style={[styles.teamCell, free ? styles.teamFree : styles.teamIced]}>
                              <View style={{ opacity: free ? 1 : 0.55 }}><PetSprite species={SPECIES_BY_ID[p.speciesId]} stage="adult" size={44} skin={p.skin} shiny={p.shiny} rays={false} noShadow /></View>
                              {!free ? <View pointerEvents="none" style={styles.teamIce} /> : null}
                              <Text style={[styles.teamTag, { color: free ? '#1F8A64' : '#3B7DD8' }]} numberOfLines={1}>{free ? 'FREE!' : 'FROZEN'}</Text>
                            </View>
                          );
                        })}
                      </View>
                      <Text style={styles.small}>
                        {freedNow >= garden.length
                          ? 'Your whole team is free! Keep walking to help everyone break the frost.'
                          : `${freedNow > 0 ? `${garden[0].nickname}${freedNow > 1 ? ` and ${freedNow - 1} more are` : ' is'} free and chipping the ice with you. ` : ''}${fmt(stepsToFree(myEventSteps))} more steps frees ${garden[freedNow].nickname}.`}
                      </Text>
                    </View>
                  ) : null}
                  <View style={styles.card}>
                    <Text style={styles.cardKicker}>EVERYONE TOGETHER</Text>
                    <Bar pct={1 - icePct} color="#7B4FD0" h={12} />
                    <Text style={styles.small}>The frost is {Math.round((1 - icePct) * 100)}% cracked · {st?.players ?? 0} trainers. When it breaks, every garden breaks free.</Text>
                    {st ? (
                      <>
                        <Row l="Today’s team goal" r={`${fmt(st.todaySteps)} / ${fmt(st.dailyGoal)}`} />
                        <Bar pct={Math.min(1, st.todaySteps / st.dailyGoal)} color="#2EB88A" h={10} />
                        <Text style={styles.warn}>{st.todaySteps >= st.dailyGoal ? 'Goal done. The ice can’t grow back tonight!' : 'Miss it and the frost grows back a little overnight.'}</Text>
                      </>
                    ) : null}
                  </View>
                  <View style={styles.pair}>
                    <Stat label="YOUR STEPS TODAY" value={fmt(Math.max(daySteps, st?.me?.daySteps ?? 0))} color="#2EB88A" />
                    <Stat label="ATTACKS READY" value={`${ready}`} color="#7B4FD0" />
                  </View>
                  <Text style={styles.hint}>Walk to earn attacks: 1 free a day, +1 every 2,000 steps. They save up for later.</Text>
                </>
              ) : phase === 'fight' ? (
                <>
                  <View style={{ alignItems: 'center' }}>
                    <TitanArt size={Math.min(W, art * 1.2)} form={form} />
                    <ElementRain form={form} width={Math.min(W, art * 1.2)} height={Math.min(W, art * 1.2)} count={16} />
                    <View style={styles.nameTag}>
                      <Text style={styles.name}>{FORMS[form].name.toUpperCase()}</Text>
                    </View>
                  </View>
                  <View style={styles.chipRow}>
                    {weakList.map((e) => <Chip key={e} text={`Weak to ${ELEMENT_LABEL[e]}`} bg={ELEMENT_COLOR[e]} />)}
                  </View>
                  <Objective label="RIGHT NOW" text="Battle it together to wear it down" sub={`${Math.ceil(bossPct * 100)}% of its health left · ${st?.players ?? 0} trainers fighting`} pct={1 - bossPct} />
                  {recentStrike ? (
                    <View style={styles.strikeNote}>
                      <Text style={styles.strikeTag}>IT FIGHTS BACK</Text>
                      <Text style={styles.small}>It struck your team. Your sprites start your next turn a little hurt.</Text>
                    </View>
                  ) : null}
                  {bitten.map((id) => {
                    const p = state.pets.find((x) => x.id === id);
                    return p ? (
                      <View key={id} style={styles.bite}>
                        <Text style={styles.biteText}>{p.nickname} has Frostbite: walk {fmt(frostbiteLeft(local, id, dayKey, daySteps))} more steps to heal.</Text>
                      </View>
                    ) : null;
                  })}
                  <Button primary label={ready > 0 ? 'Attack!' : 'No attacks ready'} disabled={ready <= 0} onPress={() => { buzz('medium'); setTurn(true); }} style={{ alignSelf: 'stretch' }} />
                  <Text style={styles.hintCenter}>{ready > 0 ? `${ready} ${ready === 1 ? 'attack' : 'attacks'} ready` : 'Walk to earn your next attack'}{toNext ? ` · next one in ${fmt(toNext)} steps` : ''}</Text>
                </>
              ) : (
                <>
                  <Text style={[styles.title, { color: '#FFFFFF' }]}>{phase === 'fallen' ? 'It fell!' : 'The raid is over'}</Text>
                  <View style={{ alignItems: 'center' }}><TitanArt size={Math.min(W * 0.7, art)} form={form} /></View>
                  <View style={styles.card}>
                    <Text style={styles.kicker}>EVERY TITAN EGG HATCHES IN</Text>
                    <Text style={styles.cardTitle}>the limited Glacier skin</Text>
                    <Text style={styles.small}>Only from this event. It never comes back.</Text>
                    <View style={{ gap: 6, marginTop: 8 }}>
                      {EGG_TIERS.map((t) => (
                        <View key={t.tier} style={[styles.tier, { backgroundColor: t.tier === 'gold' ? '#FFD54A' : t.tier === 'silver' ? '#D4DEE8' : '#E2B07A' }, myTier === t.tier && styles.tierOn]}>
                          <Text style={styles.tierName}>{t.label}</Text>
                          <Text style={styles.tierHow}>{fmt(t.steps)} steps{t.attacks ? ` + ${t.attacks} attacks` : ''}</Text>
                          <Text style={styles.tierPrize}>{t.prize}</Text>
                        </View>
                      ))}
                    </View>
                  </View>
                  {eggMsg ? <Text style={[styles.hintCenter, { color: '#FFFFFF' }]}>{eggMsg}</Text> : <Button primary label="Claim your Frost Egg" onPress={claim} style={{ alignSelf: 'stretch' }} />}
                </>
              )}

              {(phase === 'ice' || phase === 'fight') && st ? (
                <>
                  <View style={styles.card}>
                    <Row l="YOUR DAMAGE SO FAR" r={fmt(st.me?.dmg ?? 0)} kicker />
                    <Text style={styles.small}>Event steps {fmt(st.me?.steps ?? 0)} · attacks used {st.me?.attacksUsed ?? 0}{myTier ? ` · on track for a ${myTier[0].toUpperCase() + myTier.slice(1)} Frost Egg` : ' · 5,000 steps earns a Frost Egg'}</Text>
                  </View>
                  {st.top.length ? (
                    <View style={styles.card}>
                      <Text style={styles.kicker}>TOP HITTERS</Text>
                      {st.top.map((t, i) => (
                        <Row key={i} l={`${i + 1}  ${t.me ? 'You' : t.name}`} r={fmt(t.dmg)} strong={t.me} />
                      ))}
                    </View>
                  ) : null}
                  {st.feed.length ? (
                    <View style={styles.card}>
                      <View style={styles.liveRow}><Text style={styles.kicker}>LIVE</Text><View style={styles.liveDot} /></View>
                      {st.feed.slice(0, 6).map((f, i) => (
                        <Text key={i} style={styles.feed} numberOfLines={1}>
                          {f.me ? 'You' : f.name} {f.kind === 'steps' ? 'walked' : 'attacked'} for {fmt(f.dmg)}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </>
              ) : null}
            </>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

/** Your steps since last time fly at the boss: count up, hits land, the bar drops. Then everyone else's. */
function Strike({ steps, dmg, phase, left, max, away, awayN, form, onDone }: { steps: number; dmg: number; phase: string; left: number; max: number; away: number; awayN: number; form: FormId; onDone: () => void }) {
  const count = useRef(new Animated.Value(0)).current;
  const bar = useRef(new Animated.Value(Math.min(1, (left + dmg + away) / max))).current;
  const [shown, setShown] = useState(0);
  const [stage, setStage] = useState<'count' | 'mine' | 'away'>('count');
  // The number of hit pops is fixed when the screen opens. dmg can change after that (the server
  // answers late), and a longer list than there are animations would crash.
  const popN = useRef(Math.min(6, Math.max(2, Math.round(dmg / 40)))).current;
  const popAnim = useRef(Array.from({ length: popN }, () => new Animated.Value(0))).current;
  const pops = useMemo(() => Array.from({ length: popN }, (_, i) => ({ x: 20 + ((i * 37) % 60), y: 10 + ((i * 23) % 50), v: Math.max(1, Math.round(dmg / popN)) })), [dmg, popN]);
  useEffect(() => {
    const id = count.addListener(({ value }) => setShown(Math.round(value)));
    buzz('light');
    Animated.timing(count, { toValue: steps, duration: 1100, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
      setStage('mine');
      buzz('heavy');
      Animated.stagger(140, popAnim.map((a) => Animated.timing(a, { toValue: 1, duration: 700, useNativeDriver: true }))).start();
      Animated.timing(bar, { toValue: Math.min(1, (left + away) / max), duration: 900, useNativeDriver: false }).start(() => {
        setTimeout(() => {
          if (away > 0) {
            setStage('away');
            Animated.timing(bar, { toValue: left / max, duration: 900, useNativeDriver: false }).start();
          }
        }, 600);
      });
    });
    return () => count.removeListener(id);
  }, []);
  return (
    <Pressable onPress={onDone} style={styles.strike} accessibilityRole="button" accessibilityLabel={`You walked ${steps} steps and hit for ${dmg}. Tap to continue`}>
      <Text style={styles.title}>{RAID_TITLE}</Text>
      <View style={{ alignItems: 'center', height: 230, justifyContent: 'center' }}>
        {phase === 'fight' ? <TitanArt size={220} shake={stage !== 'count'} form={form} /> : <FrozenTitan size={190} cracked={1 - left / max} />}
        {stage !== 'count' ? pops.map((p, i) => (
          <Animated.Text key={i} style={[styles.pop, { left: `${p.x}%`, top: `${p.y}%`, opacity: popAnim[i].interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }), transform: [{ translateY: popAnim[i].interpolate({ inputRange: [0, 1], outputRange: [0, -30] }) }] }]}>
            -{p.v}
          </Animated.Text>
        )) : null}
      </View>
      <View style={[styles.card, { alignItems: 'center' }]}>
        <Text style={[styles.kicker, { color: '#2EB88A' }]}>SINCE YOU LAST CHECKED IN</Text>
        <Text style={styles.big}>+{fmt(shown)} steps</Text>
        <Text style={styles.small}>{stage === 'count' ? 'Your steps are hitting the ice!' : `Your strike: -${fmt(dmg)}`}</Text>
      </View>
      <View style={styles.card}>
        <Row l={phase === 'fight' ? 'Its health' : 'Ice left'} r={`${Math.ceil((left / max) * 100)}%`} />
        <View style={styles.barBg}>
          <Animated.View style={[styles.barFill, { width: bar.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }), backgroundColor: phase === 'fight' ? '#3B7DD8' : '#8FC8FF' }]} />
        </View>
        {stage === 'away' ? <Text style={styles.small}>While you were away: -{fmt(away)} from {awayN} other {awayN === 1 ? 'trainer' : 'trainers'}.</Text> : null}
      </View>
      <Text style={styles.hintCenter}>Tap to continue</Text>
    </Pressable>
  );
}

const LIGHT = ['#E5A800', '#E3A800', '#5DBB63', '#4FB985', '#3FB8C9', '#2EB88A', '#FF8A4C'];
function Chip({ text, bg }: { text: string; bg: string }) {
  return <View style={[styles.chip, { backgroundColor: bg }]}><Text style={[styles.chipText, LIGHT.includes(bg) && { color: '#1B2E5A' }]}>{text}</Text></View>;
}
function Bar({ pct, color, h = 14 }: { pct: number; color: string; h?: number }) {
  return <View style={[styles.barBg, { height: h }]}><View style={[styles.barFill, { width: `${Math.max(0, Math.min(1, pct)) * 100}%`, backgroundColor: color }]} /></View>;
}
function Row({ l, r, kicker, strong }: { l: string; r: string; kicker?: boolean; strong?: boolean }) {
  return (
    <View style={styles.row}>
      <Text style={[kicker ? styles.kicker : styles.rowL, strong && { color: '#3B7DD8' }, { flex: 1 }]} numberOfLines={1}>{l}</Text>
      <Text style={[styles.rowR, strong && { color: '#3B7DD8' }]}>{r}</Text>
    </View>
  );
}
function Stat({ label, value, color }: { label: string; value: string; color: string }) {
  return (
    <View style={[styles.card, { flex: 1 }]}>
      <Text style={[styles.kicker, { color }]}>{label}</Text>
      <Text style={styles.statVal}>{value}</Text>
    </View>
  );
}
function Objective({ label, text, sub, pct, ice }: { label: string; text: string; sub: string; pct: number; ice?: boolean }) {
  return (
    <View style={styles.card}>
      <Text style={styles.kicker}>{label}</Text>
      <Text style={styles.cardTitle}>{text}</Text>
      <Bar pct={ice ? pct : 1 - pct} color={ice ? '#8FC8FF' : '#3B7DD8'} />
      <Text style={styles.small}>{sub}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 90 },
  scroll: { alignItems: 'center', paddingHorizontal: 16 },
  col: { gap: 12, paddingHorizontal: 16, maxWidth: 520 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  close: { minHeight: 44, justifyContent: 'center', paddingRight: 12 },
  closeText: { fontSize: 17, fontWeight: '800', color: '#1B2E5A' },
  chips: { flexDirection: 'row', gap: 6, flexShrink: 1, flexWrap: 'wrap', justifyContent: 'flex-end' },
  chipRow: { flexDirection: 'row', justifyContent: 'center' },
  chip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  title: { fontSize: 24, fontWeight: '900', color: '#1B2E5A', textAlign: 'center' },
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 12, gap: 6 },
  cardKicker: { fontSize: 11.5, fontWeight: '900', color: '#7B4FD0', letterSpacing: 0.5 },
  teamRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  teamCell: { flexGrow: 1, flexBasis: 64, maxWidth: 96, alignItems: 'center', borderRadius: 14, borderWidth: 2, paddingVertical: 5, overflow: 'hidden' },
  teamFree: { backgroundColor: '#FFFFFF', borderColor: '#2EB88A' },
  teamIced: { backgroundColor: '#E3F2FF', borderColor: '#8FC8FF' },
  teamIce: { position: 'absolute', top: 3, left: 3, right: 3, bottom: 20, borderRadius: 10, backgroundColor: 'rgba(170,220,255,0.4)', borderWidth: 2, borderColor: 'rgba(255,255,255,0.95)' },
  teamTag: { fontSize: 10.5, fontWeight: '900', marginTop: 2 },
  kicker: { fontSize: 11, fontWeight: '900', color: '#7B4FD0', letterSpacing: 0.5 },
  cardTitle: { fontSize: 17, fontWeight: '900', color: '#1B2E5A' },
  small: { fontSize: 12.5, fontWeight: '700', color: '#5A6F8F' },
  warn: { fontSize: 12, fontWeight: '800', color: '#D62839' },
  hint: { fontSize: 12.5, fontWeight: '700', color: '#3D5578', textAlign: 'center' },
  hintCenter: { fontSize: 13, fontWeight: '800', color: '#3D5578', textAlign: 'center' },
  pair: { flexDirection: 'row', gap: 10 },
  statVal: { fontSize: 22, fontWeight: '900', color: '#1B2E5A' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowL: { fontSize: 13.5, fontWeight: '800', color: '#1B2E5A' },
  rowR: { fontSize: 13.5, fontWeight: '900', color: '#1B2E5A' },
  barBg: { height: 14, borderRadius: 8, backgroundColor: '#E6EEF8', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 8 },
  nameTag: { marginTop: -24, backgroundColor: 'rgba(27,46,90,0.85)', borderRadius: 16, paddingHorizontal: 22, paddingVertical: 6, alignItems: 'center' },
  nameKicker: { color: '#BFF4FF', fontSize: 11, fontWeight: '900', letterSpacing: 2 },
  name: { color: '#FFFFFF', fontSize: 26, fontWeight: '900' },
  strikeNote: { backgroundColor: '#FFFFFF', borderRadius: 14, padding: 10, gap: 2 },
  strikeTag: { fontSize: 11, fontWeight: '900', color: '#D62839', letterSpacing: 0.5 },
  bite: { backgroundColor: '#FFF0F0', borderRadius: 12, padding: 10 },
  biteText: { fontSize: 12.5, fontWeight: '800', color: '#8A2A2A' },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D62839' },
  feed: { fontSize: 13, fontWeight: '700', color: '#1B2E5A' },
  tier: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 12, paddingHorizontal: 10, paddingVertical: 7 },
  tierOn: { borderWidth: 3, borderColor: '#1B2E5A' },
  tierName: { width: 56, fontSize: 13, fontWeight: '900', color: '#1B2E5A' },
  tierHow: { flex: 1, fontSize: 12, fontWeight: '800', color: '#1B2E5A' },
  tierPrize: { fontSize: 12, fontWeight: '900', color: '#1B2E5A', flexShrink: 1, textAlign: 'right' },
  strike: { gap: 12 },
  big: { fontSize: 34, fontWeight: '900', color: '#1B2E5A' },
  pop: { position: 'absolute', fontSize: 22, fontWeight: '900', color: '#E5533D', textShadowColor: '#FFFFFF', textShadowRadius: 4 },
});
