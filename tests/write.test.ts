import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import { clearOverrides, createMap, createPage, deletePage, movePage, removePdf, savePdf, setOverride, updatePage, updateSection, writeConnection } from "@/content/write";

let root = "";
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "cmm-"));
  await fs.cp(path.join(process.cwd(), "tests", "fixtures", "pdf"), path.join(root, "pdfdemo"), { recursive: true });
});
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});
const read = (p: string) => fs.readFile(path.join(root, "pdfdemo", p), "utf8");

describe("write operations", () => {
  it("updates frontmatter keys without touching the body, and renames the # title", async () => {
    const before = await read("pages/A1.md");
    await updatePage("pdfdemo", "A1", { frontmatter: { tags: ["تجربة", "جديد"], extra: "kept" } }, root);
    const after = await read("pages/A1.md");
    expect(after).toContain("tags: [تجربة, جديد]");
    expect(after).toContain("extra: kept");
    expect(after.split("---\n")[2]).toBe(before.split("---\n")[2]);
    await updatePage("pdfdemo", "A1", { frontmatter: { title: "عنوان جديد" } }, root);
    const renamed = await read("pages/A1.md");
    expect(renamed).toContain("title: عنوان جديد");
    expect(renamed).toContain("# عنوان جديد\n");
    expect(renamed).toContain("extra: kept");
    await expect(updatePage("pdfdemo", "A1", { frontmatter: { id: "B9" } }, root)).rejects.toThrow(/stable/);
  });

  it("hides the references ask on a page and removes the key again (the Editor's إخفاء / إظهاره)", async () => {
    const before = await read("pages/A1.md");
    await updatePage("pdfdemo", "A1", { frontmatter: { askReferences: false } }, root);
    expect(await read("pages/A1.md")).toContain("askReferences: false");
    expect((await loadMap("pdfdemo", root)).nodes.A1.askReferences).toBe(false);
    await updatePage("pdfdemo", "A1", { unset: ["askReferences"] }, root);
    expect(await read("pages/A1.md")).toBe(before);
    expect((await loadMap("pdfdemo", root)).nodes.A1.askReferences).toBe(true);
    await expect(updatePage("pdfdemo", "A1", { unset: ["parent"] }, root)).rejects.toThrow(/cannot be removed/);
  });

  it("replaces the body", async () => {
    await updatePage("pdfdemo", "A1", { body: "# موضوع فيه ملفات\n\n## نظرة عامة\nنص جديد" }, root);
    const m = await loadMap("pdfdemo", root);
    expect(m.nodes.A1.sections[0].html).toContain("نص جديد");
    expect(m.nodes.A1.tags).toEqual(["تجربة"]);
  });

  it("creates topics, subtopics, lectures and sections with generated ids", async () => {
    expect(await createPage("pdfdemo", { type: "topic", title: "موضوع ثالث", parent: "A" }, root)).toBe("A3");
    expect(await createPage("pdfdemo", { type: "subtopic", title: "فرعي", parent: "A1" }, root)).toBe("A1a");
    expect(await createPage("pdfdemo", { type: "lecture", title: "مجلس جديد", parent: "A1a", video: "https://youtu.be/x" }, root)).toBe("L004");
    expect(await createPage("pdfdemo", { type: "section", title: "قسم ثان", parent: "root", id: "B", color: "#123456" }, root)).toBe("B");
    const m = await loadMap("pdfdemo", root);
    expect(m.nodes.A3.order).toBe(3);
    expect(m.nodes.A1a.section).toBe("A");
    expect(m.nodes.L004.courseNumber).toBe(4);
    expect(m.nodes.L004.series).toBe(null);
    expect(m.nodes.L004.parent).toBe("A1a");
    expect(m.sections.map((s) => s.id)).toEqual(["A", "B"]);
    expect(m.nodes.B.color).toBe("#123456");
    await expect(createPage("pdfdemo", { type: "topic", title: "x", parent: "A1" }, root)).rejects.toThrow(/cannot be created/);
    await expect(createPage("pdfdemo", { type: "section", title: "x", parent: "root" }, root)).rejects.toThrow(/needs an id/);
  });

  it("moves a subtopic with its branch and re-sections it", async () => {
    await createPage("pdfdemo", { type: "subtopic", title: "فرعي", parent: "A1" }, root);
    await createPage("pdfdemo", { type: "section", title: "قسم ثان", parent: "root", id: "B" }, root);
    await createPage("pdfdemo", { type: "topic", title: "موضوع في ب", parent: "B" }, root);
    await movePage("pdfdemo", "A1a", "B1", root);
    const m = await loadMap("pdfdemo", root);
    expect(m.nodes.A1a.parent).toBe("B1");
    expect(m.nodes.A1a.section).toBe("B");
    expect(m.nodes.B1.children).toEqual(["A1a"]);
    await expect(movePage("pdfdemo", "A1", "A1", root)).rejects.toThrow();
    await expect(movePage("pdfdemo", "L001", "root", root)).rejects.toThrow();
  });

  it("deletes with cascade only", async () => {
    await expect(deletePage("pdfdemo", "A1", false, root)).rejects.toThrow(/descendant/);
    expect(await deletePage("pdfdemo", "A1", true, root)).toEqual(["A1", "L001", "L002"]);
    const m = await loadMap("pdfdemo", root);
    expect(m.pageCount).toBe(4);
    await expect(deletePage("pdfdemo", "root", true, root)).rejects.toThrow();
  });

  it("saves and removes PDFs, keeping the other kind", async () => {
    const pdf = new TextEncoder().encode("%PDF-1.4 test");
    expect(await savePdf("pdfdemo", "L003", "slides", pdf, root)).toBe("L003.slides.pdf");
    let m = await loadMap("pdfdemo", root);
    expect(m.nodes.L003.pdfs).toEqual({ notes: null, slides: "L003.slides.pdf" });
    await removePdf("pdfdemo", "L001", "notes", root);
    m = await loadMap("pdfdemo", root);
    expect(m.nodes.L001.pdfs).toEqual({ notes: null, slides: "L001.slides.pdf" });
    await expect(fs.access(path.join(root, "pdfdemo", "pdfs", "L001.notes.pdf"))).rejects.toThrow();
    await expect(savePdf("pdfdemo", "L003", "notes", new TextEncoder().encode("hello"), root)).rejects.toThrow(/not a PDF/);
  });

  it("writes map.json overrides, sections and connection files", async () => {
    await setOverride("pdfdemo", "A1", { x: 10.6, y: 20 }, root);
    let m = await loadMap("pdfdemo", root);
    expect(m.layout.overrides).toEqual({ A1: { x: 11, y: 20 } });
    await clearOverrides("pdfdemo", root);
    m = await loadMap("pdfdemo", root);
    expect(m.layout.overrides).toEqual({});
    await updateSection("pdfdemo", "A", { title: "القسم", color: "#ABCDEF" }, root);
    m = await loadMap("pdfdemo", root);
    expect(m.sections[0]).toMatchObject({ title: "القسم", color: "#ABCDEF" });
    expect(m.nodes.A.title).toBe("القسم");
    expect(await writeConnection("pdfdemo", { a: "A2", b: "A1", tag: "تجربة" }, root)).toBe("conn-A1-A2");
    m = await loadMap("pdfdemo", root);
    expect(m.connections[0].hasFile).toBe(true);
    expect(m.connections[0].title).toBe("موضوع فيه ملفات ↔ موضوع آخر");
    await writeConnection("pdfdemo", { a: "A1", b: "A2", tag: "تجربة", body: "# عنوان\n\n## كيف تتصلان\nشرح" }, root);
    m = await loadMap("pdfdemo", root);
    expect(m.connections[0].sections.find((s) => s.heading === "كيف تتصلان")?.html).toContain("شرح");
  });

  it("creates a new map", async () => {
    await createMap({ id: "second", title: "خريطة ثانية" }, root);
    const m = await loadMap("second", root);
    expect(m.title).toBe("خريطة ثانية");
    expect(m.pageCount).toBe(1);
    await expect(createMap({ id: "second", title: "x" }, root)).rejects.toThrow(/exists/);
  });
});
