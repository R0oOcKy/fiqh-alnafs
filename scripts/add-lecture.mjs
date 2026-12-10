#!/usr/bin/env node
/**
 * npm run add-lecture -- --video <id> --title "<raw playlist title>" [--parent <id>] [--dry-run]
 * Adds one lecture page. Without --parent it finds the place itself and
 * refuses when unsure. Prints one JSON line. Logic: src/sync/sync.ts.
 */
import { parseArgs } from "node:util";
import { addLecture } from "../src/sync/sync.ts";

const { values } = parseArgs({
  options: { video: { type: "string" }, title: { type: "string" }, parent: { type: "string" }, map: { type: "string" }, "dry-run": { type: "boolean" } },
});
if (!values.video || !values.title) {
  console.log(JSON.stringify({ error: "usage", detail: 'npm run add-lecture -- --video <id> --title "<raw title>" [--parent <id>] [--dry-run]' }));
  process.exit(1);
}
try {
  const r = await addLecture({ video: values.video, title: values.title, parent: values.parent, map: values.map, dryRun: values["dry-run"] });
  console.log(JSON.stringify(r.output));
  process.exit(r.code);
} catch (e) {
  console.log(JSON.stringify({ error: "failed", detail: e instanceof Error ? e.message : String(e) }));
  process.exit(1);
}
