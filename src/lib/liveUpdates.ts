/** Web: the site always loads the newest code, so there's nothing to do. */
export function startLiveUpdates(): () => void {
  return () => {};
}

/** Web: reloading the page loads the newest code. */
export async function updateNow(): Promise<boolean> {
  if (typeof window !== 'undefined') window.location.reload();
  return true;
}

/** Web: always on the newest code. */
export async function tryUpdate(): Promise<'reloading' | 'none' | 'failed'> {
  return 'none';
}

/** Web: nothing downloads. */
export function useUpdateProgress(): number | null {
  return null;
}
