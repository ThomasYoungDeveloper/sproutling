import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polyline } from 'react-native-svg';
import type { Gesture, MoveDef } from '../game/stats';
import { GRADE_LABEL, type Grade } from '../game/battle';
import { buzz } from './fx';

/**
 * The little action game you play when you pick a move. Each attack style has its own gesture;
 * how well you do it sets the hit (80% on a miss up to 115% on a perfect). Doing nothing still lands a weak hit.
 */

type Pt = { x: number; y: number };
interface GameProps { w: number; h: number; foe: Pt; hard: 0 | 1 | 2; sig: boolean; color: string; finish: (g: Grade) => void }

const HELP: Record<Exclude<Gesture, 'instant'>, string> = {
  tap: 'Tap when the ring hits the circle',
  mash: 'Tap as fast as you can!',
  rhythm: 'Tap as each note reaches the circle',
  trace: 'Trace the path from the start',
  circle: 'Draw a circle around the foe',
  pop: 'Pop every bubble',
  flick: 'Flick toward the foe',
  hold: 'Hold, then let go in the green',
};
const GRADE_COLOR: Record<Grade, string> = { miss: '#C9D3EA', good: '#9BE58F', great: '#7FD3FF', perfect: '#FFD64A' };

/** Re-renders every frame while `on`, returning ms since it turned on. */
function useClock(on: boolean) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!on) return;
    const start = Date.now();
    let id = 0;
    const step = () => {
      setT(Date.now() - start);
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [on]);
  return t;
}

/** Touch handlers on a full-size layer. Children must use pointerEvents="none" so locations stay relative to the layer. */
function touch(h: { down?: (p: Pt) => void; move?: (p: Pt) => void; up?: (p: Pt) => void }) {
  const at = (e: any): Pt => ({ x: e.nativeEvent.locationX, y: e.nativeEvent.locationY });
  return {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: any) => h.down?.(at(e)),
    onResponderMove: (e: any) => h.move?.(at(e)),
    onResponderRelease: (e: any) => h.up?.(at(e)),
  };
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);

export function GestureGame({ gesture, move, color, foe, onDone }: { gesture: Exclude<Gesture, 'instant'>; move: MoveDef; color: string; foe: Pt; onDone: (g: Grade) => void }) {
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [phase, setPhase] = useState<'ready' | 'play' | 'done'>('ready');
  const [grade, setGrade] = useState<Grade | null>(null);
  const pop = useRef(new Animated.Value(0)).current;
  const hard: 0 | 1 | 2 = move.signature || move.cost >= 3 ? 2 : move.cost === 2 ? 1 : 0;

  useEffect(() => {
    const t = setTimeout(() => setPhase('play'), 650);
    return () => clearTimeout(t);
  }, []);

  const finish = (g: Grade) => {
    if (phase === 'done') return;
    setPhase('done');
    setGrade(g);
    buzz(g === 'perfect' ? 'success' : g === 'miss' ? 'light' : 'medium', g === 'miss' ? 'thud' : 'chime');
    pop.setValue(0);
    Animated.spring(pop, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true }).start();
    setTimeout(() => onDone(g), 750);
  };

  const props = size ? { w: size.w, h: size.h, foe: { x: Math.min(foe.x, size.w - 40), y: Math.min(foe.y, size.h - 40) }, hard, sig: !!move.signature, color, finish } : null;
  return (
    <View style={StyleSheet.absoluteFill} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(16,22,40,0.55)' }]} />
      {props && phase === 'play' ? <Game gesture={gesture} {...props} /> : null}
      <View pointerEvents="none" style={styles.top}>
        <Text style={styles.move} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.65}>{move.name}</Text>
        <Text style={styles.help}>{phase === 'ready' ? 'Get ready…' : HELP[gesture]}</Text>
      </View>
      {grade ? (
        <View pointerEvents="none" style={styles.gradeWrap}>
          <Animated.Text style={[styles.grade, { color: GRADE_COLOR[grade], opacity: pop, transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }]}>
            {GRADE_LABEL[grade].toUpperCase()}{grade === 'perfect' ? '!' : ''}
          </Animated.Text>
        </View>
      ) : null}
    </View>
  );
}

function Game({ gesture, ...p }: GameProps & { gesture: Exclude<Gesture, 'instant'> }) {
  switch (gesture) {
    case 'tap': return <TapGame {...p} />;
    case 'mash': return <MashGame {...p} />;
    case 'rhythm': return <RhythmGame {...p} />;
    case 'trace': return <TraceGame {...p} />;
    case 'circle': return <CircleGame {...p} />;
    case 'pop': return <PopGame {...p} />;
    case 'flick': return <FlickGame {...p} />;
    case 'hold': return <HoldGame {...p} />;
  }
}

/* ---------- Tap: a gold ring closes on the foe ---------- */
function TapGame({ foe, hard, finish }: GameProps) {
  const D = [1100, 950, 850][hard];
  const scale = useRef(new Animated.Value(2.6)).current;
  const start = useRef(Date.now()).current;
  const done = useRef(false);
  useEffect(() => {
    Animated.timing(scale, { toValue: 0.44, duration: D * 1.35, easing: Easing.linear, useNativeDriver: true }).start();
    const t = setTimeout(() => !done.current && ((done.current = true), finish('miss')), D * 1.35);
    return () => clearTimeout(t);
  }, []);
  const tap = () => {
    if (done.current) return;
    done.current = true;
    scale.stopAnimation();
    const err = Math.abs(Date.now() - start - D) / D;
    finish(err <= 0.06 ? 'perfect' : err <= 0.13 ? 'great' : err <= 0.25 ? 'good' : 'miss');
  };
  const R = 40;
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: tap })}>
      <View pointerEvents="none" style={[styles.ring, { left: foe.x - R, top: foe.y - R, width: R * 2, height: R * 2, borderRadius: R, borderColor: 'rgba(255,255,255,0.9)' }]} />
      <Animated.View pointerEvents="none" style={[styles.ring, { left: foe.x - R, top: foe.y - R, width: R * 2, height: R * 2, borderRadius: R, borderColor: '#FFD64A', borderWidth: 5, transform: [{ scale }] }]} />
    </View>
  );
}

/* ---------- Mash: tap fast to fill the bar ---------- */
function MashGame({ w, h, hard, finish }: GameProps) {
  const LIMIT = 2000;
  const target = [14, 15, 16][hard];
  const [n, setN] = useState(0);
  const count = useRef(0);
  const burst = useRef(new Animated.Value(0)).current;
  const t = useClock(true);
  useEffect(() => {
    const id = setTimeout(() => {
      const c = count.current;
      finish(c >= target ? 'perfect' : c >= target * 0.78 ? 'great' : c >= target * 0.5 ? 'good' : 'miss');
    }, LIMIT);
    return () => clearTimeout(id);
  }, []);
  const tap = () => {
    count.current += 1;
    setN(count.current);
    burst.setValue(0);
    Animated.timing(burst, { toValue: 1, duration: 260, useNativeDriver: true }).start();
    if (count.current % 3 === 0) buzz('light', 'none');
  };
  const fill = Math.min(1, n / target);
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: tap })}>
      <Animated.View pointerEvents="none" style={[styles.ring, { left: w / 2 - 50, top: h * 0.55 - 50, width: 100, height: 100, borderRadius: 50, borderColor: 'rgba(255,255,255,0.7)', opacity: burst.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }), transform: [{ scale: burst.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.6] }) }] }]} />
      <Text pointerEvents="none" style={[styles.big, { position: 'absolute', left: 0, right: 0, top: h * 0.55 - 24, textAlign: 'center' }]}>{n ? `x${n}` : 'Tap!'}</Text>
      <View pointerEvents="none" style={[styles.bar, { left: 30, right: 30, bottom: 26 }]}>
        <View style={{ width: `${fill * 100}%`, height: '100%', borderRadius: 7, backgroundColor: fill >= 1 ? '#FFD64A' : '#7FD3FF' }} />
      </View>
      <View pointerEvents="none" style={[styles.timer, { width: `${Math.max(0, 1 - t / LIMIT) * 100}%` }]} />
    </View>
  );
}

/* ---------- Rhythm: notes slide into a circle ---------- */
function RhythmGame({ w, h, hard, sig, finish }: GameProps) {
  const n = sig ? 6 : [3, 4, 5][hard];
  const GAP = 520, TRAVEL = 1100;
  const win = [1, 0.9, 0.8][hard];
  const hits = useMemo(() => Array.from({ length: n }, (_, i) => TRAVEL + i * GAP), [n]);
  const judged = useRef<(number | null)[]>(Array(n).fill(null));
  const [flash, setFlash] = useState(0);
  const t = useClock(true);
  const end = hits[n - 1] + 260;
  const ended = useRef(false);
  const hitX = 64, y = h * 0.62;
  useEffect(() => {
    if (t < end || ended.current) return;
    ended.current = true;
    const avg = judged.current.reduce<number>((a, s) => a + (s ?? 0), 0) / n;
    finish(avg >= 2.6 ? 'perfect' : avg >= 1.9 ? 'great' : avg >= 1 ? 'good' : 'miss');
  }, [t]);
  const tap = () => {
    let best = -1, bestDt = 1e9;
    hits.forEach((ht, i) => {
      const dt = Math.abs(t - ht);
      if (judged.current[i] === null && dt < bestDt) { best = i; bestDt = dt; }
    });
    if (best < 0 || bestDt > 200 * win) return;
    judged.current[best] = bestDt <= 70 * win ? 3 : bestDt <= 130 * win ? 2 : 1;
    setFlash((f) => f + 1);
    buzz('light', 'none');
  };
  const NOTE = ['#8E7CE0', '#2E9BD6', '#5DBB63', '#FF8A4C', '#E3A800', '#B04FC0'];
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: tap })}>
      <View pointerEvents="none" style={{ position: 'absolute', left: 30, right: 16, top: y - 2, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)' }} />
      <View pointerEvents="none" key={flash} style={[styles.ring, { left: hitX - 26, top: y - 26, width: 52, height: 52, borderRadius: 26, borderColor: '#FFD64A', borderWidth: 4, backgroundColor: flash ? 'rgba(255,214,74,0.25)' : 'transparent' }]} />
      {hits.map((ht, i) => {
        const x = hitX + ((ht - t) / TRAVEL) * (w - hitX - 30);
        const s = judged.current[i];
        if (x > w + 20 || (s !== null && t > ht + 120) || t > ht + 260) return null;
        return <View key={i} pointerEvents="none" style={{ position: 'absolute', left: x - 17, top: y - 17, width: 34, height: 34, borderRadius: 17, backgroundColor: NOTE[i % NOTE.length], borderWidth: 3, borderColor: '#fff', opacity: s !== null ? 0.3 : 1 }} />;
      })}
    </View>
  );
}

/* ---------- Trace: follow a path toward the foe ---------- */
function TraceGame({ w, h, foe, hard, finish }: GameProps) {
  const LIMIT = [2600, 2300, 2000][hard];
  const R = [34, 30, 26][hard];
  const pts = useMemo(() => {
    const a = { x: w * 0.1, y: h * 0.78 }, b = { x: w * 0.35, y: h * 0.25 }, c = { x: w * 0.55, y: h * 0.95 }, d = { x: foe.x - 20, y: foe.y + 30 };
    return Array.from({ length: 60 }, (_, i) => {
      const t = i / 59, u = 1 - t;
      return { x: u * u * u * a.x + 3 * u * u * t * b.x + 3 * u * t * t * c.x + t * t * t * d.x, y: u * u * u * a.y + 3 * u * u * t * b.y + 3 * u * t * t * c.y + t * t * t * d.y };
    });
  }, [w, h]);
  const st = useRef({ started: false, reached: 0, on: 0, off: 0, done: false });
  const [reached, setReached] = useState(0);
  const t = useClock(true);
  const end = () => {
    const s = st.current;
    if (s.done) return;
    s.done = true;
    const cov = s.reached / (pts.length - 1), acc = s.on / Math.max(1, s.on + s.off);
    finish(cov >= 0.95 ? (acc >= 0.9 ? 'perfect' : acc >= 0.75 ? 'great' : 'good') : cov >= 0.5 ? 'good' : 'miss');
  };
  useEffect(() => { if (t >= LIMIT) end(); }, [t]);
  const track = (p: Pt) => {
    const s = st.current;
    if (s.done) return;
    if (!s.started) {
      if (dist(p, pts[0]) > R * 1.6) return;
      s.started = true;
    }
    let best = -1, bd = 1e9;
    for (let i = Math.max(0, s.reached - 4); i < Math.min(pts.length, s.reached + 9); i++) {
      const d = dist(p, pts[i]);
      if (d < bd) { bd = d; best = i; }
    }
    if (bd <= R) { s.on++; if (best > s.reached) { s.reached = best; setReached(best); } } else s.off++;
    if (s.reached >= pts.length - 2) end();
  };
  const d = pts.map((q, i) => `${i ? 'L' : 'M'}${q.x.toFixed(1)} ${q.y.toFixed(1)}`).join(' ');
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: track, move: track, up: () => st.current.started && end() })}>
      <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
        <Path d={d} stroke="rgba(255,255,255,0.3)" strokeWidth={R * 1.4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
        <Path d={d} stroke="rgba(255,255,255,0.8)" strokeWidth={3} strokeDasharray="4 10" fill="none" />
        {reached > 0 ? <Polyline points={pts.slice(0, reached + 1).map((q) => `${q.x},${q.y}`).join(' ')} stroke="#7FD3FF" strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
        <Circle cx={pts[0].x} cy={pts[0].y} r={18} fill="#FFD64A" stroke="#fff" strokeWidth={3} />
      </Svg>
      <View pointerEvents="none" style={[styles.timer, { width: `${Math.max(0, 1 - t / LIMIT) * 100}%` }]} />
    </View>
  );
}

/* ---------- Circle: draw a loop around the foe ---------- */
function CircleGame({ w, h, foe, hard, finish }: GameProps) {
  const LIMIT = [2600, 2300, 2000][hard];
  const R = Math.min(80, foe.x - 10, w - foe.x - 10, foe.y - 10, h - foe.y - 10);
  const st = useRef({ last: null as number | null, total: 0, on: 0, off: 0, done: false });
  const [trail, setTrail] = useState<Pt[]>([]);
  const t = useClock(true);
  const end = () => {
    const s = st.current;
    if (s.done) return;
    s.done = true;
    const full = Math.abs(s.total) >= Math.PI * 2, acc = s.on / Math.max(1, s.on + s.off);
    finish(full ? (acc >= 0.85 ? 'perfect' : acc >= 0.65 ? 'great' : 'good') : Math.abs(s.total) >= Math.PI * 1.5 ? 'good' : 'miss');
  };
  useEffect(() => { if (t >= LIMIT) end(); }, [t]);
  const track = (p: Pt) => {
    const s = st.current;
    if (s.done) return;
    const r = dist(p, foe);
    setTrail((tr) => [...tr.slice(-90), p]);
    if (r < R * 0.55 || r > R * 1.6) { s.last = null; s.off++; return; }
    if (r >= R * 0.7 && r <= R * 1.35) s.on++; else s.off++;
    const a = Math.atan2(p.y - foe.y, p.x - foe.x);
    if (s.last !== null) {
      let da = a - s.last;
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      s.total += da;
    }
    s.last = a;
    if (Math.abs(s.total) >= Math.PI * 2) end();
  };
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: track, move: track, up: end })}>
      <Svg pointerEvents="none" width={w} height={h} style={StyleSheet.absoluteFill}>
        <Circle cx={foe.x} cy={foe.y} r={R} stroke="rgba(255,255,255,0.3)" strokeWidth={R * 0.6} fill="none" />
        <Circle cx={foe.x} cy={foe.y} r={R} stroke="rgba(255,255,255,0.8)" strokeWidth={3} strokeDasharray="4 10" fill="none" />
        {trail.length > 1 ? <Polyline points={trail.map((q) => `${q.x},${q.y}`).join(' ')} stroke="#9BE58F" strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" fill="none" /> : null}
      </Svg>
      <View pointerEvents="none" style={[styles.timer, { width: `${Math.max(0, 1 - t / LIMIT) * 100}%` }]} />
    </View>
  );
}

/* ---------- Pop: bubbles appear, tap each before it fades ---------- */
function PopGame({ w, h, hard, finish }: GameProps) {
  const n = [4, 5, 6][hard], EVERY = [480, 430, 380][hard], LIFE = [1000, 900, 800][hard];
  const spots = useMemo(() => {
    const out: Pt[] = [];
    while (out.length < n) {
      const p = { x: w * (0.15 + Math.random() * 0.7), y: h * (0.25 + Math.random() * 0.5) };
      if (out.every((q) => dist(p, q) > 80) || out.length && Math.random() < 0.05) out.push(p);
    }
    return out;
  }, [w, h]);
  const popped = useRef<boolean[]>(Array(n).fill(false));
  const [, force] = useState(0);
  const t = useClock(true);
  const ended = useRef(false);
  useEffect(() => {
    if (ended.current || t < (n - 1) * EVERY + LIFE + 100) return;
    ended.current = true;
    const c = popped.current.filter(Boolean).length;
    finish(c === n ? 'perfect' : c >= n - 1 ? 'great' : c >= Math.ceil(n / 2) ? 'good' : 'miss');
  }, [t]);
  const tap = (p: Pt) => {
    spots.forEach((q, i) => {
      const age = t - i * EVERY;
      if (!popped.current[i] && age >= 0 && age <= LIFE && dist(p, q) <= 38) {
        popped.current[i] = true;
        force((x) => x + 1);
        buzz('light', 'pop');
      }
    });
  };
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: tap })}>
      {spots.map((q, i) => {
        const age = t - i * EVERY;
        if (age < 0 || age > LIFE || popped.current[i]) return null;
        const k = Math.min(1, age / 120), fade = 1 - Math.max(0, (age - LIFE * 0.6) / (LIFE * 0.4)) * 0.6;
        return (
          <View key={i} pointerEvents="none" style={{ position: 'absolute', left: q.x - 26, top: q.y - 26, width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(176,79,192,0.75)', borderWidth: 3, borderColor: 'rgba(255,255,255,0.9)', opacity: fade, transform: [{ scale: k }] }}>
            <View style={{ position: 'absolute', left: 10, top: 8, width: 12, height: 9, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.85)' }} />
          </View>
        );
      })}
    </View>
  );
}

/* ---------- Flick: a fast swipe toward the foe ---------- */
function FlickGame({ w, h, foe, hard, finish }: GameProps) {
  const MAXDT = [400, 350, 300][hard];
  const from = { x: w * 0.25, y: h * 0.8 };
  const dir = Math.atan2(foe.y - from.y, foe.x - from.x);
  const st = useRef<{ p: Pt; at: number } | null>(null);
  const done = useRef(false);
  const nudge = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.loop(Animated.sequence([
      Animated.timing(nudge, { toValue: 1, duration: 450, useNativeDriver: true }),
      Animated.timing(nudge, { toValue: 0, duration: 450, useNativeDriver: true }),
    ])).start();
    const t = setTimeout(() => !done.current && ((done.current = true), finish('miss')), 2500);
    return () => clearTimeout(t);
  }, []);
  const up = (p: Pt) => {
    const s = st.current;
    if (!s || done.current) return;
    done.current = true;
    const dx = p.x - s.p.x, dy = p.y - s.p.y, dt = Date.now() - s.at;
    if (Math.hypot(dx, dy) < 70 || dt > MAXDT) return finish('miss');
    let err = Math.abs(Math.atan2(dy, dx) - dir) * (180 / Math.PI);
    if (err > 180) err = 360 - err;
    finish(err <= 10 && dt <= 250 ? 'perfect' : err <= 20 ? 'great' : err <= 35 ? 'good' : 'miss');
  };
  const deg = (dir * 180) / Math.PI;
  const shift = nudge.interpolate({ inputRange: [0, 1], outputRange: [0, 14] });
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: (p) => (st.current = { p, at: Date.now() }), up })}>
      <View pointerEvents="none" style={{ position: 'absolute', left: from.x - 26, top: from.y - 26, width: 52, height: 52, borderRadius: 26, borderWidth: 3, borderColor: 'rgba(255,255,255,0.85)', backgroundColor: 'rgba(255,255,255,0.15)' }} />
      <View pointerEvents="none" style={{ position: 'absolute', left: from.x, top: from.y, width: 0, height: 0, transform: [{ rotate: `${deg}deg` }] }}>
        <Animated.View style={{ position: 'absolute', left: 40, top: -24, transform: [{ translateX: shift }] }}>
          <Svg width={110} height={48}><Path d="M4 24 H96 M76 6 L100 24 L76 42" stroke="#fff" strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" fill="none" opacity={0.85} /></Svg>
        </Animated.View>
      </View>
    </View>
  );
}

/* ---------- Hold and release: let go in the sweet spot ---------- */
function HoldGame({ w, h, hard, finish }: GameProps) {
  const T = [1500, 1300, 1150][hard];
  const SWEET = 0.77;
  const [downAt, setDownAt] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const done = useRef(false);
  useEffect(() => {
    if (downAt === null) {
      const t = setTimeout(() => !done.current && ((done.current = true), finish('miss')), 2500);
      return () => clearTimeout(t);
    }
    let id = 0;
    const step = () => {
      const f = Math.pow((Date.now() - downAt) / T, 1.6);
      setNow(f);
      if (f >= 1) {
        if (!done.current) { done.current = true; finish('miss'); }
        return;
      }
      id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [downAt]);
  const release = () => {
    if (downAt === null || done.current) return;
    done.current = true;
    const err = Math.abs(Math.pow((Date.now() - downAt) / T, 1.6) - SWEET);
    finish(err <= 0.035 ? 'perfect' : err <= 0.075 ? 'great' : err <= 0.14 ? 'good' : 'miss');
  };
  const MH = Math.min(170, h * 0.6), top = h * 0.5 - MH / 2;
  const f = Math.min(1, now);
  return (
    <View style={StyleSheet.absoluteFill} {...touch({ down: () => downAt === null && setDownAt(Date.now()), up: release })}>
      <View pointerEvents="none" style={{ position: 'absolute', right: 26, top, width: 26, height: MH, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: `${(SWEET - 0.06) * 100}%`, height: '12%', backgroundColor: 'rgba(127,255,170,0.5)' }} />
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: `${f * 100}%`, backgroundColor: f > SWEET + 0.06 ? '#FF5A3C' : f > SWEET - 0.06 ? '#9BE58F' : '#FFD64A' }} />
      </View>
      <View pointerEvents="none" style={[styles.ring, { left: w / 2 - 55, top: h * 0.55 - 55, width: 110, height: 110, borderRadius: 55, borderColor: '#FFD64A', borderWidth: 4, opacity: downAt === null ? 0.5 : 1, transform: [{ scale: 0.6 + f * 0.7 }] }]} />
      <Text pointerEvents="none" style={[styles.big, { position: 'absolute', left: 0, right: 0, top: h * 0.55 - 20, textAlign: 'center', fontSize: 20 }]}>{downAt === null ? 'Hold' : 'Let go!'}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 12, alignSelf: 'center', alignItems: 'center', backgroundColor: 'rgba(16,22,40,0.72)', borderRadius: 16, paddingHorizontal: 16, paddingVertical: 8, maxWidth: '92%' },
  move: { color: '#FFFFFF', fontSize: 20, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.4)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  help: { color: '#E6ECFA', fontSize: 14, fontWeight: '800', marginTop: 2, textAlign: 'center' },
  gradeWrap: { position: 'absolute', left: 0, right: 0, top: '38%', alignItems: 'center' },
  grade: { fontSize: 40, fontWeight: '900', letterSpacing: 1, textShadowColor: 'rgba(0,0,0,0.45)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 6 },
  ring: { position: 'absolute', borderWidth: 4 },
  big: { color: '#FFFFFF', fontSize: 28, fontWeight: '900', textShadowColor: 'rgba(0,0,0,0.4)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4 },
  bar: { position: 'absolute', height: 14, borderRadius: 7, backgroundColor: 'rgba(255,255,255,0.2)', overflow: 'hidden' },
  timer: { position: 'absolute', left: 0, bottom: 0, height: 5, backgroundColor: '#FFD64A' },
});
