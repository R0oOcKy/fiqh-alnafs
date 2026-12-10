import type { PageNode } from "@/content/types";

/**
 * A visitor's place in the course (owner's request): the last lecture they
 * opened and the lectures they marked finished. Kept in their browser only,
 * like the private notes; nothing here touches the DOM or storage.
 */
export interface Progress {
  /** the lecture opened most recently */
  last: string | null;
  /** finished lectures, in the order they were marked */
  done: string[];
}

export const EMPTY_PROGRESS: Progress = { last: null, done: [] };

/** What was stored, cleaned: anything that is not a lecture of this map is dropped. */
export function parseProgress(raw: unknown, nodes: Record<string, PageNode>): Progress {
  if (!raw || typeof raw !== "object") return EMPTY_PROGRESS;
  const r = raw as { last?: unknown; done?: unknown };
  const isLecture = (id: unknown): id is string => typeof id === "string" && nodes[id]?.type === "lecture";
  const done = Array.isArray(r.done) ? [...new Set(r.done.filter(isLecture))] : [];
  return { last: isLecture(r.last) ? r.last : null, done };
}

export function markOpened(p: Progress, id: string): Progress {
  return p.last === id ? p : { ...p, last: id };
}

export function setDone(p: Progress, id: string, done: boolean): Progress {
  const has = p.done.includes(id);
  if (done === has) return p;
  return { ...p, done: done ? [...p.done, id] : p.done.filter((x) => x !== id) };
}

/** Every lecture up to and including `id` in course order is finished (the visitor said so). */
export function setDoneThrough(p: Progress, id: string, courseOrder: string[]): Progress {
  const i = courseOrder.indexOf(id);
  if (i < 0) return p;
  return setMany(p, courseOrder.slice(0, i + 1));
}

/** Every lecture is finished. */
export function setAllDone(p: Progress, courseOrder: string[]): Progress {
  return setMany(p, courseOrder);
}

function setMany(p: Progress, ids: string[]): Progress {
  const have = new Set(p.done);
  const add = ids.filter((id) => !have.has(id));
  return add.length ? { ...p, done: [...p.done, ...add] } : p;
}

/** Lectures before `id` in course order that are not finished. */
export function unfinishedBefore(p: Progress, id: string, courseOrder: string[]): number {
  const done = new Set(p.done);
  const i = courseOrder.indexOf(id);
  return i < 0 ? 0 : courseOrder.slice(0, i).filter((x) => !done.has(x)).length;
}

/** Finishing a lecture asks about the earlier ones whenever some of them are unfinished (owner: every time, not once). */
export function shouldAskEarlier(p: Progress, id: string, courseOrder: string[]): boolean {
  return unfinishedBefore(p, id, courseOrder) > 0;
}

/**
 * Where «تابع» takes the visitor: the last lecture while it is unfinished,
 * otherwise the first unfinished one after it in course order (then from the
 * start). Null before anything was opened or marked, and when every lecture is done.
 */
export function continueTarget(p: Progress, courseOrder: string[]): string | null {
  const done = new Set(p.done);
  if (p.last && !done.has(p.last) && courseOrder.includes(p.last)) return p.last;
  if (!p.last && !done.size) return null;
  const from = p.last ? courseOrder.indexOf(p.last) + 1 : 0;
  for (let i = 0; i < courseOrder.length; i++) {
    const id = courseOrder[(from + i) % courseOrder.length];
    if (!done.has(id)) return id;
  }
  return null;
}

/** Every lecture in course order is finished: the visitor is up to date (owner's request). A new lecture makes it false again. */
export function allDone(p: Progress, courseOrder: string[]): boolean {
  const done = new Set(p.done);
  return courseOrder.length > 0 && courseOrder.every((id) => done.has(id));
}

/** Finished lectures under each page (a lecture counts for itself and every ancestor). */
export function doneCounts(nodes: Record<string, PageNode>, done: Iterable<string>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of done) {
    const n = nodes[id];
    if (!n || n.type !== "lecture") continue;
    for (const a of [...n.ancestors, id]) out[a] = (out[a] ?? 0) + 1;
  }
  return out;
}
