import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Image, StyleSheet, View } from 'react-native';
import { useScreenSize } from '../lib/screenSize';
import { RollingNumber, buzz } from './fx';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useGame } from '../state/GameContext';

const COIN = require('../../assets/items/coin.png');
const COIN_PILE = require('../../assets/items/coin_pile.png');
const SIZE = 30;

type Target = { current: any };
type Ctx = {
  /** What the coin count should show right now (it climbs as each coin lands). */
  shown: number | null;
  register: (t: Target) => () => void;
  bump: Animated.Value;
};
const CoinCtx = createContext<Ctx>({ shown: null, register: () => () => {}, bump: new Animated.Value(0) });

/** Where the last finger touch was, so coins fly from where you got them. */
const lastTouch = { x: 0, y: 0, at: 0 };
export function noteTouch(x: number, y: number) {
  lastTouch.x = x;
  lastTouch.y = y;
  lastTouch.at = Date.now();
}

/**
 * Holding the coin flight: while a chest is still closed, its coins are already in your total but shouldn't
 * fly yet. Each hold is released once (when its chest reveal closes); the coins fly when the last one lets go.
 */
let holds = 0;
const holdListeners = new Set<() => void>();
export function holdCoinFly(n = 1) {
  holds += n;
  holdListeners.forEach((f) => f());
}
export function releaseCoinFly() {
  holds = Math.max(0, holds - 1);
  holdListeners.forEach((f) => f());
}

type Rect = { x: number; y: number; w: number; h: number };
/** `rect`: where the coin count sits. A copy of it is drawn there during the flight, on top of everything, so the coins always land in a total you can see. */
type Flight = { id: number; from: { x: number; y: number }; to: { x: number; y: number }; rect: Rect; n: number; base: number; total: number };

/** Watches the coin total; when it goes up right after a tap, coins pop out and fly one by one into the coin count. */
export function CoinFlyProvider({ coins, children }: { coins: number; children: React.ReactNode }) {
  const targets = useRef(new Set<Target>()).current;
  const prev = useRef<number | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [shown, setShown] = useState<number | null>(null);
  const bump = useRef(new Animated.Value(0)).current;
  const { width, height } = useScreenSize();
  const insets = useSafeAreaInsets();

  const register = useCallback((t: Target) => {
    targets.add(t);
    return () => void targets.delete(t);
  }, [targets]);

  const [holdTick, setHoldTick] = useState(0);
  useEffect(() => {
    const f = () => setHoldTick((t) => t + 1);
    holdListeners.add(f);
    return () => void holdListeners.delete(f);
  }, []);

  useEffect(() => {
    const before = prev.current;
    if (holds > 0) {
      // Keep showing the old total until the chest is opened.
      if (before !== null && coins > before) setShown(before);
      return;
    }
    prev.current = coins;
    if (before === null || coins <= before || Date.now() - lastTouch.at > 4000) {
      if (!flight) setShown(null);
      return;
    }
    const gain = coins - before;
    const from = lastTouch.at ? { x: lastTouch.x, y: lastTouch.y } : { x: width / 2, y: height / 2 };
    const go = (rect: Rect) => {
      setShown(before);
      setFlight({ id: Date.now(), from, to: { x: rect.x + 18, y: rect.y + rect.h / 2 }, rect, n: Math.max(3, Math.min(12, Math.round(gain / 10))), base: before, total: gain });
    };
    // No coin count on screen: show one in the top right for the flight.
    const fallback = () => go({ x: width - 16 - 104, y: insets.top + 12, w: 104, h: 36 });
    const list = [...targets];
    let found = false;
    let left = list.length;
    if (!left) return fallback();
    list.forEach((t) => {
      const done = (x?: number, y?: number, w?: number, h?: number) => {
        left -= 1;
        if (!found && w && h && x! >= 0 && x! < width && y! >= 0 && y! < height) {
          found = true;
          go({ x: x!, y: y!, w, h });
        }
        if (left === 0 && !found) fallback();
      };
      if (t.current?.measureInWindow) t.current.measureInWindow(done);
      else done();
    });
  }, [coins, holdTick]); // eslint-disable-line react-hooks/exhaustive-deps

  const land = (i: number, f: Flight) => {
    setShown(i + 1 >= f.n ? f.base + f.total : f.base + Math.round((f.total * (i + 1)) / f.n));
    bump.setValue(1);
    Animated.timing(bump, { toValue: 0, duration: 160, useNativeDriver: true }).start();
    if (i % 2 === 0 || i + 1 === f.n) buzz('light', 'coin');
    if (i + 1 >= f.n) {
      setTimeout(() => {
        setFlight((cur) => (cur && cur.id === f.id ? null : cur));
        setShown(null);
      }, 120);
    }
  };

  return (
    <CoinCtx.Provider value={{ shown, register, bump }}>
      <View style={{ flex: 1 }} onStartShouldSetResponderCapture={(e) => { noteTouch(e.nativeEvent.pageX, e.nativeEvent.pageY); return false; }}>
        {children}
      </View>
      {flight ? (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={[styles.pill, { left: flight.rect.x, top: flight.rect.y, minWidth: flight.rect.w, height: flight.rect.h, borderRadius: flight.rect.h / 2 }]}>
            <Animated.View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, transform: [{ scale: bump.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] }}>
              <Image source={COIN_PILE} style={{ width: 22, height: 22 }} resizeMode="contain" />
              <RollingNumber value={shown ?? coins} prefix="" short style={styles.pillText} />
            </Animated.View>
          </View>
          {Array.from({ length: flight.n }, (_, i) => (
            <FlyingCoin key={`${flight.id}-${i}`} i={i} f={flight} onLand={() => land(i, flight)} />
          ))}
        </View>
      ) : null}
    </CoinCtx.Provider>
  );
}

function FlyingCoin({ i, f, onLand }: { i: number; f: Flight; onLand: () => void }) {
  const pop = useRef(new Animated.Value(0)).current;
  const fly = useRef(new Animated.Value(0)).current;
  // Each coin scatters a little before flying.
  const scatter = useRef({ x: (Math.random() - 0.5) * 160, y: -40 - Math.random() * 90 }).current;
  useEffect(() => {
    Animated.sequence([
      Animated.delay(i * 25),
      Animated.timing(pop, { toValue: 1, duration: 260, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
      Animated.delay(120 + i * 70),
      Animated.timing(fly, { toValue: 1, duration: 420, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]).start(({ finished }) => finished && onLand());
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const sx = f.from.x + scatter.x;
  const sy = f.from.y + scatter.y;
  return (
    <Animated.Image
      source={COIN}
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: SIZE,
        height: SIZE,
        opacity: fly.interpolate({ inputRange: [0, 0.95, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateX: Animated.add(pop.interpolate({ inputRange: [0, 1], outputRange: [f.from.x - SIZE / 2, sx - SIZE / 2] }), fly.interpolate({ inputRange: [0, 1], outputRange: [0, f.to.x - sx] })) },
          { translateY: Animated.add(pop.interpolate({ inputRange: [0, 1], outputRange: [f.from.y - SIZE / 2, sy - SIZE / 2] }), fly.interpolate({ inputRange: [0, 1], outputRange: [0, f.to.y - sy] })) },
          { scale: Animated.multiply(pop, fly.interpolate({ inputRange: [0, 1], outputRange: [1.1, 0.6] })) },
        ],
      }}
    />
  );
}

/** For a coin count: the number to show, a ref to mark it as the landing spot, and a bump style. */
export function useCoinTarget(coins: number) {
  const ctx = useContext(CoinCtx);
  const ref = useRef<any>(null);
  useEffect(() => ctx.register(ref), [ctx.register]); // eslint-disable-line react-hooks/exhaustive-deps
  return {
    ref,
    value: ctx.shown ?? coins,
    bumpStyle: { transform: [{ scale: ctx.bump.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }] },
  };
}

/** Hooks the coin flights up to the game's coin total. */
export function CoinFlyRoot({ children }: { children: React.ReactNode }) {
  const { state } = useGame();
  return <CoinFlyProvider coins={state.coins}>{children}</CoinFlyProvider>;
}

const styles = StyleSheet.create({
  pill: { position: 'absolute', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#E3ECE8', paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  pillText: { fontWeight: '700', fontSize: 14, color: '#1F2A2E', fontVariant: ['tabular-nums'] },
});
