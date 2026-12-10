import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import type { MapData } from "@/content/types";
import { tokens } from "@/design/tokens";
import { layoutLine, lineTitle, lineToggle, lineWidth, type LineInput } from "@/layout/line";

const T = tokens.line;
let map: MapData;
const run = (extra: Partial<LineInput> = {}) =>
  layoutLine({ nodes: map.nodes, sections: map.sections, overrides: map.layout.overrides, tokens: T, node: tokens.node, figureHeight: tokens.helix.ground.figureHeight, gold: tokens.color.gold, topicLabelSize: tokens.font.size.nodeLabel, ...extra });
const TOPICS = ["Z1", "Z2", "Z3", "Z4", "Z5", "Z6", "Z7", "Z8"];
const xs = (L: ReturnType<typeof run>) => TOPICS.map((id) => [L.nodes[id].x, L.nodes[id].y]);

beforeAll(async () => {
  map = await loadMap("alif-ba-zawaj");
});

describe("road layout (SPEC §15.2 v1.5.1)", () => {
  it("puts the eight topics on the road's centre line, right to left, topicSpacing apart", () => {
    const L = run();
    const W = lineWidth(8, T);
    expect(L.width).toBe(W);
    TOPICS.forEach((id, i) => {
      const p = L.nodes[id];
      expect(p).toMatchObject({ x: W - T.margin - i * T.topicSpacing, y: T.lineY, labelPos: "above", color: map.nodes[id].color });
      // the name above the road, the count under it
      expect(p.label.y1).toBeLessThan(T.lineY - T.roadWidth / 2);
      expect(p.under!.y0).toBeGreaterThan(T.lineY + T.roadWidth / 2);
    });
    expect(Object.keys(L.nodes)).toEqual(TOPICS);
    expect(L.chains).toHaveLength(0);
    expect(L.bounds.minX).toBeGreaterThanOrEqual(0);
  });

  it("never moves a topic, whatever is open", () => {
    const folded = xs(run());
    for (const extra of [{ subtopicsShown: ["Z6"], unfolded: ["Z6", "Z6b"] }, { subtopicsShown: ["Z2"] }, { subtopicsPreview: ["Z4"], preview: ["Z4d"] }, { subtopicsShown: ["Z7"] }]) {
      expect(xs(run(extra))).toEqual(folded);
    }
  });

  it("runs the road to trailStart past the last topic, then the trail, the figures and the house", () => {
    const L = run();
    const z8 = L.nodes.Z8;
    const R = L.road!;
    expect(R.centre).toEqual({ x1: L.width, x2: z8.x - T.trailStart, y: T.lineY });
    expect(R.edges).toHaveLength(2);
    // the edges wobble by at most `wobble`, and start and end on the road's edge
    for (const [d, edgeY] of [[R.edges[0], T.lineY - T.roadWidth / 2], [R.edges[1], T.lineY + T.roadWidth / 2]] as const) {
      const ys = [...d.matchAll(/[ML] [\d.]+ ([\d.]+)/g)].map((m) => Number(m[1]));
      expect(ys.length).toBeGreaterThan(20);
      expect(Math.max(...ys.map((v) => Math.abs(v - edgeY)))).toBeLessThanOrEqual(T.wobble + 0.05);
      expect(ys[0]).toBe(edgeY);
    }
    expect(R.figures).toHaveLength(T.figures);
    expect(R.house.x).toBeLessThan(Math.min(...R.figures.map((f) => f.x)));
    expect(R.house.x - T.houseWidth / 2).toBeGreaterThanOrEqual(0);
  });

  it("stands an open topic's subtopics in a row under the road, right to left from under it, arrows between them", () => {
    const L = run({ subtopicsShown: ["Z6"] });
    const z6 = L.nodes.Z6;
    ["Z6a", "Z6b", "Z6c"].forEach((id, j) => {
      const p = L.nodes[id];
      expect(p).toMatchObject({ x: z6.x - j * T.subSpacing, y: T.lineY + T.columnFirst, kind: "subtopic", level: 1, labelPos: "below", color: z6.color, topic: "Z6" });
      // the name under its circle, no wider than the gap to the next one
      expect(p.label.y0).toBeGreaterThan(p.y + p.r);
      expect(p.label.x0).toBeGreaterThan(p.x - T.subSpacing / 2);
      expect(p.label.x1).toBeLessThan(p.x + T.subSpacing / 2);
    });
    const arrows = L.chains.filter((c) => c.arrow);
    expect(arrows).toHaveLength(3);
    // down from the topic to the first, then leftward along the row
    expect(arrows[0]).toMatchObject({ x1: z6.x, x2: z6.x });
    expect(arrows[0].y2).toBeGreaterThan(arrows[0].y1);
    expect(arrows.slice(1).every((c) => c.y1 === T.lineY + T.columnFirst && c.y2 === c.y1 && c.x2 < c.x1)).toBe(true);
    // lectures stay folded until a subtopic is opened
    expect(Object.values(L.nodes).some((p) => p.kind === "lecture")).toBe(false);
  });

  it("keeps every row on the map", () => {
    for (const t of ["Z2", "Z4", "Z5", "Z6"]) {
      const L = run({ subtopicsShown: [t] });
      const row = Object.values(L.nodes).filter((p) => p.topic === t && p.level === 1);
      expect(row.length).toBeGreaterThan(2);
      for (const p of row) {
        expect(p.label.x0).toBeGreaterThanOrEqual(0);
        expect(p.label.x1).toBeLessThanOrEqual(L.width);
      }
    }
  });

  it("puts a topic's own lectures in its row, and lists a topic with lectures only straight down under it", () => {
    const L = run({ subtopicsShown: ["Z5"] });
    expect(map.nodes.L043.parent).toBe("Z5");
    expect(L.nodes.L043).toMatchObject({ kind: "lecture", y: L.nodes.Z5a.y, level: 1, labelPos: "below" });
    expect(run({ subtopicsShown: ["Z2"] }).nodes.L012b.kind).toBe("lecture");
    const M = run({ subtopicsShown: ["Z1"] });
    const ids = map.nodes.Z1.children.filter((id) => map.nodes[id].type === "lecture");
    expect(ids.length).toBeGreaterThan(1);
    ids.forEach((id, k) => expect(M.nodes[id]).toMatchObject({ x: M.nodes.Z1.x, labelPos: "side", side: -1 }));
    const ys = ids.map((id) => M.nodes[id].y);
    expect(ys.every((v, k) => k === 0 || v - ys[k - 1] === T.lectureStep)).toBe(true);
    expect(ys[0]).toBeGreaterThan(T.lineY + T.roadWidth / 2);
  });

  it("opens one topic at a time: the hover preview first, transient", () => {
    const L = run({ subtopicsShown: ["Z4", "Z6"], subtopicsPreview: ["Z2"] });
    expect(L.nodes.Z2a.transient).toBe(true);
    expect(L.nodes.Z4a).toBeUndefined();
    expect(L.nodes.Z6a).toBeUndefined();
    const M = run({ subtopicsShown: ["Z4", "Z6"] });
    expect(M.nodes.Z6a.transient).toBeUndefined();
    expect(M.nodes.Z4a).toBeUndefined();
  });

  it("opens a subtopic's lectures as a list straight down under its name, moving nothing else", () => {
    const closed = run({ subtopicsShown: ["Z6"] });
    const L = run({ subtopicsShown: ["Z6"], unfolded: ["Z6", "Z6b"] });
    const s = L.nodes.Z6b;
    const lectures = map.nodes.Z6b.children;
    expect(lectures).toHaveLength(10);
    lectures.forEach((id, k) => {
      expect(L.nodes[id]).toMatchObject({ kind: "lecture", x: s.x, y: s.label.y1 + T.lectureStep / 2 + k * T.lectureStep, side: -1, color: s.color });
      expect(L.nodes[id].label.x1).toBeLessThan(s.x);
    });
    for (const id of ["Z6", "Z6a", "Z6b", "Z6c"]) expect([L.nodes[id].x, L.nodes[id].y]).toEqual([closed.nodes[id].x, closed.nodes[id].y]);
    // a thin line from under the name down the list
    const line = L.chains.find((c) => c.kind === "column")!;
    expect(line).toMatchObject({ x1: s.x, x2: s.x, y2: L.nodes[lectures[lectures.length - 1]].y });
    expect(line.y1).toBeGreaterThan(s.label.y1);
    expect(L.height).toBeGreaterThan(closed.height);
  });

  it("previews a hovered sibling's list instead, one list at a time", () => {
    const L = run({ subtopicsShown: ["Z6"], unfolded: ["Z6", "Z6b"], preview: ["Z6a"] });
    const a = map.nodes.Z6a.children;
    expect(L.nodes[a[0]].transient).toBe(true);
    expect(L.nodes[map.nodes.Z6b.children[0]]).toBeUndefined();
  });

  it("draws core lectures gold and the rest in the topic's colour", () => {
    const L = run({ subtopicsShown: ["Z2"], unfolded: ["Z2", "Z2c"] });
    const core = map.nodes.Z2c.children.filter((id) => map.nodes[id].core);
    expect(core.length).toBeGreaterThan(0);
    for (const id of core) expect(L.nodes[id].color).toBe(tokens.color.gold);
    const M = run({ subtopicsShown: ["Z6"], unfolded: ["Z6", "Z6b"] });
    expect(M.nodes.L057.color).toBe(map.nodes.Z6.color);
  });

  it("moves a topic along the road only, its row following", () => {
    const L = run({ overrides: { Z6: { x: 500, y: 999 } }, subtopicsShown: ["Z6"] });
    expect(L.nodes.Z6).toMatchObject({ x: 500, y: T.lineY });
    expect(L.nodes.Z6a.x).toBe(500);
  });

  it("toggles one topic and one list at a time", () => {
    const n = map.nodes;
    let s = lineToggle(new Set(), "Z4", n);
    expect([...s]).toEqual(["Z4"]);
    s = lineToggle(s, "Z4b", n);
    expect([...s].sort()).toEqual(["Z4", "Z4b"]);
    s = lineToggle(s, "Z4c", n);
    expect([...s].sort()).toEqual(["Z4", "Z4c"]);
    s = lineToggle(s, "Z6", n);
    expect([...s]).toEqual(["Z6"]);
    s = lineToggle(s, "Z6b", n);
    s = lineToggle(s, "Z6", n);
    expect([...s]).toEqual([]);
    expect([...lineToggle(new Set(["Z2"]), "Z4d", n)].sort()).toEqual(["Z4", "Z4d"]);
  });

  it("names a lecture by its number, without its topic's name in front", () => {
    expect(lineTitle(map.nodes.L054, map.nodes)).toBe("54 | فقه الرجولة 01");
    expect(lineTitle(map.nodes.L071, map.nodes)).toBe(`71 | ${map.nodes.L071.title}`);
    expect(lineTitle(map.nodes.L005, map.nodes)).toMatch(/^05 \| /);
    // a badge replaces the number, as in the circle
    expect(lineTitle(map.nodes.L012b, map.nodes)).toBe(`${map.nodes.L012b.badge} | ${map.nodes.L012b.title}`);
  });

  it("rounds coordinates so server and client agree", () => {
    const L = run({ subtopicsShown: ["Z4"], unfolded: ["Z4", "Z4d"] });
    for (const p of Object.values(L.nodes)) for (const v of [p.x, p.y, p.label.x0, p.label.y1]) expect(Math.round(v * 1000) / 1000).toBe(v);
  });
});
