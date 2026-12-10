import { useEffect, useState } from 'react';

/** Lets something on screen (like carrying a sprite) stop the page from scrolling under your finger. */
let locked = false;
const subs = new Set<(v: boolean) => void>();
export function setScrollLock(v: boolean) {
  if (v === locked) return;
  locked = v;
  subs.forEach((f) => f(v));
}
export function useScrollLock() {
  const [v, setV] = useState(locked);
  useEffect(() => {
    subs.add(setV);
    return () => { subs.delete(setV); };
  }, []);
  return v;
}
