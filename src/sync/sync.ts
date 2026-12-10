/**
 * Adding new playlist lectures without the owner (reports/auto-sync.md).
 * Everything that decides lives here and is tested; scripts/add-lecture.mjs
 * and scripts/sync-playlist.mjs only read arguments and print the result.
 *
 * The rule is "refuse rather than guess": a video that cannot be placed with
 * confidence stops the whole run and nothing is written.
 */
import { spawn } from "node:child_process";
import { CONTENT_ROOT, loadMap } from "@/content/load";
import { nextCourseNumber } from "@/content/ids";
import type { MapData, PageNode } from "@/content/types";
import { createPage } from "@/content/write";
import { youtubeId } from "@/lib/youtube";
import { resolveParent } from "./resolve";
import { FIQH_NAFS_COURSE, foldAlef, parsePlaylistTitle } from "./title";

export const DEFAULT_MAP = "fiqh-nafs";

/**
 * How a map's playlist names its lectures and how its pages store them.
 * فقه النفس: «مجالس فقه النفس <n> | <section> <n> | …», the rest joined with |,
 * the section's own number. A road map (ألف باء الزواج): «<map title> <n> | …»,
 * the rest joined with ·, the series being the lecture's topic and its number
 * the lecture's place in that topic, as its pages were written.
 */
export interface TitleStyle {
  course: string;
  joiner: string;
  seriesByTopic: boolean;
}
export const FIQH_NAFS_STYLE: TitleStyle = { course: FIQH_NAFS_COURSE, joiner: " | ", seriesByTopic: false };
export function titleStyleOf(m: Pick<MapData, "title" | "layout">): TitleStyle {
  return m.layout?.mode === "line" ? { course: m.title, joiner: " · ", seriesByTopic: true } : FIQH_NAFS_STYLE;
}

export interface PlaylistEntry {
  id: string;
  title: string;
}

export type ErrorCode = "no-match" | "ambiguous" | "out-of-order" | "duplicate" | "bad-title" | "unknown-parent";

/** One lecture ready to write. */
export interface LecturePlan {
  videoId: string;
  parent: string;
  courseNumber: number;
  series: string;
  seriesNumber: number | null;
  /** the stored title */
  title: string;
}

export interface PlanError {
  error: ErrorCode;
  /** the stored title when it could be read, else the raw playlist title */
  title: string;
  videoId: string;
  candidates: string[];
}

export const videoUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

/** yt-dlp's `entries[]`, without the private/deleted placeholders (title null), in playlist order. */
export function playlistEntries(json: unknown): PlaylistEntry[] {
  const entries = (json as { entries?: unknown })?.entries;
  if (!Array.isArray(entries)) throw new Error("no entries[] in the yt-dlp output");
  return entries
    .filter((e): e is { id: string; title: string } => !!e && typeof e.id === "string" && typeof e.title === "string" && e.title.trim() !== "")
    .map((e) => ({ id: e.id, title: e.title }));
}

/** The video ids already on some page. */
export function knownVideos(nodes: Record<string, PageNode>): Set<string> {
  const s = new Set<string>();
  for (const n of Object.values(nodes)) {
    const v = youtubeId(n.video ?? null);
    if (v) s.add(v);
  }
  return s;
}

export function newEntries(entries: PlaylistEntry[], nodes: Record<string, PageNode>): PlaylistEntry[] {
  const known = knownVideos(nodes);
  return entries.filter((e) => !known.has(e.id));
}

/**
 * Parses and places one raw playlist title against `nodes`. `parent` skips
 * the placing (the owner chose). Never writes.
 */
export function planLecture(raw: string, videoId: string, nodes: Record<string, PageNode>, parentOverride?: string, style: TitleStyle = FIQH_NAFS_STYLE): LecturePlan | PlanError {
  const sections = Object.values(nodes).filter((n) => n.type === "section");
  const fail = (error: ErrorCode, title: string, candidates: string[] = []): PlanError => ({ error, title, videoId, candidates });
  let parsed;
  try {
    parsed = parsePlaylistTitle(raw, sections.map((s) => s.title), style.course);
  } catch {
    return fail("bad-title", raw);
  }
  if (knownVideos(nodes).has(videoId)) return fail("duplicate", parsed.title);
  if (parsed.courseNumber !== nextCourseNumber(nodes)) return fail("out-of-order", parsed.title);

  let parent: string;
  if (parentOverride) {
    const p = nodes[parentOverride];
    if (!p || !["section", "topic", "subtopic"].includes(p.type)) return fail("unknown-parent", parsed.title, [parentOverride]);
    parent = p.id;
  } else {
    const r = resolveParent(parsed, nodes);
    if ("error" in r) return fail(r.error, parsed.title, r.candidates);
    parent = r.parent;
  }
  if (style.seriesByTopic) {
    // a road map: the lecture's topic and its place in it
    const topic = topicAbove(parent, nodes);
    const inTopic = Object.values(nodes).filter((n) => n.type === "lecture" && topicAbove(n.id, nodes) === topic).length;
    return { videoId, parent, courseNumber: parsed.courseNumber, series: nodes[topic]?.title ?? "", seriesNumber: inTopic + 1, title: parsed.title.split(" | ").join(style.joiner) };
  }
  // the section as the map spells it (the playlist writes اقرأ, the map إقرأ); else the parent's section
  const named = parsed.series ? sections.find((s) => foldAlef(s.title.trim()) === foldAlef(parsed.series!.trim())) : undefined;
  const p = nodes[parent];
  const own = sections.find((s) => s.id === (p.type === "section" ? p.id : p.section));
  const series = named?.title ?? own?.title ?? parsed.series ?? "";
  return { videoId, parent, courseNumber: parsed.courseNumber, series, seriesNumber: parsed.seriesNumber ?? null, title: parsed.title };
}

/** The topic a page hangs under (itself for a topic), by walking up its parents. */
function topicAbove(id: string, nodes: Record<string, PageNode>): string {
  let cur: PageNode | undefined = nodes[id];
  while (cur && cur.type !== "topic") cur = cur.parent ? nodes[cur.parent] : undefined;
  return cur?.id ?? id;
}

/** A stand-in page for a planned lecture, so the next one is planned against the tree as it will be. */
function plannedNode(plan: LecturePlan): PageNode {
  const id = `L${String(plan.courseNumber).padStart(3, "0")}`;
  return {
    id, title: plan.title, type: "lecture", parent: plan.parent, order: 0, tags: [], section: null,
    courseNumber: plan.courseNumber, series: plan.series, seriesNumber: plan.seriesNumber, video: videoUrl(plan.videoId),
    sections: [], body: "", frontmatter: {}, children: [], depth: 0, label: plan.title, number: "", lectureCount: 0, ancestors: [],
  };
}

/** All or nothing: every entry planned in order, each against the tree after the ones before it. */
export function planAll(entries: PlaylistEntry[], nodes: Record<string, PageNode>, style: TitleStyle = FIQH_NAFS_STYLE): { plans: LecturePlan[] } | { items: PlanError[] } {
  const tree = { ...nodes };
  const plans: LecturePlan[] = [];
  const items: PlanError[] = [];
  for (const e of entries) {
    const r = planLecture(e.title, e.id, tree, undefined, style);
    if ("error" in r) {
      items.push(r);
      continue;
    }
    plans.push(r);
    const n = plannedNode(r);
    tree[n.id] = n;
  }
  return items.length ? { items } : { plans };
}

/** Writes one planned lecture through the Editor's own createPage. */
export async function writeLecture(map: string, plan: LecturePlan, root = CONTENT_ROOT): Promise<string> {
  const id = await createPage(
    map,
    { type: "lecture", title: plan.title, parent: plan.parent, video: videoUrl(plan.videoId), series: plan.series, seriesNumber: plan.seriesNumber },
    root,
  );
  const m = await loadMap(map, root);
  if (m.nodes[id]?.courseNumber !== plan.courseNumber) throw new Error(`${id} was written with course number ${m.nodes[id]?.courseNumber}, expected ${plan.courseNumber}`);
  return id;
}

export interface Outcome {
  output: Record<string, unknown>;
  code: number;
}

// ---------- npm run add-lecture ----------

export async function addLecture(opts: { video: string; title: string; parent?: string; dryRun?: boolean; map?: string; root?: string }): Promise<Outcome> {
  const map = opts.map ?? DEFAULT_MAP;
  const m = await loadMap(map, opts.root ?? CONTENT_ROOT);
  const r = planLecture(opts.title, opts.video, m.nodes, opts.parent, titleStyleOf(m));
  if ("error" in r) return { output: { error: r.error, title: r.title, candidates: r.candidates }, code: 2 };
  if (opts.dryRun) return { output: { added: `L${String(r.courseNumber).padStart(3, "0")}`, parent: r.parent, title: r.title, dryRun: true }, code: 0 };
  const id = await writeLecture(map, r, opts.root ?? CONTENT_ROOT);
  return { output: { added: id, parent: r.parent, title: r.title }, code: 0 };
}

// ---------- npm run sync-playlist ----------

export type FetchPlaylist = (url: string) => Promise<unknown>;

export class PlaylistUnreachable extends Error {}

/**
 * Runs `yt-dlp --flat-playlist -J --no-warnings <url>` and parses its JSON.
 * `youtube:lang=ar` asks for the original Arabic titles: without it YouTube
 * sometimes sends a machine translation («Psychological Jurisprudence
 * Sessions 051 | …», seen on L051), which would be refused as bad-title.
 */
export const ytDlp: FetchPlaylist = (url) =>
  new Promise((resolve, reject) => {
    let out = "";
    let err = "";
    let child;
    try {
      child = spawn("yt-dlp", ["--flat-playlist", "-J", "--no-warnings", "--extractor-args", "youtube:lang=ar", url], { stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      return reject(new PlaylistUnreachable(String(e)));
    }
    const timer = setTimeout(() => child.kill("SIGKILL"), 5 * 60 * 1000);
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      reject(new PlaylistUnreachable(e.code === "ENOENT" ? "yt-dlp is not installed or not on PATH (pip install yt-dlp)" : e.message));
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code !== 0) return reject(new PlaylistUnreachable(`yt-dlp exited with ${code}: ${err.trim().split("\n").pop() ?? ""}`));
      try {
        resolve(JSON.parse(out));
      } catch {
        reject(new PlaylistUnreachable("yt-dlp printed no JSON"));
      }
    });
  });

export async function syncPlaylist(opts: { fetch?: FetchPlaylist; dryRun?: boolean; map?: string; root?: string } = {}): Promise<Outcome> {
  const map = opts.map ?? DEFAULT_MAP;
  const root = opts.root ?? CONTENT_ROOT;
  const m = await loadMap(map, root);
  if (!m.playlist) return { output: { error: "playlist-unreachable", detail: `no playlist in ${map}/map.json` }, code: 3 };
  let entries: PlaylistEntry[];
  try {
    entries = playlistEntries(await (opts.fetch ?? ytDlp)(m.playlist));
  } catch (e) {
    return { output: { error: "playlist-unreachable", detail: e instanceof Error ? e.message : String(e) }, code: 3 };
  }
  const fresh = newEntries(entries, m.nodes);
  if (fresh.length === 0) return { output: dry({ added: [] }, opts.dryRun), code: 0 };
  const planned = planAll(fresh, m.nodes, titleStyleOf(m));
  if ("items" in planned) return { output: { error: "needs-owner", items: planned.items }, code: 2 };
  const added: { id: string; parent: string; title: string }[] = [];
  for (const p of planned.plans) {
    const id = opts.dryRun ? `L${String(p.courseNumber).padStart(3, "0")}` : await writeLecture(map, p, root);
    added.push({ id, parent: p.parent, title: p.title });
  }
  return { output: dry({ added }, opts.dryRun), code: 0 };
}

const dry = (o: Record<string, unknown>, dryRun?: boolean) => (dryRun ? { ...o, dryRun: true } : o);
