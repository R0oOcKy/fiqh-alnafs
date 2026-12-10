import fs from "node:fs/promises";
import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import { layoutHelix, type HelixLayout } from "@/layout/helix";
import { hoverTarget, HOVER_KEEP_PX, HOVER_NEAR_PX, topicOf } from "@/layout/hover";
import { tokens } from "@/design/tokens";
import type { MapData } from "@/content/types";
import { frozenMapRoot } from "./frozenMap";

let m: MapData;
let rest: HelixLayout; // nothing hovered: branches hidden
let onN5: HelixLayout; // N5 hovered: its branch shown in the column
let onN5b: HelixLayout; // N5b hovered: the branch shown and N5b's lectures previewed
let onN4: HelixLayout; // N4 hovered: its same-named subtopic is skipped, the lectures hang from N4
const lay = (extra: Partial<Parameters<typeof layoutHelix>[0]> = {}) =>
  layoutHelix({ nodes: m.nodes, sections: m.sections, tokens: tokens.helix, node: tokens.node, subtopicsShown: [], ...extra });
const at = (layout: HelixLayout, hovered: string | null, x: number, y: number, k = 1) => hoverTarget({ layout, nodes: m.nodes, hovered, x, y, k });

beforeAll(async () => {
  // the map as it stood at L184: T4 is the empty topic these tests use, and the Friday sync will fill it one day
  const root = await frozenMapRoot();
  m = await loadMap("fiqh-nafs", root).finally(() => fs.rm(root, { recursive: true, force: true }));
  rest = lay();
  onN5 = lay({ subtopicsShown: ["N5"], subtopicsPreview: ["N5"] });
  onN5b = lay({ subtopicsShown: ["N5"], subtopicsPreview: ["N5"], preview: ["N5b"] });
  onN4 = lay({ subtopicsShown: ["N4"], subtopicsPreview: ["N4"] });
});

describe("proximity hover", () => {
  it("finds the helix topic of any node", () => {
    expect(topicOf("N5", m.nodes)).toBe("N5");
    expect(topicOf("N5b", m.nodes)).toBe("N5");
    expect(topicOf("T1b1", m.nodes)).toBe("T1");
    expect(topicOf("L057", m.nodes)).toBe("N5");
  });

  it("opens a topic (its branch) when the pointer is on or near its circle or label", () => {
    const n5 = rest.nodes.N5;
    expect(rest.nodes.N5a).toBeUndefined();
    expect(at(rest, null, n5.x, n5.y)).toBe("N5");
    expect(at(rest, null, n5.x + n5.side * (n5.r + HOVER_NEAR_PX - 1), n5.y)).toBe("N5");
    expect(at(rest, null, (n5.label.x0 + n5.label.x1) / 2, n5.label.y1 - 2)).toBe("N5"); // on the label beside it
    expect(at(rest, null, n5.x - n5.side * (n5.r + HOVER_NEAR_PX + 30), n5.y)).toBeNull();
    // an empty topic (no children) is not a target
    const t4 = rest.nodes.T4;
    expect(at(rest, null, t4.x, t4.y)).toBeNull();
  });

  it("scales the margin with the zoom", () => {
    const n5 = rest.nodes.N5;
    const x = n5.x - n5.side * (n5.r + 12); // inner side, away from the label
    const y = n5.y;
    expect(at(rest, null, x, y, 1)).toBe("N5");
    expect(at(rest, null, x, y, 3)).toBeNull();
  });

  it("moves from the topic down its column and keeps the branch across the gaps", () => {
    const t = onN5.nodes.N5;
    const s = onN5.nodes.N5a;
    const H = tokens.helix;
    expect(s.x).toBe(onN5.cx + t.side * (H.amplitude + tokens.node.topicDiameter / 2 + 8 + tokens.node.topicLabelWidth + H.columnGap));
    expect(s.y).toBe(t.y); // the first row is on the topic's row
    // all along the link from the topic out to its column, the branch stays
    for (const f of [0.15, 0.35, 0.5, 0.65, 0.85]) {
      const r = at(onN5, "N5", t.x + (s.x - t.x) * f, t.y + 3);
      expect(["N5", "N5a"]).toContain(r);
      expect(at(onN5, "N5", t.x + (s.x - t.x) * f, t.y + 3, 0.3)).not.toBeNull();
    }
    expect(at(onN5, "N5", s.x, s.y)).toBe("N5a");
    expect(at(onN5, "N5", s.hit.x0 + (s.hit.x1 - s.hit.x0) / 2, s.y)).toBe("N5a"); // beside its circle
    const e = onN5.nodes.N5e;
    expect(at(onN5, "N5", e.x, e.y)).toBe("N5e");
  });

  it("keeps the lecture preview while the pointer is on the lectures, their titles or near them", () => {
    const ids = m.nodes.N5b.children;
    const first = onN5b.nodes[ids[0]];
    const last = onN5b.nodes[ids[ids.length - 1]];
    expect(first.y).toBe(onN5b.nodes.N5b.y + tokens.helix.chainStep);
    expect(at(onN5b, "N5b", first.x, first.y)).toBe("N5b");
    expect(at(onN5b, "N5b", (last.label.x0 + last.label.x1) / 2, last.y)).toBe("N5b"); // on a title
    expect(at(onN5b, "N5b", first.x - first.side * (first.r + HOVER_KEEP_PX - 1), last.y)).toBe("N5b"); // beside the column
    // far past the titles, out in the empty board: closed
    expect(at(onN5b, "N5b", first.x + first.side * (first.r + 8 + tokens.node.columnLabelWidth + HOVER_KEEP_PX + 60), last.y)).toBeNull();
  });

  it("previews a topic's lectures straight away when its subtopic only repeats its name", () => {
    const ids = m.nodes.N4a.children;
    const l = onN4.nodes[ids[2]];
    expect(l.kind).toBe("lecture");
    expect(at(onN4, "N4", l.x, l.y)).toBe("N4");
  });

  it("keeps the preview on the branch even where it hangs over another topic's circle", () => {
    const l = onN5b.nodes[m.nodes.N5b.children[3]];
    const other = onN5b.nodes.N7;
    const moved: HelixLayout = { ...onN5b, nodes: { ...onN5b.nodes, N7: { ...other, x: l.x, y: l.y, label: { ...other.label, x0: l.x + 30, x1: l.x + 148, y0: l.y - 18, y1: l.y + 18 } } } };
    expect(at(moved, "N5b", l.x, l.y)).toBe("N5b");
    expect(at(moved, null, l.x, l.y)).toBe("N7");
  });

  it("hands over to the topic below on the same side as soon as the pointer is on its circle (owner's report)", () => {
    for (const sec of ["Q", "N", "T"]) {
      const ids = m.nodes[sec].children.filter((c) => m.nodes[c].type === "topic" && m.nodes[c].children.length);
      for (let i = 0; i < ids.length; i++) {
        const a = ids[i];
        const below = ids.slice(i + 1).find((id) => rest.nodes[id].side === rest.nodes[a].side);
        if (!below) continue;
        const open = lay({ subtopicsShown: [a], subtopicsPreview: [a] });
        const c = open.nodes[below];
        // at 100%, half way, and the far first view
        for (const k of [1, 0.5, 0.28]) {
          expect([k, at(open, a, c.x, c.y, k)]).toEqual([k, below]);
          // anywhere on its circle, edge included
          expect([k, at(open, a, c.x + c.side * (c.r - 2), c.y, k)]).toEqual([k, below]);
          expect([k, at(open, a, c.x, c.y - c.r + 2, k)]).toEqual([k, below]);
        }
      }
    }
  });

  it("closes an open branch on an empty topic's circle", () => {
    const t4 = onN5b.nodes.T4;
    const T = lay({ subtopicsShown: ["T3"], subtopicsPreview: ["T3"] });
    expect(at(T, "T3", T.nodes.T4.x, T.nodes.T4.y)).toBeNull();
    expect(t4).toBeDefined();
  });

  it("hands over to another topic on its name too, at any zoom (owner's report)", () => {
    const open = lay({ subtopicsShown: ["N8"], subtopicsPreview: ["N8"] });
    for (const id of ["N10", "N9", "N7", "N6"]) {
      const o = open.nodes[id];
      const mid = { x: (o.label.x0 + o.label.x1) / 2, y: (o.label.y0 + o.label.y1) / 2 };
      for (const k of [1, 0.5, 0.28]) expect([id, k, at(open, "N8", mid.x, mid.y, k)]).toEqual([id, k, id]);
    }
    // names grown for a far zoom count where they are drawn: N9 is on the other side, its name runs outward
    const n9 = open.nodes.N9;
    const out = n9.side;
    const grown = out > 0 ? { ...n9.label, x1: n9.label.x1 + 150 } : { ...n9.label, x0: n9.label.x0 - 150 };
    const far = { x: out > 0 ? n9.label.x1 + 100 : n9.label.x0 - 100, y: n9.y };
    expect(at(open, "N8", far.x, far.y, 0.28)).not.toBe("N9"); // the layout's own box stops short
    expect(hoverTarget({ layout: open, nodes: m.nodes, hovered: "N8", x: far.x, y: far.y, k: 0.28, labelOf: (p) => (p.id === "N9" ? grown : p.label) })).toBe("N9");
  });

  it("switches to another topic on its circle, but not for a name lying over the open branch's own nodes", () => {
    const n2 = onN5b.nodes.N2;
    expect(at(onN5b, "N5b", n2.x, n2.y)).toBe("N2");
    const l = onN5b.nodes[m.nodes.N5b.children[2]];
    const over = { x0: l.label.x0, x1: l.label.x1, y0: l.y - 10, y1: l.y + 10 };
    const moved: HelixLayout = { ...onN5b, nodes: { ...onN5b.nodes, N2: { ...n2, label: over, hit: over } } };
    expect(at(moved, "N5b", (l.label.x0 + l.label.x1) / 2, l.y)).toBe("N5b");
  });

  it("switches between sibling subtopics and keeps the branch on the parent topic", () => {
    const c = onN5b.nodes.N5c;
    expect(at(onN5b, "N5b", c.x, c.y)).toBe("N5c");
    const t = onN5b.nodes.N5;
    expect(at(onN5b, "N5b", t.x, t.y)).toBe("N5"); // back on the topic: the branch stays, the lectures fold
  });

  it("prefers the deeper circle and respects exclusions", () => {
    const S = lay({ subtopicsShown: ["T1"] });
    const s = S.nodes.T1b1;
    expect(at(S, null, s.x, s.y)).toBe("T1b1");
    const n5 = rest.nodes.N5;
    expect(hoverTarget({ layout: rest, nodes: m.nodes, hovered: null, x: n5.x, y: n5.y, k: 1, exclude: (p) => p.sectionId === "N" })).toBeNull();
  });
});
