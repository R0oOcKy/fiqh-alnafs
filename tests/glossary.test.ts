import { describe, expect, it } from "vitest";
import { fold, indexByLetter, letterOf, searchGlossary, sortKey, termsByTopic, type GlossaryData, type GlossaryTerm } from "../src/glossary/search";

const term = (id: string, name: string, more: Partial<GlossaryTerm> = {}): GlossaryTerm => ({ id, term: name, variants: [], def: "", diff: "", examples: [], see: [], topics: [], ...more });

const terms = [
  term("sidq", "الصدق", { see: ["sabr"] }),
  term("sadiq-daif", "الصادق الضعيف"),
  term("maratib", "مراتب الصدق"),
  term("sabr", "الصبر"),
  term("sadaqa", "صدق وصدقة"),
  term("ibana", "الإبانة والتعبير", { variants: ["الصدق في القول"] }),
  term("tasdiq", "تصور وتصديق وحكم"),
  term("ilm", "العلم"),
];

describe("the glossary's letters", () => {
  it("folds marks, hamza seats and the final letters", () => {
    expect(fold("الإِبَانَة")).toBe("الابانه");
    expect(sortKey("الإبانة والتعبير")).toBe("ابانه والتعبير");
    expect(letterOf("الصدق")).toBe("ص");
    expect(letterOf("Neuroplasticity")).toBe("#");
  });
});

describe("the glossary's search order", () => {
  it("puts the word itself first, then names that start with the letters, then words inside names", () => {
    const r = searchGlossary(terms, "الصدق");
    expect(r.direct.map((t) => t.id)).toEqual(["sidq", "sadaqa", "maratib"]);
  });
  it("lists related terms after: other names, the letters inside a name, and what the matches point to", () => {
    const r = searchGlossary(terms, "صدق");
    expect(r.related.map((t) => t.id).sort()).toEqual(["ibana", "sabr"].sort());
    expect(r.direct.every((t) => !r.related.includes(t))).toBe(true);
  });
  it("fits the letters typed so far, alphabetically", () => {
    const r = searchGlossary(terms, "ص");
    expect(r.direct.map((t) => t.term)).toEqual(["الصادق الضعيف", "الصبر", "الصدق", "صدق وصدقة", "مراتب الصدق"]);
  });
  it("returns nothing for an empty query", () => {
    expect(searchGlossary(terms, "  ")).toEqual({ direct: [], related: [] });
  });
});

describe("the glossary's index and topics", () => {
  it("files every term under its letter without «ال»", () => {
    const idx = indexByLetter(terms);
    expect(idx.map((g) => g.letter)).toEqual(["ا", "ت", "ص", "ع", "م"]);
    expect(idx.find((g) => g.letter === "ص")!.terms.map((t) => t.id)).toEqual(["sadiq-daif", "sabr", "sidq", "sadaqa"]);
  });
  it("repeats a term under each of its topics", () => {
    const data: GlossaryData = {
      version: 1,
      maps: [{ id: "m", title: "م" }],
      topics: [
        { id: "m:A", map: "m", section: "", title: "أ" },
        { id: "m:B", map: "m", section: "", title: "ب" },
        { id: "m:C", map: "m", section: "", title: "ج" },
      ],
      terms: [term("x", "الصدق", { topics: ["m:A", "m:B"] }), term("y", "الصبر", { topics: ["m:B"] })],
    };
    const by = termsByTopic(data);
    expect(by.map((g) => [g.topic.id, g.terms.map((t) => t.id)])).toEqual([
      ["m:A", ["x"]],
      ["m:B", ["y", "x"]],
    ]);
  });
});
