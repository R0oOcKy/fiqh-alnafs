import { describe, expect, it } from "vitest";
import { listMapIds, loadMap } from "@/content/load";
import { tokens } from "@/design/tokens";

describe("ألف باء التربية content (smoke, SPEC §16.1)", () => {
  it("has the shape of the owner's 12-topic table", async () => {
    const m = await loadMap("alif-ba-tarbiya");
    const types: Record<string, number> = {};
    for (const n of Object.values(m.nodes)) types[n.type] = (types[n.type] ?? 0) + 1;
    expect(types).toEqual({ root: 1, section: 12, topic: 34, lecture: 134 });
    expect(m.pageCount).toBe(181);
    expect(m.connections).toHaveLength(71);
    expect(m.layout.mode).toBe("garden");
    expect(m.sections.map((s) => s.color)).toEqual(tokens.color.topics.garden);
    expect(m.sections.map((s) => m.nodes[s.id].lectureCount)).toEqual([4, 9, 7, 9, 4, 10, 3, 22, 17, 4, 19, 26]);
    // المشكلات التربوية is one area holding T047–T062 and T080–T085 (owner's decision)
    const a08 = Object.values(m.nodes).filter((n) => n.type === "lecture" && n.ancestors.includes("A08")).map((n) => n.id).sort();
    expect(a08).toEqual([...Array.from({ length: 16 }, (_, i) => `T0${47 + i}`), "T080", "T081", "T082", "T083", "T084", "T085"].sort());
  });

  it("reaches every lecture by التالي from T001 to K25 in courseNumber order", async () => {
    const m = await loadMap("alif-ba-tarbiya");
    expect(m.courseOrder).toHaveLength(134);
    expect(m.courseOrder[0]).toBe("T001");
    expect(m.courseOrder[133]).toBe("K25");
    m.courseOrder.forEach((id, i) => expect(m.nodes[id].courseNumber).toBe(i + 1));
  });

  it("prints the lecturer's own number and the series of «كيف أفهم؟ كيف أعقل؟»", async () => {
    const m = await loadMap("alif-ba-tarbiya");
    expect(m.nodes.T005.badge).toBe("٠٤");
    expect(m.nodes.T005.label).toBe("ألف باء التربية ٠٤ | " + m.nodes.T005.title);
    expect(m.nodes.T001.badge).toBeNull();
    expect(m.nodes.K03.label).toBe("كيف أفهم؟ كيف أعقل؟ ٠٣ | " + m.nodes.K03.title);
    expect(["T004", "T029", "T030", "T031", "T032", "T033", "T092", "T104"].every((id) => m.nodes[id].aside)).toBe(true);
    expect(m.nodes.T004.label).toBe(m.nodes.T004.title);
  });

  it("carries the references on the lecture pages, except the two videos with neither captions nor a تفريغ, and K25 until its references are written", async () => {
    const m = await loadMap("alif-ba-tarbiya");
    const lectures = Object.values(m.nodes).filter((n) => n.type === "lecture");
    const without = lectures.filter((n) => !n.sections.some((s) => s.references != null)).map((n) => n.id).sort();
    expect(without).toEqual(["K25", "T004", "T092"]);
    for (const n of lectures) expect(n.body).not.toContain("Unsure:");
  });

  it("is the third map in the switcher", async () => {
    expect(await listMapIds()).toEqual(["fiqh-nafs", "alif-ba-tarbiya", "alif-ba-zawaj"]);
  });
});
