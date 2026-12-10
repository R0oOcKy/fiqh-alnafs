/**
 * What the service worker caches at install (SPEC §14.3): every exported
 * page, script, stylesheet, font and icon in out/, but not the PDFs copied
 * under out/content/ nor any file over the size limit. Pure functions, tested
 * in tests/precache.test.ts; scripts/build.mjs uses them after `next build`.
 */
import fs from "node:fs/promises";
import path from "node:path";

export const GLOSSARY_FILE = "glossary.json";
export const PRECACHE_EXT = new Set([".html", ".js", ".css", ".woff2", ".png", ".svg", ".webmanifest"]);

/** Paths in out/ (posix, relative) → URLs to precache, sorted. */
export function precachePaths(files, maxBytes) {
  const urls = [];
  for (const f of files) {
    const p = f.path.split(path.sep).join("/");
    if (p === "sw.js" || p.startsWith("content/")) continue;
    // the glossary's data is the one JSON file the installed app needs offline (owner, 2026-11-25)
    if (p !== GLOSSARY_FILE && !PRECACHE_EXT.has(path.posix.extname(p).toLowerCase())) continue;
    if (f.size > maxBytes) continue;
    urls.push(toUrl(p));
  }
  return urls.sort();
}

/** out/maps/x/index.html is served at /maps/x/; everything else at its own path. */
export function toUrl(p) {
  if (p === "index.html") return "/";
  if (p.endsWith("/index.html")) return "/" + p.slice(0, -"index.html".length);
  return "/" + p;
}

/** The cache name changes with every deploy: the commit plus the build minute. */
export function cacheVersion(sha, time) {
  const stamp = time.toISOString().replace(/[-:TZ]/g, "").slice(0, 12);
  return `${(sha || "local").slice(0, 7)}-${stamp}`;
}

/** Fills the template's placeholders (see public/sw.js). */
export function renderSw(template, { version, paths, config }) {
  return template.replace("__VERSION__", version).replace("__PRECACHE__", JSON.stringify(paths)).replace("__CONFIG__", JSON.stringify(config));
}

/** Every file under dir, with its size. */
export async function walk(dir, base = dir) {
  const out = [];
  for (const e of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...(await walk(full, base)));
    else out.push({ path: path.relative(base, full), size: (await fs.stat(full)).size });
  }
  return out;
}
