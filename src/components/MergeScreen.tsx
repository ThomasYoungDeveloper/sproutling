import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import { useFriends } from '../state/FriendsContext';
import PetSprite from './PetSprite';
import SkinLabel from './SkinLabel';
import { buzz, Confetti, PopIn, Rays, useCountUp } from './fx';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor, stageFor } from '../game/scoring';
import * as St from '../game/stats';
import * as Pw from '../game/powerups';
import type { OwnedPet } from '../game/types';

/**
 * Merge with a duplicate, step by step, with nothing picked for you:
 * 1. your main sprite (it stays), 2. the copy to merge in (it goes away), then a before/after check.
 * Skinned and shiny copies stay locked; merging one you unlocked needs a hold, after a clear warning.
 */

const PURPLE = '#7C5CE0';
const INK = '#1F3A33';
const MUTED = '#6C8079';

type Phase = { kind: 'pick' } | { kind: 'pickMain' } | { kind: 'confirm'; spareId: string } | { kind: 'done'; before: number; after: number; mainId: string };

export default function MergeScreen({ speciesId, mainId: startMain, onClose }: { speciesId: string; mainId?: string | null; onClose: () => void }) {
  const { state, apply } = useGame();
  const { busyPetIds } = useFriends();
  const insets = useSafeAreaInsets();
  const busy = busyPetIds ? [...busyPetIds] : [];
  const copies = state.pets.filter((p) => p.speciesId === speciesId);
  const [mainId, setMainId] = useState<string | null>(startMain && copies.some((p) => p.id === startMain) ? startMain : null);
  const [phase, setPhase] = useState<Phase>(mainId ? { kind: 'pick' } : { kind: 'pickMain' });
  const main = copies.find((p) => p.id === mainId) ?? null;
  const sp = SPECIES_BY_ID[speciesId];

  let body: React.ReactNode = null;

  if (phase.kind === 'done') {
    body = <MergeDone mainId={phase.mainId} before={phase.before} after={phase.after} onClose={onClose} />;
  } else if (phase.kind === 'pickMain' || !main) {
    body = (
      <>
        <Head onClose={onClose} title={`Your ${sp?.name ?? 'sprite'} copies`} back={main ? () => setPhase({ kind: 'pick' }) : undefined} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.step}>1 · CHOOSE YOUR MAIN SPRITE (IT STAYS)</Text>
          <Text style={styles.help}>{"This is the one you keep. Next you'll choose a copy to merge into it."}</Text>
          {copies.map((p) => (
            <CopyRow
              key={p.id}
              pet={p}
              selected={p.id === mainId}
              right={<Text style={styles.pickText}>{p.id === mainId ? 'Main' : 'Choose'}</Text>}
              onPress={() => {
                buzz('light');
                setMainId(p.id);
                setPhase({ kind: 'pick' });
              }}
            />
          ))}
        </ScrollView>
      </>
    );
  } else if (phase.kind === 'pick') {
    const others = copies.filter((p) => p.id !== main.id);
    body = (
      <>
        <Head onClose={onClose} title={`Merge into ${main.nickname}`} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.step}>1 · YOUR MAIN SPRITE (IT STAYS)</Text>
          <CopyRow pet={main} selected right={copies.length > 1 ? <Text style={styles.pickText}>Change</Text> : null} onPress={() => setPhase({ kind: 'pickMain' })} />
          <Text style={[styles.step, { color: '#C2410C', marginTop: 18 }]}>2 · CHOOSE ONE TO MERGE IN (IT GOES AWAY)</Text>
          {others.length === 0 ? <Text style={styles.help}>{`You don't have another ${sp?.name} yet. Hatch one and come back.`}</Text> : null}
          {others.map((p) => {
            const check = Pw.canCombine(state, main.id, p.id, busy);
            const after = St.gradeOf({ ivs: Pw.combinePreview(main, p).after });
            const locked = Pw.isProtected(p);
            return (
              <CopyRow
                key={p.id}
                pet={p}
                dim={!check.ok}
                note={!check.ok ? check.reason : undefined}
                right={
                  locked ? (
                    <View style={{ alignItems: 'center' }}>
                      <LockIcon />
                      <Text style={styles.lockText}>LOCKED</Text>
                    </View>
                  ) : check.ok ? (
                    <View style={{ alignItems: 'flex-end' }}>
                      <Text style={styles.becomesLbl}>BECOMES</Text>
                      <Text style={styles.becomes}>{after}%</Text>
                    </View>
                  ) : null
                }
                onPress={check.ok ? () => { buzz('light'); setPhase({ kind: 'confirm', spareId: p.id }); } : undefined}
              />
            );
          })}
          <View style={styles.tip}>
            <Text style={styles.tipText}>
              Each stat where the copy is stronger than your main {sp?.name} goes up by 1. Stronger copies help more. Nothing is picked for you. Sprites with a skin or shine stay locked; you can unlock one on its own screen.
            </Text>
          </View>
        </ScrollView>
      </>
    );
  } else if (phase.kind === 'confirm') {
    const spare = copies.find((p) => p.id === phase.spareId);
    if (!spare) {
      body = null;
    } else {
      const prev = Pw.combinePreview(main, spare);
      const before = St.gradeOf(main);
      const after = St.gradeOf({ ivs: prev.after });
      const special = Pw.isSpecial(spare);
      const loses = spare.skin ? `the ${spare.skin === 'mono' ? 'Ink' : spare.skin[0].toUpperCase() + spare.skin.slice(1)} skin` : 'its shine';
      const doMerge = () => {
        buzz('success', 'levelup');
        apply((s) => Pw.combinePets(s, main.id, spare.id, busy));
        setPhase({ kind: 'done', before, after, mainId: main.id });
      };
      const swapOk = Pw.canCombine(state, spare.id, main.id, busy).ok;
      body = (
        <>
          <Head onClose={onClose} title="Merge?" back={() => setPhase({ kind: 'pick' })} />
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.pair}>
              <View style={styles.pairCol}>
                <View style={[styles.art, { backgroundColor: '#E6F2FF' }]}>
                  <PetSprite species={sp} stage={stageFor(main.xp)} size={96} skin={main.skin} shiny={main.shiny} noShadow rays={false} />
                </View>
                <Text style={styles.pairName} numberOfLines={1}>{main.nickname}</Text>
                <Text style={styles.keep}>{before}% · stays</Text>
              </View>
              <Text style={styles.plus}>+</Text>
              <View style={styles.pairCol}>
                <View style={[styles.art, { backgroundColor: '#F6ECEC' }]}>
                  <PetSprite species={sp} stage={stageFor(spare.xp)} size={96} skin={spare.skin} shiny={spare.shiny} noShadow rays={false} />
                </View>
                <Text style={styles.pairName} numberOfLines={1}>{spare.nickname}</Text>
                {spare.skin ? <View style={{ alignSelf: 'center', marginVertical: 2 }}><SkinLabel skin={spare.skin} /></View> : null}
                <Text style={styles.goes}>{St.gradeOf(spare)}% · goes away</Text>
              </View>
            </View>
            {swapOk ? (
              <Pressable onPress={() => { buzz('light'); setMainId(spare.id); setPhase({ kind: 'confirm', spareId: main.id }); }} hitSlop={8} accessibilityRole="button" accessibilityLabel={`Keep ${spare.nickname} instead`}>
                <Text style={styles.swap}>{special ? `Swap: keep the one with ${loses} instead` : 'Swap which one you keep'}</Text>
              </Pressable>
            ) : null}
            <View style={styles.card}>
              <View style={styles.gradeRow}>
                <Text style={styles.cardTitle}>New grade</Text>
                <Text style={styles.gradeBig}>
                  {before}% <Text style={{ color: MUTED }}>→</Text> <Text style={{ color: '#1E9E5A' }}>{after}%</Text>
                </Text>
              </View>
              {St.STATS.map((k) => {
                const a = prev.before[k];
                const b = prev.after[k];
                return (
                  <View key={k} style={styles.statRow}>
                    <Text style={styles.statLbl}>{St.STAT_INFO[k].short}</Text>
                    <View style={styles.bar}>
                      <View style={{ width: `${(a / St.IV_MAX) * 100}%`, backgroundColor: St.STAT_INFO[k].color, borderRadius: 6 }} />
                      {b > a ? <View style={{ width: `${((b - a) / St.IV_MAX) * 100}%`, backgroundColor: '#8BE3B0' }} /> : null}
                    </View>
                    <Text style={[styles.statVal, b > a && { color: '#1E9E5A' }]}>{b}{b > a ? ` +${b - a}` : ''}</Text>
                  </View>
                );
              })}
              <Text style={styles.small}>{prev.bonus ? `This copy isn't stronger anywhere, so ${St.STAT_INFO[prev.bonus].short} goes up by 1.` : 'Each stat where this copy is stronger goes up by 1 (light green).'}</Text>
            </View>
            {special ? (
              <>
                <View style={styles.warn}>
                  <Text style={styles.warnTitle}>{`You'll lose ${loses}`}</Text>
                  <Text style={styles.warnText}>{`The ${sp?.name} going away has ${loses}. Your main ${sp?.name} keeps its own look, so it's gone for good.`}</Text>
                </View>
                <HoldButton label="Hold to merge anyway" onDone={doMerge} />
              </>
            ) : (
              <Pressable onPress={doMerge} style={({ pressed }) => [styles.mergeBtn, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel={`Merge. ${spare.nickname} goes away, ${main.nickname} becomes ${after} percent`}>
                <Text style={styles.mergeText}>Merge</Text>
              </Pressable>
            )}
          </ScrollView>
        </>
      );
    }
  }

  return <View style={[StyleSheet.absoluteFill, styles.screen, phase.kind === 'done' && { backgroundColor: '#1E1640' }, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>{body}</View>;
}

function Head({ title, back, onClose }: { title: string; back?: () => void; onClose: () => void }) {
  return (
    <View style={styles.head}>
      <Pressable onPress={back ?? onClose} hitSlop={12} accessibilityRole="button" accessibilityLabel={back ? 'Back' : 'Close'} style={styles.headBtn}>
        <Text style={styles.headBtnText}>{back ? '‹ Back' : 'Close'}</Text>
      </Pressable>
      <Text style={styles.title} numberOfLines={1}>{title}</Text>
    </View>
  );
}

function CopyRow({ pet, selected, dim, note, right, onPress }: { pet: OwnedPet; selected?: boolean; dim?: boolean; note?: string; right?: React.ReactNode; onPress?: () => void }) {
  const sp = SPECIES_BY_ID[pet.speciesId];
  const { state } = useGame();
  const active = state.activePetId === pet.id;
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, selected && styles.rowOn, dim && { opacity: 0.6 }, pressed && { opacity: 0.8 }]}
      accessibilityRole="button"
      accessibilityLabel={`${pet.nickname}${pet.skin ? `, ${pet.skin} skin` : ''}${pet.shiny ? ', shiny' : ''}, grade ${St.gradeOf(pet)} percent, level ${levelFor(pet.xp)}${note ? `. ${note}` : ''}`}
    >
      <View style={styles.rowArt}>
        <PetSprite species={sp} stage={stageFor(pet.xp)} size={52} skin={pet.skin} shiny={pet.shiny} noShadow rays={false} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <Text style={styles.rowName} numberOfLines={1}>{pet.nickname}</Text>
          {pet.skin ? <SkinLabel skin={pet.skin} /> : null}
          {pet.shiny ? <Text style={styles.shiny}>SHINY</Text> : null}
        </View>
        <Text style={styles.rowSub}>Grade {St.gradeOf(pet)}% · Lv {levelFor(pet.xp)}{active ? ' · Active' : ''}</Text>
        {note ? <Text style={styles.note}>{note}</Text> : null}
      </View>
      {right}
    </Pressable>
  );
}

function LockIcon() {
  return (
    <View style={{ width: 18, height: 18, alignItems: 'center' }}>
      <View style={{ width: 10, height: 8, borderWidth: 2.5, borderBottomWidth: 0, borderColor: '#C9A227', borderTopLeftRadius: 6, borderTopRightRadius: 6 }} />
      <View style={{ width: 16, height: 10, borderRadius: 3, backgroundColor: '#C9A227' }} />
    </View>
  );
}

/** Press and hold for 2 seconds, so a stray tap can't merge away something special. */
function HoldButton({ label, onDone }: { label: string; onDone: () => void }) {
  const [fill] = useState(() => new Animated.Value(0));
  const anim = useRef<Animated.CompositeAnimation | null>(null);
  const start = () => {
    buzz('light');
    anim.current = Animated.timing(fill, { toValue: 1, duration: 2000, easing: Easing.linear, useNativeDriver: false });
    anim.current.start(({ finished }) => {
      if (finished) onDone();
    });
  };
  const stop = () => {
    anim.current?.stop();
    Animated.timing(fill, { toValue: 0, duration: 200, useNativeDriver: false }).start();
  };
  return (
    <Pressable onPressIn={start} onPressOut={stop} style={styles.holdBtn} accessibilityRole="button" accessibilityLabel={`${label}. Press and hold for 2 seconds`}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#8A2A12', width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      <Text style={styles.mergeText}>{label}</Text>
    </Pressable>
  );
}

function MergeDone({ mainId, before, after, onClose }: { mainId: string; before: number; after: number; onClose: () => void }) {
  const { state } = useGame();
  const pet = state.pets.find((p) => p.id === mainId);
  const [go, setGo] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setGo(true), 600);
    return () => clearTimeout(t);
  }, []);
  const up = useCountUp(after - before, 900, go);
  const n = before + up;
  const done = go && n >= after;
  const [pop] = useState(() => new Animated.Value(1));
  useEffect(() => {
    if (!done) return;
    buzz('heavy', 'win');
    Animated.sequence([Animated.timing(pop, { toValue: 1.15, duration: 140, useNativeDriver: true }), Animated.spring(pop, { toValue: 1, friction: 4, useNativeDriver: true })]).start();
  }, [done]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!pet) return null;
  const sp = SPECIES_BY_ID[pet.speciesId];
  const info = St.gradeInfo(n);
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      {done ? <Confetti amount={50} width={400} height={800} /> : null}
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Rays color="#B9A6FF" size={340} />
        <PopIn from={0.4}>
          <PetSprite species={sp} stage={stageFor(pet.xp)} size={180} skin={pet.skin} shiny={pet.shiny} mood="joy" />
        </PopIn>
      </View>
      <Text style={styles.doneTag}>MERGED</Text>
      <Text style={styles.doneName}>{pet.nickname}</Text>
      <Animated.View style={[styles.doneGrade, { borderColor: info.color, transform: [{ scale: pop }] }]}>
        <Text style={[styles.doneGradeText, { color: info.color, fontVariant: ['tabular-nums'] }]}>
          Grade {before}% → {n}%{done ? ` · ${info.label}` : ''}
        </Text>
      </Animated.View>
      <Pressable onPress={onClose} style={[styles.mergeBtn, { alignSelf: 'stretch', marginTop: 36, backgroundColor: '#5BC59A' }]} accessibilityRole="button" accessibilityLabel="Done">
        <Text style={styles.mergeText}>Nice!</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: '#EEF5F2' },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, gap: 10 },
  headBtn: { paddingVertical: 6, paddingRight: 6 },
  headBtnText: { fontSize: 15, fontWeight: '800', color: PURPLE },
  title: { flex: 1, fontSize: 24, fontWeight: '900', color: INK },
  scroll: { padding: 16, paddingTop: 4, gap: 8, paddingBottom: 40 },
  step: { fontSize: 11, fontWeight: '900', letterSpacing: 1, color: PURPLE },
  help: { fontSize: 13, fontWeight: '700', color: MUTED, marginBottom: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#FFFFFF', borderRadius: 18, padding: 10, borderWidth: 3, borderColor: 'transparent' },
  rowOn: { borderColor: PURPLE },
  rowArt: { width: 58, height: 58, borderRadius: 14, backgroundColor: '#E6F2FF', alignItems: 'center', justifyContent: 'center' },
  rowName: { fontSize: 16, fontWeight: '900', color: INK, flexShrink: 1 },
  rowSub: { fontSize: 12, fontWeight: '700', color: MUTED },
  note: { fontSize: 11, fontWeight: '700', color: '#A2562E' },
  shiny: { fontSize: 10, fontWeight: '900', color: '#9A6F00', backgroundColor: '#FFF1C2', borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1, overflow: 'hidden' },
  pickText: { fontSize: 14, fontWeight: '900', color: PURPLE },
  becomesLbl: { fontSize: 10, fontWeight: '900', color: MUTED },
  becomes: { fontSize: 18, fontWeight: '900', color: '#1E9E5A' },
  lockText: { fontSize: 9, fontWeight: '900', color: '#8A6D00', marginTop: 2 },
  tip: { marginTop: 8, backgroundColor: '#FFF7E0', borderRadius: 16, padding: 12 },
  tipText: { fontSize: 12, fontWeight: '700', color: '#7A5A00', lineHeight: 17 },
  pair: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, marginTop: 4 },
  pairCol: { alignItems: 'center', width: 130 },
  art: { width: 104, height: 104, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  pairName: { fontSize: 15, fontWeight: '900', color: INK, marginTop: 4 },
  keep: { fontSize: 12, fontWeight: '800', color: MUTED },
  goes: { fontSize: 12, fontWeight: '800', color: '#C2410C' },
  plus: { fontSize: 28, fontWeight: '900', color: PURPLE },
  swap: { textAlign: 'center', fontSize: 13, fontWeight: '900', color: PURPLE, marginVertical: 4 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 20, padding: 14, gap: 6 },
  gradeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 },
  cardTitle: { fontSize: 15, fontWeight: '900', color: INK },
  gradeBig: { fontSize: 20, fontWeight: '900', color: INK },
  statRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  statLbl: { width: 34, fontSize: 11, fontWeight: '900', color: MUTED },
  bar: { flex: 1, height: 10, borderRadius: 6, backgroundColor: '#E6EEEA', flexDirection: 'row', overflow: 'hidden' },
  statVal: { width: 44, textAlign: 'right', fontSize: 12, fontWeight: '900', color: INK },
  small: { fontSize: 11, fontWeight: '700', color: MUTED },
  warn: { backgroundColor: '#FFE9E5', borderColor: '#F2A08E', borderWidth: 2, borderRadius: 18, padding: 12, marginTop: 6 },
  warnTitle: { fontSize: 15, fontWeight: '900', color: '#8A2A12', marginBottom: 2 },
  warnText: { fontSize: 13, fontWeight: '700', color: '#8A2A12', lineHeight: 18 },
  mergeBtn: { backgroundColor: PURPLE, borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 8 },
  holdBtn: { backgroundColor: '#C2410C', borderRadius: 16, paddingVertical: 15, alignItems: 'center', marginTop: 8, overflow: 'hidden' },
  mergeText: { color: '#FFFFFF', fontSize: 17, fontWeight: '900' },
  doneTag: { color: '#FFFFFF', opacity: 0.8, fontSize: 13, fontWeight: '900', letterSpacing: 2, marginTop: 18 },
  doneName: { color: '#FFFFFF', fontSize: 28, fontWeight: '900' },
  doneGrade: { marginTop: 10, backgroundColor: '#FFFFFF', borderWidth: 3, borderRadius: 999, paddingHorizontal: 18, paddingVertical: 8 },
  doneGradeText: { fontSize: 19, fontWeight: '900' },
});
