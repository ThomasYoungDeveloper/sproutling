import React, { useEffect, useMemo, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DECOR_ART } from './decorArt';

/**
 * Garden decorations with their small motions. Only things that would really move have any:
 * koi swim, the lucky cat's paw waves, petals and leaves drift down, fountains ripple, the tea steams,
 * lanterns glow, the chime bell and swing sway, bees buzz, the rocket flame flickers.
 * All coordinates come in the drawing's own units (its viewBox) and are scaled here.
 */
type Pt = [number, number];
export type DecorFx =
  | { k: 'rot'; svg: string; ox: number; oy: number; a0: number; a1: number; dur: number }
  | { k: 'sway'; svg?: string; ox: number; oy: number; a: number; dur: number }
  | { k: 'rock'; ox: number; oy: number; dur: number }
  | { k: 'pulse'; svg: string; min: number; dur: number; delay: number; under?: boolean }
  | { k: 'flame'; svg: string; ox: number; oy: number; dur: number; under?: boolean }
  | { k: 'swim'; svg: string; w: number; h: number; pts: number[][]; dur: number; delay: number; still?: boolean; open?: boolean }
  | { k: 'fall'; color: string; xs: number[]; top: number; bottom: number; dur: number }
  | { k: 'ripple'; x: number; y: number; w: number; dur: number; delay: number }
  | { k: 'steam'; x: number; y: number; dur: number; delay: number }
  | { k: 'twinkle'; svg: string; x: number; y: number; w: number; dur: number; delay: number };

const STEAM = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -21 8 22"><path d="M0 0 q-3 -5 0 -10 q3 -5 0 -10" stroke="#FFFFFF" stroke-width="2.2" fill="none" stroke-linecap="round"/></svg>';

/** A 0..1 clock that loops forever (after an optional first delay). */
type Ease = 'linear' | 'wave' | 'out';
const EASE: Record<Ease, (t: number) => number> = { linear: Easing.linear, wave: Easing.inOut(Easing.sin), out: Easing.out(Easing.quad) };
function useLoop(dur: number, delay = 0, run = true, ease: Ease = 'linear') {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!run) return;
    const loop = Animated.loop(Animated.timing(v, { toValue: 1, duration: dur * 1000, easing: EASE[ease], useNativeDriver: true }));
    const anim = delay > 0 ? Animated.sequence([Animated.delay(delay * 1000), loop]) : loop;
    anim.start();
    return () => anim.stop();
  }, [v, dur, delay, run, ease]);
  return v;
}

type Geo = { sc: number; vx: number; vy: number; w: number; h: number };
/** Pixel position of a drawing point. */
const px = (g: Geo, x: number, y: number) => ({ x: (x - g.vx) * g.sc, y: (y - g.vy) * g.sc });
const origin = (g: Geo, x: number, y: number) => {
  const p = px(g, x, y);
  return `${p.x}px ${p.y}px`;
};
const full = (g: Geo) => ({ position: 'absolute' as const, left: 0, top: 0, width: g.w, height: g.h });

function Layer({ g, svg }: { g: Geo; svg: string }) {
  return <SvgXml xml={svg} width={g.w} height={g.h} />;
}

function Rot({ g, fx, run }: { g: Geo; fx: Extract<DecorFx, { k: 'rot' | 'sway' }>; run: boolean }) {
  const t = useLoop(fx.dur, 0, run, 'wave');
  const [a0, a1] = fx.k === 'rot' ? [fx.a0, fx.a1] : [-fx.a, fx.a];
  const rotate = t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${a0}deg`, `${a1}deg`, `${a0}deg`] });
  return (
    <Animated.View pointerEvents="none" style={[full(g), { transformOrigin: origin(g, fx.ox, fx.oy), transform: [{ rotate: run ? rotate : `${a0}deg` }] }]}>
      {fx.svg ? <Layer g={g} svg={fx.svg} /> : null}
    </Animated.View>
  );
}

function Pulse({ g, fx, run }: { g: Geo; fx: Extract<DecorFx, { k: 'pulse' | 'flame' }>; run: boolean }) {
  const t = useLoop(fx.dur, fx.k === 'pulse' ? fx.delay : 0, run, 'wave');
  const style =
    fx.k === 'pulse'
      ? { opacity: run ? t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [fx.min, 1, fx.min] }) : 1 }
      : { transformOrigin: origin(g, fx.ox, fx.oy), transform: [{ scaleY: run ? t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.6, 1.3, 0.6] }) : 1 }] };
  return (
    <Animated.View pointerEvents="none" style={[full(g), style]}>
      <Layer g={g} svg={fx.svg} />
    </Animated.View>
  );
}

/** Something that travels along a path of points: a koi, a bee, a fountain drop. */
function Swim({ g, fx, run }: { g: Geo; fx: Extract<DecorFx, { k: 'swim' }>; run: boolean }) {
  const t = useLoop(fx.dur, fx.delay, run, 'linear');
  const pts = fx.pts as Pt[];
  const w = fx.w * g.sc;
  const h = fx.h * g.sc;
  const anim = useMemo(() => {
    const input = pts.map((_, i) => i / (pts.length - 1));
    const xs = pts.map((p) => px(g, p[0], p[1]).x - w / 2);
    const ys = pts.map((p) => px(g, p[0], p[1]).y - h / 2);
    // Heading along each stretch, unwrapped so the fish never spins the long way round.
    const angles: number[] = [];
    pts.forEach((p, i) => {
      const q = pts[Math.min(i + 1, pts.length - 1)];
      const r = i === pts.length - 1 ? angles[i - 1] ?? 0 : (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
      const prev = angles[i - 1];
      angles.push(prev === undefined ? r : prev + ((((r - prev) % 360) + 540) % 360) - 180);
    });
    return {
      translateX: t.interpolate({ inputRange: input, outputRange: xs }),
      translateY: t.interpolate({ inputRange: input, outputRange: ys }),
      rotate: t.interpolate({ inputRange: input, outputRange: angles.map((a) => `${a}deg`) }),
      opacity: fx.open ? t.interpolate({ inputRange: [0, 0.15, 0.8, 1], outputRange: [0, 1, 1, 0] }) : 1,
      x0: xs[0],
      y0: ys[0],
      a0: angles[0],
    };
  }, [t, g, pts, w, h, fx.open]);
  const transform = run
    ? [{ translateX: anim.translateX }, { translateY: anim.translateY }, ...(fx.still ? [] : [{ rotate: anim.rotate }])]
    : [{ translateX: anim.x0 }, { translateY: anim.y0 }, ...(fx.still ? [] : [{ rotate: `${anim.a0}deg` }])];
  if (!run && fx.open) return null;
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, opacity: run ? anim.opacity : 1, transform }}>
      <SvgXml xml={fx.svg} width={w} height={h} />
    </Animated.View>
  );
}

function Petal({ g, x, fx, i }: { g: Geo; x: number; fx: Extract<DecorFx, { k: 'fall' }>; i: number }) {
  const t = useLoop(fx.dur, (i * fx.dur) / fx.xs.length, true, 'linear');
  const a = px(g, x, fx.top);
  const b = px(g, x, fx.bottom);
  const drift = 10 * g.sc;
  const sz = { w: 6 * g.sc, h: 3.6 * g.sc };
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: a.x - sz.w / 2, top: a.y, width: sz.w, height: sz.h, borderRadius: sz.h, backgroundColor: fx.color,
        opacity: t.interpolate({ inputRange: [0, 0.1, 0.85, 1], outputRange: [0, 1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, b.y - a.y] }) },
          { translateX: t.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [0, -drift, drift * 0.4, -drift * 0.3] }) },
          { rotate: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: ['-30deg', '40deg', '-20deg'] }) },
        ],
      }}
    />
  );
}

function Ripple({ g, fx }: { g: Geo; fx: Extract<DecorFx, { k: 'ripple' }> }) {
  const t = useLoop(fx.dur, fx.delay, true, 'out');
  const c = px(g, fx.x, fx.y);
  const w = fx.w * 2 * g.sc;
  const h = fx.w * 0.64 * g.sc;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: c.x - w / 2, top: c.y - h / 2, width: w, height: h, borderRadius: w, borderWidth: Math.max(1, 1.3 * g.sc / 1.2), borderColor: '#FFFFFF',
        opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.12, 1] }) }],
      }}
    />
  );
}

function Steam({ g, fx }: { g: Geo; fx: Extract<DecorFx, { k: 'steam' }> }) {
  const t = useLoop(fx.dur, fx.delay, true, 'out');
  const p = px(g, fx.x, fx.y);
  const w = 8 * g.sc;
  const h = 22 * g.sc;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: p.x - w / 2, top: p.y - h, width: w, height: h,
        opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.9, 0] }),
        transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [4 * g.sc, -6 * g.sc] }) }],
      }}
    >
      <SvgXml xml={STEAM} width={w} height={h} />
    </Animated.View>
  );
}

function Twinkle({ g, fx }: { g: Geo; fx: Extract<DecorFx, { k: 'twinkle' }> }) {
  const t = useLoop(fx.dur, fx.delay, true, 'wave');
  const p = px(g, fx.x, fx.y);
  const w = fx.w * g.sc;
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: p.x - w / 2, top: p.y - w / 2, width: w, height: w,
        opacity: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.4, 1, 0.4] }) }],
      }}
    >
      <SvgXml xml={fx.svg} width={w} height={w} />
    </Animated.View>
  );
}

/** The daruma rests, then rocks a little now and then. */
function useRock(dur: number, run: boolean) {
  const t = useLoop(dur, 0, run, 'linear');
  return t.interpolate({ inputRange: [0, 0.75, 0.82, 0.89, 0.95, 1], outputRange: ['0deg', '0deg', '-8deg', '6deg', '-3deg', '0deg'] });
}
function useSway(fx: Extract<DecorFx, { k: 'sway' }> | undefined, run: boolean) {
  const t = useLoop(fx?.dur ?? 4, 0, run && !!fx, 'wave');
  const a = fx?.a ?? 0;
  return t.interpolate({ inputRange: [0, 0.5, 1], outputRange: [`${-a}deg`, `${a}deg`, `${-a}deg`] });
}

/**
 * One decoration at a given width. `still` draws it at rest (shop and sheet icons):
 * moving parts stay in place, and loose things like petals and drops are left out.
 */
export function DecorView({ id, width, still }: { id: string; width: number; still?: boolean }) {
  const d = DECOR_ART[id];
  const run = !still;
  const fx = d?.fx ?? [];
  const wholeSway = fx.find((f): f is Extract<DecorFx, { k: 'sway' }> => f.k === 'sway' && !f.svg);
  const rockFx = fx.find((f): f is Extract<DecorFx, { k: 'rock' }> => f.k === 'rock');
  const sway = useSway(wholeSway, run);
  const rock = useRock(rockFx?.dur ?? 5, run && !!rockFx);
  if (!d) return null;
  const g: Geo = { sc: width / d.vb[2], vx: d.vb[0], vy: d.vb[1], w: width, h: width * d.aspect };
  const whole = wholeSway ?? rockFx;
  const part = (f: DecorFx, i: number) => {
    switch (f.k) {
      case 'rot':
        return <Rot key={i} g={g} fx={f} run={run} />;
      case 'sway':
        return f.svg ? <Rot key={i} g={g} fx={f} run={run} /> : null;
      case 'pulse':
      case 'flame':
        return <Pulse key={i} g={g} fx={f} run={run} />;
      case 'swim':
        return <Swim key={i} g={g} fx={f} run={run} />;
      case 'fall':
        return run ? f.xs.map((x, j) => <Petal key={`${i}-${j}`} g={g} x={x} fx={f} i={j} />) : null;
      case 'ripple':
        return run ? <Ripple key={i} g={g} fx={f} /> : null;
      case 'steam':
        return run ? <Steam key={i} g={g} fx={f} /> : null;
      case 'twinkle':
        return run ? <Twinkle key={i} g={g} fx={f} /> : null;
      default:
        return null;
    }
  };
  const under = fx.map((f, i) => ('under' in f && f.under ? part(f, i) : null));
  const over = fx.map((f, i) => ('under' in f && f.under ? null : part(f, i)));
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        width: g.w, height: g.h,
        ...(whole && run ? { transformOrigin: origin(g, whole.ox, whole.oy), transform: [{ rotate: wholeSway ? sway : rock }] } : null),
      }}
    >
      {under}
      <View style={full(g)}>
        <Layer g={g} svg={d.svg} />
      </View>
      {over}
    </Animated.View>
  );
}
