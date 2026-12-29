#!/usr/bin/env node
/**
 * node scripts/mark-video-downloads.mjs [--map <map>] [--only <pageId,...>]
 *
 * Gives every lecture video already in the cloud its download name (scripts/video-download-name.mjs), so the
 * «تنزيل» link saves it as a file (owner, 2026-12-14). The file is copied onto itself inside the cloud with the
 * new header: nothing is downloaded or uploaded again, and the picture is untouched. A file that already has the
 * name is skipped, so it can be run again. New lectures get the name when scripts/host-videos.mjs uploads them.
 */
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import matter from "gray-matter";
import { CopyObjectCommand, HeadObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { videoDisposition } from "./video-download-name.mjs";

const { values } = parseArgs({ options: { map: { type: "string" }, only: { type: "string" } } });
const env = Object.fromEntries(
  fs
    .readFileSync(".env.local", "utf8")
    .split("\n")
    .map((l) => l.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, "")]),
);
const s3 = new S3Client({
  region: "auto",
  endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
  credentials: { accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY },
});
const manifest = JSON.parse(fs.readFileSync(path.join("src", "content", "hostedVideos.json"), "utf8"));
const youtubeId = (url) => {
  try {
    const u = new URL(url);
    if (u.hostname === "youtu.be") return u.pathname.slice(1);
    return u.searchParams.get("v") ?? u.pathname.match(/\/(embed|shorts|live)\/([^/?]+)/)?.[2] ?? null;
  } catch {
    return null;
  }
};
const only = values.only ? new Set(values.only.split(",")) : null;
const maps = values.map ? [values.map] : ["alif-ba-zawaj", "alif-ba-tarbiya", "fiqh-nafs"];
let marked = 0;
let skipped = 0;
const failed = [];
for (const map of maps) {
  const dir = path.join("content", "maps", map, "pages");
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
    const page = matter(fs.readFileSync(path.join(dir, f), "utf8")).data;
    if (page.type !== "lecture" || !page.video || (only && !only.has(page.id))) continue;
    const url = manifest[youtubeId(page.video)];
    if (!url) continue;
    const key = decodeURIComponent(new URL(url).pathname.slice(1));
    const want = videoDisposition(map, page);
    try {
      const head = await s3.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: key }));
      if (head.ContentDisposition === want) {
        skipped++;
        continue;
      }
      await s3.send(
        new CopyObjectCommand({
          Bucket: env.R2_BUCKET,
          Key: key,
          CopySource: `${env.R2_BUCKET}/${key}`,
          MetadataDirective: "REPLACE",
          ContentType: head.ContentType ?? "video/mp4",
          CacheControl: head.CacheControl,
          ContentDisposition: want,
        }),
      );
      const after = await s3.send(new HeadObjectCommand({ Bucket: env.R2_BUCKET, Key: key }));
      if (after.ContentLength !== head.ContentLength || after.ContentDisposition !== want) throw new Error("the copy does not match");
      marked++;
      console.log(`ok ${map} ${page.id}`);
    } catch (e) {
      failed.push(`${map} ${page.id}`);
      console.log(`FAILED ${map} ${page.id}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}
console.log(`marked ${marked}, already marked ${skipped}${failed.length ? `, failed: ${failed.join(", ")}` : ""}`);
if (failed.length) process.exitCode = 1;
