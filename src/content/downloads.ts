/**
 * «تحميل الكل» (owner, 2026-11-29): one ZIP of every التفريغ and one of every الشرائح per map,
 * kept in the PDF store beside the PDFs. Server only, Editor only.
 *
 * «نشر» calls refreshAllDownloads(): a ZIP is rebuilt only when the list of files it should
 * hold (names and PDF addresses) no longer matches the fingerprint in
 * content/maps/<map>/downloads.json. Each ZIP keeps one key in the store and is replaced in
 * place, so a link saved by an older copy of the site keeps working.
 */
import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { ar } from "@/i18n/ar";
import type { PdfKind } from "@/lib/pdfUrl";
import { CONTENT_ROOT, listMapIds, loadMap } from "./load";
import { defaultPdfStore, isUrl, type PdfStore } from "./pdfStore";
import type { DownloadAll, MapData, MapDownloads, PageNode } from "./types";
import { assertEditor } from "./write";
import { buildZip } from "./zip";

export const KINDS: PdfKind[] = ["notes", "slides"];

export interface ZipMember {
  id: string;
  /** file name inside the ZIP's folder */
  name: string;
  /** what the page records: a URL in the store, or a file name in content/maps/<map>/pdfs */
  file: string;
}

export interface DownloadResult {
  map: string;
  kind: PdfKind;
  status: "built" | "same" | "removed" | "failed";
  files?: number;
  bytes?: number;
  error?: string;
}

const EASTERN = "٠١٢٣٤٥٦٧٨٩";
const clean = (s: string) =>
  s
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/**
 * "فقه النفس 047 - المسخّرات والنعم 03.pdf": the number the site shows (the badge when there is
 * one), in Western digits padded to three so the files sort in course order in any file manager.
 */
export function zipEntryName(n: Pick<PageNode, "title" | "courseNumber" | "badge" | "aside" | "frontmatter">, mapTitle: string): string {
  let head = "";
  if (!n.aside && n.courseNumber != null) {
    const shown = n.badge ? n.badge.replace(/[٠-٩]/g, (d) => String(EASTERN.indexOf(d))) : String(n.courseNumber);
    const prefix = typeof n.frontmatter?.labelPrefix === "string" && n.frontmatter.labelPrefix ? n.frontmatter.labelPrefix : mapTitle;
    head = `${clean(prefix)} ${clean(shown).replace(/^\d+/, (d) => d.padStart(3, "0"))} - `;
  }
  // no dot or space before ".pdf": a title that ends in a full stop would give "..pdf"
  return `${(head + clean(n.title)).slice(0, 110).replace(/[. ]+$/, "")}.pdf`;
}

/** The lectures of a map that have a PDF of this kind, in course order, each with a name that is unique in the ZIP. */
export function zipMembers(map: Pick<MapData, "nodes" | "courseOrder" | "title">, kind: PdfKind): ZipMember[] {
  const used = new Set<string>();
  const out: ZipMember[] = [];
  for (const id of map.courseOrder) {
    const n = map.nodes[id];
    const file = n.pdfs?.[kind]?.trim();
    if (!file) continue;
    let name = zipEntryName(n, map.title);
    if (used.has(name)) name = name.replace(/\.pdf$/, ` (${id}).pdf`);
    used.add(name);
    out.push({ id, name, file });
  }
  return out;
}

export function membersPrint(folder: string, members: ZipMember[]): string {
  return createHash("sha1")
    .update(JSON.stringify({ v: 1, folder, members: members.map((m) => [m.name, m.file]) }))
    .digest("hex");
}

/** the ZIP's one key in the store: <map>/all.<kind>.zip */
export const zipKey = (map: string, kind: PdfKind) => `${map}/all.${kind}.zip`;

export interface RefreshOptions {
  root?: string;
  store?: PdfStore | null;
  /** reads a PDF kept at a URL (the store's public address) */
  fetchBytes?: (url: string) => Promise<Uint8Array>;
  now?: Date;
}

async function httpBytes(url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return new Uint8Array(await res.arrayBuffer());
}

/** runs `fn` over the items, at most `limit` at a time, keeping the order */
async function pooled<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

/**
 * Brings one map's ZIPs up to date and rewrites its downloads.json when something changed.
 * A kind that fails keeps its previous ZIP and record; the others still go through.
 * Without a store (no R2 settings) nothing is built.
 */
export async function refreshDownloads(mapId: string, opts: RefreshOptions = {}): Promise<DownloadResult[]> {
  assertEditor();
  const root = opts.root ?? CONTENT_ROOT;
  const store = opts.store === undefined ? defaultPdfStore() : opts.store;
  if (!store) return [];
  const fetchBytes = opts.fetchBytes ?? httpBytes;
  const map = await loadMap(mapId, root);
  const next: MapDownloads = { ...(map.downloads ?? {}) };
  const results: DownloadResult[] = [];

  for (const kind of KINDS) {
    const folder = ar.downloads.folder(map.title, kind);
    const members = zipMembers(map, kind);
    const before = next[kind];
    try {
      if (!members.length) {
        if (before) {
          await store.remove(before.url);
          delete next[kind];
          results.push({ map: mapId, kind, status: "removed" });
        }
        continue;
      }
      const print = membersPrint(folder, members);
      if (before?.print === print) {
        results.push({ map: mapId, kind, status: "same", files: before.files, bytes: before.bytes });
        continue;
      }
      const entries = await pooled(members, 8, async (m) => {
        const bytes = isUrl(m.file) ? await fetchBytes(m.file) : new Uint8Array(await fs.readFile(path.join(root, mapId, "pdfs", path.basename(m.file))));
        if (bytes.length < 5 || Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") throw new Error(`${m.id}: the ${kind} file is not a PDF`);
        return { name: `${folder}/${m.name}`, bytes };
      });
      const zip = buildZip(entries, opts.now);
      const url = await store.put(zipKey(mapId, kind), zip, `${mapId}-${kind}.zip`, { contentType: "application/zip", saveAs: `${folder}.zip`, cacheControl: "no-cache" });
      // the short tag only tells browsers apart the old copy from the new one; the store ignores it
      const record: DownloadAll = { url: `${url}?v=${print.slice(0, 8)}`, bytes: zip.length, files: members.length, print };
      next[kind] = record;
      results.push({ map: mapId, kind, status: "built", files: record.files, bytes: record.bytes });
    } catch (e) {
      results.push({ map: mapId, kind, status: "failed", error: e instanceof Error ? e.message : String(e) });
    }
  }

  if (results.some((r) => r.status === "built" || r.status === "removed")) {
    await fs.writeFile(path.join(root, mapId, "downloads.json"), JSON.stringify(next, null, 2) + "\n", "utf8");
  }
  return results;
}

/** Every map's ZIPs (what «نشر» runs before it commits). Never throws: a map that cannot be read is reported as failed. */
export async function refreshAllDownloads(opts: RefreshOptions = {}): Promise<DownloadResult[]> {
  const out: DownloadResult[] = [];
  for (const id of await listMapIds(opts.root ?? CONTENT_ROOT)) {
    try {
      out.push(...(await refreshDownloads(id, opts)));
    } catch (e) {
      out.push({ map: id, kind: "notes", status: "failed", error: e instanceof Error ? e.message : String(e) });
    }
  }
  return out;
}
