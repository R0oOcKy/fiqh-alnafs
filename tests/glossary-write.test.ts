import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GlossaryData } from "../src/glossary/search";
import { applyTermPatch, cleanPatch, saveGlossaryTerm, serializeGlossary } from "../src/glossary/write";

const data = (): GlossaryData => ({
  version: 1,
  maps: [{ id: "fiqh-nafs", title: "فقه النفس" }],
  topics: [{ id: "fiqh-nafs:Q6", map: "fiqh-nafs", section: "إقرأ", title: "العقل" }],
  terms: [
    { id: "العقل", term: "العقل", variants: ["الحِجر"], def: "قديم", diff: "", examples: [{ text: "شاهد", note: "شرح" }], see: ["الصبر"], topics: ["fiqh-nafs:Q6"] },
    { id: "الصبر", term: "الصبر", variants: [], def: "حبس النفس", diff: "", examples: [], see: [], topics: [] },
  ],
});

describe("the Editor's glossary edits", () => {
  it("stores one paragraph per text and drops what is empty", () => {
    const p = cleanPatch({ term: " العقل ", variants: ["العقل", " النُّهى ", "النُّهى", ""], def: "سطر\nثانٍ  هنا", diff: "  ", examples: [{ text: "أ", note: " " }, { text: " ", note: "بلا شاهد" }, { text: "ب", note: "شرح" }] });
    expect(p).toEqual({ term: "العقل", variants: ["النُّهى"], def: "سطر ثانٍ هنا", diff: "", examples: [{ text: "أ" }, { text: "ب", note: "شرح" }] });
  });
  it("refuses a term without a name or a definition", () => {
    expect(() => cleanPatch({ term: "", def: "تعريف" })).toThrow();
    expect(() => cleanPatch({ term: "العقل", def: " " })).toThrow();
    expect(() => cleanPatch({ term: "العقل", def: 5 as unknown as string })).toThrow();
  });
  it("keeps the term's id, links and topics, and dates the edit", () => {
    const t = applyTermPatch(data().terms[0], { term: "العقل", variants: [], def: "جديد", diff: "", examples: [] }, "2026-11-26");
    expect(t).toMatchObject({ id: "العقل", def: "جديد", see: ["الصبر"], topics: ["fiqh-nafs:Q6"], edited: "2026-11-26" });
  });
  it("writes one term per line and reads back the same data", () => {
    const s = serializeGlossary(data());
    expect(JSON.parse(s)).toEqual(data());
    expect(s.split("\n").filter((l) => l.startsWith('{"id":"')).length).toBe(3);
    expect(s.endsWith("}\n")).toBe(true);
  });

  describe("saving into public/glossary.json", () => {
    let root = "";
    beforeEach(async () => {
      root = await fs.mkdtemp(path.join(os.tmpdir(), "gloss-"));
      await fs.mkdir(path.join(root, "public"));
      await fs.writeFile(path.join(root, "public", "glossary.json"), JSON.stringify(data()), "utf8");
    });
    afterEach(async () => {
      await fs.rm(root, { recursive: true, force: true });
    });
    it("changes the one term and leaves the rest", async () => {
      const t = await saveGlossaryTerm("العقل", { term: "العقل", variants: [], def: "إمساك النفس عن الجهل", diff: "", examples: [{ text: "ش" }] }, root, new Date("2026-11-26T10:00:00Z"));
      expect(t.edited).toBe("2026-11-26");
      const after = JSON.parse(await fs.readFile(path.join(root, "public", "glossary.json"), "utf8")) as GlossaryData;
      expect(after.terms[0]).toEqual(t);
      expect(after.terms[1]).toEqual(data().terms[1]);
      expect(after.topics).toEqual(data().topics);
      expect((await fs.readdir(path.join(root, "public"))).sort()).toEqual(["glossary.json"]);
    });
    it("refuses an unknown term and leaves the file as it was", async () => {
      const before = await fs.readFile(path.join(root, "public", "glossary.json"), "utf8");
      await expect(saveGlossaryTerm("لا يوجد", { term: "س", def: "ص" }, root)).rejects.toThrow();
      await expect(saveGlossaryTerm("العقل", { term: "العقل", def: "" }, root)).rejects.toThrow();
      expect(await fs.readFile(path.join(root, "public", "glossary.json"), "utf8")).toBe(before);
    });
  });
});
