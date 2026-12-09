import React, { useEffect, useState } from 'react';
import { Animated, Easing, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, SvgXml, Text as SvgText } from 'react-native-svg';
import { POOP_ART } from './homeArt';
import { Text } from './ScaledText';
import Coin from './Coin';
import { FitSheet } from './ui';
import { play } from '../lib/sound';
import * as CN from '../game/careNeeds';
import type { GameState } from '../game/types';

/* ---------- Icons for the need bubbles (drawn, no emoji next to text) ---------- */

export function NeedIcon({ kind, size = 26 }: { kind: CN.NeedKind; size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {kind === 'hungry' ? (
        <>
          <Ellipse cx={12} cy={15} rx={9} ry={4} fill="#C98A4E" />
          <Path d="M3 13 Q3 21 12 21 Q21 21 21 13z" fill="#F7F2E8" stroke="#8A5A3A" strokeWidth={1.4} />
          <Circle cx={9} cy={12} r={1.8} fill="#E0A766" />
          <Circle cx={14} cy={11.5} r={1.8} fill="#E0A766" />
        </>
      ) : kind === 'stinky' ? (
        <>
          <Circle cx={8} cy={14} r={5} fill="#BFE7FA" stroke="#5BB8E6" strokeWidth={1.3} />
          <Circle cx={15} cy={10} r={4} fill="#BFE7FA" stroke="#5BB8E6" strokeWidth={1.3} />
          <Circle cx={16} cy={17} r={3} fill="#BFE7FA" stroke="#5BB8E6" strokeWidth={1.3} />
        </>
      ) : kind === 'sleepy' ? (
        <>
          <Path d="M5 6 h6 l-6 7 h6" stroke="#6E56CF" strokeWidth={2.2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          <Path d="M14 12 h5 l-5 6 h5" stroke="#9C88EA" strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        </>
      ) : kind === 'bored' ? (
        <>
          <Circle cx={12} cy={12} r={8} fill="#E5534B" />
          <Path d="M4 12 Q12 7 20 12 M4 12 Q12 17 20 12 M12 4 Q7 12 12 20 M12 4 Q17 12 12 20" stroke="#FFE08A" strokeWidth={1.3} fill="none" />
        </>
      ) : kind === 'pet' ? (
        <Path d="M12 20 C4 14 3 9 7 6.5 C9.5 5 11.5 6.5 12 8 C12.5 6.5 14.5 5 17 6.5 C21 9 20 14 12 20z" fill="#F08A9C" />
      ) : kind === 'walk' ? (
        <>
          <Ellipse cx={8} cy={15} rx={3} ry={4} fill="#2FB58A" />
          <Ellipse cx={16} cy={9} rx={3} ry={4} fill="#2FB58A" />
          <Circle cx={6} cy={9.5} r={1.3} fill="#2FB58A" />
          <Circle cx={9.5} cy={9} r={1.3} fill="#2FB58A" />
          <Circle cx={14} cy={3.5} r={1.3} fill="#2FB58A" />
          <Circle cx={17.5} cy={3} r={1.3} fill="#2FB58A" />
        </>
      ) : (
        <>
          <Rect x={8} y={3} width={8} height={4} rx={1.5} fill="#E5534B" />
          <Path d="M6 9 Q6 7 8 7 H16 Q18 7 18 9 V19 Q18 21 16 21 H8 Q6 21 6 19z" fill="#FFFFFF" stroke="#2A2F3E" strokeWidth={1.4} />
          <Rect x={10.5} y={11} width={3} height={7} rx={0.8} fill="#E5534B" />
          <Rect x={8.5} y={13} width={7} height={3} rx={0.8} fill="#E5534B" />
        </>
      )}
    </Svg>
  );
}

/* ---------- The face bubble that shows the status ---------- */

function Face({ status, size = 22 }: { status: CN.Status; size?: number }) {
  const ink = '#2A2F3E';
  const face = (fill: string, inner: React.ReactNode) => (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Circle cx={12} cy={12} r={10} fill={fill} />
      {inner}
    </Svg>
  );
  switch (status) {
    case 'loved':
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24">
          <Path d="M12 21 C3 14 2 8 6.5 5.5 C9 4 11 5.5 12 7.5 C13 5.5 15 4 17.5 5.5 C22 8 21 14 12 21z" fill="#F08A9C" />
        </Svg>
      );
    case 'hungry':
      return face('#FFD84D', <><Path d="M6.5 9.5 q2 -2 4 0 M13.5 9.5 q2 -2 4 0" stroke={ink} strokeWidth={1.5} fill="none" strokeLinecap="round" /><Path d="M7 13 Q12 19.5 17 13z" fill={ink} /><Path d="M9.5 15 Q12 18.5 14.5 15 Q12 16 9.5 15z" fill="#F08A9C" /><Path d="M15.8 14.5 q1.6 3 0 5 q-1.6 -2 0 -5z" fill="#7FCDEB" /></>);
    case 'stinky':
      return face('#FFE2A8', <><Path d="M7 9 l3 1.5 -3 1.5 M17 9 l-3 1.5 3 1.5" stroke={ink} strokeWidth={1.4} fill="none" strokeLinecap="round" strokeLinejoin="round" /><Path d="M8 15 q2 -2 4 0 t4 0" stroke={ink} strokeWidth={1.4} fill="none" strokeLinecap="round" /></>);
    case 'sleepy':
    case 'napping':
      return face('#D9CCFF', <><Path d="M7 10.5 q1.5 1.2 3 0 M14 10.5 q1.5 1.2 3 0" stroke={ink} strokeWidth={1.5} fill="none" strokeLinecap="round" /><Ellipse cx={12} cy={15.5} rx={1.6} ry={1.3} fill={ink} /></>);
    case 'bored':
      return face('#E2E6EA', <><Path d="M7 10 h3 M14 10 h3 M9 15.5 h6" stroke={ink} strokeWidth={1.6} strokeLinecap="round" /></>);
    case 'pet':
      return face('#FFD1DC', <><Circle cx={8.5} cy={10} r={1.5} fill={ink} /><Circle cx={15.5} cy={10} r={1.5} fill={ink} /><Path d="M8 14 Q12 17 16 14" stroke={ink} strokeWidth={1.5} fill="none" strokeLinecap="round" /><Circle cx={6} cy={13.5} r={1.6} fill="#F08A9C" opacity={0.8} /><Circle cx={18} cy={13.5} r={1.6} fill="#F08A9C" opacity={0.8} /></>);
    case 'walk':
      return face('#BFF0D4', <><Circle cx={8.5} cy={10} r={1.6} fill={ink} /><Circle cx={15.5} cy={10} r={1.6} fill={ink} /><Ellipse cx={12} cy={15.5} rx={2.5} ry={2} fill={ink} /></>);
    case 'sick':
      return face('#CFEFFF', <><Path d="M7 10 q1.5 -1 3 0 M14 10 q1.5 -1 3 0 M10 15.5 h4" stroke={ink} strokeWidth={1.4} fill="none" strokeLinecap="round" /><Path d="M13.5 12.5 q2 2 0 4 q-1.5 -2 0 -4z" fill="#7FCDEB" /><Circle cx={7} cy={13.5} r={1.6} fill="#F7A0B0" opacity={0.8} /><Circle cx={17} cy={13.5} r={1.6} fill="#F7A0B0" opacity={0.8} /></>);
    case 'mad':
      return face('#FFB8A8', <><Path d="M6.5 8 l3.5 1.5 M17.5 8 l-3.5 1.5" stroke={ink} strokeWidth={1.5} strokeLinecap="round" /><Circle cx={8.5} cy={11} r={1.3} fill={ink} /><Circle cx={15.5} cy={11} r={1.3} fill={ink} /><Path d="M9 16 q3 -2.5 6 0" stroke={ink} strokeWidth={1.5} fill="none" strokeLinecap="round" /></>);
    case 'proud':
      return face('#FFD84D', <><Path d="M7 10 h4 M13 10 h4" stroke={ink} strokeWidth={1.6} strokeLinecap="round" /><Path d="M8 14.5 Q12 17 16 14.5" stroke={ink} strokeWidth={1.6} fill="none" strokeLinecap="round" /></>);
    default:
      return face('#FFD84D', <><Circle cx={8.5} cy={10} r={1.4} fill={ink} /><Circle cx={15.5} cy={10} r={1.4} fill={ink} /><Path d="M7.5 14 Q12 18 16.5 14" stroke={ink} strokeWidth={1.6} fill="none" strokeLinecap="round" /></>);
  }
}

function useFloat(dur: number) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.loop(Animated.timing(v, { toValue: 1, duration: dur, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [v, dur]);
  return v;
}

/** The status face bubble plus a small effect around the sprite (stink lines, Zzz, hearts, a rain cloud...). */
export function StatusFx({ status, size }: { status: CN.Status | null; size: number }) {
  const t = useFloat(2600);
  if (!status) return null;
  const rise = t.interpolate({ inputRange: [0, 1], outputRange: [0, -14] });
  const fade = t.interpolate({ inputRange: [0, 0.2, 0.8, 1], outputRange: [0, 1, 1, 0] });
  const s = size / 120;
  let fx: React.ReactNode = null;
  if (status === 'stinky') {
    fx = (
      <>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, opacity: fade, transform: [{ translateY: rise }] }}>
          <Svg width={size} height={size} viewBox="0 0 120 120">
            {[[18, 70], [100, 60], [108, 86]].map(([x, y]) => <Path key={x} d={`M${x} ${y} q-6 -7 0 -14 q6 -7 0 -14`} stroke="#9C8F2E" strokeWidth={3.4} fill="none" strokeLinecap="round" />)}
          </Svg>
        </Animated.View>
        <Svg width={size} height={size} viewBox="0 0 120 120" style={{ position: 'absolute', left: 0, top: 0 }}>
          {[[46, 78, 4], [72, 88, 3.4], [58, 98, 2.8]].map(([x, y, r]) => <Ellipse key={x} cx={x} cy={y} rx={r} ry={r * 0.7} fill="#8A6A44" stroke="#2A2F3E" strokeWidth={1} />)}
          <G transform="translate(14,24)"><Ellipse cx={-3} cy={-3} rx={3} ry={2} fill="#FFFFFF" stroke="#2A2F3E" strokeWidth={1} /><Ellipse cx={3} cy={-3} rx={3} ry={2} fill="#FFFFFF" stroke="#2A2F3E" strokeWidth={1} /><Circle r={2.6} fill="#2A2F3E" /></G>
        </Svg>
      </>
    );
  } else if (status === 'sleepy' || status === 'napping') {
    fx = (
      <Animated.View style={{ position: 'absolute', right: 6 * s, top: 18 * s, opacity: fade, transform: [{ translateY: rise }] }}>
        <Text style={{ color: '#6E56CF', fontWeight: '900', fontSize: 18 * s }}>Z<Text style={{ fontSize: 13 * s }}>z</Text></Text>
      </Animated.View>
    );
  } else if (status === 'mad') {
    fx = (
      <Svg width={40 * s} height={30 * s} viewBox="0 0 40 30" style={{ position: 'absolute', right: 0, top: 6 * s }}>
        <Ellipse cx={18} cy={10} rx={14} ry={8} fill="#9AA7B8" /><Ellipse cx={25} cy={7} rx={9} ry={6} fill="#B4BFCC" />
        <Path d="M12 20 l-2 6 M20 20 l-1 6 M27 20 l-1 6" stroke="#7FA8D8" strokeWidth={2} strokeLinecap="round" />
      </Svg>
    );
  } else if (status === 'hungry') {
    fx = (
      <Svg width={40 * s} height={44 * s} viewBox="0 0 40 44" style={{ position: 'absolute', left: -4 * s, top: 0 }}>
        <Circle cx={22} cy={40} r={2.5} fill="#FFFFFF" stroke="#C3CAD6" strokeWidth={1} /><Circle cx={16} cy={32} r={4} fill="#FFFFFF" stroke="#C3CAD6" strokeWidth={1} />
        <Ellipse cx={20} cy={14} rx={16} ry={12} fill="#FFFFFF" stroke="#C3CAD6" strokeWidth={1} />
        <SvgText x={20} y={20} fontSize={16} textAnchor="middle">🍜</SvgText>
      </Svg>
    );
  } else if (status === 'sick') {
    fx = (
      <Svg width={26 * s} height={26 * s} viewBox="0 0 26 26" style={{ position: 'absolute', right: 0, bottom: 14 * s }}>
        <Path d="M4 10 h16 v6 a8 8 0 0 1 -16 0z" fill="#F7F2E8" stroke="#2A2F3E" strokeWidth={1.6} />
        <Path d="M9 7 q-2 -4 1 -7 M15 7 q-2 -4 1 -7" stroke="#C3CAD6" strokeWidth={1.4} fill="none" strokeLinecap="round" />
      </Svg>
    );
  } else if (status === 'loved' || status === 'happy' || status === 'proud') {
    const c = status === 'loved' ? '#F08A9C' : '#FFD84D';
    fx = (
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, opacity: fade, transform: [{ translateY: rise }] }}>
        <Svg width={size} height={size} viewBox="0 0 120 120">
          {[[16, 40], [104, 32], [100, 74]].map(([x, y]) => (status === 'loved'
            ? <Path key={x} d={`M${x} ${y + 6} C${x - 6} ${y + 1} ${x - 6} ${y - 4} ${x - 2} ${y - 4} C${x} ${y - 4} ${x} ${y - 2} ${x} ${y - 1} C${x} ${y - 2} ${x} ${y - 4} ${x + 2} ${y - 4} C${x + 6} ${y - 4} ${x + 6} ${y + 1} ${x} ${y + 6}z`} fill={c} />
            : <Path key={x} d={`M${x} ${y} l1.5 3.5 3.5 1.5 -3.5 1.5 -1.5 3.5 -1.5 -3.5 -3.5 -1.5 3.5 -1.5z`} fill={c} />))}
        </Svg>
      </Animated.View>
    );
  }
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: size, height: size }}>
      {fx}
      <View style={[styles.face, { right: -8 * s, top: size * 0.3 }]} accessibilityLabel={CN.STATUS_LABEL[status]}>
        <Face status={status} size={22} />
      </View>
    </View>
  );
}

/** Tappable need bubbles above the sprite. */
export function NeedBubbles({ needs, onTap, size }: { needs: CN.Need[]; onTap: (k: CN.NeedKind) => void; size: number }) {
  const t = useFloat(1800);
  const bob = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, -4, 0] });
  if (!needs.length) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, top: -size * 0.12, flexDirection: 'row', justifyContent: 'center', gap: 10 }}>
      {needs.map((n) => (
        <Animated.View key={n.kind} style={{ transform: [{ translateY: bob }] }}>
          <Pressable onPress={() => onTap(n.kind)} hitSlop={8} style={({ pressed }) => [styles.bubble, pressed && { transform: [{ scale: 0.92 }] }]} accessibilityRole="button" accessibilityLabel={`${CN.NEED_INFO[n.kind].label}. Tap to help`}>
            <NeedIcon kind={n.kind} size={28} />
            <View style={styles.tail} />
          </Pressable>
        </Animated.View>
      ))}
    </View>
  );
}

/* ---------- Sheets ---------- */

/** Bath: scrub over the sprite with your finger until the foam fills up. */
export function BathSheet({ children, onDone, onClose }: { children: React.ReactNode; onDone: () => void; onClose: () => void }) {
  const [p, setP] = useState(0);
  const [foam, setFoam] = useState<{ x: number; y: number; r: number; k: number }[]>([]);
  const [pan] = useState(() => {
    const st = { p: 0, done: false, sound: 0 };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (e, g) => {
        if (st.done) return;
        if (Date.now() - st.sound > 1500) {
          st.sound = Date.now();
          play('bubbles');
        }
        const step = Math.min(3, (Math.abs(g.vx) + Math.abs(g.vy)) * 2.2 + 0.4);
        st.p = Math.min(100, st.p + step);
        setP(st.p);
        const { locationX, locationY } = e.nativeEvent;
        if (Math.random() < 0.35) setFoam((f) => [...f.slice(-14), { x: locationX, y: locationY, r: 8 + Math.random() * 10, k: Date.now() + Math.random() }]);
        if (st.p >= 100) {
          st.done = true;
          setTimeout(onDone, 350);
        }
      },
    });
  });
  return (
    <FitSheet onClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.title}>Bath time</Text>
        <Text style={styles.sub}>Scrub with your finger.</Text>
        <View style={styles.tub} {...pan.panHandlers}>
          <View pointerEvents="none" style={{ alignItems: 'center', justifyContent: 'center', flex: 1 }}>{children}</View>
          <Svg pointerEvents="none" width="100%" height="100%" style={StyleSheet.absoluteFill}>
            {foam.map((f) => <Circle key={f.k} cx={f.x} cy={f.y} r={f.r} fill="#FFFFFF" opacity={0.92} />)}
          </Svg>
          <View pointerEvents="none" style={styles.water} />
        </View>
        <View style={styles.barTrack}><View style={[styles.barFill, { width: `${p}%`, backgroundColor: '#5BB8E6' }]} /></View>
        <Text style={styles.small}>{p >= 100 ? 'Sparkly clean!' : `${Math.round(p)}% clean`}</Text>
      </View>
    </FitSheet>
  );
}

/** Sick: medicine right away, or a free 5-minute nap. */
export function SickSheet({ name, medicine, coins, onMedicine, onBuy, onNap, onClose }: { name: string; medicine: number; coins: number; onMedicine: () => void; onBuy: () => void; onNap: () => void; onClose: () => void }) {
  return (
    <FitSheet onClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <Text style={styles.title}>{name} has the sniffles</Text>
        <Text style={styles.sub}>Give medicine to feel better right away, or tuck in for a 5-minute nap. It never gets worse.</Text>
        {medicine > 0 ? (
          <Pressable onPress={onMedicine} style={styles.btn} accessibilityRole="button"><Text style={styles.btnTxt}>Give medicine ({medicine} left)</Text></Pressable>
        ) : (
          <Pressable onPress={onBuy} disabled={coins < CN.MEDICINE_PRICE} style={[styles.btn, coins < CN.MEDICINE_PRICE && { opacity: 0.5 }]} accessibilityRole="button" accessibilityLabel={`Buy medicine for ${CN.MEDICINE_PRICE} coins`}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={styles.btnTxt}>Buy medicine</Text><Coin size={16} /><Text style={styles.btnTxt}>{CN.MEDICINE_PRICE}</Text></View>
          </Pressable>
        )}
        <Pressable onPress={onNap} style={[styles.btn, styles.btnAlt]} accessibilityRole="button"><Text style={[styles.btnTxt, { color: '#6E56CF' }]}>Nap for 5 minutes (free)</Text></Pressable>
      </View>
    </FitSheet>
  );
}

export function WalkSheet({ name, done, goal, onClose }: { name: string; done: number; goal: number; onClose: () => void }) {
  return (
    <FitSheet onClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <NeedIcon kind="walk" size={34} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{name} wants a walk</Text>
            <Text style={styles.sub}>Walk {goal} real steps together. It fills on its own.</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Coin size={16} /><Text style={styles.coinTxt}>{CN.WALK_COINS}</Text></View>
        </View>
        <View style={styles.barTrack}><View style={[styles.barFill, { width: `${(done / goal) * 100}%`, backgroundColor: '#2FB58A' }]} /></View>
        <Text style={styles.small}>{done.toLocaleString()} / {goal.toLocaleString()} steps</Text>
      </View>
    </FitSheet>
  );
}

/** Today's care: what's done, what's waiting, and coins earned. */
export function CareTodaySheet({ s, onClose }: { s: GameState; onClose: () => void }) {
  const c = CN.careOf(s);
  const earned = Math.min(c.paid, CN.PAID_PER_DAY);
  const [now] = useState(() => Date.now());
  const mins = Math.max(0, Math.round((c.nextAt - now) / 60000));
  return (
    <FitSheet onClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.handle} />
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Text style={styles.title}>Care today</Text>
          <Text style={styles.small}>{earned} of {CN.PAID_PER_DAY} paid</Text>
        </View>
        {c.needs.map((n) => (
          <View key={n.kind} style={styles.row}><NeedIcon kind={n.kind} size={24} /><Text style={styles.rowTxt}>{CN.NEED_INFO[n.kind].label}</Text><Text style={styles.wait}>Waiting</Text></View>
        ))}
        <View style={styles.row}><Text style={[styles.rowTxt, { color: '#6C8079' }]}>Needs filled today: {c.done}</Text></View>
        <Text style={styles.small}>
          {c.needs.length >= CN.MAX_NEEDS ? 'Help with these first.' : CN.awake(now) ? `Next need in about ${mins} min.` : 'Your sprite is resting for the night.'} A sprite left alone never gets worse.
        </Text>
      </View>
    </FitSheet>
  );
}

/** Pill over the yard while napping, with a countdown and Wake up. */
export function NapPill({ until, onWake, onEnd }: { until: number; onWake: () => void; onEnd: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = Math.max(0, until - now);
  const ended = left === 0;
  useEffect(() => {
    if (ended) onEnd();
    // Once, when the timer runs out.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ended]);
  const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
  return (
    <View style={styles.nap}>
      <Text style={styles.napTxt}>Napping · {m}:{String(sec).padStart(2, '0')}</Text>
      <Pressable onPress={onWake} hitSlop={8} accessibilityRole="button"><Text style={styles.napWake}>Wake up</Text></Pressable>
    </View>
  );
}

/** Small pill: care count and coins earned today. */
export function CarePill({ s, onPress }: { s: GameState; onPress: () => void }) {
  const c = CN.careOf(s);
  const coins = c.earned ?? 0;
  return (
    <Pressable onPress={onPress} style={styles.pill} accessibilityRole="button" accessibilityLabel={`Care today: ${c.paid} of ${CN.PAID_PER_DAY} paid. Open`}>
      <Text style={styles.pillTxt}>Care {c.paid}/{CN.PAID_PER_DAY}</Text>
      <Coin size={13} />
      <Text style={[styles.pillTxt, { color: '#B5830B' }]}>{coins}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  face: { position: 'absolute', width: 32, height: 32, borderRadius: 16, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 5, shadowOffset: { width: 0, height: 2 }, elevation: 3 },
  bubble: { width: 46, height: 46, borderRadius: 23, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 7, shadowOffset: { width: 0, height: 4 }, elevation: 4 },
  tail: { position: 'absolute', bottom: -5, width: 12, height: 12, backgroundColor: '#FFFFFF', transform: [{ rotate: '45deg' }] },
  sheet: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 30, gap: 10, width: '100%', maxWidth: 520, alignSelf: 'center' },
  handle: { width: 44, height: 5, borderRadius: 999, backgroundColor: '#DCE7E2', alignSelf: 'center' },
  title: { fontSize: 20, fontWeight: '900', color: '#1F2A2E' },
  sub: { fontSize: 13.5, fontWeight: '700', color: '#4F5F63', lineHeight: 19 },
  small: { fontSize: 12.5, fontWeight: '800', color: '#6C8079' },
  tub: { height: 220, borderRadius: 22, backgroundColor: '#E4F6FF', overflow: 'hidden' },
  water: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 46, backgroundColor: '#7FCDEB', opacity: 0.7 },
  barTrack: { height: 10, borderRadius: 5, backgroundColor: '#EEF2F1', overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 5 },
  btn: { backgroundColor: '#2FB58A', borderRadius: 16, paddingVertical: 13, alignItems: 'center' },
  btnAlt: { backgroundColor: '#F1ECFF' },
  btnTxt: { color: '#FFFFFF', fontWeight: '900', fontSize: 15 },
  coinTxt: { fontWeight: '900', color: '#B5830B' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6, borderTopWidth: 1, borderTopColor: '#EEF2F1' },
  rowTxt: { flex: 1, fontWeight: '900', fontSize: 14, color: '#1F2A2E' },
  wait: { fontSize: 12, fontWeight: '900', color: '#E0673A' },
  nap: { position: 'absolute', alignSelf: 'center', top: 300, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(36,50,58,0.88)', borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  napTxt: { color: '#FFFFFF', fontWeight: '900', fontSize: 13 },
  napWake: { color: '#BFF0D4', fontWeight: '900', fontSize: 13 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(255,255,255,0.94)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5 },
  pillTxt: { fontWeight: '900', fontSize: 12, color: '#24323A' },
});

/* ---------- Poops in the yard ---------- */

function PoopItem({ p, left, top, now, onPop }: { p: CN.Poop; left: number; top: number; now: number; onPop: (id: string) => number }) {
  const [popped, setPopped] = useState<number | null>(null);
  const [t] = useState(() => new Animated.Value(0));
  const flies = CN.poopFlies(p, now);
  const fading = CN.poopFading(p, now);
  const buzzT = useFloat(1400);
  const pop = () => {
    if (popped !== null) return;
    const coins = onPop(p.id);
    setPopped(coins);
    Animated.timing(t, { toValue: 1, duration: 900, easing: Easing.out(Easing.quad), useNativeDriver: true }).start();
  };
  const rise = t.interpolate({ inputRange: [0, 1], outputRange: [0, -46] });
  const fade = t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] });
  const puff = t.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0.4, 1.2, 1.4] });
  const fx = buzzT.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0, 6, 0, -6, 0] });
  return (
    <View style={{ position: 'absolute', left, top, width: 54, height: 46 }}>
      {popped === null ? (
        <Pressable onPress={pop} hitSlop={10} accessibilityRole="button" accessibilityLabel="Poop. Tap to clean up and collect coins" style={{ opacity: fading ? 0.5 : 1 }}>
          <SvgXml xml={POOP_ART[p.kind]} width={60} height={50} />
          {flies ? (
            <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 6, top: -18, transform: [{ translateX: fx }] }}>
              <Svg width={44} height={26} viewBox="0 0 44 26">
                <Path d="M12 26 q-4 -5 0 -10 q4 -5 0 -10 M32 26 q-4 -5 0 -10 q4 -5 0 -10" stroke="#9C8F2E" strokeWidth={2.6} fill="none" strokeLinecap="round" />
                <G transform="translate(22,6)"><Ellipse cx={-3} cy={-2} rx={3} ry={2} fill="#FFFFFF" stroke="#2A2F3E" strokeWidth={1} /><Ellipse cx={3} cy={-2} rx={3} ry={2} fill="#FFFFFF" stroke="#2A2F3E" strokeWidth={1} /><Circle r={2.4} fill="#2A2F3E" /></G>
              </Svg>
            </Animated.View>
          ) : null}
        </Pressable>
      ) : (
        <View pointerEvents="none" style={{ alignItems: 'center' }}>
          <Animated.View style={{ position: 'absolute', top: 6, opacity: fade, transform: [{ scale: puff }] }}>
            <Svg width={54} height={40} viewBox="0 0 54 40">
              {[[14, 22, 10], [27, 14, 12], [40, 22, 9], [33, 30, 8], [19, 31, 7]].map(([x, y, r]) => <Circle key={x * 100 + y} cx={x} cy={y} r={r} fill="#FFFFFF" opacity={0.92} />)}
            </Svg>
          </Animated.View>
          {popped > 0 ? (
            <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, opacity: fade, transform: [{ translateY: rise }], backgroundColor: '#FFFFFF', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3 }}>
              <Coin size={14} />
              <Text style={{ fontWeight: '900', color: '#B5830B', fontSize: popped >= 250 ? 17 : 13 }}>{popped.toLocaleString()}</Text>
            </Animated.View>
          ) : null}
        </View>
      )}
    </View>
  );
}

/** All poops on the lawn. Tap one to pop it for coins. */
export function PoopLayer({ poops, width, now, onPop }: { poops: CN.Poop[]; width: number; now: number; onPop: (id: string) => number }) {
  if (!width) return null;
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {poops.map((p) => (
        <PoopItem key={p.id} p={p} now={now} left={18 + p.x * Math.max(0, width - 90)} top={236 + p.y * 110} onPop={onPop} />
      ))}
    </View>
  );
}
