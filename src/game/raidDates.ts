/** Frozen Titan event dates that other game files need (kept dependency-free to avoid import loops). */
/** Days (local date keys) with 2X XP. */
export const DOUBLE_XP_DAYS = ['2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];
export const xpMult = (dayKey: string) => (DOUBLE_XP_DAYS.includes(dayKey) ? 2 : 1);
/** Today's local date key (yyyy-mm-dd). */
export function localDayKey(d = new Date()): string {
  const m = `${d.getMonth() + 1}`.padStart(2, '0');
  const day = `${d.getDate()}`.padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
