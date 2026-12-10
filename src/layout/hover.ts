/**
 * Proximity hover (pure, no DOM). Decides which node's preview (a topic's
 * subtopics, a subtopic's lectures) should be open for a pointer position, so
 * the preview is not lost when the pointer crosses the gaps between a circle,
 * its label and its chain.
 */
import type { PageNode } from "@/content/types";
import { circleBox, type Box, type HelixLayout, type PlacedNode } from "./helix";

/** screen px around a circle (and its label) that still counts as hovering it */
export const HOVER_NEAR_PX = 18;
/** screen px around an open branch within which the preview stays open */
export const HOVER_KEEP_PX = 44;

export interface HoverArgs {
  layout: HelixLayout;
  nodes: Record<string, PageNode>;
  /** the node whose preview is open now */
  hovered: string | null;
  /** pointer position in map units */
  x: number;
  y: number;
  /** zoom factor (map unit → screen px) */
  k: number;
  /** nodes to ignore (for example hidden sections) */
  exclude?: (p: PlacedNode) => boolean;
  /** where a node's name is drawn at this zoom, when it differs from the layout's box (names grow when zoomed far out) */
  labelOf?: (p: PlacedNode) => Box;
}

const inside = (b: Box, x: number, y: number, pad: number) => x >= b.x0 - pad && x <= b.x1 + pad && y >= b.y0 - pad && y <= b.y1 + pad;

/** The helix topic a node hangs from (itself for a topic). */
export function topicOf(id: string, nodes: Record<string, PageNode>): string {
  const n = nodes[id];
  if (!n) return id;
  if (n.type === "topic") return id;
  for (let i = n.ancestors.length - 1; i >= 0; i--) if (nodes[n.ancestors[i]]?.type === "topic") return n.ancestors[i];
  return id;
}

/**
 * Returns the node whose preview should be open: a topic shows its branch in
 * the outer column, a subtopic its lectures (owner's request).
 * - A circle with children under (or near) the pointer opens.
 * - While a branch is open it is sticky: its own nodes switch the preview
 *   between siblings; another node takes over the moment the pointer is on
 *   its circle or its name, however close the open branch is (an empty
 *   topic closes the branch); otherwise the pointer near the branch's nodes,
 *   along its link and column, or in the empty board near it keeps it.
 * - Otherwise null.
 */
export function hoverTarget({ layout, nodes, hovered, x, y, k, exclude, labelOf }: HoverArgs): string | null {
  const near = HOVER_NEAR_PX / k;
  const all = Object.values(layout.nodes).filter((p) => !exclude?.(p));
  const candidates = all.filter((p) => p.kind !== "lecture" && Boolean(nodes[p.id]?.children.length));
  /** where the node's name is drawn at this zoom (it grows when zoomed far out) */
  const label = (p: PlacedNode): Box => labelOf?.(p) ?? p.label;
  /** circle plus name for a topic; circle plus its narrow strip for a column node */
  const hit = (p: PlacedNode): Box => {
    const c = circleBox(p);
    const h = p.kind === "topic" ? label(p) : p.hit;
    return { x0: Math.min(c.x0, h.x0), y0: Math.min(c.y0, h.y0), x1: Math.max(c.x1, h.x1), y1: Math.max(c.y1, h.y1) };
  };
  // deepest node first, then the nearest centre
  const pick = (from: PlacedNode[], box: (p: PlacedNode) => Box, pad: number): PlacedNode | null => {
    let best: PlacedNode | null = null;
    let bestD = Infinity;
    for (const p of from) {
      if (!inside(box(p), x, y, pad)) continue;
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (!best || p.level > best.level || (p.level === best.level && d < bestD)) {
        best = p;
        bestD = d;
      }
    }
    return best;
  };

  if (hovered && nodes[hovered]) {
    const root = topicOf(hovered, nodes);
    const branch = all.filter((p) => p.topic === root);
    // 1. right on a node of the open branch (its circle, strip or name): that node, or keep for a lecture
    const mine = pick(branch, (p) => {
      const h = hit(p);
      const l = label(p);
      return { x0: Math.min(h.x0, l.x0), y0: Math.min(h.y0, l.y0), x1: Math.max(h.x1, l.x1), y1: Math.max(h.y1, l.y1) };
    }, 0);
    if (mine) return candidates.includes(mine) ? mine.id : hovered;
    // 2. right on another node, its circle or its name: it takes over at once, however near the
    //    open branch is (owner: moving down to the next topic kept the first one open, worst when
    //    zoomed out); a topic with nothing under it closes the branch
    const other = pick(
      all.filter((p) => p.kind !== "lecture" && p.topic !== root),
      hit,
      0,
    );
    if (other) return candidates.includes(other) ? other.id : null;
    // 3. near the open branch's own nodes: that node, or keep
    const own = pick(
      candidates.filter((p) => p.topic === root),
      hit,
      near,
    );
    if (own) return own.id;
    if (branch.some((p) => inside(hit(p), x, y, near))) return hovered;
    // 4. along the link out to the column and down it: keep, so crossing to the branch never loses it
    for (const ch of layout.chains) {
      if (ch.topic !== root || (ch.kind !== "link" && ch.kind !== "column")) continue;
      const seg: Box = { x0: Math.min(ch.x1, ch.x2), y0: Math.min(ch.y1, ch.y2), x1: Math.max(ch.x1, ch.x2), y1: Math.max(ch.y1, ch.y2) };
      if (inside(seg, x, y, near)) return hovered;
    }
    // 5. anywhere near the open branch, in the empty board between things: keep
    const keep = HOVER_KEEP_PX / k;
    if (branch.some((p) => inside(hit(p), x, y, keep))) return hovered;
  }
  return pick(candidates, hit, near)?.id ?? null;
}
