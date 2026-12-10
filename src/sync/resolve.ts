/**
 * Where does a new lecture go? (reports/auto-sync.md). Exact matching only:
 * when the stored title does not name exactly one place, it refuses and a
 * human decides. Pure, no file access.
 *
 * 1. Continuation: the same title as the last lecture apart from numbers → its parent.
 * 2. Segment match: topics/subtopics named by a segment, inside the series'
 *    section; grouped by topic; the group matching the most distinct
 *    segments wins (a tie is ambiguous); the deepest node of it, unless two
 *    share that depth.
 * 3. Run: nothing named, but the first segment continues the last lecture's
 *    numbered run → the last lecture's parent.
 * 4. Same run, same place: when 2 names the last lecture's topic (or a
 *    subtopic above it) and the title continues that lecture's numbered run,
 *    the lecture goes where the last one went, into its subtopic (owner,
 *    2026-11-06: L185 «فقه الاختلاف 10» landed on T3 beside T3b). When the
 *    professor starts a new subtopic mid-run it lands in the previous one;
 *    the Friday report names the place, and the owner moves it.
 */
import type { PageNode } from "@/content/types";
import { foldAlef, type ParsedTitle } from "./title";

/**
 * A numbered run: the first segment's text before its number, when it has
 * one («فقه القول أو لسان النفس 02 | …» → «القول أو لسان النفس»).
 */
export function runKey(title: string): string | null {
  const first = title.split(/[|·]/)[0].trim();
  const i = first.search(/[0-9٠-٩]/);
  if (i <= 0) return null;
  return normalize(first.slice(0, i)) || null;
}

export type Resolution = { parent: string } | { error: "no-match" | "ambiguous"; candidates: string[] };

/**
 * Digits, | · and ؟ ? : ، , . removed, spaces collapsed, alef folded, a
 * leading «فقه » dropped. Nothing fuzzier. (· joins the segments of a road
 * map's stored titles where فقه النفس writes |.)
 */
export function normalize(s: string): string {
  let t = s
    .replace(/[0-9٠-٩]/g, "")
    .replace(/[|·؟?:،,.]/g, " ")
    .replace(/[ً-ْٰـ]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  t = foldAlef(t);
  if (t.startsWith("فقه ")) t = t.slice(4).trim();
  return t;
}

/** The title's segments for matching: split on | (or ·), and keep only the text before a segment's first digit. */
export function titleSegments(title: string): string[] {
  return title
    .split(/[|·]/)
    .map((s) => s.trim())
    .map((s) => {
      const i = s.search(/[0-9٠-٩]/);
      return i > 0 ? s.slice(0, i) : s;
    })
    .map(normalize)
    .filter(Boolean);
}

function lastLecture(nodes: Record<string, PageNode>): PageNode | null {
  let best: PageNode | null = null;
  for (const n of Object.values(nodes)) if (n.type === "lecture" && (n.courseNumber ?? 0) > (best?.courseNumber ?? 0)) best = n;
  return best;
}

function sectionIdFor(name: string, nodes: Record<string, PageNode>): string | null {
  const f = foldAlef(name.trim());
  const hit = Object.values(nodes).find((n) => n.type === "section" && foldAlef(n.title.trim()) === f);
  return hit?.id ?? null;
}

function nearestTopic(n: PageNode, nodes: Record<string, PageNode>): string {
  let cur: PageNode | undefined = n;
  while (cur && cur.type !== "topic") cur = cur.parent ? nodes[cur.parent] : undefined;
  return cur?.id ?? n.id;
}

/** n itself or one of the nodes above it */
function isSelfOrAncestor(id: string, of: string, nodes: Record<string, PageNode>): boolean {
  for (let cur: PageNode | undefined = nodes[of]; cur; cur = cur.parent ? nodes[cur.parent] : undefined) if (cur.id === id) return true;
  return false;
}

function depthOf(n: PageNode, nodes: Record<string, PageNode>): number {
  let d = 0;
  for (let cur = n; cur.parent && nodes[cur.parent]; cur = nodes[cur.parent]) d++;
  return d;
}

export function resolveParent(parsed: ParsedTitle, nodes: Record<string, PageNode>): Resolution {
  const prev = lastLecture(nodes);
  const r = resolveByName(parsed, nodes, prev);
  // 4. the next number of the last lecture's run, placed at its topic or a subtopic above it:
  // follow the last lecture into its own subtopic
  const run = runKey(parsed.title);
  if ("parent" in r && prev?.parent && nodes[prev.parent] && run && run === runKey(prev.title) && isSelfOrAncestor(r.parent, prev.parent, nodes)) return { parent: prev.parent };
  return r;
}

function resolveByName(parsed: ParsedTitle, nodes: Record<string, PageNode>, prev: PageNode | null): Resolution {
  // 1. continuation: the same title as the last lecture, apart from its numbers
  if (prev?.parent && normalize(parsed.title) === normalize(prev.title)) return { parent: prev.parent };

  // 2. a topic or subtopic whose title is one of the segments
  const segList = titleSegments(parsed.title);
  const segs = new Set(segList);
  const section = parsed.series ? sectionIdFor(parsed.series, nodes) : null;
  const candidates = Object.values(nodes)
    .filter((n) => (n.type === "topic" || n.type === "subtopic") && segs.has(normalize(n.title)))
    .filter((n) => !section || n.section === section)
    .sort((a, b) => a.id.localeCompare(b.id));
  if (candidates.length > 0) {
    const ids = candidates.map((c) => c.id);
    // group by topic; a group that matches more of the segments than any other wins
    const groups = new Map<string, PageNode[]>();
    for (const c of candidates) {
      const g = nearestTopic(c, nodes);
      groups.set(g, [...(groups.get(g) ?? []), c]);
    }
    const score = (g: PageNode[]) => new Set(g.map((c) => normalize(c.title))).size;
    const ranked = [...groups.values()].sort((a, b) => score(b) - score(a));
    if (ranked.length > 1 && score(ranked[0]) === score(ranked[1])) return { error: "ambiguous", candidates: ids };
    const group = ranked[0];
    const depths = group.map((c) => depthOf(c, nodes));
    const deepest = Math.max(...depths);
    const atDeepest = group.filter((_, i) => depths[i] === deepest);
    if (atDeepest.length > 1) return { error: "ambiguous", candidates: ids };
    return { parent: atDeepest[0].id };
  }

  // 3. nothing named: the next number of the last lecture's numbered run goes
  // to that lecture's topic here, and rule 4 then moves it into the last lecture's subtopic
  const run = runKey(parsed.title);
  if (prev?.parent && nodes[prev.parent] && run && run === runKey(prev.title)) return { parent: nearestTopic(nodes[prev.parent], nodes) };

  return { error: "no-match", candidates: [] };
}
