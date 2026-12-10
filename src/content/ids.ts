/**
 * Id generation for new pages (CLAUDE.md: ids are stable, filenames are
 * `<id>.md`). Follows the owner's scheme: topics `N5`, subtopics `N5a`,
 * deeper `N5a1`, lectures `L057` numbered by course position.
 */
import type { NodeType, PageNode } from "./types";

export const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*$/;

const LETTERS = "abcdefghijklmnopqrstuvwxyz";

export function nextChildId(nodes: Record<string, PageNode>, parentId: string, type: NodeType): string {
  const parent = nodes[parentId];
  if (!parent) throw new Error(`unknown parent ${parentId}`);
  const used = new Set(Object.keys(nodes));
  const siblings = parent.children.map((c) => nodes[c]).filter((n) => n && n.type === type);

  if (type === "lecture") {
    const max = Math.max(0, ...Object.values(nodes).map((n) => (n.type === "lecture" ? n.courseNumber ?? 0 : 0)));
    let n = max + 1;
    while (used.has(`L${String(n).padStart(3, "0")}`)) n++;
    return `L${String(n).padStart(3, "0")}`;
  }
  if (type === "topic") {
    // N1, N2 … under section N
    let n = 1 + Math.max(0, ...siblings.map((s) => Number((s.id.match(/(\d+)$/) ?? [])[1] ?? 0)));
    while (used.has(`${parent.id}${n}`)) n++;
    return `${parent.id}${n}`;
  }
  if (type === "subtopic") {
    if (parent.type === "topic") {
      // letters right under a topic: N5a … N5z, then N5aa
      let i = siblings.length;
      let id = `${parent.id}${suffixLetters(i)}`;
      while (used.has(id)) id = `${parent.id}${suffixLetters(++i)}`;
      return id;
    }
    let n = siblings.length + 1;
    while (used.has(`${parent.id}${n}`)) n++;
    return `${parent.id}${n}`;
  }
  // sections (and anything else): caller supplies the id
  throw new Error(`cannot generate an id for type ${type}`);
}

function suffixLetters(i: number): string {
  let s = "";
  let n = i;
  do {
    s = LETTERS[n % 26] + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

/** Next course number for a new lecture (1 + the highest in the map). */
export function nextCourseNumber(nodes: Record<string, PageNode>): number {
  // a session between two numbered ones (ألف باء الزواج's 12.5, 29.1) does not move the count on
  return 1 + Math.floor(Math.max(0, ...Object.values(nodes).map((n) => (n.type === "lecture" ? n.courseNumber ?? 0 : 0))));
}
