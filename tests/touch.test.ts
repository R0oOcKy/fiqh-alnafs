import { describe, expect, it } from "vitest";
import { isTouchPointer, pinchStart, pinchView, tapAction } from "@/layout/touch";

const free = (k: number) => k;

describe("tap on a phone (owner's request)", () => {
  it("first tap opens a branch, a second tap on the same circle shows its page", () => {
    expect(tapAction({ id: "N5", hasChildren: true, isLecture: false, open: null })).toBe("expand");
    expect(tapAction({ id: "N5", hasChildren: true, isLecture: false, open: "N4" })).toBe("expand");
    expect(tapAction({ id: "N5", hasChildren: true, isLecture: false, open: "N5" })).toBe("page");
    // a subtopic of the open topic: first tap shows its lectures
    expect(tapAction({ id: "N5b", hasChildren: true, isLecture: false, open: "N5" })).toBe("expand");
  });

  it("lectures and empty topics open their page at once", () => {
    expect(tapAction({ id: "L057", hasChildren: false, isLecture: true, open: null })).toBe("page");
    expect(tapAction({ id: "T4", hasChildren: false, isLecture: false, open: null })).toBe("page");
  });

  it("tells fingers and pens from a mouse", () => {
    expect(isTouchPointer("touch")).toBe(true);
    expect(isTouchPointer("pen")).toBe(true);
    expect(isTouchPointer("mouse")).toBe(false);
    expect(isTouchPointer(undefined)).toBe(false);
  });
});

describe("two-finger zoom", () => {
  it("zooms by the change in finger distance around their midpoint", () => {
    const view = { k: 1, tx: 0, ty: 0 };
    const s = pinchStart(view, { x: 100, y: 100 }, { x: 200, y: 100 });
    // fingers spread to twice the distance, midpoint unchanged at (150, 100)
    const v = pinchView(s, { x: 50, y: 100 }, { x: 250, y: 100 }, free);
    expect(v.k).toBe(2);
    // the map point under the midpoint (150, 100) stays there
    expect((150 - v.tx) / v.k).toBeCloseTo(150);
    expect((100 - v.ty) / v.k).toBeCloseTo(100);
  });

  it("pans with the fingers and respects the zoom limits", () => {
    const view = { k: 0.5, tx: 10, ty: 20 };
    const s = pinchStart(view, { x: 0, y: 0 }, { x: 100, y: 0 });
    const v = pinchView(s, { x: 30, y: 40 }, { x: 130, y: 40 }, free); // same distance, moved by (30, 40)
    expect(v.k).toBe(0.5);
    expect(v.tx).toBeCloseTo(40);
    expect(v.ty).toBeCloseTo(60);
    const c = pinchView(s, { x: 0, y: 0 }, { x: 1000, y: 0 }, (k) => Math.min(3, k));
    expect(c.k).toBe(3);
  });
});

describe("a tapped topic on a phone (owner: its branch dropped over the topics below)", () => {
  it("brings the map close enough that names stay clear of the column, and frames the topic with its whole branch", async () => {
    const { loadMap } = await import("@/content/load");
    const { layoutHelix } = await import("@/layout/helix");
    const { tokens } = await import("@/design/tokens");
    const { branchView } = await import("@/layout/touch");
    const m = await loadMap("fiqh-nafs");
    const N = tokens.node;
    const reach = N.subtopicDiameter / 2 + 8 + N.columnLabelWidth;
    const gap = tokens.helix.columnGap;
    const minK = tokens.map.minLabelPx / (tokens.font.size.nodeLabel * (1 + gap / N.topicLabelWidth));
    for (const vp of [{ w: 390, h: 788 }, { w: 360, h: 700 }]) {
      for (const id of ["N5", "N8", "Q0", "T1"]) {
        const L = layoutHelix({ nodes: m.nodes, sections: m.sections, subtopicsShown: [id], tokens: tokens.helix, node: N });
        const t = L.nodes[id];
        const columnX = t.side > 0 ? L.columns.right : L.columns.left;
        const v = branchView({ topic: t, columnX, reach, viewport: vp, current: { k: 0.2, tx: 0, ty: 0 }, minK, maxK: tokens.map.maxZoom });
        const sx = (x: number) => v.tx + v.k * x;
        expect(v.k).toBeGreaterThanOrEqual(minK - 1e-9);
        expect(v.k).toBeLessThanOrEqual(1);
        // the topic's circle and the column are on screen
        expect(sx(t.x)).toBeGreaterThan(0);
        expect(sx(t.x)).toBeLessThan(vp.w);
        expect(sx(columnX)).toBeGreaterThan(0);
        expect(sx(columnX)).toBeLessThan(vp.w);
        // a name grown for this zoom still ends before the column
        const grown = N.topicLabelWidth * Math.max(1, tokens.map.minLabelPx / (tokens.font.size.nodeLabel * v.k));
        expect(N.topicLabelWidth + gap - grown).toBeGreaterThanOrEqual(-1e-6);
        // the topic sits in the upper part, its branch below it in view
        expect(v.ty + v.k * t.y).toBeCloseTo(vp.h * 0.28);
      }
    }
  });

  it("never zooms out, and centres a branch that fits", async () => {
    const { branchView } = await import("@/layout/touch");
    const v = branchView({ topic: { x: 1000, y: 500, r: 20, side: 1 }, columnX: 1300, reach: 400, viewport: { w: 1200, h: 800 }, current: { k: 0.6, tx: 0, ty: 0 }, minK: 0.5, maxK: 3 });
    expect(v.k).toBe(1); // it fits at 100%: no closer than that
    expect(branchView({ topic: { x: 1000, y: 500, r: 20, side: 1 }, columnX: 1300, reach: 400, viewport: { w: 1200, h: 800 }, current: { k: 1.4, tx: 0, ty: 0 }, minK: 0.5, maxK: 3 }).k).toBe(1.4); // already closer: kept
    const x0 = 1000 - 36;
    const x1 = 1700;
    expect(v.tx + v.k * ((x0 + x1) / 2)).toBeCloseTo(600);
  });
});
