import fs from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import type { MapData, PageNode } from "@/content/types";
import { normalize, resolveParent } from "@/sync/resolve";
import { parsePlaylistTitle } from "@/sync/title";
import { frozenMapRoot } from "./frozenMap";

let m: MapData;
let sections: string[];
beforeAll(async () => {
  // the map as it stood at L184: the known lists below and "the next lecture" titles were written for it,
  // and lectures added since (by the Friday sync, or by hand with add-lecture --parent) must not change them
  const root = await frozenMapRoot();
  m = await loadMap("fiqh-nafs", root).finally(() => fs.rm(root, { recursive: true, force: true }));
  sections = m.sections.map((s) => s.title);
});

/** the raw playlist title as YouTube shows it, rebuilt from a page */
function rawTitle(n: PageNode): string {
  const course = `مجالس فقه النفس ${String(n.courseNumber).padStart(3, "0")}`;
  const mid = n.series && n.seriesNumber != null ? ` | ${n.series} ${String(n.seriesNumber).padStart(2, "0")}` : "";
  return `${course}${mid} | ${n.title}`;
}

const resolve = (raw: string) => resolveParent(parsePlaylistTitle(raw, sections), m.nodes);

describe("normalize", () => {
  it("drops numbers, punctuation, a leading فقه and folds alef", () => {
    expect(normalize("فقه الرحمة")).toBe(normalize("الرحمة"));
    expect(normalize("إقرأ 06")).toBe("اقرا");
    expect(normalize("فقه الاختلاف 10 | آيات قرآنية")).toBe(normalize("فقه الاختلاف 09 | آيات قرآنية"));
  });
});

/**
 * Lectures the rules cannot place (they refuse, which is safe: the owner
 * places them). Mostly the first lecture of a new topic whose title does not
 * name it. A change here means the rules changed: update reports/auto-sync.md.
 */
const KNOWN_REFUSED = "L001 L002 L004 L005 L006 L007 L009 L010 L011 L012 L014 L015 L016 L017 L024 L025 L026 L027 L028 L029 L030 L031 L032 L033 L034 L045 L076 L080 L081 L100 L117 L118 L119 L121 L124 L125 L127 L128".split(" ");
/**
 * Lectures placed somewhere other than where the owner put them. L018
 * «كيف أعقل 01» names Q6b but sits in Q6a; L129 «فقه الأخلاق 01» names T1
 * but sits in T8a (مقدمة). The other ten open a new subtopic in the middle
 * of a numbered run, and rule 4 (follow the last lecture into its subtopic,
 * owner 2026-11-06) puts them in the previous one. Listed in the report.
 */
const KNOWN_MISPLACED = ["L018", "L042", "L087", "L090", "L102", "L107", "L109", "L112", "L129", "L141", "L145", "L180"];

describe("resolveParent on every existing lecture", () => {
  it("places each one at its parent or an ancestor, refuses the known ones, misplaces only the known two", () => {
    const refused: string[] = [];
    const misplaced: string[] = [];
    const rows: string[] = [];
    let exact = 0;
    let ancestor = 0;
    for (const id of m.courseOrder) {
      const lec = m.nodes[id];
      const nodes: Record<string, PageNode> = {};
      for (const n of Object.values(m.nodes)) if (n.type !== "lecture" || (n.courseNumber ?? 0) < (lec.courseNumber ?? 0)) nodes[n.id] = n;
      const r = resolveParent(parsePlaylistTitle(rawTitle(lec), sections), nodes);
      let kind: string;
      if ("parent" in r && r.parent === lec.parent) (kind = "exact"), exact++;
      else if ("parent" in r && m.nodes[lec.parent!].ancestors.includes(r.parent)) (kind = "ancestor"), ancestor++;
      else if ("error" in r) (kind = r.error), refused.push(id);
      else (kind = "misplaced"), misplaced.push(id);
      rows.push(`| ${id} | ${lec.parent} | ${"parent" in r ? r.parent : "—"} | ${kind} | ${lec.title} |`);
    }
    if (process.env.CMM_RESOLVE_REPORT) console.log(JSON.stringify({ exact, ancestor, refused: refused.length, misplaced }), "\n" + rows.join("\n"));
    expect(misplaced).toEqual(KNOWN_MISPLACED);
    expect(refused).toEqual(KNOWN_REFUSED);
    expect(exact + ancestor + refused.length + misplaced.length).toBe(m.courseOrder.length);
  });
});

describe("resolveParent on new titles", () => {
  it("continues the last lecture's run", () => {
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | فقه الاختلاف 10 | آيات قرآنية")).toEqual({ parent: "T3b" });
  });
  it("follows the last lecture into its subtopic when the title continues its run", () => {
    // L185: «فقه الاختلاف 10» after L184 «فقه الاختلاف 09 | آيات قرآنية» in T3b; the title names only T3
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | فقه الاختلاف 10 | أحاديث نبوية")).toEqual({ parent: "T3b" });
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | فقه الاختلاف 10 | الاختلاف المحمود والمذموم")).toEqual({ parent: "T3b" });
  });
  it("matches a topic named in the title", () => {
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | فقه الفراسة 01 | صفحات الوجه")).toEqual({ parent: "T4" });
    // a subtopic named outright wins over the run: «مادة فقه الاختلاف» is T3a
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | فقه الاختلاف 10 | مادة فقه الاختلاف")).toEqual({ parent: "T3a" });
  });
  it("refuses a title that names two branches", () => {
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | فقه الرحمة 01 | كيف أرحم؟")).toEqual({ error: "ambiguous", candidates: ["T1b3", "T9"] });
  });
  it("refuses a title that names nothing on the map", () => {
    expect(resolve("مجالس فقه النفس 185 | لتعارفوا 58 | مجلس خاص | أسئلة")).toEqual({ error: "no-match", candidates: [] });
  });
});
