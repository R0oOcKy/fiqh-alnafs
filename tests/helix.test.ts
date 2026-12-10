import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import { boxesOverlap, COLUMN_LABEL_H, layoutHelix, sectionBaseHeight, sectionSlots, TOPIC_LABEL_H, type Box, type HelixLayout } from "@/layout/helix";
import { isTransparent } from "@/content/tree";
import { tokens } from "@/design/tokens";
import type { MapData } from "@/content/types";

let m: MapData;
let L: HelixLayout; // every branch drawn, no lectures
let R: HelixLayout; // nothing hovered: branches hidden (what a visitor sees first)
const T = tokens.helix;
const run = (extra: Partial<Parameters<typeof layoutHelix>[0]> = {}) => layoutHelix({ nodes: m.nodes, sections: m.sections, tokens: T, node: tokens.node, ...extra });
const strandX = (Lx: HelixLayout, sectionId: string, y: number, which: 1 | -1) => {
  const b = Lx.sections.find((s) => s.sectionId === sectionId)!;
  return Lx.cx + which * b.sign * T.amplitude * Math.sin((Math.PI * (y - b.top)) / b.height);
};
const topicIds = (sec: string) => m.nodes[sec].children.filter((c) => m.nodes[c].type === "topic");
/** every node holding lectures (what the zoom threshold or a full unfold opens) */
const lectureParents = () => Object.values(m.nodes).filter((n) => n.children.some((c) => m.nodes[c].type === "lecture")).map((n) => n.id);
const under = (id: string) => [id, ...Object.values(m.nodes).filter((n) => n.ancestors.includes(id)).map((n) => n.id)];

beforeAll(async () => {
  m = await loadMap("fiqh-nafs");
  L = run();
  R = run({ subtopicsShown: [] });
});

describe("helix sections (SPEC §6, v1.2)", () => {
  it("draws المدخل as a cloud and the other sections as half-waves, one after another", () => {
    expect(L.cx).toBe(T.mapWidth / 2);
    expect(R.sections.map((s) => [s.sectionId, s.kind])).toEqual([
      ["M", "cloud"],
      ["Q", "helix"],
      ["N", "helix"],
      ["T", "helix"],
    ]);
    const [, q, n, t] = R.sections;
    expect(q.top).toBe(T.helixTop);
    expect(n.top).toBe(q.top + q.height);
    expect(t.top).toBe(n.top + n.height);
    expect([q.sign, n.sign, t.sign]).toEqual([1, -1, 1]);
    expect(R.cloud).toEqual({ cx: R.cx, cy: T.cloudY, rx: T.cloudRx, ry: T.cloudRy });
    expect(R.cloudLink).toEqual({ x1: R.cx, y1: T.cloudY + T.cloudRy, x2: R.cx, y2: T.helixTop });
    expect(R.ground.y).toBe(t.top + t.height + T.groundGap);
    expect(R.height).toBe(R.ground.y + T.ground.bottom);
  });

  it("A1: grows a section's height with its topic count (600 at least)", () => {
    const h = Object.fromEntries(R.sections.map((s) => [s.sectionId, s.height]));
    expect(topicIds("N")).toHaveLength(12);
    expect(topicIds("T")).toHaveLength(7);
    expect(topicIds("Q")).toHaveLength(5);
    expect(h.N).toBe(1160);
    expect(h.T).toBe(760);
    expect(h.Q).toBe(600);
    expect(sectionBaseHeight(0, T)).toBe(T.sectionHeight);
  });

  it("A2: puts every topic in the middle band, keeps the slot nearest the middle for the name", () => {
    for (const s of R.sections.filter((b) => b.kind === "helix")) {
      const ids = topicIds(s.sectionId);
      const band = { y0: s.top + ((1 - T.bandFraction) / 2) * s.height, y1: s.top + ((1 + T.bandFraction) / 2) * s.height };
      expect(s.band).toEqual(band);
      for (const id of ids) {
        expect(R.nodes[id].y).toBeGreaterThanOrEqual(band.y0 - 1);
        expect(R.nodes[id].y).toBeLessThanOrEqual(band.y1 + 1);
      }
      // the lettering takes a slot of its own, near the middle, with the count under it and no pill
      const slots = sectionSlots(s.top, s.height, ids.length, T.bandFraction);
      expect(s.label).toEqual({ x: R.cx, y: slots.centres[slots.lettering] });
      expect(Math.abs(s.label!.y - (s.top + s.height / 2))).toBeLessThanOrEqual(slots.slot / 2 + 1e-6);
      expect(s.count).toEqual({ x: R.cx, y: s.label!.y + T.countOffset });
      expect(s.pill).toBeNull();
      // the topics take the other slots, in order
      const ys = ids.map((id) => R.nodes[id].y);
      expect(ys).toEqual(slots.centres.filter((_, i) => i !== slots.lettering).map((y) => Math.round(y * 1000) / 1000));
      for (const r of R.rungs.filter((x) => x.sectionId === s.sectionId)) expect(Math.abs(r.y - s.label!.y)).toBeGreaterThanOrEqual(48);
    }
    const rys = R.rungs.map((r) => r.y).sort((a, b) => a - b);
    for (let i = 1; i < rys.length; i++) expect(rys[i] - rys[i - 1]).toBeGreaterThanOrEqual(50);
    // the cloud keeps its name pill above the ellipse
    expect(R.sections[0].pill).toEqual({ x: R.cx, y: T.cloudY - T.cloudRy - 10 });
  });

  it("alternates the topics between the strands, with a rung behind each one", () => {
    for (const sec of ["Q", "N", "T"]) {
      topicIds(sec).forEach((id, i) => {
        const p = R.nodes[id];
        expect(p.x).toBeCloseTo(strandX(R, sec, p.y, i % 2 === 0 ? 1 : -1));
        expect(p.side).toBe(p.x >= R.cx ? 1 : -1);
        expect(p.r).toBe(tokens.node.topicDiameter / 2);
      });
    }
    expect(R.rungs).toHaveLength(m.path.length - 2);
    const rung = R.rungs.find((r) => r.id === "Q0")!;
    expect(rung.y).toBe(R.nodes.Q0.y);
    expect(rung.x1).toBeCloseTo(strandX(R, "Q", rung.y, 1));
    expect(rung.x2).toBeCloseTo(strandX(R, "Q", rung.y, -1));
  });

  it("lays the cloud's topics out right-to-left inside the ellipse", () => {
    const a = R.nodes.M0;
    const b = R.nodes.M1;
    expect([a.y, b.y]).toEqual([T.cloudY, T.cloudY]);
    expect(a.x - b.x).toBe(T.cloudSpacing);
    expect((a.x + b.x) / 2).toBe(R.cx);
    expect([a.side, b.side]).toEqual([1, -1]);
  });

  it("puts topic labels beside the circle on the outer side", () => {
    const q0 = R.nodes.Q0;
    expect(q0.side).toBe(1);
    expect(q0.label.x0).toBe(q0.x + q0.r + 8);
    expect(q0.label.x1 - q0.label.x0).toBe(tokens.node.topicLabelWidth);
    expect(q0.label.y1 - q0.label.y0).toBe(TOPIC_LABEL_H);
    const left = topicIds("Q").map((id) => R.nodes[id]).find((p) => p.side < 0)!;
    expect(left.label.x1).toBe(left.x - left.r - 8);
  });

  it("A5: stands eight equal figures, evenly spaced, centred under the helix", () => {
    const f = R.ground.figures;
    expect(f).toHaveLength(T.ground.figures);
    for (let i = 1; i < f.length; i++) {
      expect(f[i].x - f[i - 1].x).toBeCloseTo(T.ground.figureSpacing);
      expect(f[i].headY).toBe(f[0].headY);
      expect(f[i].r).toBe(f[0].r);
    }
    expect((f[0].x + f[f.length - 1].x) / 2).toBeCloseTo(R.cx);
    expect(R.ground.y - (f[0].headY - f[0].r)).toBeCloseTo(T.ground.figureHeight);
  });
});

describe("branches in the outer column (A3)", () => {
  // past the strand, the topic's circle and its name box, then the gap
  const colOffset = T.amplitude + tokens.node.topicDiameter / 2 + 8 + tokens.node.topicLabelWidth + T.columnGap;
  const colX = (Lx: HelixLayout, side: 1 | -1) => Lx.cx + side * colOffset;

  it("hangs a topic's subtopics in its column, one chainStep apart, depth first, the first on the topic's row", () => {
    const t1 = L.nodes.T1;
    const order = ["T1a", "T1a1", "T1a2", "T1a3", "T1b", "T1b1", "T1b2", "T1b3"];
    order.forEach((id, j) => {
      const p = L.nodes[id];
      expect(p.x).toBeCloseTo(colX(L, t1.side));
      expect(p.y).toBeCloseTo(t1.y + j * T.chainStep);
      expect(p.row).toBe(j);
      expect(p.topic).toBe("T1");
      expect(p.side).toBe(t1.side);
    });
    // depth shown by circle size
    expect(L.nodes.T1a.r).toBe(tokens.node.subtopicDiameter / 2);
    expect(L.nodes.T1a1.r).toBe(tokens.node.subSubtopicDiameter / 2);
    expect(L.nodes.T1a1.level).toBe(2);
    // a link from the topic to the column, and the column line down to the last row
    const link = L.chains.find((c) => c.kind === "link" && c.topic === "T1")!;
    expect(link).toMatchObject({ y1: t1.y, y2: t1.y, x2: colX(L, t1.side) });
    const col = L.chains.find((c) => c.kind === "column" && c.topic === "T1")!;
    expect(col).toMatchObject({ x1: colX(L, t1.side), y1: t1.y, y2: L.nodes.T1b3.y });
  });

  it("labels column nodes on the outer side, up to columnLabelWidth wide, with a narrow hover box", () => {
    const p = L.nodes.N5a;
    const w = tokens.node.columnLabelWidth;
    if (p.side > 0) expect(p.label.x0).toBe(p.x + p.r + 8);
    else expect(p.label.x1).toBe(p.x - p.r - 8);
    expect(p.label.x1 - p.label.x0).toBe(w);
    expect(p.label.y1 - p.label.y0).toBe(COLUMN_LABEL_H);
    expect(p.hit.x1 - p.hit.x0).toBe(p.r + 8 + tokens.node.subLabelWidth + p.r);
  });

  it("draws branches only for the topics asked for (owner: hidden until hovered)", () => {
    expect(R.nodes.N5a).toBeUndefined();
    expect(R.nodes.N5).toBeDefined();
    expect(R.chains.filter((c) => c.kind !== "path")).toHaveLength(0);
    // any id resolves to its topic; a preview is transient and grows nothing
    const P = run({ subtopicsShown: ["N5b"], subtopicsPreview: ["N5b"] });
    for (const id of ["N5a", "N5b", "N5c", "N5d", "N5e"]) {
      expect(P.nodes[id].x).toBe(L.nodes[id].x);
      expect(P.nodes[id].transient).toBe(true);
    }
    expect(P.nodes.T1a).toBeUndefined();
    expect(P.sections.map((s) => s.height)).toEqual(R.sections.map((s) => s.height));
    expect(P.chains.filter((c) => c.kind !== "path").every((c) => c.transient)).toBe(true);
    const F = run({ subtopicsShown: ["N5"] });
    expect(F.nodes.N5a.transient).toBeUndefined();
  });

  it("A4: skips a same-named only subtopic and hangs its lectures from the topic", () => {
    expect(isTransparent(m.nodes.M1a, m.nodes)).toBe(true);
    expect(isTransparent(m.nodes.Q0a, m.nodes)).toBe(true);
    expect(m.nodes.N5.children.some((c) => isTransparent(m.nodes[c], m.nodes))).toBe(false);
    expect(isTransparent(m.nodes.N5, m.nodes)).toBe(false);
    const P = run({ subtopicsShown: ["N4"], subtopicsPreview: ["N4"] });
    expect(P.nodes.N4a).toBeUndefined();
    const ids = m.nodes.N4a.children;
    ids.forEach((id, j) => {
      expect(P.nodes[id].kind).toBe("lecture");
      expect(P.nodes[id].level).toBe(1);
      expect(P.nodes[id].y).toBeCloseTo(P.nodes.N4.y + j * T.chainStep);
      expect(P.nodes[id].transient).toBe(true);
    });
  });

  it("puts a subtopic's lectures right after it in the column when it is unfolded, and grows the section", () => {
    const U = run({ subtopicsShown: ["N5"], unfolded: ["N5b"] });
    const n5 = U.nodes.N5;
    const rows = ["N5a", "N5b", ...m.nodes.N5b.children, "N5c", "N5d", "N5e"];
    rows.forEach((id, j) => expect(U.nodes[id].y).toBeCloseTo(n5.y + j * T.chainStep));
    expect(U.nodes.L057.transient).toBeUndefined();
    const grow = U.sections[2].height - R.sections[2].height;
    expect(grow).toBeGreaterThan(0);
    expect(U.nodes.N4.y).toBe(R.nodes.N4.y);
    expect(U.nodes.N6.y).toBeCloseTo(R.nodes.N6.y + grow);
    expect(U.sections[3].top).toBeCloseTo(R.sections[3].top + grow);
    expect(U.ground.y).toBeCloseTo(R.ground.y + grow);
  });

  it("previews lectures without growing anything (owner's hover)", () => {
    const P = run({ subtopicsShown: ["N5"], subtopicsPreview: ["N5"], preview: ["N5b"] });
    expect(P.nodes.L057.transient).toBe(true);
    expect(P.nodes.L057.y).toBeCloseTo(P.nodes.N5b.y + T.chainStep);
    expect(P.sections.map((s) => s.height)).toEqual(R.sections.map((s) => s.height));
    expect(P.height).toBe(R.height);
    const B = run({ subtopicsShown: ["N5"], unfolded: ["N5b"], preview: ["N5b"] });
    expect(B.nodes.L057.transient).toBeUndefined();
  });

  it("never lets a grown branch reach the next topic's slot", () => {
    const Z = run({ unfolded: lectureParents() });
    for (const s of Z.sections.filter((b) => b.kind === "helix")) {
      const ids = topicIds(s.sectionId);
      const slot = (s.band!.y1 - s.band!.y0) / (ids.length + 1);
      ids.forEach((id, i) => {
        const last = Math.max(Z.nodes[id].y, ...Object.values(Z.nodes).filter((p) => p.topic === id).map((p) => p.y));
        const limit = i + 1 < ids.length ? Z.nodes[ids[i + 1]].y - slot / 2 : s.top + s.height;
        expect(last + T.chainStep / 2).toBeLessThanOrEqual(limit + 0.01);
      });
    }
    // the cloud's branches end before the first helix topic's slot
    const firstSlotTop = Z.sections[1].top + ((1 - T.bandFraction) / 2) * Z.sections[1].baseHeight;
    for (const id of under("M")) if (Z.nodes[id] && Z.nodes[id].kind !== "topic") expect(Z.nodes[id].y + T.chainStep / 2).toBeLessThanOrEqual(firstSlotTop + 0.01);
  });

  it("keeps every label clear of the others and of the strands, everything unfolded", () => {
    const Z = run({ unfolded: lectureParents() });
    const labels = Object.values(Z.nodes).map((p) => ({ id: p.id, b: p.label }));
    const clash: string[] = [];
    for (let i = 0; i < labels.length; i++)
      for (let j = i + 1; j < labels.length; j++) if (boxesOverlap(labels[i].b, labels[j].b)) clash.push(`${labels[i].id}/${labels[j].id}`);
    expect(clash).toEqual([]);
    const pts = (d: string) => d.replace(/[ML]/g, "").trim().split(/\s+/).map(Number);
    const hits: string[] = [];
    for (const d of [Z.strands.a, Z.strands.b]) {
      const v = pts(d);
      for (let i = 0; i + 3 < v.length; i += 2) {
        const seg: Box = { x0: Math.min(v[i], v[i + 2]), y0: Math.min(v[i + 1], v[i + 3]), x1: Math.max(v[i], v[i + 2]), y1: Math.max(v[i + 1], v[i + 3]) };
        for (const l of labels) if (boxesOverlap(seg, l.b)) hits.push(l.id);
      }
    }
    expect([...new Set(hits)]).toEqual([]);
  });

  it("never lets a hover branch drop over another topic's circle or name (owner)", () => {
    const topics = Object.values(m.nodes).filter((n) => n.type === "topic" && n.children.length).map((n) => n.id);
    const clash: string[] = [];
    for (const a of topics) {
      // the topic hovered, and each of its subtopics hovered (its lectures previewed too)
      const previews = [undefined, ...m.nodes[a].children.filter((c) => m.nodes[c].type === "subtopic")];
      for (const sub of previews) {
        const P = run({ subtopicsShown: [a], subtopicsPreview: [a], preview: sub ? [sub] : undefined });
        const branch = Object.values(P.nodes).filter((p) => p.topic === a && p.kind !== "topic");
        for (const t of topics) {
          if (t === a) continue;
          const o = P.nodes[t];
          const boxes: Box[] = [{ x0: o.x - o.r, y0: o.y - o.r, x1: o.x + o.r, y1: o.y + o.r }, o.label];
          for (const b of branch) if (boxes.some((x) => boxesOverlap(x, { x0: b.x - b.r, y0: b.y - b.r, x1: b.x + b.r, y1: b.y + b.r }) || boxesOverlap(x, b.label))) clash.push(`${b.id}/${t}`);
        }
      }
    }
    expect([...new Set(clash)]).toEqual([]);
  });

  it("keeps a strand's sample count fixed so growth animates", () => {
    const U = run({ unfolded: ["N5b"] });
    const count = (d: string) => d.split("L ").length;
    expect(count(L.strands.a)).toBe(count(U.strands.a));
    expect(R.strands.a.startsWith(`M ${R.cx.toFixed(1)} ${T.helixTop.toFixed(1)}`)).toBe(true);
  });

  it("applies map.json overrides to a node and keeps its column at the same distance", () => {
    const O = run({ overrides: { N5: { x: 1000, y: 999 } } });
    expect(O.nodes.N5.x).toBe(1000);
    expect(O.nodes.N5.y).toBe(999);
    expect(O.nodes.N5a.y).toBe(999);
    expect(O.nodes.N5a.x).toBeCloseTo(1000 + O.nodes.N5.side * (colOffset - T.amplitude));
    expect(O.nodes.N5.label.y0).toBe(999 - TOPIC_LABEL_H / 2);
  });
});
