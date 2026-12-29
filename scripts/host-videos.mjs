#!/usr/bin/env node
/**
 * node scripts/host-videos.mjs --map <map> [--only <pageId,...>] [--limit <n>] [--pause <seconds, default 20>]
 *
 * Copies a map's lecture videos from YouTube to our own cloud (the R2 bucket of the PDFs) so the site plays
 * them from there (owner, 2026-12-08). The lecturer allows his videos to be shared on the condition that they
 * are never cut out of context, so a copy is always the whole lecture: its length is checked against YouTube's
 * before it is uploaded, and nothing is trimmed or edited.
 *
 * One lecture at a time: 720p picture and sound joined into one MP4 (the index at the front, so it plays while
 * it loads), uploaded, checked, then recorded in src/content/hostedVideos.json (YouTube id → the copy's
 * public URL). A lecture already recorded is skipped, so the script can be stopped and run again. The local copy is
 * deleted once it is in the cloud; a copy that fails a check stays for a look. Needs yt-dlp and ffmpeg, and the R2_* settings in .env.local.
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { parseArgs } from "node:util";
import matter from "gray-matter";
import { HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { videoDisposition } from "./video-download-name.mjs";

const { values } = parseArgs({
  options: { map: { type: "string" }, only: { type: "string" }, limit: { type: "string" }, pause: { type: "string" }, until: { type: "string" } },
});
/**
 * seconds between two lectures, so YouTube is not asked for too much too fast (owner, 2026-12-09: «slower over
 * nights», after YouTube took a run at 20 s for a bot within the hour)
 */
const PAUSE = Number(values.pause ?? 180);
/** no new lecture is started after this time (ms since 1970); the next night's run goes on from there */
const UNTIL = values.until ? Number(values.until) : Infinity;
/** YouTube taking us for a bot: wait this long and try the same lecture again, at most BLOCK_TRIES times in a row */
const BLOCK_WAIT_MIN = 60;
const BLOCK_TRIES = 4;
const blocked = (e) => /not a bot|Sign in to confirm|HTTP Error 429|Too Many Requests/i.test(`${e?.message ?? e} ${e?.stderr ?? ""}`);
/** this many failures in a row (YouTube refusing, the internet down) and the run stops rather than keep asking */
const MAX_FAILS_IN_A_ROW = 5;
if (!values.map) {
  console.error("usage: node scripts/host-videos.mjs --map <map> [--only <pageId,...>] [--limit <n>] [--pause <s>] [--until <ms>]");
  process.exit(1);
}

// the R2 settings, read from .env.local without printing them
const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, "")]),
);
for (const k of ["R2_ACCOUNT_ID", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY", "R2_BUCKET", "R2_PUBLIC_URL"]) {
  if (!env[k]) throw new Error(`missing ${k} in .env.local`);
}
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
});

const MANIFEST = path.join("src", "content", "hostedVideos.json");
const manifest = fs.existsSync(MANIFEST) ? JSON.parse(fs.readFileSync(MANIFEST, "utf8")) : {};
const save = () => fs.writeFileSync(MANIFEST, JSON.stringify(Object.fromEntries(Object.entries(manifest).sort()), null, 2) + "\n");

const youtubeId = (url) => {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1);
    return u.searchParams.get("v") ?? u.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/)?.[2] ?? null;
  } catch {
    return null;
  }
};

const pagesDir = path.join("content", "maps", values.map, "pages");
const only = values.only ? new Set(values.only.split(",")) : null;
let lectures = fs
  .readdirSync(pagesDir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => matter(fs.readFileSync(path.join(pagesDir, f), "utf8")).data)
  .filter((d) => d.type === "lecture" && d.video && youtubeId(d.video))
  .filter((d) => !only || only.has(d.id))
  .sort((a, b) => (a.courseNumber ?? 0) - (b.courseNumber ?? 0) || String(a.id).localeCompare(String(b.id)));
lectures = lectures.filter((d) => !manifest[youtubeId(d.video)]);
if (values.limit) lectures = lectures.slice(0, Number(values.limit));

const work = path.join(os.homedir(), "claudecode", "lecture-videos", values.map);
await fsp.mkdir(work, { recursive: true });
const duration = (file) => Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());
/** the MP4's index comes before the picture, so a browser can start playing before the whole file has come */
const indexFirst = (file) => {
  const head = Buffer.alloc(1 << 16);
  const fd = fs.openSync(file, "r");
  fs.readSync(fd, head, 0, head.length, 0);
  fs.closeSync(fd);
  const moov = head.indexOf("moov");
  const mdat = head.indexOf("mdat");
  return moov >= 0 && (mdat < 0 || moov < mdat);
};

console.log(`${lectures.length} lecture(s) to copy for ${values.map}; ${Object.keys(manifest).length} already in the cloud`);
let done = 0;
let failsInARow = 0;
let blocksInARow = 0;
const failed = [];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const stamp = () => new Date().toTimeString().slice(0, 5);
for (let n = 0; n < lectures.length; n++) {
  const d = lectures[n];
  if (n > 0 && PAUSE > 0) await wait(PAUSE * 1000);
  if (Date.now() >= UNTIL) {
    console.log(`MORNING: stopped at ${stamp()}; ${lectures.length - n} lecture(s) of ${values.map} left for the next night`);
    process.exitCode = 4;
    break;
  }
  const yt = youtubeId(d.video);
  const file = path.join(work, `${d.id}.mp4`);
  const key = `videos/${values.map}/${d.id}.mp4`;
  const t0 = Date.now();
  try {
    const free = fs.statfsSync(work);
    if (free.bavail * free.bsize < 4 * 1024 ** 3) throw new Error("less than 4 GB free on this Mac; stopping");
    // YouTube's own length of the lecture, to check the copy is whole
    const ytLength = Number(execFileSync("yt-dlp", ["--no-warnings", "--print", "duration", "--skip-download", d.video], { encoding: "utf8" }).trim());
    if (!fs.existsSync(file)) {
      execFileSync(
        "yt-dlp",
        ["--no-warnings", "--no-progress", "-f", "136+140/22/bv*[height<=720][ext=mp4]+ba[ext=m4a]", "--merge-output-format", "mp4", "--postprocessor-args", "Merger+ffmpeg_o:-movflags +faststart", "-o", file, d.video],
        { stdio: ["ignore", "ignore", "pipe"], encoding: "utf8" },
      );
    }
    const length = duration(file);
    if (!(Math.abs(length - ytLength) <= 3)) throw new Error(`length ${length}s differs from YouTube's ${ytLength}s; not uploaded`);
    if (!indexFirst(file)) throw new Error("the MP4's index is not at the front; not uploaded");
    const bytes = fs.statSync(file).size;
    await s3.send(
      new PutObjectCommand({
        Bucket: env.R2_BUCKET,
        Key: key,
        Body: fs.createReadStream(file),
        ContentLength: bytes,
        ContentType: "video/mp4",
        CacheControl: "public, max-age=31536000, immutable",
        // its name when a visitor downloads it (owner, 2026-12-14)
        ContentDisposition: videoDisposition(values.map, d),
      }),
    );
    const head = await s3.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: key }));
    if (head.ContentLength !== bytes) throw new Error(`uploaded ${head.ContentLength} bytes of ${bytes}`);
    manifest[yt] = `${env.R2_PUBLIC_URL.replace(/\/+$/, "")}/${key}`;
    save();
    // the copy is whole, in the cloud byte for byte and recorded: the local one is deleted outright, so the Mac
    // never holds more than one lecture (owner, 2026-12-08: «yes, delete them after upload»)
    await fsp.unlink(file);
    done++;
    failsInARow = 0;
    blocksInARow = 0;
    console.log(`ok ${d.id} ${(bytes / 1024 ** 2).toFixed(0)} MB, ${Math.round(length / 60)} min, ${Math.round((Date.now() - t0) / 1000)} s`);
  } catch (e) {
    if (blocked(e)) {
      if (++blocksInARow > BLOCK_TRIES) {
        console.log(`STOPPED at ${stamp()}: YouTube still takes us for a bot after ${BLOCK_TRIES} waits of ${BLOCK_WAIT_MIN} min`);
        process.exitCode = 3;
        break;
      }
      const resume = Math.min(Date.now() + BLOCK_WAIT_MIN * 60000, UNTIL);
      console.log(`BLOCKED at ${stamp()} on ${d.id} (YouTube: "not a bot"); waiting ${Math.round((resume - Date.now()) / 60000)} min, then trying it again`);
      await wait(Math.max(0, resume - Date.now()));
      n--;
      continue;
    }
    console.log(`FAILED ${d.id}: ${e instanceof Error ? e.message : String(e)}`);
    failed.push(d.id);
    if (String(e).includes("free on this Mac")) break;
    if (++failsInARow >= MAX_FAILS_IN_A_ROW) {
      console.log(`STOPPED: ${MAX_FAILS_IN_A_ROW} failures in a row (YouTube refusing or the internet down?)`);
      process.exitCode = 3;
      break;
    }
  }
}
console.log(`copied ${done} of ${lectures.length}${failed.length ? `; failed: ${failed.join(", ")}` : ""}`);
