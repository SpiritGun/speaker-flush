import { useEffect, useState } from 'react';

const TICK_MS = 250;

/** Whole seconds left until `stopAt`, ticking while it is in the future. */
export function useCountdown(stopAt: number | null): number {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (stopAt === null) return;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, [stopAt]);

  if (stopAt === null) return 0;
  return Math.max(0, Math.ceil((stopAt - now) / 1000));
}

/** True for a few seconds after `at`, used for the "Speaker clear" moment. */
export function useRecently(at: number | null, windowMs: number): boolean {
  const [, force] = useState(0);
  const active = at !== null && Date.now() - at < windowMs;

  useEffect(() => {
    if (at === null) return;
    const left = windowMs - (Date.now() - at);
    if (left <= 0) return;
    const id = setTimeout(() => force((n) => n + 1), left);
    return () => clearTimeout(id);
  }, [at, windowMs]);

  return active;
}

export function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  if (m === 0) return `${s} s`;
  return `${m}:${String(s).padStart(2, '0')}`;
}
