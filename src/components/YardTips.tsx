import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGame } from '../state/GameContext';
import * as A from '../game/actions';
import { Button } from './ui';
import { colors } from '../theme';
import { play } from '../lib/sound';
import { remindersSupported, setRemindersOn } from '../lib/remindersState';

/** Which yard button is glowing for the first-day tips ('feed', 'play' or 'snack'), shared with PetScene. */
export type YardTip = 'walk' | 'egg' | 'chest' | 'feed' | 'play' | 'snack' | null;
let current: YardTip = null;
const listeners = new Set<() => void>();
function setTip(t: YardTip) {
  current = t;
  listeners.forEach((l) => l());
}
export function useYardTip(): YardTip {
  const [, force] = useState(0);
  useEffect(() => {
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => void listeners.delete(l);
  }, []);
  return current;
}

/**
 * First-day tips on the garden, one at a time: steps give XP, eggs hatch by walking, daily goals give chests.
 * Ends by offering reminders.
 */
export default function YardTips({ onChests }: { onChests?: () => void }) {
  const { state, apply } = useGame();
  const insets = useSafeAreaInsets();
  const name = A.activePet(state)?.nickname ?? 'your pet';
  const [i, setI] = useState(0);
  // The three things that matter on day one. Each card moves on with Next.
  const tips: { id: Exclude<YardTip, null>; title: string; text: string; chips: string[] }[] = [
    { id: 'walk', title: `This is ${name}, your Partner`, text: `Every 100 steps you walk gives ${name} XP. Watch the bar fill.`, chips: [] },
    { id: 'egg', title: 'An egg is warming', text: 'Walk 500 steps and it hatches. That’s about 5 minutes.', chips: [] },
    { id: 'chest', title: 'A welcome gift', text: 'Your welcome chest is waiting in the Eggs tab, under Chests.', chips: [] },
  ];
  const last = i >= tips.length;
  const tip = tips[Math.min(i, tips.length - 1)];
  const doneNow = false;

  useEffect(() => {
    setTip(last ? null : tip.id);
    return () => setTip(null);
  }, [i, last]);
  const finish = () => {
    setTip(null);
    apply((s) => ({ ...s, tutorialDone: true }));
  };

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 150 }]}>
        <View style={styles.card}>
          {last ? (
            <>
              <Text style={styles.title}>You’re all set!</Text>
              <Text style={styles.text}>{remindersSupported ? `Want a nudge? We’ll remind you about your streak, ready eggs and when ${name} is home from an adventure. Never more than one habit reminder a day.` : `Walk and ${name} grows. Your steps hatch eggs too.`}</Text>
              {remindersSupported ? (
                <View style={{ gap: 8 }}>
                  <Button primary label="Turn on reminders" onPress={async () => { await setRemindersOn(true); finish(); }} />
                  <Button label="Maybe later" onPress={finish} />
                </View>
              ) : (
                <Button primary label="Let’s go!" onPress={finish} />
              )}
            </>
          ) : (
            <>
              <View style={styles.head}>
                <Text style={styles.count}>Tip {i + 1} of {tips.length}</Text>
                <Pressable onPress={finish} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip tips">
                  <Text style={styles.skip}>Skip</Text>
                </Pressable>
              </View>
              <Text style={styles.title}>{doneNow ? 'Nice!' : tip.title}</Text>
              <Text style={styles.text}>{tip.text}</Text>
              {tip.chips.length ? <View style={styles.chips}>
                {tip.chips.map((c) => (
                  <View key={c} style={styles.chip}><Text style={styles.chipText}>{c}</Text></View>
                ))}
              </View> : null}
              {tip.id === 'chest' && onChests ? (
                <Button primary label="Open it" onPress={() => { finish(); onChests(); }} />
              ) : (
                <Pressable onPress={() => setI(i + 1)} hitSlop={8} accessibilityRole="button" style={{ alignSelf: 'flex-end' }}>
                  <Text style={styles.next}>Next</Text>
                </Pressable>
              )}
            </>
          )}
        </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 80 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 22, padding: 16, gap: 8, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { fontSize: 13, fontWeight: '600', color: colors.mintDark, letterSpacing: 0.5 },
  skip: { fontSize: 14, fontWeight: '700', color: colors.muted },
  title: { fontSize: 19, fontWeight: '800', color: colors.ink },
  text: { fontSize: 15, fontWeight: '700', color: '#4E615B' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { backgroundColor: '#FFF1DC', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  chipText: { fontSize: 13, fontWeight: '600', color: '#9A5B12' },
  next: { fontSize: 15, fontWeight: '700', color: colors.mintDark, paddingVertical: 2 },
});
