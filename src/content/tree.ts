import type { BodySection, MapMeta, PageNode } from "./types";
import type { PageFrontmatter } from "./schema";

export interface RawPage {
  file: string;
  frontmatter: PageFrontmatter;
  sections: BodySection[];
  body: string;
}

export class ContentError extends Error {
  constructor(public problems: string[]) {
    super(`Content validation failed:\n- ${problems.join("\n- ")}`);
    this.name = "ContentError";
  }
}

export interface Tree {
  nodes: Record<string, PageNode>;
  rootId: string;
  path: string[];
  courseOrder: string[];
  dfsOrder: string[];
  lectureTotal: number;
}

const byOrder = (nodes: Record<string, PageNode>) => (a: string, b: string) =>
  nodes[a].order - nodes[b].order || a.localeCompare(b);

/**
 * Builds the tree from parsed pages: children sorted by `order`, depth,
 * dotted numbering, recomputed lecture counts, chronological path and
 * course order. Throws ContentError on duplicate ids / missing parents.
 */
/**
 * "فقه النفس 47 | title" for a lecture with a course number (two digits at least), the title otherwise.
 * `prefix` replaces the map's title for a lecture of another series in the map (SPEC §16.1: «كيف أفهم؟ كيف أعقل؟ ٠٣ | …»).
 */
export function lectureLabel(mapTitle: string | undefined, type: string, title: string, courseNumber: number | null | undefined, extra: { badge?: string | null; aside?: boolean; prefix?: string | null } = {}): string {
  if (type !== "lecture" || courseNumber == null || !mapTitle || extra.aside) return title;
  return `${extra.prefix || mapTitle} ${extra.badge || String(courseNumber).padStart(2, "0")} | ${title}`;
}

export function buildTree(pages: RawPage[], meta: Pick<MapMeta, "sections"> & Partial<Pick<MapMeta, "title">>): Tree {
  const problems: string[] = [];
  const nodes: Record<string, PageNode> = {};

  for (const p of pages) {
    const fm = p.frontmatter;
    if (nodes[fm.id]) {
      problems.push(`duplicate id "${fm.id}" in ${p.file} (already defined in ${nodes[fm.id].frontmatter.__file})`);
      continue;
    }
    const { id, title, type, parent, order, tags, section, color, courseNumber, series, seriesNumber, video, pdfs, askReferences, ...rest } = fm;
    nodes[id] = {
      id,
      title,
      type,
      parent: type === "root" ? null : parent ?? null,
      order,
      tags: tags ?? [],
      section: type === "section" ? id : section ?? null,
      color: color ?? null,
      courseNumber: courseNumber ?? null,
      series: series ?? null,
      seriesNumber: seriesNumber ?? null,
      video: video ?? null,
      pdfs: pdfs ?? null,
      askReferences: askReferences !== false,
      core: fm.core === true,
      badge: fm.badge ?? null,
      aside: fm.aside === true,
      sections: p.sections,
      body: p.body,
      frontmatter: { ...rest, id, title, type, parent, order, tags, section, color, courseNumber, series, seriesNumber, video, pdfs, ...(askReferences === undefined ? {} : { askReferences }), __file: p.file },
      children: [],
      depth: 0,
      number: "",
      label: lectureLabel(meta.title, type, title, courseNumber, { badge: fm.badge, aside: fm.aside === true, prefix: typeof fm.labelPrefix === "string" ? fm.labelPrefix : null }),
      lectureCount: 0,
      ancestors: [],
    };
  }

  const roots = Object.values(nodes).filter((n) => n.type === "root");
  if (roots.length !== 1) problems.push(`expected exactly one root page, found ${roots.length}`);
  const sectionIds = new Set(meta.sections.map((s) => s.id));

  for (const n of Object.values(nodes)) {
    if (n.type === "root") continue;
    if (!n.parent || !nodes[n.parent]) {
      problems.push(`missing parent "${n.parent ?? ""}" for ${n.id} (${n.frontmatter.__file})`);
      continue;
    }
    if (n.type === "section" && !sectionIds.has(n.id)) {
      problems.push(`section ${n.id} is not listed in map.json`);
    }
    nodes[n.parent].children.push(n.id);
  }
  if (problems.length) throw new ContentError(problems);

  const rootId = roots[0].id;
  const cmp = byOrder(nodes);
  for (const n of Object.values(nodes)) n.children.sort(cmp);

  // depth, numbering, ancestors, inherited section, dfs order
  const dfsOrder: string[] = [];
  const visit = (id: string, depth: number, ancestors: string[], number: string, section: string | null) => {
    const n = nodes[id];
    n.depth = depth;
    n.ancestors = ancestors;
    n.number = number;
    if (n.type === "section") section = n.id;
    if (n.type !== "root") n.section = n.section ?? section;
    dfsOrder.push(id);
    let i = 0;
    for (const c of n.children) {
      const child = nodes[c];
      const childNumber = child.type === "lecture" ? "" : number ? `${number}.${++i}` : String(++i);
      visit(c, depth + 1, [...ancestors, id], childNumber, n.section);
    }
  };
  visit(rootId, 0, [], "", null);

  // cycles / orphans: anything not reached from root
  const unreachable = Object.keys(nodes).filter((id) => !dfsOrder.includes(id));
  if (unreachable.length) throw new ContentError(unreachable.map((id) => `page ${id} is not reachable from the root (cycle?)`));

  // lecture counts (recomputed; the `lectures:` key is ignored)
  const count = (id: string): number => {
    const n = nodes[id];
    n.lectureCount = n.children.reduce((sum, c) => sum + (nodes[c].type === "lecture" ? 1 : count(c)), 0);
    return n.lectureCount;
  };
  count(rootId);

  // chronological path: topics, sections in order, topics in order within section
  const path: string[] = [];
  const sectionsInOrder = nodes[rootId].children
    .filter((id) => nodes[id].type === "section")
    .sort((a, b) => {
      const sa = meta.sections.find((s) => s.id === a)?.order ?? nodes[a].order;
      const sb = meta.sections.find((s) => s.id === b)?.order ?? nodes[b].order;
      return sa - sb;
    });
  for (const s of sectionsInOrder) for (const t of nodes[s].children) if (nodes[t].type === "topic") path.push(t);

  const courseOrder = Object.values(nodes)
    .filter((n) => n.type === "lecture")
    .sort((a, b) => (a.courseNumber ?? 0) - (b.courseNumber ?? 0) || a.id.localeCompare(b.id))
    .map((n) => n.id);

  return { nodes, rootId, path, courseOrder, dfsOrder, lectureTotal: courseOrder.length };
}

/** Titles compared for «same name»: trimmed, spaces collapsed, ا/أ/إ/آ folded, tatweel removed. */
export function normalizeTitle(s: string): string {
  return s.trim().replace(/\s+/g, " ").replace(/[أإآ]/g, "ا").replace(/ـ/g, "");
}

/**
 * A subtopic that is its parent's only subtopic and carries the parent's own
 * name (SPEC §5.2 v1.2). It is a placeholder for a finer division that does
 * not exist yet, so the map, the index and the page card skip it and show its
 * lectures under the parent. The file stays; the Editor still lists it.
 */
export function isTransparent(node: PageNode | undefined, nodes: Record<string, PageNode>): boolean {
  if (!node || node.type !== "subtopic" || !node.parent) return false;
  const parent = nodes[node.parent];
  if (!parent) return false;
  const subs = parent.children.filter((c) => nodes[c]?.type === "subtopic");
  return subs.length === 1 && subs[0] === node.id && normalizeTitle(node.title) === normalizeTitle(parent.title);
}
