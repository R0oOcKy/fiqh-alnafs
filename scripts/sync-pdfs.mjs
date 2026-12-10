#!/usr/bin/env node
/**
 * Copies content/maps/<map>/pdfs/*.pdf into public/content/maps/<map>/pdfs/
 * so the browser can load them at the URL built by src/lib/pdfUrl.ts.
 * Runs before `npm run dev` and `npm run build` (public/content is ignored
 * by git). Unchanged files are skipped; files removed from content/ are
 * removed from public/ too.
 */
import fs from "node:fs/promises";
import path from "node:path";

const root = process.env.CMM_CONTENT_ROOT ? path.resolve(process.cwd(), process.env.CMM_CONTENT_ROOT) : path.join(process.cwd(), "content", "maps");
const dest = path.join(process.cwd(), "public", "content", "maps");
const WARN_BYTES = 800 * 1024 * 1024;

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

let copied = 0;
let kept = 0;
let removed = 0;
let bytes = 0;
const seen = new Set();

const maps = (await fs.readdir(root, { withFileTypes: true })).filter((e) => e.isDirectory()).map((e) => e.name);
for (const map of maps) {
  const from = path.join(root, map, "pdfs");
  const to = path.join(dest, map, "pdfs");
  if (!(await exists(from))) continue;
  await fs.mkdir(to, { recursive: true });
  for (const f of await fs.readdir(from)) {
    if (!f.toLowerCase().endsWith(".pdf")) continue;
    seen.add(path.join(map, "pdfs", f));
    const src = path.join(from, f);
    const out = path.join(to, f);
    const s = await fs.stat(src);
    bytes += s.size;
    try {
      const d = await fs.stat(out);
      if (d.size === s.size && d.mtimeMs >= s.mtimeMs) {
        kept++;
        continue;
      }
    } catch {
      /* missing */
    }
    await fs.copyFile(src, out);
    copied++;
  }
}
// drop stale copies
if (await exists(dest)) {
  for (const map of await fs.readdir(dest)) {
    const dir = path.join(dest, map, "pdfs");
    if (!(await exists(dir))) continue;
    for (const f of await fs.readdir(dir)) {
      if (!seen.has(path.join(map, "pdfs", f))) {
        await fs.rm(path.join(dir, f));
        removed++;
      }
    }
  }
}
console.log(`[pdfs] ${copied} copied, ${kept} unchanged, ${removed} removed (${(bytes / 1024 / 1024).toFixed(1)} MB)`);
if (bytes > WARN_BYTES) console.warn(`[pdfs] WARNING: PDFs total ${(bytes / 1024 / 1024).toFixed(0)} MB, above the 800 MB limit in SPEC §9 — plan the move to Vercel Blob.`);
