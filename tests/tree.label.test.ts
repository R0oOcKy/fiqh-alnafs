import { describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import { lectureLabel } from "@/content/tree";

describe("lecture labels (owner's request)", () => {
  it("put the course number, two digits at least, in front of a lecture's title", () => {
    expect(lectureLabel("فقه النفس", "lecture", "المُسخّرات والنِعم 03", 47)).toBe("فقه النفس 47 | المُسخّرات والنِعم 03");
    expect(lectureLabel("فقه النفس", "lecture", "قصة فقه النفس", 1)).toBe("فقه النفس 01 | قصة فقه النفس");
    expect(lectureLabel("فقه النفس", "lecture", "آيات", 184)).toBe("فقه النفس 184 | آيات");
    expect(lectureLabel("فقه النفس", "topic", "فقه الألم", null)).toBe("فقه الألم");
    expect(lectureLabel("فقه النفس", "lecture", "بلا رقم", null)).toBe("بلا رقم");
  });

  it("are on every lecture of the real map, while the files keep their titles", async () => {
    const m = await loadMap("fiqh-nafs");
    expect(m.nodes.L047.label).toBe(`فقه النفس 47 | ${m.nodes.L047.title}`);
    expect(m.nodes.L001.label.startsWith("فقه النفس 01 | ")).toBe(true);
    expect(m.nodes.L184.label.startsWith("فقه النفس 184 | ")).toBe(true);
    expect(m.nodes.L047.title).not.toContain("فقه النفس 47");
    expect(m.nodes.N4.label).toBe(m.nodes.N4.title);
    const lectures = Object.values(m.nodes).filter((n) => n.type === "lecture");
    expect(lectures.every((n) => /^فقه النفس \d{2,3} \| /.test(n.label))).toBe(true);
  });
});
