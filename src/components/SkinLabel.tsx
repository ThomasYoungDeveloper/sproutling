import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import type { Skin } from '../game/types';
import { SKIN_INFO } from '../game/skins';

/**
 * A label for each skin, styled like the skin itself: Slime drips, Gold shines, Rainbow scrolls,
 * Ember flickers, Galaxy and Moonlit twinkle, Retro looks like an old handheld screen.
 * `lg` for reveals, `sm` for lists. SkinWord is the colored word used inside chat sentences.
 */

type Spec = {
  bg: string[];
  horiz?: boolean;
  text: string;
  border: string;
  ring?: string;
  serif?: boolean;
  italic?: boolean;
  mono?: boolean;
  square?: boolean;
  shine?: boolean;
  rainbow?: boolean;
  drips?: string;
  stars?: string;
  dots?: string;
  flicker?: boolean;
  glow?: string;
  moon?: boolean;
  runes?: boolean;
  shadow?: string;
  /** Color of the word in chat. */
  word: string;
};

const RAINBOW = ['#FF5E7E', '#FFB443', '#FFE34D', '#5BE08A', '#4FB4FF', '#B57BFF', '#FF5E7E'];
const RAINBOW_WORD = ['#FF4F72', '#F59A1B', '#D9B400', '#2FB866', '#2F8FE8', '#9A55E8'];

const SPECS: Record<Skin, Spec> = {
  mono: { bg: ['#0B0B0B', '#0B0B0B'], text: '#FDFDFB', border: '#FDFDFB', ring: '#0B0B0B', serif: true, italic: true, drips: '#0B0B0B', word: '#111111' },
  silver: { bg: ['#F4F7FA', '#B9C6D2', '#8C9BAA', '#DCE4EB'], text: '#34424F', border: '#7D8C9B', shine: true, stars: '#FFFFFF', word: '#6F7F8F' },
  gold: { bg: ['#FFF1A8', '#F5C531', '#D99A06', '#FFD75A'], text: '#6B4300', border: '#B07A00', shine: true, stars: '#FFF7C4', word: '#C48A00' },
  rainbow: { bg: RAINBOW, horiz: true, text: '#FFFFFF', border: '#FFFFFF', ring: '#B57BFF', rainbow: true, shine: true, shadow: 'rgba(60,20,90,0.6)', word: RAINBOW_WORD[0] },
  pastel: { bg: ['#FFD3E8', '#E3D2FF', '#CFF3E6'], horiz: true, text: '#8A63B8', border: '#FFFFFF', ring: '#E3D2FF', dots: '#FFFFFF', word: '#A57BD6' },
  retro: { bg: ['#9BBC0F', '#9BBC0F'], text: '#0F380F', border: '#306230', mono: true, square: true, word: '#4C7A12' },
  sakura: { bg: ['#FFB7CF', '#F27BA6'], text: '#FFFFFF', border: '#FFE3EC', dots: '#FFE3EC', shadow: '#C9497A', word: '#E0548C' },
  ocean: { bg: ['#5FD0F5', '#1E8AB8', '#0F5F8A'], text: '#FFFFFF', border: '#BFEFFF', dots: 'rgba(255,255,255,0.8)', shadow: '#0F5F8A', word: '#1E8AB8' },
  ember: { bg: ['#FFB13B', '#E8452B', '#A51E14'], text: '#FFF3B0', border: '#FFD27A', flicker: true, word: '#E0451F' },
  moonlit: { bg: ['#2B2F7A', '#4A54B8'], text: '#FFF1B5', border: '#9AA4FF', stars: '#FFFFFF', moon: true, word: '#4A54B8' },
  crystal: { bg: ['#E8F4FF', '#9CC3FF', '#E8F4FF', '#6E8FF0', '#CFE2FF'], horiz: true, text: '#2B3F9E', border: '#FFFFFF', ring: '#7D9BF0', shine: true, stars: '#FFFFFF', word: '#4F6FE0' },
  shadow: { bg: ['#2A1747', '#130A24'], text: '#E3CCFF', border: '#6A3CC2', glow: '#B57BFF', word: '#6A3CC2' },
  galaxy: { bg: ['#1B0F3A', '#5B2B8F', '#1B0F3A'], horiz: true, text: '#FFFFFF', border: '#C79BFF', stars: '#FFFFFF', word: '#9A3FC8' },
  ancient: { bg: ['#7D5AD8', '#3F2A8A'], text: '#F2C95A', border: '#E0A93A', ring: '#3F2A8A', serif: true, dots: '#F2C95A', runes: true, shadow: '#2A1A60', word: '#5E3DC0' },
  slime: { bg: ['#B6F25A', '#5FC52A', '#3E9A17'], text: '#1E4A07', border: '#2F7A10', drips: '#4FB02A', dots: 'rgba(255,255,255,0.55)', word: '#3E9F18' },
  harvest: { bg: ['#FFB65C', '#D2601C'], text: '#FFF4DE', border: '#8A3A0C', shadow: '#8A3A0C', word: '#D2601C' },
  glacier: { bg: ['#D8F1FF', '#7EC4F0'], text: '#0F3E66', border: '#2E7FB8', shadow: '#2E7FB8', word: '#2E7FB8' },
};

const SERIF = Platform.select({ ios: 'Georgia', default: 'serif' });
const MONO = Platform.select({ ios: 'Courier', default: 'monospace' });

function useLoop(ms: number, delay = 0, bounce = false) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const step = bounce
      ? Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: ms / 2, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: ms / 2, useNativeDriver: true })])
      : Animated.sequence([Animated.delay(delay), Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.linear, useNativeDriver: true }), Animated.timing(v, { toValue: 0, duration: 0, useNativeDriver: true })]);
    const a = Animated.loop(step);
    a.start();
    return () => a.stop();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return v;
}

function Star({ x, y, s, color, delay }: { x: string; y: string; s: number; color: string; delay: number }) {
  const tw = useLoop(1600, delay, true);
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x as any, top: y as any, width: s, height: s, opacity: tw.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }), transform: [{ rotate: '45deg' }] }}>
      <View style={{ position: 'absolute', left: s / 2 - 0.75, top: 0, width: 1.5, height: s, backgroundColor: color, borderRadius: 1 }} />
      <View style={{ position: 'absolute', top: s / 2 - 0.75, left: 0, height: 1.5, width: s, backgroundColor: color, borderRadius: 1 }} />
    </Animated.View>
  );
}

function Drip({ x, color, w, delay }: { x: string; color: string; w: number; delay: number }) {
  const d = useLoop(1800, delay, true);
  return <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x as any, bottom: -w * 1.6 + 2, width: w, height: w * 1.8, borderBottomLeftRadius: w, borderBottomRightRadius: w, backgroundColor: color, transform: [{ scaleY: d.interpolate({ inputRange: [0, 1], outputRange: [0.75, 1.15] }) }] }} />;
}

export default function SkinLabel({ skin, size = 'sm' }: { skin: Skin; size?: 'sm' | 'lg' }) {
  const s = SPECS[skin];
  const lg = size === 'lg';
  const h = lg ? 40 : 20;
  const radius = s.square ? (lg ? 6 : 3) : h / 2;
  const [w, setW] = useState(0);
  const shine = useLoop(2400);
  const scroll = useLoop(3000);
  const flick = useLoop(1200, 0, true);
  const id = useRef(`sl${Math.random().toString(36).slice(2, 8)}`).current;
  const label = SKIN_INFO[skin].label;
  const textStyle: TextStyle = {
    color: s.text,
    fontSize: lg ? 18 : 10,
    fontWeight: '900',
    letterSpacing: s.mono || s.serif ? (lg ? 3 : 1.5) : lg ? 1.5 : 0.8,
    fontFamily: s.serif ? SERIF : s.mono ? MONO : undefined,
    fontStyle: s.italic ? 'italic' : 'normal',
    textShadowColor: s.glow ?? s.shadow ?? 'transparent',
    textShadowRadius: s.glow ? 8 : s.shadow ? 1 : 0,
    textShadowOffset: { width: 0, height: s.glow ? 0 : 1 },
  };
  const gradW = s.rainbow ? w * 2 : w;
  return (
    <View
      accessibilityLabel={`${label} skin`}
      style={[
        { alignSelf: 'flex-start', borderRadius: radius + (s.ring ? 2 : 0), padding: s.ring ? (lg ? 2 : 1.5) : 0, backgroundColor: s.ring },
        s.mono && { shadowColor: '#0F380F', shadowOpacity: 1, shadowRadius: 0, shadowOffset: { width: lg ? 3 : 2, height: lg ? 3 : 2 } },
      ]}
    >
      {s.flicker ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: '#FF8A2A', opacity: flick.interpolate({ inputRange: [0, 1], outputRange: [0.25, 0.6] }), transform: [{ scale: flick.interpolate({ inputRange: [0, 1], outputRange: [1.08, 1.22] }) }] }]} />
      ) : null}
      <View
        onLayout={(e) => setW(e.nativeEvent.layout.width)}
        style={{ height: h, borderRadius: radius, borderWidth: lg ? 2 : 1.5, borderColor: s.border, paddingHorizontal: lg ? (s.runes ? 28 : 18) : 8, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: s.bg[0] }}
      >
        {w > 0 ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: gradW, height: h, transform: s.rainbow ? [{ translateX: scroll.interpolate({ inputRange: [0, 1], outputRange: [0, -w] }) }] : [] }}>
            <Svg width={gradW} height={h}>
              <Defs>
                <LinearGradient id={id} x1="0" y1="0" x2={s.horiz ? '1' : '0'} y2={s.horiz ? '0' : '1'}>
                  {(s.rainbow ? [...RAINBOW, ...RAINBOW.slice(1)] : s.bg).map((c, i, arr) => (
                    <Stop key={i} offset={arr.length === 1 ? 0 : i / (arr.length - 1)} stopColor={c} />
                  ))}
                </LinearGradient>
              </Defs>
              <Rect x={0} y={0} width={gradW} height={h} fill={`url(#${id})`} />
            </Svg>
          </Animated.View>
        ) : null}
        {s.dots ? (
          <>
            <View pointerEvents="none" style={[styles.dot, { left: '10%', top: '22%', width: lg ? 6 : 3, height: lg ? 6 : 3, backgroundColor: s.dots }]} />
            <View pointerEvents="none" style={[styles.dot, { left: '86%', top: '60%', width: lg ? 4 : 2, height: lg ? 4 : 2, backgroundColor: s.dots }]} />
            {lg ? <View pointerEvents="none" style={[styles.dot, { left: '50%', top: '78%', width: 3, height: 3, backgroundColor: s.dots }]} /> : null}
          </>
        ) : null}
        {s.stars ? (
          <>
            <Star x="84%" y="8%" s={lg ? 9 : 6} color={s.stars} delay={0} />
            <Star x="6%" y="55%" s={lg ? 7 : 5} color={s.stars} delay={500} />
          </>
        ) : null}
        {s.moon && lg ? <View pointerEvents="none" style={{ position: 'absolute', right: 6, top: 5, width: 10, height: 10, borderRadius: 5, borderLeftWidth: 3, borderBottomWidth: 1, borderColor: '#FFF1B5', transform: [{ rotate: '-20deg' }] }} /> : null}
        {s.runes && lg ? (
          <>
            <Text style={[styles.rune, { left: 8 }]}>Δ</Text>
            <Text style={[styles.rune, { right: 8 }]}>Π</Text>
          </>
        ) : null}
        <Text style={textStyle} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>
          {label.toUpperCase()}
        </Text>
        {s.shine && w > 0 ? (
          <Animated.View pointerEvents="none" style={{ position: 'absolute', top: -h * 0.2, left: 0, width: h * 0.7, height: h * 1.4, backgroundColor: 'rgba(255,255,255,0.65)', transform: [{ translateX: shine.interpolate({ inputRange: [0, 0.6, 1], outputRange: [-h, w + h, w + h] }) }, { rotate: '20deg' }] }} />
        ) : null}
      </View>
      {s.drips ? (
        <>
          <Drip x="22%" color={s.drips} w={lg ? 7 : 4} delay={0} />
          <Drip x="48%" color={s.drips} w={lg ? 6 : 3} delay={500} />
          {skin === 'slime' ? <Drip x="74%" color={s.drips} w={lg ? 7 : 4} delay={900} /> : null}
        </>
      ) : null}
    </View>
  );
}

/** The skin's name as a colored word, for use inside a sentence (guild chat). Rainbow cycles its colors. */
export function SkinWord({ skin, style }: { skin: Skin; style?: TextStyle }) {
  const s = SPECS[skin];
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!s.rainbow) return;
    const t = setInterval(() => setI((n) => (n + 1) % RAINBOW_WORD.length), 450);
    return () => clearInterval(t);
  }, [s.rainbow]);
  return (
    <Text style={[{ fontWeight: '900', color: s.rainbow ? RAINBOW_WORD[i] : s.word, fontFamily: s.serif ? SERIF : s.mono ? MONO : undefined, fontStyle: s.italic ? 'italic' : 'normal', textDecorationLine: skin === 'mono' ? 'underline' : 'none' }, style]}>
      {SKIN_INFO[skin].label}
    </Text>
  );
}

const styles = StyleSheet.create({
  dot: { position: 'absolute', borderRadius: 4 },
  rune: { position: 'absolute', color: '#F2C95A', fontSize: 11, fontWeight: '700', fontFamily: SERIF, opacity: 0.85 },
});
