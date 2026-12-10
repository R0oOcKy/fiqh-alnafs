/**
 * Editor write operations (SPEC §8). Server only; every function refuses to
 * run in production (the public site is a static export and never writes).
 * Saves keep the frontmatter keys and order and touch only what changed.
 */
import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { CONTENT_ROOT, loadMap } from "./load";
import { emitFrontmatter, splitFrontmatter } from "./frontmatter";
import { ID_PATTERN, nextChildId, nextCourseNumber } from "./ids";
import { connectionId } from "@/connections/derive";
import type { NodeType, PageNode } from "./types";
import type { PdfKind } from "@/lib/pdfUrl";
import { tokens } from "@/design/tokens";
import { defaultPdfStore, isUrl, pdfKey, type PdfStore } from "./pdfStore";

export class WriteError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

export function assertEditor(): void {
  if (process.env.NODE_ENV === "production") throw new WriteError("Write endpoints are disabled in production", 403);
}

function checkId(id: string, what = "id"): string {
  if (!ID_PATTERN.test(id)) throw new WriteError(`invalid ${what}: ${id}`);
  return id;
}

const pagePath = (map: string, id: string, root: string) => path.join(root, checkId(map, "map"), "pages", `${checkId(id)}.md`);
const connPath = (map: string, id: string, root: string) => path.join(root, checkId(map, "map"), "connections", `${checkId(id)}.md`);

async function readFile(p: string): Promise<string> {
  try {
    return await fs.readFile(p, "utf8");
  } catch {
    throw new WriteError(`not found: ${path.basename(p)}`, 404);
  }
}

/** Rewrites a page's frontmatter (merge) and/or body. `undefined` values in the patch delete keys; null keeps the key empty. */
export async function updatePage(map: string, id: string, patch: { frontmatter?: Record<string, unknown>; body?: string; unset?: string[] }, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const p = pagePath(map, id, root);
  const raw = await readFile(p);
  // gray-matter caches parse results by input text: copy before mutating
  const data: Record<string, unknown> = { ...matter(raw).data };
  const { body } = splitFrontmatter(raw);
  if (patch.frontmatter) {
    if ("id" in patch.frontmatter && patch.frontmatter.id !== id) throw new WriteError("ids are stable; the id cannot change");
    for (const [k, v] of Object.entries(patch.frontmatter)) {
      if (v === undefined) delete data[k];
      else data[k] = v;
    }
  }
  // keys to drop from the file (JSON has no undefined), e.g. askReferences back to its default
  for (const k of patch.unset ?? []) {
    if (["id", "title", "type", "parent", "order"].includes(k)) throw new WriteError(`${k} cannot be removed`);
    delete data[k];
  }
  let nextBody = patch.body !== undefined ? patch.body : body;
  // keep the leading "# Title" line in step with a rename
  if (patch.frontmatter?.title && patch.body === undefined) {
    nextBody = nextBody.replace(/^(\s*)#\s+.*$/m, (m, ws) => (nextBody.trimStart().startsWith("#") ? `${ws}# ${patch.frontmatter!.title}` : m));
  }
  if (nextBody && !nextBody.endsWith("\n")) nextBody += "\n";
  await fs.writeFile(p, emitFrontmatter(data) + nextBody, "utf8");
}

export interface NewPageInput {
  type: Exclude<NodeType, "root">;
  title: string;
  parent: string;
  /** required for sections, generated otherwise */
  id?: string;
  video?: string | null;
  series?: string | null;
  seriesNumber?: number | null;
  color?: string | null;
  tags?: string[];
}

/** Creates a page file and returns its id. */
export async function createPage(map: string, input: NewPageInput, root = CONTENT_ROOT): Promise<string> {
  assertEditor();
  const m = await loadMap(map, root);
  const parent = m.nodes[input.parent];
  if (!parent) throw new WriteError(`unknown parent ${input.parent}`);
  const title = input.title.trim();
  if (!title) throw new WriteError("title is required");
  const allowed: Record<string, NodeType[]> = { root: ["section"], section: ["topic", "lecture"], topic: ["subtopic", "lecture"], subtopic: ["subtopic", "lecture"], lecture: [] };
  if (!allowed[parent.type].includes(input.type)) throw new WriteError(`a ${input.type} cannot be created under a ${parent.type}`);
  let id: string;
  if (input.type === "section") {
    if (!input.id) throw new WriteError("a section needs an id (one Latin letter or more)");
    id = checkId(input.id);
    if (m.nodes[id]) throw new WriteError(`id ${id} already exists`, 409);
  } else {
    id = input.id ? checkId(input.id) : nextChildId(m.nodes, parent.id, input.type);
    if (m.nodes[id]) throw new WriteError(`id ${id} already exists`, 409);
  }
  const siblings = parent.children.map((c) => m.nodes[c]);
  const order = 1 + Math.max(0, ...siblings.map((s) => s.order));
  const section = input.type === "section" ? undefined : parent.type === "section" ? parent.id : parent.section ?? undefined;

  const fm: Record<string, unknown> = { id, title, type: input.type };
  if (section && input.type !== "lecture") fm.section = section;
  fm.parent = parent.id;
  fm.order = order;
  if (input.type === "lecture") {
    fm.courseNumber = nextCourseNumber(m.nodes);
    fm.series = input.series ?? siblingSeries(siblings) ?? null;
    fm.seriesNumber = input.seriesNumber ?? null;
    fm.video = input.video ?? null;
    fm.pdfs = { notes: null, slides: null };
  }
  if (input.type === "section") fm.color = input.color ?? tokens.color.gold;
  fm.tags = input.tags ?? [];
  const body = input.type === "lecture" ? `# ${title}\n\n## ملاحظاتي\n` : `# ${title}\n\n## نظرة عامة\n\n## في علم النفس الغربي\n\n## ملاحظاتي\n`;
  await fs.writeFile(pagePath(map, id, root), emitFrontmatter(fm) + body, "utf8");
  if (input.type === "section") await addSectionToMapJson(map, { id, title, color: String(fm.color), order }, root);
  return id;
}

function siblingSeries(siblings: PageNode[]): string | null {
  const lec = siblings.find((s) => s.type === "lecture" && s.series);
  return lec?.series ?? null;
}

/** Deletes a page and (with cascade) its whole subtree. Returns the deleted ids. */
export async function deletePage(map: string, id: string, cascade: boolean, root = CONTENT_ROOT): Promise<string[]> {
  assertEditor();
  const m = await loadMap(map, root);
  const n = m.nodes[id];
  if (!n) throw new WriteError(`not found: ${id}`, 404);
  if (n.type === "root") throw new WriteError("the root page cannot be deleted");
  const ids: string[] = [];
  const walk = (x: string) => {
    ids.push(x);
    for (const c of m.nodes[x].children) walk(c);
  };
  walk(id);
  if (ids.length > 1 && !cascade) throw new WriteError(`${id} has ${ids.length - 1} descendant page(s); confirm the cascade`, 409);
  for (const x of ids) await fs.rm(pagePath(map, x, root));
  if (n.type === "section") await removeSectionFromMapJson(map, id, root);
  return ids;
}

/** Moves a page under another parent (last among the new siblings); section is inherited. */
export async function movePage(map: string, id: string, newParent: string, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const m = await loadMap(map, root);
  const n = m.nodes[id];
  const p = m.nodes[newParent];
  if (!n || !p) throw new WriteError("unknown page", 404);
  if (n.type === "root" || n.type === "section") throw new WriteError("sections and the root cannot be moved");
  if (id === newParent || p.ancestors.includes(id)) throw new WriteError("a page cannot be moved under itself");
  const allowed: Record<string, NodeType[]> = { section: ["topic", "lecture"], topic: ["subtopic", "lecture"], subtopic: ["subtopic", "lecture"], root: [], lecture: [] };
  if (!allowed[p.type].includes(n.type)) throw new WriteError(`a ${n.type} cannot live under a ${p.type}`);
  const order = 1 + Math.max(0, ...p.children.map((c) => m.nodes[c].order));
  const section = p.type === "section" ? p.id : p.section;
  const patch: Record<string, unknown> = { parent: p.id, order };
  if (n.type !== "lecture") patch.section = section;
  await updatePage(map, id, { frontmatter: patch }, root);
  // subtopics keep their own `section:` key in step with the new branch
  if (n.type !== "lecture") {
    const fix = async (x: string) => {
      for (const c of m.nodes[x].children) {
        if (m.nodes[c].type !== "lecture") {
          await updatePage(map, c, { frontmatter: { section } }, root);
          await fix(c);
        }
      }
    };
    await fix(id);
  }
}

// ---- map.json ----
async function readMapJson(map: string, root: string): Promise<Record<string, unknown>> {
  return JSON.parse(await readFile(path.join(root, checkId(map, "map"), "map.json")));
}
async function writeMapJson(map: string, data: Record<string, unknown>, root: string): Promise<void> {
  await fs.writeFile(path.join(root, map, "map.json"), JSON.stringify(data, null, 2) + "\n", "utf8");
}

export async function updateMapJson(map: string, patch: Record<string, unknown>, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const data = await readMapJson(map, root);
  for (const [k, v] of Object.entries(patch)) {
    if (k === "id") continue;
    if (v === undefined) delete data[k];
    else data[k] = v;
  }
  await writeMapJson(map, data, root);
}

export async function setOverride(map: string, id: string, xy: { x: number; y: number } | null, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const data = await readMapJson(map, root);
  const layout = (data.layout as { mode?: string; overrides?: Record<string, { x: number; y: number }> }) ?? {};
  const overrides = { ...(layout.overrides ?? {}) };
  if (xy) overrides[checkId(id)] = { x: Math.round(xy.x), y: Math.round(xy.y) };
  else delete overrides[id];
  data.layout = { mode: layout.mode ?? "helix", ...layout, overrides };
  await writeMapJson(map, data, root);
}

export async function clearOverrides(map: string, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const data = await readMapJson(map, root);
  const layout = (data.layout as Record<string, unknown>) ?? {};
  data.layout = { ...layout, mode: layout.mode ?? "helix", overrides: {} };
  await writeMapJson(map, data, root);
}

async function addSectionToMapJson(map: string, s: { id: string; title: string; color: string; order: number }, root: string) {
  const data = await readMapJson(map, root);
  const sections = [...((data.sections as unknown[]) ?? [])];
  sections.push(s);
  data.sections = sections;
  await writeMapJson(map, data, root);
}
async function removeSectionFromMapJson(map: string, id: string, root: string) {
  const data = await readMapJson(map, root);
  data.sections = ((data.sections as { id: string }[]) ?? []).filter((s) => s.id !== id);
  await writeMapJson(map, data, root);
}

export async function updateSection(map: string, id: string, patch: { title?: string; color?: string }, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const data = await readMapJson(map, root);
  data.sections = ((data.sections as Record<string, unknown>[]) ?? []).map((s) => (s.id === id ? { ...s, ...patch } : s));
  await writeMapJson(map, data, root);
  const fm: Record<string, unknown> = {};
  if (patch.title) fm.title = patch.title;
  if (patch.color) fm.color = patch.color;
  if (Object.keys(fm).length) await updatePage(map, id, { frontmatter: fm }, root);
}

// ---- PDFs ----
/**
 * Saves a page's PDF and records it in the page's `pdfs:` lines. With R2
 * configured the file goes to the bucket and the page records its URL (the
 * file it replaces is deleted from the bucket); otherwise it is written to
 * content/maps/<map>/pdfs/<id>.<kind>.pdf as before.
 */
export async function savePdf(map: string, id: string, kind: PdfKind, bytes: Uint8Array, root = CONTENT_ROOT, store: PdfStore | null = defaultPdfStore()): Promise<string> {
  assertEditor();
  if (bytes.length < 5 || Buffer.from(bytes.subarray(0, 5)).toString("latin1") !== "%PDF-") throw new WriteError("not a PDF file");
  const p = pagePath(map, id, root);
  await readFile(p);
  const data = { ...matter(await readFile(p)).data };
  const before = { ...((data.pdfs as Record<string, unknown>) ?? { notes: null, slides: null }) };
  const old = typeof before[kind] === "string" ? (before[kind] as string) : null;
  let file: string;
  if (store) {
    file = await store.put(pdfKey(checkId(map, "map"), checkId(id), kind), bytes, `${id}.${kind}.pdf`);
  } else {
    file = `${id}.${kind}.pdf`;
    const dir = path.join(root, map, "pdfs");
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, file), bytes);
  }
  await updatePage(map, id, { frontmatter: { pdfs: { ...before, [kind]: file } } }, root);
  // the replaced file: drop it from the bucket, or from the repository folder when the page moved to the bucket
  if (old && old !== file) {
    if (isUrl(old)) {
      if (store?.owns(old)) await store.remove(old).catch(() => undefined);
    } else if (store) {
      await fs.rm(path.join(root, map, "pdfs", path.basename(old)), { force: true });
    }
  }
  return file;
}

export async function removePdf(map: string, id: string, kind: PdfKind, root = CONTENT_ROOT, store: PdfStore | null = defaultPdfStore()): Promise<void> {
  assertEditor();
  const p = pagePath(map, id, root);
  const data = { ...matter(await readFile(p)).data };
  const pdfs = (data.pdfs as Record<string, string | null>) ?? {};
  const file = pdfs[kind];
  if (isUrl(file)) {
    if (!store?.owns(file)) throw new WriteError("this PDF lives in the R2 bucket; add the R2 settings to .env.local to remove it");
    await store.remove(file);
  } else if (file) await fs.rm(path.join(root, map, "pdfs", path.basename(file)), { force: true });
  await updatePage(map, id, { frontmatter: { pdfs: { ...pdfs, [kind]: null } } }, root);
}

// ---- connections ----
export async function writeConnection(map: string, input: { a: string; b: string; tag: string; title?: string; body?: string }, root = CONTENT_ROOT): Promise<string> {
  assertEditor();
  const m = await loadMap(map, root);
  const a = m.nodes[input.a];
  const b = m.nodes[input.b];
  if (!a || !b) throw new WriteError("unknown page", 404);
  const existing = m.connections.find((c) => (c.a === input.a && c.b === input.b) || (c.a === input.b && c.b === input.a));
  // canonical pair order = path order, like derived ids
  const ia = m.dfsOrder.indexOf(input.a);
  const ib = m.dfsOrder.indexOf(input.b);
  const [first, second] = existing ? [m.nodes[existing.a], m.nodes[existing.b]] : ia <= ib ? [a, b] : [b, a];
  const id = existing?.id ?? connectionId(first.id, second.id);
  const p = connPath(map, id, root);
  await fs.mkdir(path.dirname(p), { recursive: true });
  let raw: string | null = null;
  try {
    raw = await fs.readFile(p, "utf8");
  } catch {
    raw = null;
  }
  if (raw) {
    const data = { ...matter(raw).data };
    const body = input.body !== undefined ? input.body : splitFrontmatter(raw).body;
    await fs.writeFile(p, emitFrontmatter(data) + (body.endsWith("\n") ? body : body + "\n"), "utf8");
  } else {
    const fm = { id, type: "connection", tag: input.tag, between: [first.id, second.id] };
    const title = input.title ?? `${first.title} ↔ ${second.title}`;
    const body = input.body ?? `# ${title}\n\nعبر الوسم #${input.tag}\n\n## كيف تتصلان\n\n\n## مجالس يُذكر فيها الاتصال\n\n- \n`;
    await fs.writeFile(p, emitFrontmatter(fm) + body, "utf8");
  }
  return id;
}

// ---- maps ----
export async function createMap(input: { id: string; title: string }, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  const id = checkId(input.id, "map");
  const dir = path.join(root, id);
  try {
    await fs.access(dir);
    throw new WriteError(`map ${id} already exists`, 409);
  } catch (e) {
    if (e instanceof WriteError) throw e;
  }
  await fs.mkdir(path.join(dir, "pages"), { recursive: true });
  await fs.mkdir(path.join(dir, "connections"), { recursive: true });
  await fs.mkdir(path.join(dir, "pdfs"), { recursive: true });
  await fs.writeFile(path.join(dir, "pdfs", ".gitkeep"), "");
  await writeMapJson(
    id,
    { id, title: input.title, language: "ar", direction: "rtl", playlist: null, sections: [], settings: { showConnectionsByDefault: false, lecturesVisibleAtZoom: 1.6 }, layout: { mode: "helix", overrides: {} } },
    root,
  );
  await fs.writeFile(path.join(dir, "pages", "root.md"), emitFrontmatter({ id: "root", title: input.title, type: "root", parent: null, order: 0, tags: [] }) + `# ${input.title}\n`, "utf8");
}

export async function renameMap(map: string, title: string, root = CONTENT_ROOT): Promise<void> {
  assertEditor();
  await updateMapJson(map, { title }, root);
  await updatePage(map, "root", { frontmatter: { title } }, root);
}
