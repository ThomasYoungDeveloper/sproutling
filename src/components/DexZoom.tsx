import { SIZE_INFO, SIZES, sizeOf } from '../game/size';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, NativeScrollEvent, NativeSyntheticEvent, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import { Text } from './ScaledText';
import PetSprite from './PetSprite';
import { Backdrop, skyNow } from './PetScene';
import { RarityBadge } from './ui';
import { useGame } from '../state/GameContext';
import { useOverlay } from './Overlay';
import PetSheet from './PetSheet';
import { SPECIES_BY_ID } from '../game/species';
import { levelFor } from '../game/scoring';
import { dexStyles, styleColor, styleLabel, type StyleKey } from '../game/skins';
import { play } from '../lib/sound';
import { space } from '../theme';

/**
 * The Sprites close-up: swipe through every style you've found for a sprite (Normal, Shiny, skins),
 * with a row of small pictures to jump between them and the ones you haven't found shown greyed out.
 */
export default function DexZoom({ speciesId, start, onClose }: { speciesId: string; start?: StyleKey; onClose: () => void }) {
  const { state } = useGame();
  const overlay = useOverlay();
  const sp = SPECIES_BY_ID[speciesId];
  const { width, height } = useScreenSize();
  const cardW = Math.min(360, width - 32);
  const stageH = Math.min(cardW - 40, height < 760 ? 220 : 290);
  const styles_ = dexStyles(state, speciesId);
  const found = styles_.filter((s) => s.found);
  const locked = styles_.filter((s) => !s.found);
  const [i, setI] = useState(Math.max(0, found.findIndex((s) => s.key === start)));
  const pager = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [pop] = useState(() => new Animated.Value(0));

  useEffect(() => {
    play('pop');
    Animated.spring(pop, { toValue: 1, friction: 6, tension: 120, useNativeDriver: true }).start();
    if (i > 0) setTimeout(() => pager.current?.scrollTo({ x: i * cardW, animated: false }), 0);
    // Only on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!sp) return null;
  const go = (n: number) => {
    const k = Math.max(0, Math.min(found.length - 1, n));
    setI(k);
    pager.current?.scrollTo({ x: k * cardW, animated: true });
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const k = Math.round(e.nativeEvent.contentOffset.x / cardW);
    if (k !== i && k >= 0 && k < found.length) setI(k);
  };
  const cur = found[i] ?? found[0];
  // Size records for this kind of sprite: your biggest and tiniest.
  const sized = state.pets.filter((p) => p.speciesId === speciesId).map((p) => SIZES.indexOf(sizeOf(p)));
  const sizeLine = sized.length > 1 ? `Your biggest: ${SIZES[Math.max(...sized)]} · tiniest: ${SIZES[Math.min(...sized)]}` : sized.length === 1 ? `Size: ${SIZE_INFO[SIZES[sized[0]]].label}` : null;
  const owned = cur.owned;
  const line = owned.length
    ? `You have ${owned.length}: ${owned.slice(0, 3).map((p) => `Lv ${levelFor(p.xp)}`).join(', ')}${owned.length > 3 ? '…' : ''}`
    : cur.key === 'normal' ? 'None on your team right now.' : 'Found before. Not on your team now.';
  const look = (k: StyleKey) => ({ shiny: k === 'shiny', skin: k === 'normal' || k === 'shiny' ? undefined : k });

  return (
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <Animated.View style={[styles.card, { width: cardW, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1] }) }], opacity: pop }]}>
        <View style={{ height: stageH + 20 }}>
          <View style={StyleSheet.absoluteFill}><Backdrop element={sp.element} sky={skyNow()} /></View>
          <ScrollView ref={pager} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32} onMomentumScrollEnd={onScroll}>
            {found.map((st) => (
              <View key={st.key} style={{ width: cardW, height: stageH + 20, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 8 }}>
                <PetSprite species={sp} stage="adult" size={stageH - 10} {...look(st.key)} mood="joy" />
              </View>
            ))}
          </ScrollView>
          {found.length > 1 ? (
            <>
              <View style={styles.dots} pointerEvents="none">
                {found.map((st, k) => <View key={st.key} style={[styles.dot, k === i && styles.dotOn]} />)}
              </View>
              {i > 0 ? <Pressable onPress={() => go(i - 1)} style={[styles.arrow, { left: 10, top: stageH / 2 }]} accessibilityRole="button" accessibilityLabel="Previous style"><Text style={styles.arrowTxt}>‹</Text></Pressable> : null}
              {i < found.length - 1 ? <Pressable onPress={() => go(i + 1)} style={[styles.arrow, { right: 10, top: stageH / 2 }]} accessibilityRole="button" accessibilityLabel="Next style"><Text style={styles.arrowTxt}>›</Text></Pressable> : null}
            </>
          ) : null}
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>{sp.name}</Text>
          <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
            <RarityBadge rarity={sp.rarity} />
            <View style={[styles.stylePill, { backgroundColor: styleColor(cur.key) }]}><Text style={styles.stylePillTxt}>{styleLabel(cur.key)}</Text></View>
          </View>
          <Text style={styles.owned}>{line}</Text>
          {sizeLine ? <Text style={styles.owned}>{sizeLine}</Text> : null}
          {owned.length ? (
            <Pressable onPress={() => overlay.open(<PetSheet petId={owned[0].id} onClose={overlay.close} />)} style={({ pressed }) => [styles.btn, pressed && { opacity: 0.85 }]} accessibilityRole="button">
              <Text style={styles.btnTxt}>See this sprite</Text>
            </Pressable>
          ) : (
            <View style={[styles.btn, { opacity: 0 }]} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"><Text style={styles.btnTxt}> </Text></View>
          )}
          <Text style={styles.head}>STYLES · {found.length} OF {styles_.length} FOUND</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ alignSelf: 'stretch' }} contentContainerStyle={{ gap: 6, paddingRight: 4 }}>
            {found.map((st, k) => (
              <Pressable key={st.key} onPress={() => go(k)} style={styles.thumbWrap} accessibilityRole="button" accessibilityLabel={styleLabel(st.key)} accessibilityState={{ selected: k === i }}>
                <View style={[styles.thumb, { borderColor: k === i ? styleColor(st.key) : '#E3E9E7' }]}>
                  <PetSprite species={sp} stage="adult" size={42} {...look(st.key)} />
                </View>
                <Text style={[styles.thumbLbl, { color: styleColor(st.key) }]} numberOfLines={1}>{styleLabel(st.key)}</Text>
              </Pressable>
            ))}
            {locked.map((st) => (
              <View key={st.key} style={styles.thumbWrap} accessibilityLabel={`${styleLabel(st.key)}, not found yet`}>
                <View style={[styles.thumb, { borderColor: 'transparent', backgroundColor: '#EEF2F1' }]}>
                  <PetSprite species={sp} stage="adult" size={40} silhouette />
                </View>
                <Text style={[styles.thumbLbl, { color: '#9AA7A9' }]} numberOfLines={1}>{styleLabel(st.key)}</Text>
              </View>
            ))}
          </ScrollView>
          <Text style={styles.blurb}>{sp.blurb}</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(16,20,36,0.85)', justifyContent: 'center', alignItems: 'center', padding: space.md, zIndex: 120 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 26, overflow: 'hidden' },
  dots: { position: 'absolute', top: 12, left: 0, right: 0, flexDirection: 'row', gap: 5, justifyContent: 'center' },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(36,50,58,0.25)' },
  dotOn: { width: 18, backgroundColor: '#24323A' },
  arrow: { position: 'absolute', width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.88)', alignItems: 'center', justifyContent: 'center' },
  arrowTxt: { fontSize: 22, fontWeight: '900', color: '#24323A', marginTop: -2 },
  info: { padding: space.md, alignItems: 'center', gap: 6 },
  name: { fontSize: 24, fontWeight: '800', color: '#1F2A2E' },
  stylePill: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  stylePillTxt: { color: '#FFFFFF', fontSize: 12, fontWeight: '900' },
  owned: { fontSize: 13, fontWeight: '800', color: '#4F5F63', textAlign: 'center' },
  btn: { alignSelf: 'stretch', backgroundColor: '#2FB58A', borderRadius: 14, paddingVertical: 10, alignItems: 'center' },
  btnTxt: { color: '#FFFFFF', fontWeight: '900', fontSize: 14 },
  head: { alignSelf: 'flex-start', fontSize: 11, fontWeight: '900', color: '#6C8079', marginTop: 6 },
  thumbWrap: { width: 54, alignItems: 'center' },
  thumb: { width: 52, height: 52, borderRadius: 14, borderWidth: 2.5, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' },
  thumbLbl: { fontSize: 10, fontWeight: '900', marginTop: 2 },
  blurb: { fontSize: 13, fontWeight: '700', color: '#4F5F63', textAlign: 'center', lineHeight: 18, marginTop: 4 },
});
