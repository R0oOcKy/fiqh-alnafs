"use client";

import { useLayoutEffect, type RefObject } from "react";
import type { MapController } from "./MapApp";

/**
 * D3: a card opens out of the circle that was clicked (or the map's centre
 * when opened from the index, the search or a link): its transform origin is
 * that point, and CSS scales it up from there; `card--closing` shrinks it back.
 */
export function useCardOpen(ref: RefObject<HTMLElement | null>, c: MapController) {
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    let o = c.openFrom.current;
    c.openFrom.current = null;
    if (!o) {
      const m = document.querySelector("main.map")?.getBoundingClientRect();
      o = m ? { x: m.left + m.width / 2, y: m.top + m.height / 2 } : { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    el.style.transformOrigin = `${o.x - r.left}px ${o.y - r.top}px`;
    el.classList.add("card--opening");
    // once: later page changes inside the open card do not animate
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
