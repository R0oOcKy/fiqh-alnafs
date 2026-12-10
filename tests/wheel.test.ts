import { describe, expect, it } from "vitest";
import { clampMove, keepOnScreen, wheelView, type WheelContext, type WheelInput } from "@/layout/wheel";

const ev = (e: Partial<WheelInput>): WheelInput => ({ deltaX: 0, deltaY: 0, deltaMode: 0, shiftKey: false, ctrlKey: false, metaKey: false, px: 400, py: 300, ...e });
// a tall map, 1000 × 4000 units, on an 800 × 600 screen at zoom 0.5 (500 × 2000 px)
const tall: WheelContext = { viewport: { w: 800, h: 600 }, extent: { x0: 0, x1: 1000, y0: 0, y1: 4000 }, margin: 20, clampK: (k) => Math.min(4, Math.max(0.25, k)) };
const v0 = { k: 0.5, tx: 150, ty: 20 };

describe("the wheel (SPEC §5.3, 2026-11-25)", () => {
  it("moves the board up and down by the pixels the browser reports, never zooming", () => {
    expect(wheelView(v0, ev({ deltaY: 100 }), tall)).toEqual({ k: 0.5, tx: 150, ty: -80 });
    // lines and pages are converted to pixels
    expect(wheelView(v0, ev({ deltaY: 2, deltaMode: 1 }), tall).ty).toBe(20 - 80);
  });

  it("moves it sideways with deltaX, and with Shift+wheel", () => {
    const wide = { ...tall, extent: { x0: 0, x1: 4000, y0: 0, y1: 4000 } };
    expect(wheelView(v0, ev({ deltaX: 50 }), wide).tx).toBe(100);
    expect(wheelView(v0, ev({ deltaY: 50, shiftKey: true }), wide)).toMatchObject({ tx: 100, ty: 20 });
  });

  it("zooms around the pointer with Ctrl or ⌘ (a trackpad pinch arrives as Ctrl+wheel)", () => {
    for (const mod of [{ ctrlKey: true }, { metaKey: true }]) {
      const v = wheelView(v0, ev({ deltaY: -100, ...mod }), tall);
      expect(v.k).toBeGreaterThan(0.5);
      // the map point under the pointer stays under it
      expect((400 - v.tx) / v.k).toBeCloseTo((400 - v0.tx) / v0.k, 6);
      expect((300 - v.ty) / v.k).toBeCloseTo((300 - v0.ty) / v0.k, 6);
    }
    expect(wheelView(v0, ev({ deltaY: 100000, ctrlKey: true }), tall).k).toBe(0.25);
  });

  it("stops at both ends of the map, the margin kept", () => {
    // top: the map's top edge cannot come below the margin
    expect(wheelView(v0, ev({ deltaY: -500 }), tall).ty).toBe(20);
    // bottom: its bottom edge stops at the screen's bottom less the margin
    const end = wheelView({ ...v0, ty: -1300 }, ev({ deltaY: 5000 }), tall);
    expect(end.ty + 0.5 * 4000).toBe(600 - 20);
    // sideways on a map narrower than the screen: it stays inside the screen
    expect(wheelView(v0, ev({ deltaX: 1000 }), tall).tx).toBe(20);
    expect(wheelView(v0, ev({ deltaX: -1000 }), tall).tx).toBe(800 - 20 - 500);
  });

  it("lets a view a drag left outside the ends move back, never further out", () => {
    expect(clampMove(100, -10, -50, 20)).toBe(100);
    expect(clampMove(100, 30, -50, 20)).toBe(70);
    expect(clampMove(-80, 10, -50, 20)).toBe(-80);
  });

  it("on the road, turns a plain vertical wheel into a move along it when the map fits the height and not the width", () => {
    const road: WheelContext = { ...tall, road: true, extent: { x0: 0, x1: 3000, y0: 0, y1: 800 } };
    const v = { k: 0.5, tx: -300, ty: 20 };
    // scrolling down moves along the road, right to left: the board moves right
    expect(wheelView(v, ev({ deltaY: 100 }), road)).toEqual({ k: 0.5, tx: v.tx + 100, ty: 20 });
    // not on the helix or the garden
    expect(wheelView(v, ev({ deltaY: 100 }), { ...road, road: false }).tx).toBe(v.tx);
    // not when the map is taller than the screen
    expect(wheelView({ ...v, k: 1 }, ev({ deltaY: 100 }), road).tx).toBe(v.tx);
    // a sideways swipe stays sideways
    expect(wheelView(v, ev({ deltaX: 60, deltaY: 10 }), road).tx).toBe(v.tx - 60);
  });
});

describe("after a zoom the map keeps to the screen (owner, 2026-11-25)", () => {
  it("puts a map smaller than the screen wholly back on it", () => {
    // 1000 units at 0.25 = 250 px on an 800 px screen, dragged so it starts 100 px off the left edge
    expect(keepOnScreen({ k: 0.25, tx: -100, ty: 20 }, tall).tx).toBe(20);
    // and off the right edge
    expect(keepOnScreen({ k: 0.25, tx: 700, ty: 20 }, tall).tx).toBe(800 - 20 - 250);
    // inside already: unchanged
    expect(keepOnScreen({ k: 0.25, tx: 300, ty: 20 }, tall)).toEqual({ k: 0.25, tx: 300, ty: 20 });
  });

  it("leaves no empty band past the edges of a map larger than the screen", () => {
    // 4000 units tall at 0.5 = 2000 px: the top may not come below the margin, the bottom not above it
    expect(keepOnScreen({ k: 0.5, tx: 150, ty: 200 }, tall).ty).toBe(20);
    expect(keepOnScreen({ k: 0.5, tx: 150, ty: -1800 }, tall).ty).toBe(600 - 20 - 2000);
  });

  it("applies to Ctrl/⌘+wheel zooming out", () => {
    // zooming out around the left edge would carry the narrowing map off to the left
    const v = wheelView({ k: 0.5, tx: -200, ty: 20 }, ev({ ctrlKey: true, deltaY: 400, px: 0 }), tall);
    expect(v.k).toBeLessThan(0.5);
    expect(v.tx).toBeGreaterThanOrEqual(20);
    expect(v.tx + v.k * 1000).toBeLessThanOrEqual(800 - 20);
  });
});
