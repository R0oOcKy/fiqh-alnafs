#!/usr/bin/env node
/**
 * Production build = static export without the Editor's write endpoints.
 * `output: "export"` refuses dynamic route handlers, so app/api is set aside
 * while `next build` runs and put back afterwards (also on failure).
 * The public site therefore has no /api at all (SPEC §8).
 * Afterwards the glossary's examples and its held-back terms are taken out of
 * the copy in out/ (see scripts/glossary-public.mjs), then the service worker is written into out/
 * with the list of files to cache at install and a version that changes
 * every build (SPEC §14.3).
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { countExamples, publicGlossary } from "./glossary-public.mjs";
import { GLOSSARY_FILE, cacheVersion, precachePaths, renderSw, walk } from "./precache.mjs";

const root = process.cwd();
const api = path.join(root, "app", "api");
const parked = path.join(root, ".editor-api");

if (fs.existsSync(parked)) {
  console.error("[build] .editor-api already exists — a previous build was interrupted. Move it back to app/api first.");
  process.exit(1);
}
const hadApi = fs.existsSync(api);
if (hadApi) fs.renameSync(api, parked);
let code = 1;
try {
  const r = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", ["next", "build"], { stdio: "inherit", cwd: root, env: { ...process.env, NODE_ENV: "production" } });
  code = r.status ?? 1;
} finally {
  if (hadApi) fs.renameSync(parked, api);
}
if (code === 0) {
  writePublicGlossary();
  await writeServiceWorker();
}
process.exit(code);

/** The glossary visitors load: public/glossary.json without what is not to be published. A failure here fails the build. */
function writePublicGlossary() {
  const file = path.join(root, "out", GLOSSARY_FILE);
  if (!fs.existsSync(file)) return;
  const full = JSON.parse(fs.readFileSync(file, "utf8"));
  const data = publicGlossary(full);
  fs.writeFileSync(file, JSON.stringify(data));
  const n = countExamples(data);
  const held = full.terms.length - data.terms.length;
  console.log(`[build] ${GLOSSARY_FILE}: ${data.terms.length} terms${held ? ` (${held} held back)` : ""}, ${n ? `${n} examples` : "published without the examples"}`);
}

async function writeServiceWorker() {
  const out = path.join(root, "out");
  const tokens = JSON.parse(fs.readFileSync(path.join(root, "design", "tokens.json"), "utf8")).pwa;
  const files = await walk(out);
  const paths = precachePaths(files, tokens.precacheMaxBytes);
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: root, encoding: "utf8" }).stdout?.trim();
  const version = cacheVersion(sha, new Date());
  const template = fs.readFileSync(path.join(root, "public", "sw.js"), "utf8");
  fs.writeFileSync(path.join(out, "sw.js"), renderSw(template, { version, paths, config: { navTimeoutMs: tokens.navTimeoutMs, pdfCacheMax: tokens.pdfCacheMax } }));
  console.log(`[build] sw.js ${version}: ${paths.length} files precached`);
}
