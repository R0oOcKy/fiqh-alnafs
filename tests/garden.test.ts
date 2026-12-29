import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import type { MapData } from "@/content/types";
import { tokens } from "@/design/tokens";
import { gardenHolder, gardenLectureTitle, gardenList, gardenListWraps, gardenName, gardenPath, gardenTextWidth, gardenToggle, layoutGarden, type GardenInput } from "@/layout/garden";

const T = tokens.garden;
const GATE = { x: 790, y: 340 };
let map: MapData;
const run = (extra: Partial<GardenInput> = {}) => layoutGarden({ nodes: map.nodes, sections: map.sections, tokens: T, node: tokens.node, gate: GATE, ...extra });
const pathIds = () => map.sections.flatMap((s) => gardenPath(s.id, map.nodes));

beforeAll(async () => {
  map = await loadMap("alif-ba-tarbiya");
});

describe("garden layout (SPEC §16.2)", () => {
  it("stacks the twelve areas top to bottom, full width less the margin, gap apart", () => {
    const L = run();
    expect(L.sections).toHaveLength(12);
    L.sections.forEach((b, i) => {
      expect(b.kind).toBe("garden");
      expect(b.frame).toMatchObject({ x0: T.margin, x1: T.width - T.margin });
      expect(b.order).toBe(i + 1);
      if (i) expect(b.frame!.y0).toBeCloseTo(L.sections[i - 1].frame!.y1 + T.gap, 3);
    });
    expect(L.sections[0].frame!.y0).toBe(T.top);
  });

  it("puts every subtopic and direct lecture on the path, alternating sides, one every step inside an area", () => {
    const L = run();
    const ids = pathIds();
    expect(ids).toHaveLength(44);
    ids.forEach((id, i) => {
      const p = L.nodes[id];
      expect(p.onPath).toBe(true);
      expect(p.side).toBe(i % 2 === 0 ? 1 : -1);
      expect(p.x).toBe(T.width / 2 + p.side * T.amplitude);
      expect(p.r).toBe((map.nodes[id].type === "lecture" ? T.directDiameter : T.nodeDiameter) / 2);
      // the name on the outer side
      if (p.side > 0) expect(p.label.x0).toBeGreaterThan(p.x);
      else expect(p.label.x1).toBeLessThan(p.x);
    });
    for (const s of map.sections) {
      const own = gardenPath(s.id, map.nodes);
      own.slice(1).forEach((id, j) => expect(L.nodes[id].y - L.nodes[own[j]].y).toBe(T.step));
      expect(L.nodes[own[0]].y - L.sections.find((b) => b.sectionId === s.id)!.frame!.y0).toBe(T.firstOffset);
    }
    // only path nodes are placed while nothing is open
    expect(Object.keys(L.nodes).sort()).toEqual([...ids].sort());
  });

  it("hangs an open node's lectures on its outer side and moves only what lies below down by the list", () => {
    const folded = run();
    const open = run({ unfolded: ["A02c"] });
    const p = open.nodes.A02c;
    const list = gardenList("A02c", map.nodes);
    expect(list).toEqual(["T011", "T012", "T013"]);
    list.forEach((id, k) => {
      expect(open.nodes[id]).toMatchObject({ kind: "lecture", x: p.x + p.side * T.lectureOffset, y: p.y + T.lectureFirst + k * T.lectureStep, side: p.side, topic: "A02c" });
      expect(open.nodes[id].transient).toBeUndefined();
    });
    const grow = T.lectureFirst + (list.length - 1) * T.lectureStep;
    const ids = pathIds();
    const at = ids.indexOf("A02c");
    ids.forEach((id, i) => {
      expect(open.nodes[id].x).toBe(folded.nodes[id].x);
      expect(open.nodes[id].y).toBeCloseTo(folded.nodes[id].y + (i > at ? grow : 0), 3);
    });
    expect(open.height).toBeCloseTo(folded.height + grow, 3);
    expect(open.chains).toHaveLength(1);
  });

  it("marks a hover preview as transient", () => {
    const L = run({ preview: ["A12g"] });
    for (const id of gardenList("A12g", map.nodes)) expect(L.nodes[id].transient).toBe(true);
  });

  it("opens one node at a time; a lecture toggles the node it hangs from; a direct lecture opens nothing", () => {
    let s = gardenToggle(new Set(), "A02c", map.nodes);
    expect([...s]).toEqual(["A02c"]);
    s = gardenToggle(s, "A08f", map.nodes);
    expect([...s]).toEqual(["A08f"]);
    expect([...gardenToggle(s, "A08f", map.nodes)]).toEqual([]);
    expect([...gardenToggle(new Set(), "T083", map.nodes)]).toEqual(["A08f"]);
    expect([...gardenToggle(new Set(["A02c"]), "T005", map.nodes)]).toEqual([]);
    expect(gardenHolder("T005", map.nodes)).toBe("T005");
    expect(gardenHolder("T083", map.nodes)).toBe("A08f");
    expect(gardenHolder("A08", map.nodes)).toBeNull();
  });

  it("names direct lectures by their short name and shortens list titles", () => {
    expect(gardenName(map.nodes.T005)).toBe("حول النفس والآخر");
    expect(gardenName(map.nodes.A02c)).toBe("حول الطفل والطفولة");
    expect(gardenLectureTitle(map.nodes.T011, map.nodes)).toBe("١٠ | حول الطفل والطفولة 01");
  });

  it("runs one path from above the first area to the gate of the garden", () => {
    const L = run();
    const g = L.garden!;
    const pts = [...g.centre.matchAll(/[ML] ([\d.-]+) ([\d.-]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(pts[0]).toEqual([T.width / 2, T.top - 40]);
    expect(pts[pts.length - 1][0]).toBeCloseTo(GATE.x, 0);
    expect(pts[pts.length - 1][1]).toBeCloseTo(g.scene.y + GATE.y, 0);
    expect(pts).toHaveLength(1 + 45 * T.segments);
    // the path keeps its number of points whatever is open, so its shape can animate
    expect(run({ unfolded: ["A11a"] }).garden!.centre.split(" L ").length).toBe(g.centre.split(" L ").length);
    for (const [x] of pts) expect(x).toBeGreaterThanOrEqual(T.margin);
  });

  it("keeps the K21–K25 names inside the area's frame on both sides of the path, wrapping that list to two lines", () => {
    // without البيت والمُدخَلات (one node) every later node swaps sides
    for (const sections of [map.sections, map.sections.filter((s) => s.id !== "A03")]) {
      for (const narrow of [false, true]) {
        const L = run({ sections, unfolded: ["A12h"], narrow });
        const frame = L.sections.find((b) => b.sectionId === "A12")!.frame!;
        const ids = ["K21", "K22", "K23", "K24", "K25"];
        for (const id of ids) {
          const p = L.nodes[id];
          expect(p.label.x0).toBeGreaterThanOrEqual(frame.x0 + T.listPadding - 0.001);
          expect(p.label.x1).toBeLessThanOrEqual(frame.x1 - T.listPadding + 0.001);
          expect(p.wrap).toBe(true);
        }
        expect(L.nodes.K22.y - L.nodes.K21.y).toBe(T.phoneLectureStep);
        expect(L.sections.find((b) => b.sectionId === "A12")!.frame!.y1).toBeCloseTo(L.nodes.K25.y + T.bottomPad, 3);
      }
    }
    expect(run().nodes.A12h.side).toBe(-run({ sections: map.sections.filter((s) => s.id !== "A03") }).nodes.A12h.side);
  });

  it("keeps a list of short names on one line, rows lectureStep apart", () => {
    const L = run({ unfolded: ["A02c"] });
    expect(L.nodes.T011.wrap).toBeUndefined();
    expect(L.nodes.T012.y - L.nodes.T011.y).toBe(T.lectureStep);
    expect(gardenListWraps(["T011", "T012", "T013"], 305, map.nodes, T)).toBe(false);
    expect(gardenTextWidth("١٠ | حول الطفل والطفولة 01", 16, 0.5)).toBe("١٠ | حول الطفل والطفولة 01".length * 8);
  });

  it("stays compact: the map collapsed is under 3.6 screens at 1100 wide", () => {
    expect(run().height / T.width).toBeLessThanOrEqual(3.6);
  });

  it("narrows on a phone", () => {
    const L = run({ narrow: true });
    expect(L.width).toBe(T.phoneWidth);
    expect(L.nodes.A01a.x).toBe(T.phoneWidth / 2 + T.phoneAmplitude);
  });
});
