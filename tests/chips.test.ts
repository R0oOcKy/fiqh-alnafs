import { describe, expect, it } from "vitest";
import { routeLines, routePoint, type RouteEnd } from "@/connections/arcs";
import { placeChips } from "@/connections/chips";
import { visibleConnections } from "@/connections/visible";
import { loadMap } from "@/content/load";
import { boxesOverlap, circleBox, layoutHelix, type Box } from "@/layout/helix";
import { tokens } from "@/design/tokens";

const OPTS = { edge: { left: 300, right: 1300 }, minDepth: 30, gap: 14, maxDepth: 1000 };
const end = (id: string, x: number, y: number, side: 1 | -1): RouteEnd => ({ id, x, y, r: 10, side, over: y - 50, under: y + 50, row: y });
const boxOf = (pt: { x: number; y: number }, w: number, h: number): Box => ({ x0: pt.x - w / 2, y0: pt.y - h / 2, x1: pt.x + w / 2, y1: pt.y + h / 2 });

describe("diamond chips on highlighted lines (SPEC §5.5)", () => {
  it("sits on the middle of its line when that is free, and moves along the line off a name", () => {
    const [r] = routeLines([{ id: "x", a: end("a", 1000, 100, 1), b: end("b", 1000, 500, 1) }], OPTS);
    const mid = routePoint(r, 0.5);
    expect(placeChips([{ id: "x", route: r, w: 80, h: 24 }], []).get("x")).toEqual(mid);
    // a name over the middle: the chip stays on the line, further along
    const name: Box = { x0: mid.x - 60, y0: mid.y - 20, x1: mid.x + 60, y1: mid.y + 20 };
    const pt = placeChips([{ id: "x", route: r, w: 80, h: 24 }], [name]).get("x")!;
    expect(boxesOverlap(boxOf(pt, 80, 24), name, 2)).toBe(false);
    expect([0.42, 0.58, 0.34, 0.66].map((t) => routePoint(r, t))).toContainEqual(pt);
  });

  it("never puts two chips on one another: two lines between the same two near topics carry them side by side", () => {
    const hop = { rows: 210, bulge: 0.3 };
    const a = { ...end("a", 600, 500, -1), onStrand: true };
    const b = { ...end("b", 580, 625, -1), onStrand: true };
    const routes = routeLines(
      [
        { id: "p", a, b },
        { id: "q", a, b },
      ],
      { ...OPTS, hop },
    );
    expect(routes.every((r) => r.arch)).toBe(true);
    // the two names are in the way all along both curves
    const names: Box[] = [
      { x0: 300, y0: 480, x1: 585, y1: 520 },
      { x0: 300, y0: 605, x1: 565, y1: 645 },
    ];
    const at = placeChips(
      routes.map((r) => ({ id: r.id, route: r, w: 110, h: 24 })),
      names,
    );
    const [p, q] = [boxOf(at.get("p")!, 110, 24), boxOf(at.get("q")!, 110, 24)];
    expect(boxesOverlap(p, q, 2)).toBe(false);
    for (const n of names) for (const c of [p, q]) expect(boxesOverlap(c, n, 2)).toBe(false);
  });

  it("covers as little as it can when nothing near is free, another chip least of all", () => {
    const [r] = routeLines([{ id: "x", a: end("a", 1000, 100, 1), b: end("b", 1000, 500, 1) }], OPTS);
    const wall: Box = { x0: -5000, y0: -5000, x1: 5000, y1: 5000 };
    const at = placeChips(
      [
        { id: "x", route: r, w: 80, h: 24 },
        { id: "y", route: r, w: 80, h: 24 },
      ],
      [wall],
    );
    expect(boxesOverlap(boxOf(at.get("x")!, 80, 24), boxOf(at.get("y")!, 80, 24))).toBe(false);
  });

  it("on the real map, no chip covers a circle, a name or another chip: every tag highlighted in turn, and every topic's lines", async () => {
    const map = await loadMap("fiqh-nafs");
    const layout = layoutHelix({ nodes: map.nodes, sections: map.sections, subtopicsShown: [], tokens: tokens.helix, node: tokens.node });
    const lines = visibleConnections({ connections: map.connections, nodes: map.nodes, isPlaced: (id) => Boolean(layout.nodes[id]), chosenTags: new Set(Object.keys(map.tagCounts)), maxPerTag: 99 });
    const topics = Object.values(layout.nodes).filter((p) => p.kind === "topic");
    const edge = { right: Math.max(...topics.map((p) => p.label.x1)) + tokens.arc.laneOffset, left: Math.min(...topics.map((p) => p.label.x0)) - tokens.arc.laneOffset };
    const routes = new Map(
      routeLines(
        lines.map((l) => {
          const e = (id: string): RouteEnd => {
            const p = layout.nodes[id];
            return { id, x: p.x, y: p.y, r: p.r, side: p.side, over: p.label.y0 - 20, under: p.label.y1 + 20, row: p.y, onStrand: p.kind === "topic" };
          };
          return { id: l.id, a: e(l.from), b: e(l.to) };
        }),
        { edge, minDepth: tokens.arc.minDepth, gap: tokens.arc.laneStep, maxDepth: tokens.arc.depthMax, axis: layout.cx, lift: tokens.arc.liftOff, arch: { rows: tokens.arc.archRows, lift: tokens.arc.archLift }, hop: { rows: tokens.arc.hopRows, bulge: tokens.arc.hopBulge }, obstacles: Object.values(layout.nodes).map((p) => ({ id: p.id, box: p.label })) },
      ).map((r) => [r.id, r]),
    );
    const obstacles = Object.values(layout.nodes).flatMap((p) => [circleBox(p), p.label]);
    const groups: [string, typeof lines][] = [
      ...Object.keys(map.tagCounts).map((t): [string, typeof lines] => [`#${t}`, lines.filter((l) => l.tags.includes(t))]),
      ...topics.map((p): [string, typeof lines] => [p.id, lines.filter((l) => l.from === p.id || l.to === p.id)]),
    ];
    let placedChips = 0;
    for (const [name, group] of groups) {
      const sized = group.map((l) => ({ id: l.id, route: routes.get(l.id)!, w: Math.min(240, 34 + l.tags.map((t) => `#${t}`).join(" · ").length * 6.6), h: 24 }));
      const at = placeChips(sized, obstacles);
      const boxes = sized.map((s) => ({ id: s.id, box: boxOf(at.get(s.id)!, s.w, s.h) }));
      placedChips += boxes.length;
      for (const c of boxes) {
        for (const o of obstacles) expect(boxesOverlap(c.box, o), `${name}: chip of ${c.id} on a name or circle`).toBe(false);
        for (const d of boxes) if (c !== d) expect(boxesOverlap(c.box, d.box), `${name}: chips of ${c.id} and ${d.id}`).toBe(false);
      }
    }
    expect(placedChips).toBeGreaterThan(100);
  });
});
