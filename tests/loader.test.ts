import { describe, expect, it } from "vitest";
import path from "node:path";
import { loadMap } from "@/content/load";
import { buildTree, ContentError } from "@/content/tree";
import { splitSections } from "@/content/markdown";

const FIX = path.join(__dirname, "fixtures");

describe("content loader", () => {
  it("loads a valid fixture, keeps unknown frontmatter keys, renders markdown", async () => {
    const m = await loadMap("ok", FIX);
    expect(m.pageCount).toBe(7);
    expect(m.nodes.A1.frontmatter.obsidianKey).toBe("keep-me");
    expect(m.nodes.A1.sections.map((s) => s.heading)).toEqual(["نظرة عامة", "في علم النفس الغربي", "ملاحظاتي"]);
    expect(m.nodes.A1.sections[0].html).toContain("<strong>عريض</strong>");
    expect(m.nodes.L001.seriesNumber).toBeNull();
    expect(m.nodes.L001.pdfs?.notes).toBeNull();
    expect(m.nodes.A1a.number).toBe("1.1.1");
  });

  it("derives connections and skips ancestor pairs", async () => {
    const m = await loadMap("ok", FIX);
    // A1, A1a, A2 share the tag; A1–A1a is an ancestor pair → only A1–A2 and A1a–A2
    expect(m.connections.map((c) => c.id).sort()).toEqual(["conn-A1-A2", "conn-A1a-A2"]);
    const withFile = m.connections.find((c) => c.id === "conn-A1-A2")!;
    expect(withFile.hasFile).toBe(true);
    expect(withFile.sections.find((s) => s.heading === "كيف تتصلان")?.html).toContain("هكذا");
    expect(m.connections.find((c) => c.id === "conn-A1a-A2")!.hasFile).toBe(false);
  });

  it("fails loudly on a duplicate id (file name must match the id)", async () => {
    await expect(loadMap("dup", FIX)).rejects.toThrow(ContentError);
    await expect(loadMap("dup", FIX)).rejects.toThrow(/pages\/A9\.md: id "A1" does not match the filename/);
  });

  it("buildTree rejects a duplicate id directly", () => {
    const fm = (id: string, type: "root" | "topic", parent: string | null) => ({ id, title: id, type, parent, order: 1, tags: [] });
    const pages = [
      { file: "pages/root.md", frontmatter: fm("root", "root", null), sections: [] },
      { file: "pages/A1.md", frontmatter: fm("A1", "topic", "root"), sections: [] },
      { file: "pages/A1-copy.md", frontmatter: fm("A1", "topic", "root"), sections: [] },
    ];
    expect(() => buildTree(pages as never, { sections: [] })).toThrow(/duplicate id "A1" in pages\/A1-copy\.md/);
  });

  it("fails loudly on a missing parent", async () => {
    await expect(loadMap("orphan", FIX)).rejects.toThrow(/missing parent "ZZZ" for A1/);
  });

  it("fails loudly on a lecture without courseNumber", async () => {
    await expect(loadMap("nocourse", FIX)).rejects.toThrow(/L001.*courseNumber/);
  });
});

describe("splitSections", () => {
  it("drops the H1, splits on H2, keeps the preamble", () => {
    const parts = splitSections("# عنوان\n\nتمهيد\n\n## أ\n\nنص أ\n\n## ب\n");
    expect(parts.map((p) => p.heading)).toEqual([null, "أ", "ب"]);
    expect(parts[0].markdown.trim()).toBe("تمهيد");
    expect(parts[1].markdown.trim()).toBe("نص أ");
  });
});
