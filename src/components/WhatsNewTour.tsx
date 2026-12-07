import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from './ScaledText';
import { Button, FitSheet } from './ui';
import { PopIn } from './fx';
import { TabIcon } from './TabBar';
import { colors } from '../theme';

/**
 * After an update: one card per big new feature, with Show me to jump straight there. Shown once per tour
 * version to players who already played (new players learn things as they unlock). Reopen from the account.
 */
export const TOUR_VERSION = 17;
const KEY = 'sproutling/tour-seen';

export type TourGo = { tab: 'home' | 'eggs' | 'chests' | 'battle' | 'dex' | 'friends'; spot?: string; hint?: string };
/** The tab icon in a round tile, for the "things moved" cards. */
const TabArt = ({ id, bg }: { id: string; bg: string }) => (
  <View style={{ width: 92, height: 92, borderRadius: 46, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: '#FFFFFF' }}>
    <TabIcon id={id} color="#FFFFFF" size={46} />
  </View>
);
const CARDS: { title: string; text: string; art: React.ReactNode; go: TourGo }[] = [
  { title: 'Battles have their own tab', text: 'Wild battles, the Sky Tower, friend battles and Ranked moved out of Social into the new Battle tab.', art: <TabArt id="battle" bg="#E0674F" />, go: { tab: 'battle' } },
  { title: 'Chests live with Eggs now', text: 'Chests are where most eggs come from, so they moved into the Eggs tab. Use the switch at the top.', art: <TabArt id="chests" bg="#E3A81E" />, go: { tab: 'chests' } },
  { title: 'Pets are now Sprites', text: 'Same tab, new name: your team, the Sprite-dex and the Nursery. Social is just friends, guild and chat.', art: <TabArt id="dex" bg="#2FB58A" />, go: { tab: 'dex' } },
  { title: 'Odds, Featured and Hatch all', text: 'See every chance before you hatch, three Featured sprites each week at 3x, and hatch all your ready eggs at once.', art: <TabArt id="eggs" bg="#8A56D6" />, go: { tab: 'eggs' } },
];

export async function shouldShowTour(played: boolean): Promise<boolean> {
  const v = Number(await AsyncStorage.getItem(KEY).catch(() => null)) || 0;
  if (v >= TOUR_VERSION) return false;
  if (!played) {
    await AsyncStorage.setItem(KEY, String(TOUR_VERSION)).catch(() => {});
    return false;
  }
  return true;
}
export const markTourSeen = () => AsyncStorage.setItem(KEY, String(TOUR_VERSION)).catch(() => {});

export default function WhatsNewTour({ onGo, onClose }: { onGo: (g: TourGo) => void; onClose: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    markTourSeen();
  }, []);
  const c = CARDS[i];
  const last = i === CARDS.length - 1;
  return (
    <View style={styles.backdrop}>
      <FitSheet center>
      <PopIn key={i} from={0.9}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text style={styles.kicker}>NEW · {i + 1} OF {CARDS.length}</Text>
          <View style={styles.art}>{c.art}</View>
          <Text style={styles.title} accessibilityRole="header">{c.title}</Text>
          <Text style={styles.text}>{c.text}</Text>
          <View style={styles.dots}>
            {CARDS.map((_, k) => (
              <View key={k} style={[styles.dot, k === i && styles.dotOn]} />
            ))}
          </View>
          <View style={styles.row}>
            <Button label={last ? 'Done' : 'Next'} onPress={() => (last ? onClose() : setI(i + 1))} style={{ flex: 1 }} />
            <Button primary label="Show me" onPress={() => onGo(c.go)} style={{ flex: 1.4 }} />
          </View>
          {!last ? (
            <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" style={{ alignSelf: 'center' }}>
              <Text style={styles.skip}>Skip tour</Text>
            </Pressable>
          ) : null}
        </View>
      </PopIn>
      </FitSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,30,35,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 250 },
  card: { width: '100%', maxWidth: 400, backgroundColor: '#FFFFFF', borderRadius: 28, padding: 22, alignItems: 'flex-start', gap: 10 },
  kicker: { fontSize: 12, fontWeight: '600', letterSpacing: 1.5, color: colors.mintDark },
  art: { width: 112, height: 112, borderRadius: 28, backgroundColor: '#EEF5F2', alignItems: 'center', justifyContent: 'center' },
  bubble: { width: 84, height: 84, borderRadius: 42, borderWidth: 4, borderColor: '#FFFFFF' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  text: { fontSize: 15, fontWeight: '500', color: colors.muted, lineHeight: 21 },
  dots: { flexDirection: 'row', gap: 6, marginVertical: 2, alignSelf: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#D5E3DD' },
  dotOn: { width: 20, backgroundColor: colors.mint },
  row: { flexDirection: 'row', gap: 8, alignSelf: 'stretch' },
  skip: { fontSize: 13, fontWeight: '600', color: colors.muted, paddingTop: 2 },
});
