import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import PetSprite from './PetSprite';
import ChestIcon from './ChestIcon';
import TrailBackdrop from './TrailBackdrop';
import BattleScreen from './BattleScreen';
import { FitSheet } from './ui';
import { buzz } from './fx';
import { colors } from '../theme';
import * as A from '../game/actions';
import * as H from '../game/hp';
import * as T from '../game/trails';
import * as TF from '../game/trailFights';
import { buddyOf } from '../game/friendship';
import { SPECIES_BY_ID } from '../game/species';
import { ELEMENT_LABEL } from '../game/battle';
import { stageFor } from '../game/scoring';
import { accountLevel } from '../game/account';
import type { Moment } from '../game/adventure';

/** Buddy name, trail and HP, laid over the trail scene. */
export function BuddyHpPill() {
  const { state } = useGame();
  const b = buddyOf(state);
  if (!b) return null;
  const hp = H.hpPct(b);
  const col = hp <= 0 ? '#C4562F' : hp < H.HURT_BELOW ? '#E3A81E' : colors.mintDark;
  return (
    <View style={styles.hpPill} pointerEvents="none">
      <Text style={styles.hpName} numberOfLines={1}>{b.nickname} · {T.TRAILS[T.trailToday(state)].label}</Text>
      <View style={styles.hpRow}>
        <View style={styles.hpTrack}><View style={[styles.hpFill, { width: `${Math.max(2, hp)}%`, backgroundColor: col }]} /></View>
        <Text style={[styles.hpText, { color: col }]}>{hp <= 0 ? 'Resting' : `HP ${hp}%`}</Text>
      </View>
    </View>
  );
}

/** The day as one line: stops, fights (won or lost) and the Guardian at 10,000. */
export function AdventureTrack() {
  const { state } = useGame();
  const steps = A.today(state).steps;
  const log: Moment[] = state.walkFinds?.day === A.todayKey(state) ? state.walkFinds.log ?? [] : [];
  const end = TF.GUARDIAN_AT;
  const pct = (n: number) => `${Math.min(100, (n / end) * 100)}%` as const;
  const g = TF.guardianToday(state);
  const chest = TF.guardianChestToday(state);
  const marks: { at: number; color: string; big?: boolean; label?: string }[] = [];
  for (let n = 1; n <= 3; n++) marks.push({ at: n * T.STOP_EVERY, color: steps >= n * T.STOP_EVERY ? '#FFB547' : '#E1E7E4', big: true, label: String(n) });
  for (const m of log) if (m.kind === 'fight') marks.push({ at: m.at, color: m.won ? '#2FB58A' : '#E0573F' });
  marks.push({ at: end, color: g?.won ? '#2FB58A' : steps >= end ? '#8A56D6' : '#D9D2EC', big: true, label: 'G' });
  return (
    <View accessible accessibilityLabel={`${steps.toLocaleString()} of ${end.toLocaleString()} steps. ${log.filter((m) => m.kind === 'fight').length} fights so far.`}>
      <View style={[styles.track, chest && { marginRight: 40 }]}>
        <View style={[styles.trackOn, { width: pct(steps) }]} />
        {chest ? <View style={[styles.behind, g?.won && { opacity: 0.4 }]}><ChestIcon kind={chest} size={26} /></View> : null}
        {marks.map((m, i) => (
          <View key={i} style={[m.big ? styles.markBig : styles.mark, { left: pct(m.at), backgroundColor: m.color }]}>
            {m.label ? <Text style={styles.markText}>{m.label}</Text> : null}
          </View>
        ))}
      </View>
      <View style={styles.trackLabels}>
        <Text style={styles.trackLbl}>{steps.toLocaleString()} steps</Text>
        <Text style={styles.trackLbl}>{chest ? (g?.won ? 'Guardian beaten, chest opened' : `Guardian at 10,000 · ${chestName(chest)} chest behind it`) : 'Guardian at 10,000'}</Text>
      </View>
    </View>
  );
}

/** Banners that need you: an open fork, or the Guardian waiting. */
export function AdventureCalls() {
  const { state } = useGame();
  const overlay = useOverlay();
  const fork = TF.openFork(state);
  const g = TF.guardianToday(state);
  const fight = useGuardianBattle();
  return (
    <>
      {fork ? (
        <Pressable onPress={() => { buzz('light'); overlay.setTop(<ForkSheet n={fork.n} onClose={() => overlay.setTop(null)} />); }} style={({ pressed }) => [styles.call, { backgroundColor: '#FFF1DC', borderColor: '#F5C27A' }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <View style={{ flex: 1 }}>
            <Text style={styles.callTitle}>Stop {fork.n}: the path splits</Text>
            <Text style={styles.callSub}>Safe or risky? No pick in an hour means safe.</Text>
          </View>
          <Text style={[styles.callGo, { color: '#B4641C' }]}>Pick ›</Text>
        </Pressable>
      ) : null}
      {g && !g.won ? (
        <Pressable onPress={() => { buzz('light'); fight(g); }} style={({ pressed }) => [styles.call, { backgroundColor: '#F1E8FF', borderColor: '#C9B2F2' }, pressed && { opacity: 0.85 }]} accessibilityRole="button">
          <View>
            {SPECIES_BY_ID[g.speciesId] ? <PetSprite species={SPECIES_BY_ID[g.speciesId]} stage="adult" size={40} noShadow rays={false} /> : null}
            {g.chest ? <View style={styles.callChest}><ChestIcon kind={g.chest} size={22} /></View> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.callTitle}>The Trail Guardian is waiting</Text>
            <Text style={styles.callSub}>{SPECIES_BY_ID[g.speciesId]?.name}{g.helper ? ` and ${SPECIES_BY_ID[g.helper]?.name}` : ''} · Lv {g.level}{g.helper ? ' · 2 vs 2' : ''}</Text>
            <Text style={[styles.callSub, { color: '#6A3FB5' }]}>Win: {[...TF.guardianRewards(g.trail), ...(g.chest ? [`${chestName(g.chest)} chest behind it`] : [])].join(' · ')}</Text>
          </View>
          <Text style={[styles.callGo, { color: '#6A3FB5' }]}>Battle ›</Text>
        </Pressable>
      ) : null}
    </>
  );
}

function ForkOption({ c, title, sub, scene, tags, onPick }: { c: TF.ForkChoice; title: string; sub: string; scene: string; tags: { t: string; bg: string; fg: string }[]; onPick: (c: TF.ForkChoice) => void }) {
  const [w, setW] = React.useState(0);
  return (
    <Pressable onPress={() => onPick(c)} style={({ pressed }) => [styles.opt, pressed && { transform: [{ scale: 0.98 }] }]} accessibilityRole="button" accessibilityLabel={`${title}. ${sub}`}>
      <View style={styles.optScene} onLayout={(e) => setW(e.nativeEvent.layout.width)}><TrailBackdrop trail={scene} width={w} height={96} tod="day" /></View>
      <View style={{ padding: 12, gap: 4 }}>
        <Text style={styles.optTitle}>{title}</Text>
        <Text style={styles.optSub}>{sub}</Text>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
          {tags.map((x) => <View key={x.t} style={[styles.tag, { backgroundColor: x.bg }]}><Text style={[styles.tagText, { color: x.fg }]}>{x.t}</Text></View>)}
        </View>
      </View>
    </Pressable>
  );
}

/** Pick safe or risky at a stop. */
export function ForkSheet({ n, onClose }: { n: number; onClose: () => void }) {
  const { state, apply } = useGame();
  const b = buddyOf(state);
  const trail = T.trailToday(state);
  const pick = (c: TF.ForkChoice) => { buzz(c === 'risky' ? 'medium' : 'success'); apply((s) => TF.chooseFork(s, n, c)); onClose(); };
  return (
    <View style={styles.dim}>
      <FitSheet onClose={onClose}>
        <View style={styles.sheet}>
          <Text style={styles.kicker}>STOP {n} · {(n * T.STOP_EVERY).toLocaleString()} STEPS</Text>
          <Text style={styles.title}>The path splits</Text>
          <Text style={styles.optSub}>Pick where {b?.nickname ?? 'your Partner'} goes for the next 2,500 steps.</Text>
          <ForkOption onPick={pick} c="safe" title="The calm way" sub="No fights. A sure reward right now." scene={trail === 'caves' ? 'meadow' : trail} tags={[{ t: 'Safe', bg: '#2FB58A', fg: '#FFFFFF' }, { t: `+${TF.FORK_SAFE_COINS} coins`, bg: '#FFF1C9', fg: '#7A5200' }]} />
          <ForkOption onPick={pick} c="risky" title="The wild way" sub="Two extra fights. Win both for a chance at a Rare egg." scene={trail === 'caves' || trail === 'mountain' ? trail : 'caves'} tags={[{ t: 'Risky', bg: '#E0673A', fg: '#FFFFFF' }, { t: '+2 fights', bg: '#FDE4E4', fg: '#B4362F' }, { t: 'Rare egg chance', bg: '#F1E8FF', fg: '#6A3FB5' }]} />
          {b && H.isKnockedOut(b) ? <Text style={[styles.optSub, { color: '#C4562F' }]}>{b.nickname} is resting, so it won&apos;t fight until its HP comes back.</Text> : null}
        </View>
      </FitSheet>
    </View>
  );
}

/** Opens the Guardian battle (real time, up to 2 of your sprites), with a boss intro and the trail's loot. */
export function useGuardianBattle() {
  const { apply } = useGame();
  const { open, close } = useOverlay();
  return (g: TF.Guardian) => {
    const team = TF.guardianTeam(g);
    const boss = team[0];
    const loot = TF.GUARDIAN_LOOT[TF.tierOf(g.trail)];
    open(
      <BattleScreen
        opponent={{ name: boss.nickname, team }}
        onClose={close}
        special={{
          teamSize: 2,
          title: g.helper ? `${boss.nickname} brought a helper. Who will face them?` : `Who will face ${boss.nickname}?`,
          intro: { kicker: `${T.TRAILS[g.trail].label.toUpperCase()} · TRAIL GUARDIAN`, name: boss.nickname },
          winText: `You beat ${boss.nickname}!`,
          loseText: `${boss.nickname} held the trail. Try again once your sprites rest or with a potion.`,
          onEnd: (won, b, ids) => {
            let egg = false;
            apply((s) => {
              const next = H.saveTeamHp(s, b, ids);
              if (!won) return next;
              const after = TF.winGuardian(next);
              const log = after.walkFinds?.log ?? [];
              egg = !!(log[log.length - 1] as { egg?: boolean } | undefined)?.egg;
              return after;
            });
            if (!won) return [];
            return [
              { label: `${chestName(loot.chest)} chest`, value: 'Chests', color: '#B8860B' },
              ...(g.chest ? [{ label: `${chestName(g.chest)} chest (behind it)`, value: 'Chests', color: '#8A56D6' }] : []),
              { label: loot.rareCharm >= 100 ? 'Rare Move Charm' : 'Move Charm', value: 'Bag › Move Charms', color: '#3D8FD6' },
              { label: `${loot.coins} coins`, value: 'Added', color: '#C98309' },
              ...(loot.crystal ? [{ label: 'Training Crystal', value: 'Bag', color: '#2E9E8F' }] : []),
              ...(egg ? [{ label: 'Rare egg', value: 'Eggs', color: '#E5609A' }] : []),
            ];
          },
        }}
      />,
    );
  };
}

/** Today's trail, as rows with a peek at each scene. Harder trails open with account level. */
export function TrailRows() {
  const { state, apply } = useGame();
  const trail = T.trailToday(state);
  const canChange = T.canChangeTrail(state);
  const lvl = accountLevel(state);
  return (
    <View style={{ gap: 8 }}>
      {T.TRAIL_IDS.map((id) => {
        const on = id === trail;
        const open = lvl >= T.TRAIL_LEVEL[id];
        const fights = T.TRAIL_FIGHTS[id].fights;
        const disabled = !open || (!canChange && !on);
        return (
          <Pressable
            key={id}
            disabled={disabled}
            onPress={() => { buzz('light'); apply((s) => T.setTrail(s, id)); }}
            style={[styles.trow, on && styles.trowOn, disabled && !on && { opacity: open ? 0.5 : 1 }]}
            accessibilityRole="radio"
            accessibilityState={{ selected: on, disabled }}
            accessibilityLabel={`${T.TRAILS[id].label}. ${T.TRAILS[id].blurb}. ${fights} fights.${open ? '' : ` Opens at level ${T.TRAIL_LEVEL[id]}.`}`}
          >
            <View style={styles.tthumb}>
              <TrailBackdrop trail={id} width={104} height={52} tod="day" />
              {!open ? <View style={styles.tlock}><Text style={styles.tlockText}>Level {T.TRAIL_LEVEL[id]}</Text></View> : null}
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={styles.tname}>{T.TRAILS[id].label}{on ? '  ·  Today' : ''}</Text>
              <Text style={styles.tsub} numberOfLines={2}>{T.TRAILS[id].blurb} · {T.TRAIL_FIGHTS[id].elements.map((e) => ELEMENT_LABEL[e]).join(', ')} sprites</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                {[0, 1, 2, 3].map((i) => <View key={i} style={[styles.dot, { backgroundColor: i < fights ? '#E0573F' : '#E3E8E6' }]} />)}
                <Text style={styles.dotLbl}>FIGHTS</Text>
              </View>
            </View>
          </Pressable>
        );
      })}
      <Text style={styles.tsub}>{canChange ? 'You can switch until your first stop.' : 'Set for today. Pick a new one tomorrow.'}</Text>
    </View>
  );
}

const chestName = (k: string) => (k === 'rainbow' ? 'Rainbow' : k[0].toUpperCase() + k.slice(1));

/** Your Partner walks and fights with you, with a hint when it's resting. */
export function BuddyLine() {
  const { state } = useGame();
  const b = buddyOf(state);
  if (!b) return null;
  const sp = SPECIES_BY_ID[b.speciesId];
  const out = H.isKnockedOut(b);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
      {sp ? <PetSprite species={sp} stage={stageFor(b.xp)} size={34} noShadow rays={false} skin={b.skin} shiny={b.shiny} /> : null}
      <Text style={styles.tsub}>{out ? `${b.nickname} is resting: no fights until its HP is back (or use a potion). It still finds things.` : `${b.nickname} fights the trail's wild sprites as you walk.`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hpPill: { position: 'absolute', left: 10, top: 10, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, maxWidth: '70%' },
  hpName: { fontSize: 13, fontWeight: '900', color: colors.ink },
  hpRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 3 },
  hpTrack: { width: 70, height: 6, borderRadius: 3, backgroundColor: '#E6ECEA', overflow: 'hidden' },
  hpFill: { height: 6, borderRadius: 3 },
  hpText: { fontSize: 11, fontWeight: '900' },
  track: { height: 8, borderRadius: 4, backgroundColor: '#E6ECEA', marginTop: 16, marginBottom: 6, marginHorizontal: 9 },
  trackOn: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 4, backgroundColor: '#5BC59A' },
  mark: { position: 'absolute', top: -2, width: 12, height: 12, marginLeft: -6, borderRadius: 6, borderWidth: 2, borderColor: '#FFFFFF' },
  markBig: { position: 'absolute', top: -6, width: 20, height: 20, marginLeft: -10, borderRadius: 10, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' },
  markText: { fontSize: 10, fontWeight: '900', color: '#FFFFFF' },
  behind: { position: 'absolute', left: '100%', top: -11, marginLeft: 12 },
  callChest: { position: 'absolute', right: -8, bottom: -4 },
  trackLabels: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 },
  trackLbl: { fontSize: 11, fontWeight: '800', color: colors.muted },
  call: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 16, borderWidth: 1.5, padding: 10, marginTop: 10 },
  callTitle: { fontSize: 14, fontWeight: '900', color: colors.ink },
  callSub: { fontSize: 12, fontWeight: '700', color: colors.muted },
  callGo: { fontSize: 14, fontWeight: '900' },
  dim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(24,30,48,0.5)', justifyContent: 'flex-end', alignItems: 'center', zIndex: 50 },
  sheet: { backgroundColor: '#F4F7F5', borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: 34, gap: 10, width: '100%', maxWidth: 520, alignSelf: 'center' },
  kicker: { fontSize: 12, fontWeight: '900', color: '#2E7FD0', letterSpacing: 0.6 },
  title: { fontSize: 24, fontWeight: '900', color: colors.ink },
  opt: { backgroundColor: '#FFFFFF', borderRadius: 18, overflow: 'hidden' },
  optScene: { height: 96, overflow: 'hidden' },
  optTitle: { fontSize: 17, fontWeight: '900', color: colors.ink },
  optSub: { fontSize: 13, fontWeight: '700', color: colors.muted },
  tag: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 },
  tagText: { fontSize: 11, fontWeight: '900' },
  trow: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 7, borderWidth: 2, borderColor: 'transparent' },
  trowOn: { borderColor: colors.mint },
  tthumb: { width: 104, height: 52, borderRadius: 10, overflow: 'hidden' },
  tlock: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(30,36,52,0.55)', alignItems: 'center', justifyContent: 'center' },
  tlockText: { color: '#FFFFFF', fontWeight: '900', fontSize: 12 },
  tname: { fontSize: 15, fontWeight: '900', color: colors.ink },
  tsub: { fontSize: 12, fontWeight: '700', color: colors.muted, flexShrink: 1 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  dotLbl: { fontSize: 9, fontWeight: '900', color: '#8A9A95', marginLeft: 3, letterSpacing: 0.4 },
});

