import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../components/ScaledText';
import { Glow } from '../components/Spotlight';
import { TowerCard } from '../components/TowerScreen';
import WildCard from '../components/WildCard';
import { SectionHead } from '../components/ui';
import { useOverlay } from '../components/Overlay';
import TypeChart from '../components/TypeChart';
import RankedCard from '../components/RankedCard';
import { LockedCard } from '../components/Unlocks';
import { ArenaCard, LiveBattlesCard, BattleTiles } from '../components/SocialPanels';
import { useGame } from '../state/GameContext';
import { ELEMENT_COLOR } from '../game/battle';
import * as U from '../game/unlocks';
import { colors, font, space } from '../theme';

/** The Battle tab: wild battles, the arena, Sky Tower, friend battles and Ranked (moved out of Social). */
export default function BattleTab({ onFriends }: { onFriends: () => void }) {
  const { state } = useGame();
  const overlay = useOverlay();
  if (!U.unlocked(state, 'battles')) return <View style={{ gap: space.md }}><LockedCard feature="battles" /></View>;
  return (
    <View style={{ gap: space.md }}>
      <Glow id="battles"><WildCard /></Glow>
      <View style={styles.playHead}>
        <Text style={font.h2}>Play</Text>
        <Pressable onPress={() => overlay.open(<TypeChart onClose={overlay.close} />)} style={({ pressed }) => [styles.typeBtn, pressed && { opacity: 0.7 }]} accessibilityRole="button" accessibilityLabel="Open the type chart">
          <View style={{ flexDirection: 'row' }}>
            {(['flower', 'tide', 'ember', 'moon'] as const).map((e, i) => <View key={e} style={[styles.typeDot, { backgroundColor: ELEMENT_COLOR[e], marginLeft: i ? -4 : 0 }]} />)}
          </View>
          <Text style={styles.typeBtnText}>Type chart</Text>
        </Pressable>
      </View>
      <ArenaCard />
      <BattleTiles tower={U.unlocked(state, 'tower') ? <View style={{ flex: 1 }}><Glow id="tower"><TowerCard /></Glow></View> : <View style={{ flex: 1 }}><LockedCard feature="tower" compact /></View>} onFriends={onFriends} />
      <LiveBattlesCard />
      <SectionHead title="Ranked" />
      <RankedCard />
    </View>
  );
}

const styles = StyleSheet.create({
  playHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 4 },
  typeBtn: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: colors.line },
  typeDot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: '#FFFFFF' },
  typeBtnText: { fontSize: 13, fontWeight: '700', color: colors.ink },
});
