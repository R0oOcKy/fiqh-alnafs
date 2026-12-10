import { describe, expect, it } from "vitest";
import { countExamples, publicGlossary } from "../scripts/glossary-public.mjs";

describe("the glossary as the public site serves it", () => {
  const data = () => ({
    version: 1,
    maps: [{ id: "fiqh-nafs", title: "فقه النفس" }],
    topics: [{ id: "fiqh-nafs:Q6", map: "fiqh-nafs", section: "اقرأ", title: "العقل وكيف أعقل" }],
    terms: [
      { id: "العقل", term: "العقل", variants: ["الحِجر"], def: "تعريف", diff: "فرق", examples: [{ text: "شاهد", note: "شرح" }, { text: "شاهد ثانٍ" }], see: ["الصبر"], topics: ["fiqh-nafs:Q6"] },
      { id: "الصبر", term: "الصبر", variants: [], def: "حبس النفس", diff: "", examples: [], see: [], topics: [] },
    ],
  });

  it("leaves the examples out and keeps everything else as it is", () => {
    const pub = publicGlossary(data(), false);
    expect(countExamples(pub)).toBe(0);
    expect(pub.terms.map((t) => t.examples)).toEqual([[], []]);
    const full = data();
    expect({ ...pub, terms: pub.terms.map((t, i) => ({ ...t, examples: full.terms[i].examples })) }).toEqual(full);
    // no text of an example survives anywhere in what is served
    expect(JSON.stringify(pub)).not.toContain("شاهد");
  });

  it("does not change the data it was given", () => {
    const full = data();
    publicGlossary(full, false);
    expect(full).toEqual(data());
    expect(countExamples(full)).toBe(2);
  });

  it("serves the examples too once they are to be published", () => {
    const full = data();
    expect(publicGlossary(full, true)).toEqual(data());
  });
});

describe("terms the owner holds back from the public site", () => {
  const data = () => ({
    version: 1,
    maps: [{ id: "fiqh-nafs", title: "فقه النفس" }],
    topics: [
      { id: "fiqh-nafs:Q6", map: "fiqh-nafs", section: "اقرأ", title: "العقل وكيف أعقل" },
      { id: "fiqh-nafs:N7", map: "fiqh-nafs", section: "ونفس", title: "موضوع للمصطلح المحجوب وحده" },
      { id: "fiqh-nafs:N8", map: "fiqh-nafs", section: "ونفس", title: "موضوع مشترك" },
    ],
    terms: [
      { id: "العقل", term: "العقل", variants: [], def: "تعريف", diff: "", examples: [{ text: "شاهد" }], see: ["المحجوب", "الصبر"], topics: ["fiqh-nafs:Q6", "fiqh-nafs:N8"] },
      { id: "المحجوب", term: "المحجوب", variants: ["اسم آخر"], def: "تعريف محجوب", diff: "", examples: [{ text: "شاهد محجوب" }], see: ["العقل"], topics: ["fiqh-nafs:N7", "fiqh-nafs:N8"] },
      { id: "الصبر", term: "الصبر", variants: [], def: "حبس النفس", diff: "", examples: [], see: [], topics: [] },
    ],
  });

  it("leaves the term out, with the links to it and the topic only it had", () => {
    const pub = publicGlossary(data(), true, ["المحجوب"]);
    expect(pub.terms.map((t) => t.id)).toEqual(["العقل", "الصبر"]);
    expect(pub.terms[0].see).toEqual(["الصبر"]);
    expect(pub.topics.map((t) => t.id)).toEqual(["fiqh-nafs:Q6", "fiqh-nafs:N8"]);
    expect(JSON.stringify(pub)).not.toContain("محجوب");
    // the terms that stay are as they were
    expect(pub.terms[1]).toEqual(data().terms[2]);
    expect(pub.terms[0]).toEqual({ ...data().terms[0], see: ["الصبر"] });
  });

  it("also empties the examples of what stays, and does not change the data it was given", () => {
    const full = data();
    const pub = publicGlossary(full, false, ["المحجوب"]);
    expect(countExamples(pub)).toBe(0);
    expect(pub.terms.map((t) => t.id)).toEqual(["العقل", "الصبر"]);
    expect(full).toEqual(data());
  });

  it("changes nothing when no held-back term is in the data", () => {
    const full = data();
    expect(publicGlossary(full, true, ["ليس في المسرد"])).toEqual(data());
    expect(publicGlossary(full, true, [])).toEqual(data());
  });

  it("holds back from the real file exactly the terms on the list, and keeps every other term", async () => {
    const fs = await import("node:fs");
    const { HELD_BACK } = await import("../scripts/glossary-public.mjs");
    const full = JSON.parse(fs.readFileSync("public/glossary.json", "utf8"));
    const pub = publicGlossary(full);
    // every held-back id is a real term: a typo here would silently publish the term
    for (const id of HELD_BACK) expect(full.terms.some((t: { id: string }) => t.id === id)).toBe(true);
    expect(pub.terms.length).toBe(full.terms.length - HELD_BACK.length);
    expect(pub.terms.some((t: { id: string }) => HELD_BACK.includes(t.id))).toBe(false);
    expect(pub.terms.some((t: { see: string[] }) => t.see.some((id) => HELD_BACK.includes(id)))).toBe(false);
    expect(countExamples(pub)).toBe(0);
  });
});
