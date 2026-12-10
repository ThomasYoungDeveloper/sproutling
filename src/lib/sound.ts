import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Sound effects. The app plays small recorded files (src/lib/soundFiles.ts) on phones and on the web;
 * if a file can't play in a browser, it falls back to a little synthesized version (Web Audio).
 */

export type SoundName =
  | 'tap' | 'pop' | 'thud' | 'chime' | 'coin' | 'crack' | 'hatch' | 'chest' | 'levelup'
  | 'hit' | 'special' | 'guard' | 'win' | 'lose' | 'munch' | 'squeak' | 'bubbles' | 'notes' | 'whoosh'
  | 'purr' | 'burp' | 'splash' | 'chirp';

/** A sprite's chirp picks one of a few little voices, so it doesn't repeat every time. */
const CHIRPS = ['chirp1', 'chirp2', 'chirp3', 'chirp4'] as const;
type FileName = Exclude<SoundName, 'chirp'> | (typeof CHIRPS)[number];

const MUTE_KEY = 'sproutling/muted';
let muted = false;
let ctx: any = null;
const listeners = new Set<(m: boolean) => void>();

AsyncStorage.getItem(MUTE_KEY).then((v) => {
  muted = v === '1';
  listeners.forEach((l) => l(muted));
});

export const isMuted = () => muted;
export function setMuted(m: boolean) {
  muted = m;
  AsyncStorage.setItem(MUTE_KEY, m ? '1' : '0');
  listeners.forEach((l) => l(m));
}
export function onMuteChange(l: (m: boolean) => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

function audio(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const AC = (window as any).AudioContext || (window as any).webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

/** One note: an oscillator with a quick volume envelope and an optional pitch slide. */
function tone(a: any, at: number, freq: number, dur: number, opts: { type?: string; vol?: number; slideTo?: number } = {}) {
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = opts.type ?? 'sine';
  o.frequency.setValueAtTime(freq, at);
  if (opts.slideTo) o.frequency.exponentialRampToValueAtTime(opts.slideTo, at + dur);
  const v = (opts.vol ?? 0.18) * 0.6;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(v, at + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g).connect(a.destination);
  o.start(at);
  o.stop(at + dur + 0.02);
}

/** A short burst of filtered noise, for cracks, hits and whooshes. */
function noise(a: any, at: number, dur: number, opts: { vol?: number; freq?: number; q?: number } = {}) {
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = opts.freq ?? 1800;
  f.Q.value = opts.q ?? 1.2;
  const g = a.createGain();
  g.gain.value = (opts.vol ?? 0.25) * 0.6;
  src.connect(f).connect(g).connect(a.destination);
  src.start(at);
}

const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5, A5 = 880, D5 = 587.33, F5 = 698.46;

/** Phone app: one preloaded player per sound, created on first use. */
const players: Partial<Record<FileName, any>> = {};
let nativeReady = false;
/**
 * How loud each sound plays (0 to 1). Everything sits well under full volume so the game stays subtle;
 * the sounds you hear constantly (taps, pops, coins, chirps) are the quietest, big moments a little louder.
 */
const MASTER = 0.3;
const LEVEL: Partial<Record<FileName, number>> = {
  tap: 0.45, pop: 0.5, coin: 0.55, thud: 0.5, whoosh: 0.5, bubbles: 0.55,
  chirp1: 0.6, chirp2: 0.6, chirp3: 0.6, chirp4: 0.6,
  // battle sounds repeat every turn and the punches are sharp, so they sit low
  hit: 0.4, special: 0.45, guard: 0.4,
  hatch: 0.8, win: 0.75, levelup: 0.75, chest: 0.75,
};
const volumeOf = (name: FileName) => MASTER * (LEVEL[name] ?? 0.65);

function playFile(name: FileName): boolean {
  try {
    const { createAudioPlayer, setAudioModeAsync } = require('expo-audio');
    const { SOUND_FILES } = require('./soundFiles');
    if (!nativeReady) {
      nativeReady = true;
      // Play alongside the user's music and respect the silent switch.
      setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
    }
    let p = players[name];
    if (!p) {
      p = players[name] = createAudioPlayer(SOUND_FILES[name]);
      p.volume = volumeOf(name);
    }
    p.seekTo(0);
    p.play();
    return true;
  } catch {
    return false;
  }
}

export function play(name: SoundName) {
  if (muted) return;
  const file: FileName = name === 'chirp' ? CHIRPS[Math.floor(Math.random() * CHIRPS.length)] : name;
  if (playFile(file) || Platform.OS !== 'web') return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  try {
    switch (name) {
      case 'tap': tone(a, t, 880, 0.06, { type: 'triangle', vol: 0.1 }); break;
      case 'pop': tone(a, t, 420, 0.09, { type: 'sine', vol: 0.18, slideTo: 900 }); break;
      case 'thud': tone(a, t, 160, 0.14, { type: 'sine', vol: 0.25, slideTo: 70 }); break;
      case 'chime': [C5, E5, G5].forEach((f, i) => tone(a, t + i * 0.06, f, 0.22, { type: 'triangle', vol: 0.14 })); break;
      case 'coin': tone(a, t, 988, 0.07, { type: 'square', vol: 0.07 }); tone(a, t + 0.07, 1319, 0.18, { type: 'square', vol: 0.07 }); break;
      case 'crack': noise(a, t, 0.08, { freq: 2500, vol: 0.3 }); tone(a, t, 300, 0.05, { type: 'square', vol: 0.05 }); break;
      case 'hatch':
        noise(a, t, 0.12, { freq: 3000, vol: 0.3 });
        [C5, E5, G5, C6].forEach((f, i) => tone(a, t + 0.12 + i * 0.09, f, 0.3, { type: 'triangle', vol: 0.15 }));
        tone(a, t + 0.5, C6, 0.6, { type: 'sine', vol: 0.12 });
        break;
      case 'chest':
        noise(a, t, 0.15, { freq: 900, vol: 0.25 });
        [G5, C6, E5 * 2].forEach((f, i) => tone(a, t + 0.12 + i * 0.07, f, 0.25, { type: 'triangle', vol: 0.12 }));
        break;
      case 'levelup': [C5, E5, G5, C6, G5, C6].forEach((f, i) => tone(a, t + i * 0.08, f, 0.2, { type: 'square', vol: 0.06 })); break;
      case 'hit': noise(a, t, 0.1, { freq: 700, vol: 0.4 }); tone(a, t, 220, 0.1, { type: 'square', vol: 0.06, slideTo: 90 }); break;
      case 'special':
        tone(a, t, 300, 0.25, { type: 'sawtooth', vol: 0.07, slideTo: 1200 });
        noise(a, t + 0.22, 0.2, { freq: 600, vol: 0.45 });
        break;
      case 'guard': tone(a, t, 520, 0.18, { type: 'triangle', vol: 0.12 }); tone(a, t, 780, 0.18, { type: 'triangle', vol: 0.08 }); break;
      case 'win': [C5, E5, G5, C6, G5, C6].forEach((f, i) => tone(a, t + i * 0.11, f, i === 5 ? 0.6 : 0.18, { type: 'triangle', vol: 0.15 })); break;
      case 'lose': [G5, F5, D5, C5].forEach((f, i) => tone(a, t + i * 0.16, f / 2, 0.25, { type: 'triangle', vol: 0.14 })); break;
      case 'munch': [0, 0.12, 0.24].forEach((d) => noise(a, t + d, 0.07, { freq: 1200, vol: 0.25 })); break;
      case 'squeak': tone(a, t, 1200, 0.12, { type: 'sine', vol: 0.15, slideTo: 1800 }); tone(a, t + 0.15, 1300, 0.12, { type: 'sine', vol: 0.15, slideTo: 1900 }); break;
      case 'bubbles': [0, 0.08, 0.15, 0.24].forEach((d, i) => tone(a, t + d, 500 + i * 180, 0.08, { type: 'sine', vol: 0.12, slideTo: 1100 + i * 200 })); break;
      case 'notes': [C5, E5, G5, A5, G5].forEach((f, i) => tone(a, t + i * 0.13, f, 0.22, { type: 'sine', vol: 0.15 })); break;
      case 'whoosh': noise(a, t, 0.35, { freq: 1200, vol: 0.2, q: 0.6 }); break;
      case 'purr': [0, 0.25, 0.5].forEach((d) => tone(a, t + d, 90, 0.22, { type: 'sawtooth', vol: 0.06 })); break;
      case 'burp': tone(a, t, 180, 0.25, { type: 'sawtooth', vol: 0.1, slideTo: 110 }); break;
      case 'splash': noise(a, t, 0.4, { freq: 2200, vol: 0.3, q: 0.5 }); break;
      case 'chirp': tone(a, t, 1500, 0.08, { type: 'sine', vol: 0.15, slideTo: 2200 }); tone(a, t + 0.1, 1700, 0.08, { type: 'sine', vol: 0.15, slideTo: 2400 }); break;
    }
  } catch {}
}
