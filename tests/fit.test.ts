import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import { layoutHelix } from "@/layout/helix";
import { tokens } from "@/design/tokens";
import { fitView, headerAt, textGrowth, textZoom } from "@/components/MapCanvas";

let height = 0;
let cx = 0;
beforeAll(async () => {
  const m = await loadMap("fiqh-nafs");
  const L = layoutHelix({ nodes: m.nodes, sections: m.sections, subtopicsShown: [], tokens: tokens.helix, node: tokens.node });
  height = L.height;
  cx = L.cx;
});

describe("first view (C1)", () => {
  it("fits the whole helix, welcome line to ground, into a laptop's map area, centred on the axis", () => {
    const vp = { w: 1160, h: 944 };
    const v = fitView(vp, height, cx);
    const top = headerAt(v.k).top;
    expect(v.ty + v.k * top).toBeGreaterThanOrEqual(19.9); // the welcome line's top is on screen
    expect(v.ty + v.k * height).toBeLessThanOrEqual(vp.h - 19.9); // and so is the ground
    expect(v.tx + v.k * cx).toBeCloseTo(vp.w / 2);
    expect(v.k).toBeLessThan(0.4); // the whole helix needs more than the old minimum zoom allowed
  });

  it("keeps clear of the sections button and the zoom bar on a phone", () => {
    const vp = { w: 390, h: 788 };
    const v = fitView(vp, height, cx);
    expect(v.ty + v.k * headerAt(v.k).top).toBeGreaterThanOrEqual(51.9);
    expect(v.ty + v.k * height).toBeLessThanOrEqual(vp.h - 67.9);
  });

  it("grows text below 100% so it never renders under the minimum, in steps", () => {
    expect(textGrowth(20, 1)).toBe(1);
    expect(textGrowth(20, 0.25) * 20 * 0.25).toBeCloseTo(tokens.map.minLabelPx);
    expect(textZoom(1.7)).toBe(1);
    expect(textZoom(0.5)).toBeCloseTo(0.5);
    expect(textZoom(0.51)).toBe(textZoom(0.5));
  });
});
