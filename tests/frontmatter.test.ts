import fs from "node:fs/promises";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";
import { emitFrontmatter, splitFrontmatter } from "@/content/frontmatter";

const pagesDir = path.join(process.cwd(), "content", "maps", "fiqh-nafs", "pages");

describe("frontmatter writer", () => {
  it("re-emits every real page file byte for byte", async () => {
    const files = (await fs.readdir(pagesDir)).filter((f) => f.endsWith(".md"));
    let same = 0;
    const diffs: string[] = [];
    for (const f of files) {
      const raw = await fs.readFile(path.join(pagesDir, f), "utf8");
      const { data } = matter(raw);
      const { head, body } = splitFrontmatter(raw);
      const out = emitFrontmatter(data) + body;
      if (out === raw) same++;
      else diffs.push(`${f}\n--- expected\n${head}\n--- got\n${emitFrontmatter(data)}`);
    }
    expect(diffs.slice(0, 2).join("\n")).toBe("");
    expect(same).toBe(files.length);
  });

  it("quotes only what YAML needs and keeps key order", () => {
    const out = emitFrontmatter({ id: "X", title: "a: b", color: "#fff", n: 7, empty: null, tags: ["a", "b, c"], pdfs: { notes: "x.pdf", slides: null }, flag: true, num: "007" });
    expect(out).toBe('---\nid: X\ntitle: "a: b"\ncolor: "#fff"\nn: 7\nempty: \ntags: [a, "b, c"]\npdfs:\n  notes: x.pdf\n  slides: \nflag: true\nnum: "007"\n---\n');
    expect(matter(out).data).toEqual({ id: "X", title: "a: b", color: "#fff", n: 7, empty: null, tags: ["a", "b, c"], pdfs: { notes: "x.pdf", slides: null }, flag: true, num: "007" });
  });
});
