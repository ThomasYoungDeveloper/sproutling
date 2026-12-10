import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import type { Reminder } from '../game/reminders';

/** Local reminder notifications on the phone: scheduled on the device, no server needed. */

const KEY = 'sproutling/reminders';
export const remindersSupported = true;

// While the app is open, don't pop banners on top of the game.
// The low-HP walk alert has buttons: use a potion or bring the sprite home (long-press the alert to see them).
Notifications.setNotificationCategoryAsync('trip-hp', [
  { identifier: 'small', buttonTitle: 'Use Small Potion (+50% HP)', options: { opensAppToForeground: true } },
  { identifier: 'full', buttonTitle: 'Use Full Potion', options: { opensAppToForeground: true } },
  { identifier: 'home', buttonTitle: 'Bring it home', options: { opensAppToForeground: true, isDestructive: true } },
]).catch(() => {});

/** Calls back with the button tapped on a walk alert (also the one that opened the app). */
export function onTripAction(cb: (action: 'small' | 'full' | 'home' | 'open') => void): () => void {
  const handle = (r: Notifications.NotificationResponse | null) => {
    if (!r || r.notification.request.content.categoryIdentifier !== 'trip-hp') return;
    const a = r.actionIdentifier;
    cb(a === 'small' || a === 'full' || a === 'home' ? a : 'open');
  };
  Notifications.getLastNotificationResponseAsync().then(handle).catch(() => {});
  const sub = Notifications.addNotificationResponseReceivedListener(handle);
  return () => sub.remove();
}

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: false, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function getRemindersOn(): Promise<boolean> {
  if ((await AsyncStorage.getItem(KEY)) !== '1') return false;
  const p = await Notifications.getPermissionsAsync();
  return p.granted;
}

/** Turning reminders on asks iPhone for permission the first time. Returns whether they're on now. */
export async function setRemindersOn(on: boolean): Promise<boolean> {
  if (!on) {
    await AsyncStorage.setItem(KEY, '0');
    await Notifications.cancelAllScheduledNotificationsAsync().catch(() => {});
    return false;
  }
  let p = await Notifications.getPermissionsAsync();
  if (!p.granted && p.canAskAgain) p = await Notifications.requestPermissionsAsync();
  await AsyncStorage.setItem(KEY, p.granted ? '1' : '0');
  return p.granted;
}

let last = '';
export async function scheduleReminders(list: Reminder[]): Promise<void> {
  // Skip the work if nothing changed (times rounded to the minute).
  const sig = JSON.stringify(list.map((r) => [r.id, Math.round(r.at / 60000), r.title, r.body]));
  if (sig === last) return;
  last = sig;
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    for (const r of list) {
      await Notifications.scheduleNotificationAsync({
        identifier: r.id,
        content: { title: r.title, body: r.body, sound: true, ...(r.category ? { categoryIdentifier: r.category } : {}) },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: new Date(r.at) },
      });
    }
  } catch (e) {
    last = '';
    console.warn('Could not schedule reminders', e);
  }
}
