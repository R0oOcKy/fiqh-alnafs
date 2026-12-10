/**
 * Where the diamond chip of each highlighted line goes (SPEC §5.5): on its
 * line, as near the middle as it can be while it covers no circle, no name and
 * no chip placed before it. A line that has no free place along it (a short
 * curve between two near topics, in among their names) carries its chip beside
 * it instead: the nearest free place to the line. Only when nothing near is
 * free does a chip cover something, and then as little as it can, another chip
 * least of all. Pure: no DOM.
 */

import { boxesOverlap, type Box } from "@/layout/helix";
import { routePoint, type Route } from "./arcs";

export interface ChipSize {
  id: string;
  route: Route;
  w: number;
  h: number;
}

/** along the line: the middle first, then alternately to either side of it */
const ALONG = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82, 0.1, 0.9];
/** beside the line: how many chip widths and heights away it may go */
const ASIDE = { across: 2, up: 4 };
/** covering another chip is this many times worse than covering a name */
const CHIP_WEIGHT = 4;

const boxAt = (x: number, y: number, w: number, h: number): Box => ({ x0: x - w / 2, y0: y - h / 2, x1: x + w / 2, y1: y + h / 2 });
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0)) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0));

/** The centre of every chip, in the order given: an earlier chip keeps its place and a later one goes round it. */
export function placeChips(chips: ChipSize[], obstacles: Box[], pad = 2): Map<string, { x: number; y: number }> {
  const taken: Box[] = [];
  const out = new Map<string, { x: number; y: number }>();
  for (const { id, route, w, h } of chips) {
    const free = (b: Box) => !obstacles.some((o) => boxesOverlap(o, b, pad)) && !taken.some((o) => boxesOverlap(o, b, pad));
    const on = ALONG.map((t) => routePoint(route, t));
    let pt = on.find((q) => free(boxAt(q.x, q.y, w, h)));
    if (!pt) {
      // beside the line: nearest first, by steps of half a chip across and one chip up or down
      const steps: { dx: number; dy: number }[] = [];
      for (let i = -ASIDE.across * 2; i <= ASIDE.across * 2; i++) for (let j = -ASIDE.up; j <= ASIDE.up; j++) if (i || j) steps.push({ dx: (i * (w + 2 * pad)) / 2, dy: j * (h + 2 * pad) });
      steps.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
      search: for (const s of steps) {
        for (const q of on) {
          if (free(boxAt(q.x + s.dx, q.y + s.dy, w, h))) {
            pt = { x: q.x + s.dx, y: q.y + s.dy };
            break search;
          }
        }
      }
    }
    if (!pt) {
      // nowhere near is free: on the line where it covers least
      const cost = (q: { x: number; y: number }) => {
        const b = boxAt(q.x, q.y, w, h);
        return obstacles.reduce((n, o) => n + shared(o, b), 0) + CHIP_WEIGHT * taken.reduce((n, o) => n + shared(o, b), 0);
      };
      pt = on.reduce((best, q) => (cost(q) < cost(best) ? q : best), on[0]);
    }
    taken.push(boxAt(pt.x, pt.y, w, h));
    out.set(id, pt);
  }
  return out;
}
