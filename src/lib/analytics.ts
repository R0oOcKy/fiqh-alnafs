import { pageview } from "@vercel/analytics";

/** what a visitor does inside an opened lecture: starts its video, shows التفريغ or الشرائح, or downloads the video */
export type LectureAction = "video" | "notes" | "slides" | "download";

/** the actions already counted in the lectures that are open now (`L057/video`) */
const counted = new Set<string>();

/**
 * <Analytics /> sets up its queue after the map's first effects (it waits on a Suspense
 * boundary), so a lecture opened from a shared link would be lost: set up the same queue
 * here, as the package does, and the script reads it when it loads.
 */
function ready(): void {
  if (!window.va) window.va = (event, properties) => (window.vaq ??= []).push([event, properties]);
}

/**
 * Counts one opened lecture as a page view in Vercel Web Analytics (owner, 2026-11-03).
 * The map is one page and lectures only change the #hash, which Vercel does not count;
 * topics are left out to stay well inside the free 50,000 events a month.
 */
export function countLectureView(id: string): void {
  ready();
  pageview({ route: "/lecture/[id]", path: `/lecture/${id}` });
}

/**
 * Counts one click on «كل التفريغات» / «كل الشرائح» (owner, 2026-11-29) as a page view named
 * `/download/fiqh-nafs/notes`. It says the download was asked for, not that it finished.
 */
export function countDownloadAll(map: string, kind: string): void {
  ready();
  pageview({ route: `/download/[map]/${kind}`, path: `/download/${map}/${kind}` });
}

/**
 * Counts one opening of «المصطلحات» (owner, 2026-12-04) as a page view named `/glossary`.
 * The glossary is a panel over the map, not a page, so Vercel does not see it by itself.
 * Closing it is not counted, nor is what the visitor searches for or reads inside it.
 */
export function countGlossaryOpen(): void {
  ready();
  pageview({ route: "/glossary", path: "/glossary" });
}

/** The lecture was closed: the next time it is opened, what the visitor does in it is counted afresh. */
export function forgetLectureActions(id: string): void {
  for (const key of [...counted]) if (key.startsWith(`${id}/`)) counted.delete(key);
}

/**
 * Counts the video started, or التفريغ / الشرائح shown, in an opened lecture (owner, 2026-11-27):
 * a page view named `/lecture/L057/video`, `/notes` or `/slides`, because the free plan has no
 * custom events. Each is counted once per opening of the lecture, so it never exceeds the
 * lecture's own count and going back and forth between the tabs costs nothing more.
 * Returns whether it was counted.
 */
export function countLectureAction(id: string, action: LectureAction): boolean {
  const key = `${id}/${action}`;
  if (counted.has(key)) return false;
  counted.add(key);
  ready();
  pageview({ route: `/lecture/[id]/${action}`, path: `/lecture/${id}/${action}` });
  return true;
}
