"use client";

import { useEffect, useMemo, useRef, useState } from "react";

/**
 * Items that have just left a list, kept for `ms` so they can fade out
 * (SPEC §5 v1.2 motion: a hover preview and a connection arc leave in 150 ms).
 * Returns only the leaving items; the caller draws them with a leaving class.
 */
export function useLeaving<T>(items: T[], keyOf: (t: T) => string, ms: number, enabled = true): T[] {
  const prev = useRef<Map<string, T>>(new Map());
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [leaving, setLeaving] = useState<Map<string, T>>(() => new Map());
  useEffect(() => {
    const now = new Map(items.map((t) => [keyOf(t), t]));
    const gone = [...prev.current.entries()].filter(([k]) => !now.has(k));
    prev.current = now;
    setLeaving((l) => {
      const next = new Map([...l].filter(([k]) => !now.has(k)));
      if (enabled) for (const [k, t] of gone) next.set(k, t);
      return next.size === l.size && [...next.keys()].every((k) => l.has(k)) ? l : next;
    });
    if (!enabled || !gone.length) return;
    const keys = gone.map(([k]) => k);
    timers.current.push(
      setTimeout(() => {
        setLeaving((l) => {
          const next = new Map(l);
          for (const k of keys) next.delete(k);
          return next;
        });
      }, ms),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  return useMemo(() => [...leaving.values()], [leaving]);
}

/** true when the visitor asked for less motion (or the browser cannot tell) */
export function reducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return true;
  }
}
