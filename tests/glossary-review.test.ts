import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GlossaryData } from "../src/glossary/search";
import { cleanReview, readReview, saveReview, serializeReview } from "../src/glossary/review";

const data: GlossaryData = {
  version: 1,
  maps: [{ id: "fiqh-nafs", title: "فقه النفس" }],
  topics: [],
  terms: [
    { id: "العقل", term: "العقل", variants: [], def: "د", diff: "", examples: [], see: [], topics: [] },
    { id: "الصبر", term: "الصبر", variants: [], def: "د", diff: "", examples: [], see: [], topics: [] },
  ],
};
const day = new Date("2026-12-03T10:00:00Z");

describe("the owner's keep/drop sorting of the glossary", () => {
  it("keeps the note's line breaks, drops an empty note, refuses an unknown verdict", () => {
    expect(cleanReview({ verdict: "drop", comment: "  سطر  أول\n\n\n\nثانٍ " })).toEqual({ verdict: "drop", comment: "سطر أول\n\nثانٍ" });
    expect(cleanReview({ comment: "   " })).toEqual({});
    expect(() => cleanReview({ verdict: "maybe" as never })).toThrow();
  });
  it("writes one term per line and reads back the same", () => {
    const r = { العقل: { term: "العقل", verdict: "keep" as const, date: "2026-12-03" }, الصبر: { term: "الصبر", comment: "ن", date: "2026-12-03" } };
    const s = serializeReview(r);
    expect(JSON.parse(s)).toEqual(r);
    expect(s.split("\n").filter((l) => l.startsWith('"')).length).toBe(2);
    expect(serializeReview({})).toBe("{}\n");
  });

  describe("saving into reports/glossary-review.json", () => {
    let root = "";
    const file = () => path.join(root, "reports", "glossary-review.json");
    beforeEach(async () => {
      root = await fs.mkdtemp(path.join(os.tmpdir(), "review-"));
      await fs.mkdir(path.join(root, "public"));
      await fs.writeFile(path.join(root, "public", "glossary.json"), JSON.stringify(data), "utf8");
    });
    afterEach(async () => {
      await fs.rm(root, { recursive: true, force: true });
    });
    it("starts empty, then stores the verdict and the note with the term's name", async () => {
      expect(await readReview(root)).toEqual({});
      await saveReview("العقل", { verdict: "drop" }, root, day);
      const e = await saveReview("العقل", { comment: "يُدمج مع النُّهى" }, root, day);
      expect(e).toEqual({ term: "العقل", verdict: "drop", comment: "يُدمج مع النُّهى", date: "2026-12-03" });
      expect(await readReview(root)).toEqual({ العقل: e });
      expect((await fs.readdir(path.join(root, "reports"))).sort()).toEqual(["glossary-review.json"]);
    });
    it("clears a verdict with null and takes out a term left with nothing", async () => {
      await saveReview("الصبر", { verdict: "unsure", comment: "ن" }, root, day);
      expect(await saveReview("الصبر", { verdict: null }, root, day)).toEqual({ term: "الصبر", comment: "ن", date: "2026-12-03" });
      expect(await saveReview("الصبر", { comment: "" }, root, day)).toBeNull();
      expect(await fs.readFile(file(), "utf8")).toBe("{}\n");
    });
    it("refuses an unknown term and never touches public/glossary.json", async () => {
      await expect(saveReview("لا يوجد", { verdict: "keep" }, root, day)).rejects.toThrow();
      expect(JSON.parse(await fs.readFile(path.join(root, "public", "glossary.json"), "utf8"))).toEqual(data);
    });
  });
});
