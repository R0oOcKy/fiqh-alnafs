import { describe, expect, it } from "vitest";
import { routeLines, routePoint, type RouteEnd, type RouteLine } from "@/connections/arcs";
import { tagColor } from "@/connections/colors";
import { tagOrderFrom } from "@/content/load";
import { derivePairs } from "@/connections/derive";
import { visibleConnections } from "@/connections/visible";
import { loadMap } from "@/content/load";
import { layoutHelix } from "@/layout/helix";
import { tokens } from "@/design/tokens";

const OPTS = { edge: { left: 300, right: 1300 }, minDepth: 30, gap: 14, maxDepth: 1000 };
/** a topic at (x, y) whose name is on `side`, with free channels 50 over and under its row */
const end = (id: string, x: number, y: number, side: 1 | -1): RouteEnd => ({ id, x, y, r: 10, side, over: y - 50, under: y + 50, row: y });
const line = (id: string, a: RouteEnd, b: RouteEnd): RouteLine => ({ id, a, b });
/** two bows share a height */
const overlap = (p: { y0: number; y1: number }, q: { y0: number; y1: number }) => Math.min(p.y0, p.y1) < Math.max(q.y0, q.y1) && Math.min(q.y0, q.y1) < Math.max(p.y0, p.y1);

describe("connection lines (SPEC §5.5 v1.3)", () => {
  it("takes the side without the names and bows out past the edge as half a circle", () => {
    // both names on the right: the line goes left, each end straight along its own row
    const [r] = routeLines([line("x", end("a", 1000, 100, 1), end("b", 1040, 500, 1))], OPTS);
    expect(r.side).toBe(-1);
    expect(r.edge).toBe(300);
    expect([r.y0, r.y1]).toEqual([100, 500]);
    // 400 high: a half circle of radius 200
    expect(r.depth).toBe(200);
    expect(r.x).toBe(100);
    // curves only: out along its row, round as two quarters of the half circle, and back in
    expect(r.d).toBe("M 1000 100 Q 650 100 300 100 C 189.5 100 100 189.5 100 300 C 100 410.5 189.5 500 300 500 Q 670 500 1040 500");
    expect(r.d).not.toMatch(/[LA]/);
    // the bow is at the edge at its ends and its depth out in the middle
    expect(routePoint(r, 0)).toEqual({ x: 300, y: 100 });
    expect(routePoint(r, 0.5)).toEqual({ x: 100, y: 300 });
    const [l] = routeLines([line("x", end("a", 600, 100, -1), end("b", 640, 500, -1))], OPTS);
    expect(l.side).toBe(1);
    expect(l.x).toBe(1500);
  });

  it("makes every bow a half circle, so the longer is the further out; only one that would lie on another gives way", () => {
    const at = (y: number) => end(`t${y}`, 1000, y, 1);
    // four lines over one another, each longer than the last; a fifth apart from them all
    const lines = [line("a", at(900), at(1100)), line("b", at(800), at(1300)), line("c", at(600), at(1500)), line("d", at(100), at(1900)), line("e", at(2000), at(2100))];
    const [a, b, c, d, e] = routeLines(lines, OPTS);
    // each as deep as half its height
    expect([a.depth, b.depth, c.depth, d.depth, e.depth]).toEqual([100, 250, 450, 900, 50]);
    // two of nearly one length over the same stretch: the longer goes a gap beyond the other, a little off its half circle
    const [p, q, r] = routeLines([line("p", at(500), at(1500)), line("q", at(490), at(1500)), line("r", at(495), at(1505))], OPTS);
    expect([p.depth, q.depth, r.depth]).toEqual([500, 514, 528]);
    // a line longer than the room is flattened to it, and no line is shallower than the least depth
    expect(routeLines([line("x", at(0), at(5000))], OPTS)[0].depth).toBe(1000);
    expect(routeLines([line("x", at(0), at(40))], OPTS)[0].depth).toBe(30);
  });

  it("between the two strands bows on the lower topic's side, passing over its name: under a name is where its branch opens", () => {
    // names on opposite sides: one end must pass its own name, and it is the lower one, over it
    const [r] = routeLines([line("x", end("a", 1000, 100, 1), end("b", 600, 500, -1))], OPTS);
    expect(r.side).toBe(-1);
    // a runs across along its row; b (name on the left, the lower end) rises into the channel over its name
    expect([r.y0, r.y1]).toEqual([100, 450]);
    const [up] = routeLines([line("x", end("a", 1000, 500, 1), end("b", 600, 100, -1))], OPTS);
    expect(up.side).toBe(1);
    expect([up.y0, up.y1]).toEqual([450, 100]);
  });

  it("has no straight part to see: it comes out from behind the helix at the far strand and leaves its row as a gentle curve", () => {
    const a = { ...end("a", 600, 100, -1), onStrand: true };
    const b = { ...end("b", 640, 700, -1), onStrand: true };
    // the axis is at 800: a comes out at 1000 and b at 960, mirrored across it; the names end at the edge, 1300
    const [r] = routeLines([line("x", a, b)], { ...OPTS, axis: 800, lift: 18 });
    expect(r.side).toBe(1);
    // by the edge each end is 18 off its row, toward the other
    expect([r.y0, r.y1]).toEqual([118, 682]);
    // the only straight pieces are the two behind the helix, from each circle to the far strand on its own row
    const straight = [...r.d.matchAll(/([\d.]+) ([\d.]+) L ([\d.]+) ([\d.]+)/g)].map((m) => m.slice(1).map(Number));
    expect(r.d.startsWith("M 600 100 L 1000 100 Q 1150 100 1300 118 C")).toBe(true);
    expect(r.d.endsWith("1300 682 Q 1130 700 960 700 L 640 700")).toBe(true);
    expect(straight.length).toBe(2);
    expect(r.d).not.toMatch(/A/);
    // a short line rises less: a sixth of the distance between the two rows at most
    const [s] = routeLines([line("x", a, { ...b, y: 160, row: 160, over: 110, under: 210 })], { ...OPTS, axis: 800, lift: 18 });
    expect([s.y0, s.y1]).toEqual([110, 150]);
  });

  it("never draws two lines over the same stretch on top of one another: the later one moves a gap out", () => {
    const a = end("a", 1000, 100, 1);
    const b = end("b", 1000, 500, 1);
    const [p, q] = routeLines([line("p", a, b), line("q", a, b)], OPTS);
    expect(p.side).toBe(q.side);
    expect(p.depth).toBe(200);
    expect(q.depth).toBe(214);
  });

  it("lines leaving one topic lie inside one another: the longer is never nearer the edge", () => {
    const a = end("a", 1000, 100, 1);
    const [near, far] = routeLines([line("near", a, end("b", 1000, 400, 1)), line("far", a, end("c", 1000, 1900, 1))], OPTS);
    expect(far.depth).toBeGreaterThan(near.depth);
    for (let y = 100; y <= 400; y += 10) {
      const pn = routePoint(near, (y - near.y0) / (near.y1 - near.y0));
      const pf = routePoint(far, (y - far.y0) / (far.y1 - far.y0));
      expect(Math.abs(pf.x - far.edge)).toBeGreaterThanOrEqual(Math.abs(pn.x - near.edge) - 0.001);
    }
  });

  it("keeps every line's side and depth when a channel shifts: a branch opening under the pointer moves no line", () => {
    const a = end("a", 1000, 100, 1);
    const b = end("b", 600, 500, -1);
    const c = end("c", 1000, 900, 1);
    const rest = routeLines([line("ab", a, b), line("ac", a, c), line("bc", b, c)], OPTS);
    // a's branch opens: the free channel under its name is now the seam between two rows, a little higher
    const open = { ...a, under: a.under - 12 };
    const hover = routeLines([line("ab", open, b), line("ac", open, c), line("bc", b, c)], OPTS);
    expect(hover.map((r) => [r.side, r.depth, r.x])).toEqual(rest.map((r) => [r.side, r.depth, r.x]));
  });

  it("joins two neighbours across the helix by a short arch: up from the upper one, over, and down into the lower", () => {
    const arch = { rows: 90, lift: 0.6 };
    const a = { ...end("a", 600, 500, -1), onStrand: true };
    const b = { ...end("b", 1000, 560, 1), onStrand: true };
    const [r] = routeLines([line("x", a, b)], { ...OPTS, arch });
    // it leaves a straight up and arrives at b straight down, and never goes out to the edge
    expect(r.d).toBe("M 600 500 C 600 452 1000 452 1000 560");
    expect(r.depth).toBe(0);
    // its top is 0.6 of the 60 between the rows over the upper topic
    const top = Math.min(...Array.from({ length: 101 }, (_, i) => routePoint(r, i / 100).y));
    expect(top).toBeGreaterThan(500 - 36.5);
    expect(top).toBeLessThan(500 - 30);
    expect(routePoint(r, 0)).toEqual({ x: 600, y: 500 });
    expect(routePoint(r, 1)).toEqual({ x: 1000, y: 560 });
    // the same either way round
    expect(routeLines([line("x", b, a)], { ...OPTS, arch })[0].d).toBe(r.d);
    // not for topics on one strand, rows further apart, or an end that is not a topic's circle
    const far = { ...end("c", 1000, 700, 1), onStrand: true };
    expect(routeLines([line("x", a, far)], { ...OPTS, arch })[0].arch).toBeUndefined();
    expect(routeLines([line("x", { ...a, side: 1 }, b)], { ...OPTS, arch })[0].arch).toBeUndefined();
    expect(routeLines([line("x", { ...a, onStrand: false }, b)], { ...OPTS, arch })[0].arch).toBeUndefined();
    // and it takes no lane: a line over the same stretch keeps its own depth
    const c = end("c", 1000, 400, 1);
    const d = end("d", 1000, 700, 1);
    expect(routeLines([line("x", a, b), line("y", c, d)], { ...OPTS, arch })[1].depth).toBe(150);
  });

  it("avoids the side where a straight run would strike through another name", () => {
    const a = end("a", 1000, 100, 1);
    const b = end("b", 1040, 500, 1);
    // something sits on b's row on the left: passing their own names on the right costs less
    const [r] = routeLines([line("x", a, b)], { ...OPTS, obstacles: [{ id: "z", box: { x0: 500, y0: 480, x1: 700, y1: 520 } }] });
    expect(r.side).toBe(1);
    expect([r.y0, r.y1]).toEqual([150, 450]);
  });

  it("keeps every line of the real map apart from the others in its lane, all tags shown", async () => {
    const map = await loadMap("fiqh-nafs");
    // the map at rest: no branch open
    const layout = layoutHelix({ nodes: map.nodes, sections: map.sections, subtopicsShown: [], tokens: tokens.helix, node: tokens.node });
    const lines = visibleConnections({ connections: map.connections, nodes: map.nodes, isPlaced: (id) => Boolean(layout.nodes[id]), chosenTags: new Set(Object.keys(map.tagCounts)), maxPerTag: 99 });
    expect(lines.length).toBeGreaterThan(40);
    expect(lines.length).toBeLessThanOrEqual(derivePairs(map.nodes, map.dfsOrder).length);
    const topics = Object.values(layout.nodes).filter((p) => p.kind === "topic");
    const edge = { right: Math.max(...topics.map((p) => p.label.x1)) + tokens.arc.laneOffset, left: Math.min(...topics.map((p) => p.label.x0)) - tokens.arc.laneOffset };
    const routes = routeLines(
      lines.map((l) => {
        const e = (id: string): RouteEnd => {
          const p = layout.nodes[id];
          return { id, x: p.x, y: p.y, r: p.r, side: p.side, over: p.label.y0 - 20, under: p.label.y1 + 20, row: p.y };
        };
        return { id: l.id, a: e(l.from), b: e(l.to) };
      }),
      { edge, minDepth: tokens.arc.minDepth, gap: tokens.arc.laneStep, maxDepth: tokens.arc.depthMax, arch: { rows: tokens.arc.archRows, lift: tokens.arc.archLift }, hop: { rows: tokens.arc.hopRows, bulge: tokens.arc.hopBulge }, obstacles: Object.values(layout.nodes).map((p) => ({ id: p.id, box: p.label })) },
    );
    expect(routes).toHaveLength(lines.length);
    for (const p of routes) for (const q of routes) if (p !== q && !p.arch && !q.arch && p.side === q.side && overlap(p, q)) expect(Math.abs(p.depth - q.depth), `${p.id} and ${q.id}`).toBeGreaterThanOrEqual(tokens.arc.laneGap - 0.001);
    // the deepest bow stays within the room, and on each side a longer line over the same stretch is never the nearer one
    expect(Math.max(...routes.map((r) => r.depth))).toBeLessThanOrEqual(tokens.arc.depthMax);
    // and most bows are true half circles: only those that would lie on another are deeper
    const lanes = routes.filter((r) => !r.arch);
    const round = lanes.filter((r) => Math.abs(r.depth - Math.abs(r.y1 - r.y0) / 2) < 0.01);
    expect(round.length).toBeGreaterThan(lanes.length / 2);
    const span = (r: { y0: number; y1: number }) => Math.abs(r.y1 - r.y0);
    for (const p of routes) for (const q of routes) if (!p.arch && !q.arch && p.side === q.side && overlap(p, q) && span(p) > span(q) + 120) expect(p.depth, `${p.id} outside ${q.id}`).toBeGreaterThan(q.depth);
  });

  it("colours a tag by its place in tags.md, round the palette of eight", () => {
    const order = tagOrderFrom("# الوسوم\n\n- **أ** — x\n- **ب** — y\n", ["ج", "ب", "أ"]);
    expect(order).toEqual(["أ", "ب", "ج"]);
    const pal = tokens.color.tagPalette;
    expect(pal).toHaveLength(8);
    expect(tagColor("ب", order, pal)).toBe(pal[1]);
    const nine = Array.from({ length: 9 }, (_, i) => `t${i}`);
    expect(tagColor("t8", nine, pal)).toBe(pal[0]);
  });
});
