import { describe, expect, it } from "vitest";
import { HOME_MAP, listMapIds, loadMap } from "@/content/load";
import { courseCode } from "@/lib/course";
import { tokens } from "@/design/tokens";

describe("ألف باء الزواج content (smoke, SPEC §15.1)", () => {
  it("has the shape the planner wrote", async () => {
    const m = await loadMap("alif-ba-zawaj");
    const types: Record<string, number> = {};
    for (const n of Object.values(m.nodes)) types[n.type] = (types[n.type] ?? 0) + 1;
    // the Friday sync keeps adding lectures (80 when the planner wrote it), so only the lectures grow
    expect(types).toMatchObject({ root: 1, section: 1, topic: 8 });
    expect(types.subtopic).toBeGreaterThanOrEqual(21);
    expect(types.lecture).toBeGreaterThanOrEqual(80);
    expect(m.pageCount).toBe(Object.values(types).reduce((a, b) => a + b, 0));
    expect(m.connections).toHaveLength(29);
    expect(m.layout.mode).toBe("line");
    expect(Object.values(m.nodes).filter((n) => n.core)).toHaveLength(12);
  });

  it("colours the eight topics with the journey palette from the tokens (SPEC §15.1)", async () => {
    const m = await loadMap("alif-ba-zawaj");
    expect(["Z1", "Z2", "Z3", "Z4", "Z5", "Z6", "Z7", "Z8"].map((id) => m.nodes[id].color)).toEqual(tokens.color.topics.journey);
  });

  it("reads badge and aside, and keeps them in the frontmatter", async () => {
    const m = await loadMap("alif-ba-zawaj");
    expect(m.nodes.L012b.badge).toBe("١٢-١٣");
    expect(m.nodes.L012b.aside).toBe(false);
    expect(m.nodes.L029b.aside).toBe(true);
    expect(m.nodes.L029b.frontmatter.aside).toBe(true);
    expect(m.nodes.L001.core).toBe(true);
    expect(m.nodes.L001.badge).toBeNull();
  });

  it("orders fractional course numbers and prints badges instead of numbers", async () => {
    const m = await loadMap("alif-ba-zawaj");
    const at = (id: string) => m.courseOrder.indexOf(id);
    expect(at("L012b")).toBe(at("L012") + 1);
    expect(at("L029b")).toBe(at("L029") + 1);
    expect(at("L029c")).toBe(at("L029b") + 1);
    expect(at("L030")).toBe(at("L029c") + 1);
    expect(courseCode(m.nodes.L012b)).toBe("١٢-١٣");
    expect(courseCode(m.nodes.L007)).toBe("007");
    expect(m.nodes.L012b.label).toBe("ألف باء الزواج ١٢-١٣ | " + m.nodes.L012b.title);
    expect(m.nodes.L029b.label).toBe(m.nodes.L029b.title);
    expect(m.nodes.L007.label).toBe("ألف باء الزواج 07 | " + m.nodes.L007.title);
  });

  it("keeps فقه النفس at / and first in the switcher (SPEC §15.3)", async () => {
    expect(HOME_MAP).toBe("fiqh-nafs");
    expect(await listMapIds()).toEqual(["fiqh-nafs", "alif-ba-tarbiya", "alif-ba-zawaj"]);
  });
});
