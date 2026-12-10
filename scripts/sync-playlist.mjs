#!/usr/bin/env node
/**
 * npm run sync-playlist [-- --dry-run]
 * Adds every playlist video that no page has yet, all or nothing. Needs
 * yt-dlp on PATH. Prints one JSON line; exit 0 done, 2 needs the owner,
 * 3 playlist unreachable. Logic: src/sync/sync.ts.
 */
import { parseArgs } from "node:util";
import { syncPlaylist } from "../src/sync/sync.ts";

const { values } = parseArgs({ options: { map: { type: "string" }, "dry-run": { type: "boolean" } } });
try {
  const r = await syncPlaylist({ map: values.map, dryRun: values["dry-run"] });
  console.log(JSON.stringify(r.output));
  process.exit(r.code);
} catch (e) {
  console.log(JSON.stringify({ error: "failed", detail: e instanceof Error ? e.message : String(e) }));
  process.exit(1);
}
