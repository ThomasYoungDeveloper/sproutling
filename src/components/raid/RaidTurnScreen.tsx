import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '../ScaledText';
import { Button } from '../ui';
import { buzz } from '../fx';
import { useScreenSize } from '../../lib/screenSize';
import PetSprite from '../PetSprite';
import { SPECIES_BY_ID } from '../../game/species';
import { ELEMENT_COLOR, ELEMENT_LABEL } from '../../game/battle';
import type { Element, OwnedPet } from '../../game/types';
import { act, startTurn, movesFor, typeBonus, bossMoveName, FORMS, formWeakTo, CHARGE_EVERY, TURN_MOVES, type FormId, type RaidTurn, type TurnAction } from '../../game/raid';
import { TitanArt, Snow, ElementRain } from './RaidArt';

/**
 * One raid turn: 6 moves at your own pace (no timer). The boss charges up while you act and, every third
 * move, unleashes one of four attacks you can't see coming. Your damage goes to everyone's shared bar.
 */
export default function RaidTurnScreen({ pets, frostbitten, struck, form, bossLeft, bossMax, onDone, onClose }: {
  pets: OwnedPet[];
  frostbitten: string[];
  struck: boolean;
  form: FormId;
  bossLeft: number;
  bossMax: number;
  onDone: (dmg: number, knocked: string[]) => Promise<{ ok: boolean; dmg?: number; why?: string }>;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { width, height } = useScreenSize();
  const [t, setT] = useState<RaidTurn>(() => startTurn(pets, form, { struck, frostbitten }));
  const [result, setResult] = useState<null | { ok: boolean; dmg?: number; why?: string }>(null);
  const [sending, setSending] = useState(false);
  const shake = useRef(new Animated.Value(0)).current;
  const hitPop = useRef(new Animated.Value(0)).current;
  const flash = useRef(new Animated.Value(0)).current;
  const W = Math.min(width, 520);
  const bossSize = Math.min(W * 0.95, height * 0.34, 380);
  const me = t.team[t.active];

  const doAct = (a: TurnAction) => {
    const n = act(t, a);
    setT(n);
    if (n.last?.hit) {
      buzz(n.last.hit.crit || n.last.hit.superEff ? 'heavy' : 'medium');
      shake.setValue(0);
      Animated.sequence([
        Animated.timing(shake, { toValue: 1, duration: 50, useNativeDriver: true }),
        Animated.timing(shake, { toValue: -1, duration: 60, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0.6, duration: 50, useNativeDriver: true }),
        Animated.timing(shake, { toValue: 0, duration: 60, useNativeDriver: true }),
      ]).start();
      hitPop.setValue(0);
      Animated.timing(hitPop, { toValue: 1, duration: 900, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    }
    if (n.last?.boss) {
      buzz('heavy');
      flash.setValue(1);
      Animated.timing(flash, { toValue: 0, duration: 500, useNativeDriver: true }).start();
    }
  };

  useEffect(() => {
    if (!t.done || result || sending) return;
    setSending(true);
    onDone(t.total, t.knocked).then((r) => { setResult(r); setSending(false); buzz('success'); });
  }, [t.done]);

  const charging = t.charge > 0;
  const hit = t.last?.hit;
  const boss = t.last?.boss;
  const sendDmg = result?.dmg ?? t.total;

  if (t.team.length === 0) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 40, alignItems: 'center', justifyContent: 'center', padding: 24 }]}>
        <Text style={styles.endTitle}>Your sprites need to rest</Text>
        <Text style={styles.endSub}>Everyone on your team has Frostbite. Walk 1,000 steps to heal them, then come back.</Text>
        <Button primary label="OK" onPress={onClose} />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Snow width={width} height={height} count={18} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#BFF4FF', opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.6] }), zIndex: 3 }]} />
      <ScrollView contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 20 }]} showsVerticalScrollIndicator={false}>
        <View style={[styles.col, { width: W }]}>
          <View style={styles.hpCard}>
            <View style={styles.row}>
              <Text style={styles.hpLabel} numberOfLines={1}>{FORMS[form].name} · everyone’s bar</Text>
              <Text style={styles.hpLabel}>{Math.ceil((Math.max(0, bossLeft - t.total) / bossMax) * 100)}%</Text>
            </View>
            <View style={styles.barBg}><View style={[styles.barFill, { width: `${Math.max(0, (bossLeft - t.total) / bossMax) * 100}%` }]} /></View>
          </View>

          <View style={{ height: bossSize * 0.92, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View style={{ transform: [{ translateX: shake.interpolate({ inputRange: [-1, 1], outputRange: [-10, 10] }) }] }}>
              <TitanArt size={bossSize} form={form} />
              <ElementRain form={form} width={bossSize} height={bossSize} count={12} />
            </Animated.View>
            {charging && !t.done ? (
              <View style={styles.chargeTag}><Text style={styles.chargeText}>It’s charging{'\n'}something...</Text></View>
            ) : null}
            {t.combo >= 2 ? (
              <View style={styles.combo}><Text style={styles.comboN}>x{t.combo}</Text><Text style={styles.comboL}>COMBO</Text></View>
            ) : null}
            {hit ? (
              <Animated.View pointerEvents="none" style={[styles.hitWrap, { opacity: hitPop.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }), transform: [{ scale: hitPop.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.4, 1.15, 1] }) }] }]}>
                {hit.crit ? <View style={styles.critTag}><Text style={styles.critText}>CRITICAL!</Text></View> : hit.superEff ? <View style={[styles.critTag, { backgroundColor: '#2EB88A' }]}><Text style={styles.critText}>SUPER EFFECTIVE!</Text></View> : null}
                <View style={[styles.burst, (hit.crit || hit.superEff) && styles.burstBig]}><Text style={styles.burstText}>-{hit.dmg}</Text></View>
                <Text style={styles.toBar}>+{hit.dmg} to everyone’s bar</Text>
              </Animated.View>
            ) : null}
          </View>

          <View style={styles.turnRow}>
            <Text style={styles.turnText}>Move {Math.min(TURN_MOVES, TURN_MOVES - t.movesLeft + (t.done ? 0 : 1))} of {TURN_MOVES}</Text>
            <View style={styles.pips}>
              <Text style={[styles.turnText, { color: '#3B7DD8' }]}>Charging</Text>
              {Array.from({ length: CHARGE_EVERY - 1 }, (_, i) => <View key={i} style={[styles.pip, i < t.charge && styles.pipOn]} />)}
            </View>
          </View>

          <View style={styles.team}>
            {t.team.map((s, i) => {
              const sp = SPECIES_BY_ID[s.speciesId];
              const dead = s.hp <= 0;
              return (
                <Pressable
                  key={s.key}
                  disabled={t.done || dead || i === t.active}
                  onPress={() => doAct({ type: 'swap', to: i })}
                  style={[styles.mate, i === t.active && styles.mateOn, dead && { opacity: 0.4 }, boss && boss.target === s.name && styles.mateHit]}
                  accessibilityRole="button"
                  accessibilityLabel={`${s.name}, ${s.hp} of ${s.maxHp} health${i === t.active ? ', fighting now' : dead ? ', knocked out' : ', tap to swap in (uses a move)'}`}
                >
                  <PetSprite species={sp} stage="baby" size={52} shiny={s.shiny} skin={s.skin} rays={false} noShadow />
                  <Text style={styles.mateName} numberOfLines={1}>{s.name}</Text>
                  <View style={styles.miniBg}><View style={[styles.miniFill, { width: `${(s.hp / s.maxHp) * 100}%`, backgroundColor: s.hp / s.maxHp < 0.3 ? '#E5533D' : '#2EB88A' }]} /></View>
                  <Text style={styles.mateHp}>{s.frozen ? 'Frozen!' : dead ? 'Knocked out' : `${s.hp}/${s.maxHp}`}</Text>
                </Pressable>
              );
            })}
          </View>

          {t.log.length ? (
            <View style={styles.log}>
              {t.log.slice(-2).map((l, i, arr) => <Text key={t.log.length - arr.length + i} style={[styles.logText, i < arr.length - 1 && { opacity: 0.7 }]}>{l}</Text>)}
            </View>
          ) : (
            <View style={styles.log}><Text style={styles.logText}>It’s weak to {formWeakTo(form).map((e) => ELEMENT_LABEL[e]).join(' and ')}. Chain those hits for a combo!</Text></View>
          )}

          {!t.done ? (
            <View style={{ gap: 8 }}>
              <View style={styles.moves}>
                {movesFor(me).map((m, i) => {
                  const b = typeBonus(m.element, form);
                  return (
                    <Pressable key={m.id} onPress={() => doAct({ type: 'attack', move: i })} style={({ pressed }) => [styles.move, { backgroundColor: m.element === 'normal' ? '#8A9AA0' : ELEMENT_COLOR[m.element as Element] }, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button">
                      <Text style={styles.moveName} numberOfLines={1}>{m.name}</Text>
                      <Text style={styles.moveSub} numberOfLines={1}>{me.frozen ? 'Frozen: skips' : b > 1.4 ? 'Weak point!' : b > 1 ? 'Strong' : b < 1 ? 'Weak' : 'Normal'}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <View style={styles.moves}>
                <Pressable onPress={() => doAct({ type: 'shield' })} style={({ pressed }) => [styles.move, { backgroundColor: '#3B7DD8' }, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button">
                  <Text style={styles.moveName}>Shield</Text><Text style={styles.moveSub}>Brace for its attack</Text>
                </Pressable>
                <Pressable onPress={() => doAct({ type: 'rally' })} style={({ pressed }) => [styles.move, { backgroundColor: '#7B4FD0' }, pressed && { transform: [{ scale: 0.96 }] }]} accessibilityRole="button">
                  <Text style={styles.moveName}>Rally</Text><Text style={styles.moveSub}>Harder hits for 2 moves</Text>
                </Pressable>
              </View>
              <Text style={styles.foot}>No timer. Take your time. Tap a teammate to swap them in.</Text>
            </View>
          ) : (
            <View style={styles.end}>
              <Text style={styles.endTitle}>{t.team.every((x) => x.hp <= 0) ? 'Your team was knocked out!' : 'Turn over!'}</Text>
              <Text style={styles.endBig}>-{sendDmg.toLocaleString('en-US')}</Text>
              <Text style={styles.endSub}>to everyone’s bar · best hit {t.best}</Text>
              {boss ? <Text style={styles.endSub}>Its last move: {bossMoveName(form, boss.move)}</Text> : null}
              {t.knocked.length ? <Text style={styles.endWarn}>Knocked-out sprites have Frostbite until you walk 1,000 steps.</Text> : null}
              {result && !result.ok ? <Text style={styles.endWarn}>{result.why === 'none' ? 'You’re out of attacks for now, so this one didn’t count. Walk 2,000 steps for another.' : 'Couldn’t reach the server, so this turn didn’t count.'}</Text> : null}
              <Button primary label={sending ? 'Sending...' : 'Back to the raid'} disabled={sending} onPress={onClose} style={{ alignSelf: 'stretch' }} />
            </View>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#9CC9F0', zIndex: 95 },
  scroll: { alignItems: 'center', paddingHorizontal: 16 },
  col: { gap: 10, maxWidth: 520 },
  hpCard: { backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 14, padding: 10, gap: 6 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  hpLabel: { fontSize: 13, fontWeight: '900', color: '#1B2E5A', flexShrink: 1 },
  barBg: { height: 10, borderRadius: 5, backgroundColor: '#E6EEF8', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: '#3B7DD8' },
  chargeTag: { position: 'absolute', right: 0, top: 10, backgroundColor: 'rgba(27,46,90,0.9)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6, shadowColor: '#7FD8FF', shadowOpacity: 0.9, shadowRadius: 10 },
  chargeText: { color: '#BFF4FF', fontSize: 12.5, fontWeight: '900', textAlign: 'center' },
  combo: { position: 'absolute', left: 0, top: 10, backgroundColor: '#7B4FD0', borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  comboN: { color: '#FFFFFF', fontSize: 22, fontWeight: '900', lineHeight: 24 },
  comboL: { color: '#FFFFFF', fontSize: 10.5, fontWeight: '900', letterSpacing: 1 },
  hitWrap: { position: 'absolute', alignItems: 'center', gap: 6 },
  critTag: { backgroundColor: '#FF8A1F', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3 },
  critText: { color: '#FFFFFF', fontSize: 14, fontWeight: '900', letterSpacing: 1 },
  burst: { backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 16, paddingVertical: 6, borderWidth: 3, borderColor: '#FF8A1F' },
  burstBig: { backgroundColor: '#FFE14D', paddingHorizontal: 22, paddingVertical: 10 },
  burstText: { fontSize: 30, fontWeight: '900', color: '#D62839' },
  toBar: { backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 10, paddingHorizontal: 10, paddingVertical: 3, color: '#2E9E6B', fontSize: 12.5, fontWeight: '900', overflow: 'hidden' },
  turnRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 6 },
  turnText: { fontSize: 13, fontWeight: '900', color: '#1B2E5A' },
  pips: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  pip: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#D6E4F2' },
  pipOn: { backgroundColor: '#7FD8FF', shadowColor: '#7FD8FF', shadowOpacity: 1, shadowRadius: 6 },
  team: { flexDirection: 'row', gap: 8 },
  mate: { flex: 1, minWidth: 0, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 6, alignItems: 'center' },
  mateOn: { borderWidth: 3, borderColor: '#3B7DD8' },
  mateHit: { borderWidth: 3, borderColor: '#E5533D' },
  mateName: { fontSize: 12, fontWeight: '900', color: '#1B2E5A', maxWidth: '100%' },
  miniBg: { alignSelf: 'stretch', height: 6, borderRadius: 3, backgroundColor: '#E6EEF8', overflow: 'hidden', marginTop: 3 },
  miniFill: { height: '100%' },
  mateHp: { fontSize: 10.5, fontWeight: '800', color: '#6C7A90' },
  log: { backgroundColor: 'rgba(27,46,90,0.88)', borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8, gap: 2 },
  logText: { color: '#FFFFFF', fontSize: 12.5, fontWeight: '800' },
  moves: { flexDirection: 'row', gap: 8 },
  move: { flex: 1, minWidth: 0, minHeight: 52, borderRadius: 14, paddingHorizontal: 8, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  moveName: { color: '#FFFFFF', fontSize: 14.5, fontWeight: '900' },
  moveSub: { color: '#FFFFFF', fontSize: 11, fontWeight: '800', opacity: 0.9 },
  foot: { textAlign: 'center', fontSize: 12, fontWeight: '800', color: '#3D5578' },
  end: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14, gap: 6, alignItems: 'center' },
  endTitle: { fontSize: 20, fontWeight: '900', color: '#1B2E5A', textAlign: 'center' },
  endBig: { fontSize: 38, fontWeight: '900', color: '#D62839' },
  endSub: { fontSize: 13, fontWeight: '800', color: '#5A6F8F', textAlign: 'center' },
  endWarn: { fontSize: 12.5, fontWeight: '800', color: '#8A2A2A', textAlign: 'center' },
});
