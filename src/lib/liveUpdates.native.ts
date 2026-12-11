import { AppState } from 'react-native';
import { reportCrash } from './crashReport';

/**
 * Live updates (Expo Updates): app-code fixes reach phones without a new TestFlight build.
 * On start and whenever the app comes back to the front, look for a newer update and download it.
 * If one arrives in the first few seconds after starting, restart into it right away (before the
 * player is doing anything); otherwise it's used the next time the app opens.
 */
const startedAt = Date.now();
let busy = false;

async function check() {
  if (busy) return;
  busy = true;
  try {
    const Updates = require('expo-updates') as typeof import('expo-updates');
    if (__DEV__ || !Updates.isEnabled) return;
    const found = await Updates.checkForUpdateAsync();
    if (!found.isAvailable) return;
    const got = await Updates.fetchUpdateAsync();
    if (got.isNew && Date.now() - startedAt < 8000) await Updates.reloadAsync();
  } catch (e) {
    // No connection or no update server: never a reason to bother the player.
    if (!String((e as Error)?.message ?? e).match(/network|offline|timed out/i)) reportCrash(e, 'live-update');
  } finally {
    busy = false;
  }
}

export function startLiveUpdates(): () => void {
  check();
  const sub = AppState.addEventListener('change', (s) => {
    if (s === 'active') check();
  });
  return () => sub.remove();
}

/**
 * Get onto the newest live update: download it if there is one and restart into it. An update that was
 * already downloaded in the background (but not opened yet) is opened too.
 * 'none': there's nothing newer this phone can get (so it shouldn't be asked to update).
 * 'failed': there is one but it didn't download (bad connection): try again later.
 */
export async function tryUpdate(): Promise<'reloading' | 'none' | 'failed'> {
  try {
    const Updates = require('expo-updates') as typeof import('expo-updates');
    if (__DEV__ || !Updates.isEnabled) return 'none';
    const found = await Updates.checkForUpdateAsync().catch(() => null);
    if (found?.isAvailable) {
      try {
        await Updates.fetchUpdateAsync();
      } catch {
        return 'failed';
      }
      await Updates.reloadAsync();
      return 'reloading';
    }
    return found ? 'none' : 'failed';
  } catch {
    return 'failed';
  }
}

/** "Update now" on the update screen. False if it couldn't (the screen then offers Play for now). */
export async function updateNow(): Promise<boolean> {
  return (await tryUpdate()) === 'reloading';
}

/** How far along the download is (0 to 1), for the loading screen. */
export function useUpdateProgress(): number | null {
  const Updates = require('expo-updates') as typeof import('expo-updates');
  const st = Updates.useUpdates();
  return st.isDownloading ? st.downloadProgress ?? 0 : st.isUpdatePending ? 1 : null;
}
