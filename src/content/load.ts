import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { pageFrontmatterSchema, connectionFrontmatterSchema, downloadsJsonSchema, mapJsonSchema } from "./schema";
import { buildTree, ContentError, type RawPage } from "./tree";
import { renderSections } from "./markdown";
import { derivePairs, mergeConnections } from "@/connections/derive";
import type { MapData, MapDownloads, MapSummary } from "./types";

/** Content folder. `CMM_CONTENT_ROOT` overrides it (used for demos and tests). */
export const CONTENT_ROOT = process.env.CMM_CONTENT_ROOT
  ? path.resolve(process.cwd(), process.env.CMM_CONTENT_ROOT)
  : path.join(process.cwd(), "content", "maps");

/** SPEC §9: warn when a map's pdfs/ folder grows past this. */
export const PDF_WARN_BYTES = 800 * 1024 * 1024;

/** PDF file names under content/maps/<map>/pdfs (empty when the folder is missing). */
export async function listPdfFiles(mapId: string, root = CONTENT_ROOT): Promise<string[]> {
  try {
    const names = await fs.readdir(path.join(root, mapId, "pdfs"));
    return names.filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
  } catch {
    return [];
  }
}

async function pdfFolderBytes(mapId: string, root: string): Promise<number> {
  let total = 0;
  for (const f of await listPdfFiles(mapId, root)) {
    try {
      total += (await fs.stat(path.join(root, mapId, "pdfs", f))).size;
    } catch {
      /* ignore */
    }
  }
  return total;
}

function formatIssues(file: string, issues: { path: PropertyKey[]; message: string }[]): string {
  return `${file}: ${issues.map((i) => `${i.path.join(".") || "frontmatter"} — ${i.message}`).join("; ")}`;
}

/**
 * The tags in the order tags.md lists them («- **الصبر** — …»), then any tag
 * the file does not list, alphabetically. A tag's arc colour comes from this order.
 */
export function tagOrderFrom(tagsMd: string, used: string[]): string[] {
  const listed = [...tagsMd.matchAll(/^\s*[-*]\s+\*\*(.+?)\*\*/gm)].map((x) => x[1].trim());
  const seen = new Set<string>();
  const out: string[] = [];
  for (const t of listed) if (!seen.has(t)) (seen.add(t), out.push(t));
  for (const t of [...used].sort((a, b) => a.localeCompare(b, "ar"))) if (!seen.has(t)) (seen.add(t), out.push(t));
  return out;
}

/** The ready-made ZIPs recorded in content/maps/<id>/downloads.json; {} when the file is missing. Throws ContentError when it is malformed. */
export async function readDownloads(mapId: string, root = CONTENT_ROOT): Promise<MapDownloads> {
  let raw: string;
  try {
    raw = await fs.readFile(path.join(root, mapId, "downloads.json"), "utf8");
  } catch {
    return {};
  }
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new ContentError([`${mapId}/downloads.json: not valid JSON`]);
  }
  const parsed = downloadsJsonSchema.safeParse(data);
  if (!parsed.success) throw new ContentError([formatIssues(`${mapId}/downloads.json`, parsed.error.issues)]);
  return parsed.data;
}

/** Loads one map folder (content/maps/<id>). Throws ContentError on invalid content. */
export async function loadMap(mapId: string, root = CONTENT_ROOT): Promise<MapData> {
  const dir = path.join(root, mapId);
  const problems: string[] = [];

  const mapRaw = JSON.parse(await fs.readFile(path.join(dir, "map.json"), "utf8"));
  const mapParsed = mapJsonSchema.safeParse(mapRaw);
  if (!mapParsed.success) throw new ContentError([formatIssues(`${mapId}/map.json`, mapParsed.error.issues)]);
  const meta = mapParsed.data;

  const pagesDir = path.join(dir, "pages");
  const pageFiles = (await fs.readdir(pagesDir)).filter((f) => f.endsWith(".md")).sort();
  const pages: RawPage[] = [];
  for (const file of pageFiles) {
    const raw = await fs.readFile(path.join(pagesDir, file), "utf8");
    const { data, content } = matter(raw);
    const parsed = pageFrontmatterSchema.safeParse(data);
    if (!parsed.success) {
      problems.push(formatIssues(`pages/${file}`, parsed.error.issues));
      continue;
    }
    if (parsed.data.id + ".md" !== file) problems.push(`pages/${file}: id "${parsed.data.id}" does not match the filename`);
    pages.push({ file: `pages/${file}`, frontmatter: parsed.data, sections: await renderSections(content), body: content });
  }
  if (problems.length) throw new ContentError(problems);

  const tree = buildTree(pages, meta);

  const connDir = path.join(dir, "connections");
  const connFiles: Parameters<typeof mergeConnections>[1] = [];
  let connNames: string[] = [];
  try {
    connNames = (await fs.readdir(connDir)).filter((f) => f.endsWith(".md")).sort();
  } catch {
    connNames = [];
  }
  for (const file of connNames) {
    const raw = await fs.readFile(path.join(connDir, file), "utf8");
    const { data, content } = matter(raw);
    const parsed = connectionFrontmatterSchema.safeParse(data);
    if (!parsed.success) {
      problems.push(formatIssues(`connections/${file}`, parsed.error.issues));
      continue;
    }
    const h1 = content.match(/^#\s+(.+)$/m);
    connFiles.push({
      id: parsed.data.id,
      between: parsed.data.between,
      tag: parsed.data.tag,
      title: h1 ? h1[1].trim() : null,
      sections: await renderSections(content),
      body: content,
    });
  }
  if (problems.length) throw new ContentError(problems);

  const { connections, orphans } = mergeConnections(derivePairs(tree.nodes, tree.dfsOrder), connFiles);

  const pdfBytes = await pdfFolderBytes(mapId, root);
  if (pdfBytes > PDF_WARN_BYTES) {
    console.warn(`[content] ${mapId}/pdfs is ${(pdfBytes / 1024 / 1024).toFixed(0)} MB — above the 800 MB limit in SPEC §9; consider moving PDFs to Vercel Blob.`);
  }

  const tagCounts: Record<string, number> = {};
  for (const n of Object.values(tree.nodes)) for (const t of n.tags) tagCounts[t] = (tagCounts[t] ?? 0) + 1;
  let tagsMd = "";
  try {
    tagsMd = await fs.readFile(path.join(dir, "tags.md"), "utf8");
  } catch {
    tagsMd = "";
  }

  const downloads = await readDownloads(mapId, root);

  return {
    ...meta,
    playlist: meta.playlist ?? null,
    ...(Object.keys(downloads).length ? { downloads } : {}),
    ...tree,
    connections,
    orphans,
    tagCounts,
    tagOrder: tagOrderFrom(tagsMd, Object.keys(tagCounts)),
    pageCount: Object.keys(tree.nodes).length,
  };
}

/** The map the site opens on at `/` and lists first (SPEC §15.3: `/` stays فقه النفس). */
export const HOME_MAP = "fiqh-nafs";

/** Map folders under the content root: HOME_MAP first, then the rest by id. */
export async function listMapIds(root = CONTENT_ROOT): Promise<string[]> {
  const entries = await fs.readdir(root, { withFileTypes: true });
  const ids: string[] = [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    try {
      await fs.access(path.join(root, e.name, "map.json"));
      ids.push(e.name);
    } catch {
      /* not a map */
    }
  }
  return ids.sort((a, b) => Number(b === HOME_MAP) - Number(a === HOME_MAP) || a.localeCompare(b));
}

/** A fingerprint of every file under the content root (path, size, time changed): any edit changes it. */
async function contentStamp(dir: string): Promise<string> {
  const parts: string[] = [];
  const walk = async (d: string) => {
    for (const e of await fs.readdir(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) await walk(p);
      else {
        const st = await fs.stat(p);
        parts.push(`${p}:${st.size}:${st.mtimeMs}`);
      }
    }
  };
  await walk(dir);
  return parts.sort().join("|");
}

/** the maps last loaded, kept while no content file changes (the local server otherwise re-read and re-rendered every page on each request) */
let loaded: { root: string; stamp: string; maps: Promise<MapData[]> } | null = null;

export async function loadAllMaps(root = CONTENT_ROOT): Promise<MapData[]> {
  const stamp = await contentStamp(root);
  if (loaded && loaded.root === root && loaded.stamp === stamp) return loaded.maps;
  const maps = listMapIds(root).then((ids) => Promise.all(ids.map((id) => loadMap(id, root))));
  loaded = { root, stamp, maps };
  // a failed load (a content error) is not kept: the next request tries again and shows the error
  maps.catch(() => {
    if (loaded?.maps === maps) loaded = null;
  });
  return maps;
}

export function summarize(maps: MapData[]): MapSummary[] {
  return maps.map((m) => ({ id: m.id, title: m.title, pageCount: m.pageCount }));
}
