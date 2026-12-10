import { describe, expect, it } from "vitest";
import fs from "node:fs/promises";
import path from "node:path";
import { CONTENT_ROOT, loadMap } from "@/content/load";
import { derivePairs } from "@/connections/derive";
import { youtubeId } from "@/lib/youtube";

describe("Fiqh al-Nafs content (smoke)", () => {
  // invariants, not counts: the weekly sync adds lectures (reports/auto-sync.md)
  it("keeps every lecture in one numbered run, each with its own video", async () => {
    const m = await loadMap("fiqh-nafs");
    const nodes = Object.values(m.nodes);
    const lectures = nodes.filter((n) => n.type === "lecture");
    const N = lectures.length;
    expect(N).toBeGreaterThanOrEqual(184);
    expect(m.lectureTotal).toBe(N);
    expect(m.courseOrder).toEqual(Array.from({ length: N }, (_, i) => `L${String(i + 1).padStart(3, "0")}`));
    expect(m.courseOrder.map((id) => m.nodes[id].courseNumber)).toEqual(Array.from({ length: N }, (_, i) => i + 1));
    const videos = lectures.map((n) => youtubeId(n.video));
    expect(videos.every(Boolean)).toBe(true);
    expect(new Set(videos).size).toBe(N);
  });

  it("has one page per file, 4 sections, one root, and a file for every connection", async () => {
    const m = await loadMap("fiqh-nafs");
    const files = (await fs.readdir(path.join(CONTENT_ROOT, "fiqh-nafs", "pages"))).filter((f) => f.endsWith(".md"));
    expect(m.pageCount).toBe(files.length);
    const types: Record<string, number> = {};
    for (const n of Object.values(m.nodes)) types[n.type] = (types[n.type] ?? 0) + 1;
    expect(types.section).toBe(4);
    expect(types.root).toBe(1);
    expect(m.connections).toHaveLength(derivePairs(m.nodes, m.dfsOrder).length);
    expect(m.connections.every((c) => c.hasFile)).toBe(true);
  });

  it("numbers the tree in path order", async () => {
    const m = await loadMap("fiqh-nafs");
    expect(m.nodes.T1b1.number).toBe("4.2.2.1");
    expect(m.nodes.N5.number).toBe("3.5");
    expect(m.nodes.N5.lectureCount).toBe(26);
    expect(m.nodes.T1.lectureCount).toBe(43);
    expect(m.nodes.L057.section).toBe("N");
  });

  it("counts tags and keeps every connection's tags", async () => {
    const m = await loadMap("fiqh-nafs");
    expect(Object.keys(m.tagCounts)).toHaveLength(23);
    expect(m.tagCounts["نقد علم النفس الغربي"]).toBe(4);
    const c = m.connections.find((x) => x.id === "conn-N5e-T1b2")!;
    expect(c.tags).toEqual(["الصبر"]);
    expect(c.title).toBe("تدريبات الألم والصبر ↔ الصبر");
    expect(c.sections.map((s) => s.heading)).toContain("كيف تتصلان");
    // no section page carries a tag, so every endpoint is a placed node
    for (const x of m.connections) expect(["topic", "subtopic"]).toContain(m.nodes[x.a].type);
  });
});
