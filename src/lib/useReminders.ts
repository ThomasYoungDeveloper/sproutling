import { useEffect, useState } from 'react';
import { useGame } from '../state/GameContext';
import { useTeam } from '../state/TeamContext';
import { guildReminderOpts, planReminders } from '../game/reminders';
import { healthAvailable } from './health';
import { getRemindersOn, onRemindersChange, onTripAction, scheduleReminders } from './remindersState';
import { recall, tripPotion } from '../game/expedition';

/** Keeps the phone's scheduled reminders in step with the game (re-planned a moment after anything changes). */
export function useReminders() {
  const { state, apply } = useGame();
  // Buttons on the low-HP walk alert: a potion, or bring the sprite home.
  useEffect(
    () =>
      onTripAction((a) => {
        if (a === 'small' || a === 'full') apply((s) => { const r = tripPotion(s, a); return r.ok ? r.state : s; });
        else if (a === 'home') apply((s) => recall(s));
      }),
    [apply],
  );
  const { team } = useTeam();
  const [on, setOn] = useState(false);
  useEffect(() => {
    getRemindersOn().then(setOn);
    return onRemindersChange(setOn);
  }, []);
  useEffect(() => {
    if (!on) return;
    const t = setTimeout(() => {
      scheduleReminders(planReminders(state, { ...guildReminderOpts(team), healthOff: healthAvailable() && state.onboard?.health === 'skipped' }));
    }, 1500);
    return () => clearTimeout(t);
  }, [on, state, team]);
}
