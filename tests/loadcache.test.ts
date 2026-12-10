import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { loadAllMaps } from "@/content/load";

let root: string;
beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "cmm-cache-"));
  await fs.cp(path.join(process.cwd(), "tests", "fixtures", "ok"), path.join(root, "ok"), { recursive: true });
});
afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe("loadAllMaps keeps the maps until a content file changes", () => {
  it("returns the same maps while nothing changes, and reloads after an edit", async () => {
    const a = await loadAllMaps(root);
    const b = await loadAllMaps(root);
    expect(b).toBe(a);
    const pages = path.join(root, "ok", "pages");
    const file = path.join(pages, (await fs.readdir(pages)).find((f) => f.endsWith(".md"))!);
    const text = await fs.readFile(file, "utf8");
    await fs.writeFile(file, text + "\nسطر جديد للاختبار\n");
    const c = await loadAllMaps(root);
    expect(c).not.toBe(a);
    expect(JSON.stringify(c)).toContain("سطر جديد للاختبار");
  });
});
