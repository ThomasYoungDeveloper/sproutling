import React, { useEffect, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppState, Linking, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from './ScaledText';
import { Icon } from './Icon';
import { noteWhatsNewShown } from '../lib/findMeAsk';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { appBuild } from '../lib/appBuild';
import { colors } from '../theme';
import { CONTENT_VERSION } from '../lib/contentVersion';
import { tryUpdate, updateNow } from '../lib/liveUpdates';

type Note = { build: number; title: string; notes: string[]; content?: number | null };
const SEEN_KEY = 'sproutling/whats-new-seen';
/** How many times this phone tried to reach a given update (so it can never get stuck in a loop). */
const TRIES_KEY = 'sproutling/update-tries';
const MAX_TRIES = 2;

/**
 * On the phone: if this build is older than the minimum allowed (set in the app_config table),
 * shows a full-screen "Time to update!" with what changed. After an update, shows a one-time
 * "What's new" card. On the web (always up to date) only "What's new" is shown.
 */
/** Each phone says which build and update it's on (and whether it's behind), so we can see who's stuck. */
function report(build: number, stuck: number) {
  supabase.rpc('note_my_version', { build, content: CONTENT_VERSION, stuck }).then(() => {}, () => {});
}

export default function UpdateGate({ children }: { children: React.ReactNode }) {
  // live: the newer game code arrives as a live update (one tap); otherwise a new build from TestFlight.
  const [block, setBlock] = useState<{ url: string; notes: Note[]; live: boolean } | null>(null);
  const [updating, setUpdating] = useState<'idle' | 'busy' | 'notyet'>('idle');
  // "Play for now": the player chose to keep playing this time (asked again next time the app opens).
  const [skipped, setSkipped] = useState(false);
  // Quietly fetching the newest update before showing anything.
  const [checking, setChecking] = useState(false);
  const [tick, setTick] = useState(0);
  // Check again whenever the app comes back to the front, so a long-open app also gets the update screen.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => st === 'active' && setTick((n) => n + 1));
    return () => sub.remove();
  }, []);
  const [whatsNew, setWhatsNew] = useState<Note | null>(null);
  const insets = useSafeAreaInsets();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const build = appBuild();
        const [{ data: cfg }, { data: rows }] = await Promise.all([
          supabase.from('app_config').select('min_build, update_url, min_content, min_build_from').eq('id', 1).maybeSingle(),
          supabase.from('release_notes').select('build, title, notes, content').order('build', { ascending: false }).limit(5),
        ]);
        if (cancelled) return;
        const notes = (rows ?? []) as Note[];
        // The suggested newest update (newer servers): asked for half an hour after it's sent, once phones have had time to get it.
        const { data: want } = await supabase.from('app_config').select('want_content, want_from').eq('id', 1).maybeSingle().then((r) => r, () => ({ data: null }));
        // Tom's own phone tells the server which live update it's on (that becomes the suggested one).
        if (build !== null) supabase.rpc('note_version', { build, content: CONTENT_VERSION }).then(() => {}, () => {});
        // A new build is only required when one is set by hand for a native change (live updates reach every build).
        const buildDue = !cfg?.min_build_from || Date.now() >= new Date(cfg.min_build_from).getTime();
        if (build !== null && cfg && build < cfg.min_build && buildDue && !skipped) {
          report(build, 0);
          setBlock({ url: cfg.update_url || 'itms-beta://', notes: notes.filter((n) => n.build > build), live: false });
          return;
        }
        const wanted = want?.want_content && (!want.want_from || Date.now() >= new Date(want.want_from).getTime()) ? Number(want.want_content) : 0;
        const target = Math.max(cfg?.min_content ?? 0, wanted);
        if (build !== null && target > CONTENT_VERSION && !skipped) {
          // Never a loop: after two tries at the same update, stop asking (it keeps downloading in the background).
          const raw = await AsyncStorage.getItem(TRIES_KEY).catch(() => null);
          const tries = (() => { try { return JSON.parse(raw ?? '') as { target: number; n: number }; } catch { return { target: 0, n: 0 }; } })();
          const n = tries.target === target ? tries.n : 0;
          if (n >= MAX_TRIES) { report(build, 1); return; }
          await AsyncStorage.setItem(TRIES_KEY, JSON.stringify({ target, n: n + 1 })).catch(() => {});
          // Get it quietly first: most phones restart straight into it without seeing an update screen.
          setChecking(true);
          const r = await tryUpdate();
          if (cancelled) return;
          setChecking(false);
          if (r === 'reloading') return;
          // Nothing newer this phone can get: let it play.
          if (r === 'none') { report(build, 1); return; }
          report(build, 1);
          setBlock({ url: cfg?.update_url || 'itms-beta://', notes: notes.filter((x) => (x.content ?? 0) > CONTENT_VERSION), live: true });
          return;
        }
        if (build !== null) report(build, 0);
        // Newest notes this install already has (the web has everything).
        const mine = notes.find((n) => build === null || n.build <= build || (n.content != null && n.content <= CONTENT_VERSION));
        if (!mine) return;
        const seenRaw = await AsyncStorage.getItem(SEEN_KEY).catch(() => null);
        if (seenRaw === null) {
          // Brand-new players have nothing to compare with: only show "What's new" to people who already played.
          const keys = await AsyncStorage.getAllKeys().catch(() => [] as readonly string[]);
          if (!keys.some((k) => k.startsWith('sproutling/game/'))) {
            await AsyncStorage.setItem(SEEN_KEY, String(mine.build)).catch(() => {});
            return;
          }
        }
        // Updates with a What's new tour in the game show the tour instead of this list.
        if (mine.content != null && mine.content >= 16) return;
        if (mine.build > (Number(seenRaw) || 0)) {
          noteWhatsNewShown();
          setWhatsNew(mine);
        }
      } catch {
        // Offline or not set up: never stop someone from playing.
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [tick, skipped]);

  const closeWhatsNew = () => {
    if (whatsNew) AsyncStorage.setItem(SEEN_KEY, String(whatsNew.build)).catch(() => {});
    setWhatsNew(null);
  };

  if (checking && !block) {
    return (
      <View style={[styles.full, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}>
        <Icon name="sprout" size={64} color={colors.mint} strokeWidth={1.6} />
        <Text style={styles.title}>Getting the newest Sproutling…</Text>
        <Text style={styles.body}>Just a few seconds. Your sprites and progress are saved.</Text>
        <Pressable onPress={() => { setChecking(false); setSkipped(true); }} style={styles.later} accessibilityRole="button">
          <Text style={styles.laterText}>Play for now</Text>
        </Pressable>
      </View>
    );
  }

  if (block && !skipped) {
    return (
      <View style={[styles.full, { paddingTop: insets.top + 28, paddingBottom: insets.bottom + 28 }]}>
        <Icon name="sprout" size={64} color={colors.mint} strokeWidth={1.6} />
        <Text style={styles.title}>Time to update!</Text>
        <Text style={styles.body}>A lot of new things were added to Sproutling. Update to keep playing; your pets and progress are saved.</Text>
        {block.notes.length ? (
          <ScrollView style={styles.notesBox} contentContainerStyle={{ gap: 6 }}>
            {block.notes.map((n) => (
              <View key={n.build} style={{ gap: 4 }}>
                <Text style={styles.noteTitle}>{n.title}</Text>
                {n.notes.map((line, i) => (
                  <Text key={i} style={styles.note}>• {line}</Text>
                ))}
              </View>
            ))}
          </ScrollView>
        ) : null}
        {block.live ? (
          <Pressable
            onPress={async () => {
              setUpdating('busy');
              const ok = await updateNow();
              if (!ok) setUpdating('notyet');
            }}
            disabled={updating === 'busy'}
            style={[styles.btn, updating === 'busy' && { opacity: 0.6 }]}
            accessibilityRole="button"
          >
            <Text style={styles.btnText}>{updating === 'busy' ? 'Updating…' : 'Update now'}</Text>
          </Pressable>
        ) : (
          <Pressable onPress={() => Linking.openURL(block.url).catch(() => {})} style={styles.btn} accessibilityRole="button">
            <Text style={styles.btnText}>{block.url.startsWith('itms-beta') ? 'Open TestFlight' : 'Update now'}</Text>
          </Pressable>
        )}
        <Text style={styles.hint}>
          {block.live
            ? updating === 'notyet'
              ? 'The update is still on its way. Check your connection and try again in a minute.'
              : 'Takes a few seconds. Sproutling restarts on its own.'
            : Platform.OS === 'ios'
              ? 'In TestFlight, tap Update next to Sproutling.'
              : 'Install the latest version, then reopen Sproutling.'}
        </Text>
        {/* Always a way in: it keeps updating in the background, and asks again next time. */}
        <Pressable onPress={() => { setBlock(null); setSkipped(true); }} style={styles.later} accessibilityRole="button">
          <Text style={styles.laterText}>Play for now</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <>
      {children}
      {whatsNew ? (
        <View style={[styles.backdrop, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.card}>
            <Text style={styles.kicker}>WHAT'S NEW</Text>
            <Text style={styles.cardTitle}>{whatsNew.title}</Text>
            <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 10, paddingBottom: 4 }}>
              {whatsNew.notes.map((line, i) => (
                <View key={i} style={styles.row}>
                  <Text style={styles.dot}>✦</Text>
                  <Text style={styles.note}>{line}</Text>
                </View>
              ))}
            </ScrollView>
            <Pressable onPress={closeWhatsNew} style={styles.btn} accessibilityRole="button">
              <Text style={styles.btnText}>Let's play!</Text>
            </Pressable>
          </View>
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  later: { marginTop: 14, paddingVertical: 10, paddingHorizontal: 18 },
  laterText: { fontSize: 15, fontWeight: '800', color: colors.muted, textDecorationLine: 'underline' },
  full: { flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 },
  big: { fontSize: 64 },
  title: { fontSize: 28, fontWeight: '800', color: colors.ink },
  body: { fontSize: 16, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  notesBox: { maxHeight: 280, alignSelf: 'stretch', backgroundColor: '#FFFFFF', borderRadius: 18, padding: 14 },
  noteTitle: { fontSize: 15, fontWeight: '700', color: colors.ink },
  note: { flex: 1, fontSize: 14, fontWeight: '700', color: '#3D4F55', lineHeight: 20 },
  btn: { alignSelf: 'stretch', height: 54, borderRadius: 16, backgroundColor: colors.mint, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  btnText: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  hint: { fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center' },
  backdrop: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(20,30,35,0.5)', alignItems: 'center', justifyContent: 'center', padding: 20, zIndex: 200 },
  card: { width: '100%', maxWidth: 420, maxHeight: '88%', backgroundColor: '#FFFFFF', borderRadius: 24, padding: 20, gap: 10 },
  kicker: { fontSize: 12, fontWeight: '600', color: colors.mintDark, letterSpacing: 1 },
  cardTitle: { fontSize: 22, fontWeight: '800', color: colors.ink },
  row: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  dot: { fontSize: 14, color: colors.mint, marginTop: 2 },
});
