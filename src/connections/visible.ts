/**
 * Which connection lines to draw (SPEC §5.5). Pure: no DOM.
 *
 * - only the chosen tags are drawn, plus the highlighted tag;
 * - a tag carried by more than `maxPerTag` visible nodes is drawn only while
 *   it is the highlighted one (overcrowding rule);
 * - an endpoint that is not on the map (a folded lecture, a hidden section)
 *   is replaced by its nearest visible ancestor, or the line is dropped.
 */
import type { Connection, PageNode } from "@/content/types";

export interface VisibleInput {
  connections: Connection[];
  nodes: Record<string, PageNode>;
  /** ids currently placed on the map */
  isPlaced: (id: string) => boolean;
  /** section ids the viewer hid with the section chips */
  hiddenSections?: Set<string>;
  chosenTags: Set<string>;
  highlightTag?: string | null;
  maxPerTag?: number;
}

export interface VisibleConnection {
  id: string;
  /** endpoint ids after folding resolution */
  from: string;
  to: string;
  /** tags that earned the line */
  tags: string[];
  highlighted: boolean;
  /** true when a highlight is active and this line is not part of it */
  dimmed: boolean;
}

export const MAX_NODES_PER_TAG = 8;

/** Nearest visible ancestor-or-self, or null. */
export function resolveEndpoint(id: string, nodes: Record<string, PageNode>, isPlaced: (id: string) => boolean, hidden?: Set<string>): string | null {
  const n = nodes[id];
  if (!n) return null;
  if (hidden && n.section && hidden.has(n.section)) return null;
  if (isPlaced(id)) return id;
  for (let i = n.ancestors.length - 1; i >= 0; i--) {
    const a = n.ancestors[i];
    if (isPlaced(a)) return a;
  }
  return null;
}

/** How many visible (placed, non-lecture, not hidden) nodes carry each tag. */
export function visibleTagCounts(nodes: Record<string, PageNode>, isPlaced: (id: string) => boolean, hidden?: Set<string>): Map<string, number> {
  const counts = new Map<string, number>();
  for (const n of Object.values(nodes)) {
    if (n.type === "lecture" || !isPlaced(n.id)) continue;
    if (hidden && n.section && hidden.has(n.section)) continue;
    for (const t of n.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return counts;
}

export function visibleConnections(input: VisibleInput): VisibleConnection[] {
  const { connections, nodes, isPlaced, hiddenSections, chosenTags, highlightTag = null } = input;
  const maxPerTag = input.maxPerTag ?? MAX_NODES_PER_TAG;
  const counts = visibleTagCounts(nodes, isPlaced, hiddenSections);
  const out: VisibleConnection[] = [];
  for (const c of connections) {
    const tags = c.tags.filter((t) => {
      if (t === highlightTag) return true;
      if (!chosenTags.has(t)) return false;
      return (counts.get(t) ?? 0) <= maxPerTag;
    });
    if (!tags.length) continue;
    const from = resolveEndpoint(c.a, nodes, isPlaced, hiddenSections);
    const to = resolveEndpoint(c.b, nodes, isPlaced, hiddenSections);
    if (!from || !to || from === to) continue;
    const highlighted = highlightTag != null && tags.includes(highlightTag);
    out.push({ id: c.id, from, to, tags, highlighted, dimmed: highlightTag != null && !highlighted });
  }
  return out;
}

/** Connections touching a page, for the page's "الاتصالات" list. */
export function connectionsOf(connections: Connection[], id: string): Connection[] {
  return connections.filter((c) => c.a === id || c.b === id);
}

/**
 * Pages sharing a tag with a lecture (SPEC §4.2: a lecture's connections are
 * listed on its page, not drawn). Ancestors are excluded like elsewhere.
 */
export function relatedByTag(nodes: Record<string, PageNode>, id: string, order: string[]): { tag: string; id: string }[] {
  const n = nodes[id];
  if (!n || !n.tags.length) return [];
  const out: { tag: string; id: string }[] = [];
  for (const tag of n.tags) {
    for (const other of order) {
      if (other === id) continue;
      const o = nodes[other];
      if (!o || !o.tags.includes(tag)) continue;
      if (o.ancestors.includes(id) || n.ancestors.includes(other)) continue;
      out.push({ tag, id: other });
    }
  }
  return out;
}
