import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { RisingPluses } from './BattleFx';
import { Text } from './ScaledText';
import { useGame } from '../state/GameContext';
import * as H from '../game/hp';
import * as St from '../game/stats';
import type { OwnedPet } from '../game/types';
import PotionIcon, { POTION_COLOR } from './PotionIcon';
import { buzz, PopIn } from './fx';
import { InfoDot } from './InfoTip';
import { colors, font, space } from '../theme';

export const HP_COLOR = { ready: '#2EB88A', hurt: '#F0B429', out: '#C4562F' } as const;
export const HP_LABEL = { ready: 'Ready', hurt: 'Hurt', out: 'Knocked out' } as const;

/** A thin HP bar with the pet's state, for lists like the trip picker. */
export function HpBar({ pet, height = 8 }: { pet: OwnedPet; height?: number }) {
  const pct = Math.round(H.hpPct(pet));
  const st = H.hpState(pet);
  // When HP goes up (a potion), the bar fills over a pale ghost bar, then glints.
  const w = useRef(new Animated.Value(pct)).current;
  const glint = useRef(new Animated.Value(0)).current;
  const [ghost, setGhost] = useState<number | null>(null);
  const prev = useRef({ pct, id: pet.id });
  useEffect(() => {
    const was = prev.current;
    prev.current = { pct, id: pet.id };
    if (was.id === pet.id && pct > was.pct) {
      setGhost(pct);
      Animated.timing(w, { toValue: pct, duration: 450, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => {
        setGhost(null);
        glint.setValue(0.8);
        Animated.timing(glint, { toValue: 0, duration: 320, useNativeDriver: false }).start();
      });
    } else w.setValue(pct);
  }, [pct, pet.id]);
  return (
    <View style={{ height, borderRadius: height, backgroundColor: '#E6EEEA', overflow: 'hidden' }}>
      {ghost != null ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${ghost}%`, backgroundColor: 'rgba(46,184,138,0.3)' }} /> : null}
      <Animated.View style={{ width: w.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }), height: '100%', backgroundColor: HP_COLOR[st] }} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#FFFFFF', opacity: glint }]} />
    </View>
  );
}

/** HP and potions for one pet (in the pet sheet). */
export default function HpCard({ pet, onInfo }: { pet: OwnedPet; onInfo?: () => void }) {
  const { state, apply } = useGame();
  const [msg, setMsg] = useState<string | null>(null);
  const [healFx, setHealFx] = useState(0);
  const [barW, setBarW] = useState(0);
  const pct = H.hpPct(pet);
  const st = H.hpState(pet);
  const max = St.statsFor(pet).hp;
  const now = Math.round((max * pct) / 100);
  const use = (k: H.PotionKind) => {
    const r = H.usePotion(state, pet.id, k);
    if (!r.ok) {
      setMsg(r.reason);
      return;
    }
    buzz('success', 'chime');
    apply(() => r.state);
    setHealFx(Date.now());
    setMsg(`${pet.nickname} healed ${r.healed}% HP.`);
  };
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Text style={styles.title}>HP</Text>
          {onInfo ? <InfoDot onPress={onInfo} label="HP" /> : null}
        </View>
        <Text style={[styles.state, { color: HP_COLOR[st] }]}>{st === 'ready' ? `${now} / ${max}` : `${HP_LABEL[st]} · ${now} / ${max}`}</Text>
      </View>
      <View onLayout={(e) => setBarW(e.nativeEvent.layout.width)}>
        <HpBar pet={pet} height={12} />
        {healFx && barW ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: 0, width: barW, height: 44 }}>
            <RisingPluses key={healFx} width={barW} height={44} count={5} rise={36} color="#2EB88A" />
          </View>
        ) : null}
      </View>
      {st === 'out' ? (
        <Text style={font.small}>Resting. Starts healing in about {H.minutesToWake(pet, state)} min.</Text>
      ) : pct < 100 ? (
        <Text style={font.small}>Full in about {Math.ceil((100 - pct) / H.REST_PER_HOUR)} hour{Math.ceil((100 - pct) / H.REST_PER_HOUR) === 1 ? '' : 's'}, or use a potion.</Text>
      ) : null}
      {pct < 100 && pct > 0 ? (
        <View style={styles.potions}>
          {(['small', 'full'] as const).map((k) => {
            const n = H.potionsOf(state, k);
            // Say what it does in plain terms: how much HP it gives back and where that leaves your pet.
            const gain = Math.round((Math.min(100, pct + H.POTION_HEAL[k]) - pct) / 100 * max);
            const after = Math.min(100, Math.round(pct + H.POTION_HEAL[k]));
            const what = k === 'full' ? 'Heals to full' : `Heals ${H.POTION_HEAL[k]}% of max HP`;
            return (
              <Pressable key={k} disabled={!n} onPress={() => use(k)} style={[styles.potion, { borderColor: POTION_COLOR[k] }, !n && { opacity: 0.4 }]} accessibilityRole="button" accessibilityLabel={`Use ${H.POTION_ITEM[k]}: ${what}. Gives back ${gain} HP, to ${after}%. ${n} left`}>
                <PotionIcon kind={k} size={34} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.potionName}>{H.POTION_ITEM[k]}</Text>
                  <Text style={styles.potionSub}>{what}</Text>
                  <Text style={styles.potionSub}>{n ? `+${gain} HP, to ${after}% · ${n} left` : 'None left'}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {msg ? (
        <PopIn>
          <Text style={[font.small, { color: colors.mintDark, fontWeight: '800' }]}>{msg}</Text>
        </PopIn>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: '#FFFFFF', borderRadius: 18, padding: space.md, gap: 8, borderWidth: 1, borderColor: colors.line },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { fontSize: 18, fontWeight: '800', color: colors.ink },
  state: { fontSize: 14, fontWeight: '700' },
  potions: { flexDirection: 'row', gap: 8 },
  potion: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 2, borderRadius: 14, padding: 8, backgroundColor: '#FFFBF2' },
  potionName: { fontWeight: '600', fontSize: 13, color: colors.ink },
  potionSub: { fontWeight: '600', fontSize: 12, color: colors.muted },
});
