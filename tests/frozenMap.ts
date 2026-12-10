import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import matter from "gray-matter";

/**
 * The sync, id and title tests were written against the map as it stood at
 * lecture 184: "the next lecture is L185", "the last lecture is under T3b".
 * The Friday sync keeps adding lectures to the real content, so those tests
 * run on a copy of the map with every lecture after this one left out.
 * Lectures added later never change their outcome. ألف باء الزواج's sync tests
 * do the same at its lecture 77 ("the next lecture is L078", under Z7).
 */
export const FROZEN_AT = 184;
export const ZAWAJ_FROZEN_AT = 77;

/** Copies the real map (map.json, pages, connections) into a new temp folder, without lectures after `at`; returns the folder to use as a content root. */
export async function frozenMapRoot(map = "fiqh-nafs", at = FROZEN_AT): Promise<string> {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "cmm-frozen-"));
  const from = path.join(process.cwd(), "content", "maps", map);
  for (const part of ["map.json", "pages", "connections"]) await fs.cp(path.join(from, part), path.join(root, map, part), { recursive: true });
  const dir = path.join(root, map, "pages");
  for (const file of await fs.readdir(dir)) {
    if (!file.endsWith(".md")) continue;
    const { data } = matter(await fs.readFile(path.join(dir, file), "utf8"));
    if (data.type === "lecture" && typeof data.courseNumber === "number" && data.courseNumber > at) await fs.rm(path.join(dir, file));
  }
  return root;
}
