/**
 * Helix layout (SPEC §6): a port of design/reference/helix-layout.js, with the
 * v1.2 rhythm and columns. Pure functions, no DOM. Coordinates are map units,
 * computed left-to-right (the map is RTL but the geometry is plain x/y).
 *
 * - A section's height grows with its topic count; its topics sit in the middle
 *   band (bandFraction of the height), one slot each, and the slot nearest the
 *   middle is kept free for the section's name (the lettering slot).
 * - A topic's branch (subtopics, then lectures where shown) hangs in an outer
 *   column on the topic's side, past the widest topic name (owner: a branch
 *   must never drop over the other topics), one row per node, chainStep apart,
 *   in depth-first order. The first row is on the topic's own row, joined to
 *   it by a straight link.
 * - A subtopic that only repeats its parent's name (isTransparent) is skipped:
 *   its lectures hang from the parent.
 * - Unfolded branches grow the section so a branch ends before the next topic's
 *   slot; a hover preview (`transient`) never grows anything.
 * - Every placed node carries the box where its label is drawn and a smaller
 *   hover box, so the renderer, the hover logic and the connection chips agree.
 */
import type { PageNode, Section } from "@/content/types";
import { isTransparent } from "@/content/tree";
import type { GardenDrawing } from "./garden";

export interface HelixTokens {
  mapWidth: number;
  amplitude: number;
  /** the minimum section height */
  sectionHeight: number;
  perTopic: number;
  sectionBase: number;
  bandFraction: number;
  helixTop: number;
  cloudY: number;
  cloudRx: number;
  cloudRy: number;
  cloudSpacing: number;
  columnGap: number;
  chainStep: number;
  countOffset: number;
  groundGap: number;
  ground: { figures: number; figureHeight: number; figureSpacing: number; captionOffset: number; bottom: number };
}

export interface NodeTokens {
  topicDiameter: number;
  subtopicDiameter: number;
  subSubtopicDiameter: number;
  lectureDiameter: number;
  topicLabelWidth: number;
  /** hover box beside a column circle */
  subLabelWidth: number;
  /** how wide a column label's text may run */
  columnLabelWidth: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export type NodeKind = "topic" | "subtopic" | "lecture";

export interface PlacedNode {
  id: string;
  kind: NodeKind;
  /** 0 topic, 1 subtopic, 2+ deeper; a lecture is its visible parent's level + 1 */
  level: number;
  x: number;
  y: number;
  r: number;
  /** +1 when the node's outer side is the right, -1 the left */
  side: 1 | -1;
  sectionId: string;
  color: string;
  /** the helix topic this node hangs from (itself for a topic) */
  topic: string;
  /** where the label is drawn: beside the circle on the outer side, or above it (a topic on the road, SPEC §15.2) */
  label: Box;
  /** a road topic's count in words, under the road (SPEC §15.2 step 2) */
  under?: Box;
  /** what counts as hovering this node: the circle and a narrow strip beside it */
  hit: Box;
  labelPos: "side" | "above" | "below";
  /** column nodes: row in the branch, 0 first (staggered animation) */
  row?: number;
  /** a hover preview: drawn, never grows the section */
  transient?: boolean;
  /** a node on the garden's path (SPEC §16.2): a subtopic, or a direct lecture drawn as a dot */
  onPath?: boolean;
  /** a lecture in a garden list whose names wrap to two lines (SPEC §16 follow-up) */
  wrap?: boolean;
}

export interface Rung {
  id: string;
  y: number;
  x1: number;
  x2: number;
  sectionId: string;
  color: string;
}

export interface Chain {
  /** path: cloud topic to topic; link: topic to its column; column: down the column */
  kind: "path" | "link" | "column";
  /** drawn with an arrowhead at its end (the road's columns, SPEC §15.2 step 3) */
  arrow?: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  sectionId: string;
  color: string;
  /** the branch's topic (link and column) */
  topic?: string;
  transient?: boolean;
}

export interface SectionBand {
  sectionId: string;
  title: string;
  color: string;
  kind: "helix" | "cloud" | "line" | "garden";
  top: number;
  height: number;
  /** height before any branch grew it */
  baseHeight: number;
  /** +1 / -1: which way the strands swing in this section */
  sign: 1 | -1;
  lectureCount: number;
  /** the big chalk name (helix), in the lettering slot */
  label: { x: number; y: number } | null;
  /** the lecture count as plain text under the name (helix) */
  count: { x: number; y: number } | null;
  /** the cloud's name pill above its ellipse */
  pill: { x: number; y: number } | null;
  /** the topic band [y0, y1] of the base height, before growth (helix) */
  band: { y0: number; y1: number } | null;
  /** a garden area's frame (SPEC §16.2 step 1) */
  frame?: Box;
  /** a garden area's place in the map, 1 first */
  order?: number;
}

export interface Figure {
  x: number;
  headY: number;
  r: number;
  path: string;
}

export interface Ground {
  y: number;
  x1: number;
  x2: number;
  caption: { x: number; y: number };
  figures: Figure[];
}

export interface HelixLayout {
  nodes: Record<string, PlacedNode>;
  rungs: Rung[];
  chains: Chain[];
  sections: SectionBand[];
  /** SVG path data of the two strands */
  strands: { a: string; b: string };
  cloud: { cx: number; cy: number; rx: number; ry: number } | null;
  cloudLink: { x1: number; y1: number; x2: number; y2: number } | null;
  ground: Ground;
  /** the helix's own width (tokens.helix.mapWidth) */
  width: number;
  height: number;
  cx: number;
  /** horizontal extent of everything drawn, columns and labels included */
  bounds: { minX: number; maxX: number };
  /** x of the outer column on each side */
  columns: { left: number; right: number };
  /** the road layout's chalk road, trail and house (SPEC §15.2); absent on the helix */
  road?: RoadDrawing;
  /** the garden layout's path and garden (SPEC §16.2); absent on the helix and the road */
  garden?: GardenDrawing;
}

export interface RoadDrawing {
  /** the two wobbly chalk edges (SVG path data) and the dashed centre line */
  edges: [string, string];
  centre: { x1: number; x2: number; y: number };
  /** the dotted trail: the edges narrowing to the house */
  trail: [string, string];
  /** the house's centre on the ground, and its scale from design/reference/line-house.svg */
  house: { x: number; y: number; scale: number };
  figures: Figure[];
}

export interface HelixInput {
  nodes: Record<string, PageNode>;
  sections: Section[];
  overrides?: Record<string, { x: number; y: number }>;
  /** nodes whose lectures are shown and make room (grow the section) */
  unfolded?: Iterable<string>;
  /** nodes whose lectures are shown as a preview, without growing anything */
  preview?: Iterable<string>;
  /**
   * topics whose branch is drawn (any id resolves to its topic);
   * omitted → every topic shows its branch, empty → none (owner: hidden until hovered)
   */
  subtopicsShown?: Iterable<string>;
  /** topics whose branch is a hover preview (never grows, slides in) */
  subtopicsPreview?: Iterable<string>;
  tokens: HelixTokens;
  node: NodeTokens;
}

/** height of a topic label beside its circle (2 lines) */
export const TOPIC_LABEL_H = 54;
/** height of a column label beside its circle (2 lines) */
export const COLUMN_LABEL_H = 48;
const LABEL_GAP = 8;
/** fixed number of samples per section so the strand paths keep their shape across growth */
const SAMPLES_PER_SECTION = 50;

/** coordinates are rounded so server and client render identical strings (hydration) */
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const byOrder = (nodes: Record<string, PageNode>) => (a: string, b: string) => nodes[a].order - nodes[b].order || a.localeCompare(b);

/** A1: a section's height before growth. */
export function sectionBaseHeight(topicCount: number, T: Pick<HelixTokens, "sectionHeight" | "perTopic" | "sectionBase">): number {
  return Math.max(T.sectionHeight, T.perTopic * topicCount + T.sectionBase);
}

/**
 * A2: the slots of a section of height H starting at `top`: k + 1 equal slots
 * in the middle band, the one nearest the middle for the name (the first of
 * two equally near), the others for the topics in order.
 */
export function sectionSlots(top: number, H: number, k: number, bandFraction: number): { centres: number[]; lettering: number; slot: number; band: { y0: number; y1: number } } {
  const y0 = top + ((1 - bandFraction) / 2) * H;
  const y1 = top + ((1 + bandFraction) / 2) * H;
  const slot = (y1 - y0) / (k + 1);
  const centres = Array.from({ length: k + 1 }, (_, i) => y0 + (i + 0.5) * slot);
  const mid = top + H / 2;
  let lettering = 0;
  centres.forEach((c, i) => {
    if (Math.abs(c - mid) < Math.abs(centres[lettering] - mid) - 1e-9) lettering = i;
  });
  return { centres, lettering, slot, band: { y0, y1 } };
}

interface Row {
  id: string;
  kind: "subtopic" | "lecture";
  level: number;
  transient: boolean;
}

export function layoutHelix(input: HelixInput): HelixLayout {
  const { nodes, tokens: T, node: N } = input;
  const cx = T.mapWidth / 2;
  // the column stands clear of every topic circle and name: strand + circle + name box + gap
  const colOffset = T.amplitude + N.topicDiameter / 2 + LABEL_GAP + N.topicLabelWidth + T.columnGap;
  const overrides = input.overrides ?? {};
  const unfolded = new Set(input.unfolded ?? []);
  const preview = new Set(input.preview ?? []);
  for (const id of unfolded) preview.delete(id);
  const topicOfId = (id: string): string => {
    const n = nodes[id];
    if (!n || n.type === "topic") return id;
    for (let i = n.ancestors.length - 1; i >= 0; i--) if (nodes[n.ancestors[i]]?.type === "topic") return n.ancestors[i];
    return id;
  };
  const branchesShown = input.subtopicsShown === undefined ? null : new Set([...input.subtopicsShown].map(topicOfId));
  const branchesPreview = new Set([...(input.subtopicsPreview ?? [])].map(topicOfId));
  const showsBranch = (topicId: string) => !branchesShown || branchesShown.has(topicId);

  const placed: Record<string, PlacedNode> = {};
  const rungs: Rung[] = [];
  const chains: Chain[] = [];
  const bands: SectionBand[] = [];
  const colorOf = (s: Section) => s.color || nodes[s.id]?.color || "#999";
  const sorted = (ids: string[]) => [...ids].sort(byOrder(nodes));

  const ordered = [...input.sections].sort((a, b) => a.order - b.order).filter((s) => nodes[s.id]);
  const clouds = ordered.filter((s) => s.shape === "cloud");
  const helixSecs = ordered.filter((s) => s.shape !== "cloud");
  const topicsOf = (sec: Section) => sorted(nodes[sec.id].children.filter((c) => nodes[c]?.type === "topic"));

  const radiusFor = (kind: NodeKind, level: number) =>
    (kind === "topic" ? N.topicDiameter : kind === "lecture" ? N.lectureDiameter : level === 1 ? N.subtopicDiameter : N.subSubtopicDiameter) / 2;

  /** A3/A4: the rows of a topic's branch, depth first; [] when the branch is hidden. */
  function branchRows(topicId: string): Row[] {
    if (!showsBranch(topicId)) return [];
    const branchTransient = branchesPreview.has(topicId);
    const rows: Row[] = [];
    const walk = (pid: string, level: number, viaTransparent: boolean) => {
      for (const c of sorted(nodes[pid].children)) {
        const n = nodes[c];
        if (!n) continue;
        if (n.type === "lecture") {
          const grown = unfolded.has(pid);
          if (!(viaTransparent || grown || preview.has(pid))) continue;
          rows.push({ id: c, kind: "lecture", level, transient: branchTransient || !grown });
        } else if (n.type === "subtopic") {
          if (isTransparent(n, nodes)) {
            walk(c, level, true);
            continue;
          }
          rows.push({ id: c, kind: "subtopic", level, transient: branchTransient });
          walk(c, level + 1, false);
        }
      }
    };
    walk(topicId, 1, false);
    return rows;
  }
  const grownRows = (rows: Row[]) => rows.filter((r) => !r.transient).length;
  /** how far below a topic its grown rows reach (the first row is on the topic's row; the last row's half step included) */
  const reach = (rows: Row[]) => (grownRows(rows) > 0 ? (grownRows(rows) - 0.5) * T.chainStep : 0);

  function placeTopic(id: string, x: number, y: number, side: 1 | -1, sectionId: string, color: string): PlacedNode {
    const o = overrides[id];
    const px = r3(o ? o.x : x);
    const py = r3(o ? o.y : y);
    const r = radiusFor("topic", 0);
    const w = N.topicLabelWidth;
    const x0 = side > 0 ? px + r + LABEL_GAP : px - r - LABEL_GAP - w;
    const label: Box = { x0, y0: py - TOPIC_LABEL_H / 2, x1: x0 + w, y1: py + TOPIC_LABEL_H / 2 };
    const p: PlacedNode = { id, kind: "topic", level: 0, x: px, y: py, r, side, sectionId, color, topic: id, label, hit: label, labelPos: "side" };
    placed[id] = p;
    return p;
  }

  /** Hangs a placed topic's branch in its outer column. */
  function placeBranch(p: PlacedNode, rows: Row[]) {
    if (!rows.length) return;
    const side = p.side;
    // the column keeps its distance from the strand when the topic is dragged
    const colX = r3(overrides[p.id] ? p.x + side * (colOffset - T.amplitude) : cx + side * colOffset);
    const branchTransient = rows.every((r) => r.transient) || undefined;
    let lastY = p.y;
    rows.forEach((row, j) => {
      const o = overrides[row.id];
      const x = r3(o ? o.x : colX);
      const y = r3(o ? o.y : p.y + j * T.chainStep);
      const r = radiusFor(row.kind, row.level);
      const w = N.columnLabelWidth;
      const x0 = side > 0 ? x + r + LABEL_GAP : x - r - LABEL_GAP - w;
      const label: Box = { x0, y0: y - COLUMN_LABEL_H / 2, x1: x0 + w, y1: y + COLUMN_LABEL_H / 2 };
      const hw = N.subLabelWidth;
      const hit: Box = side > 0 ? { x0: x - r, y0: y - T.chainStep / 2, x1: x + r + LABEL_GAP + hw, y1: y + T.chainStep / 2 } : { x0: x - r - LABEL_GAP - hw, y0: y - T.chainStep / 2, x1: x + r, y1: y + T.chainStep / 2 };
      placed[row.id] = { id: row.id, kind: row.kind, level: row.level, x, y, r, side, sectionId: p.sectionId, color: p.color, topic: p.id, label, hit, labelPos: "side", row: j, transient: row.transient || undefined };
      lastY = y;
    });
    chains.push({ kind: "link", x1: r3(p.x + side * (p.r + 1)), y1: p.y, x2: colX, y2: p.y, sectionId: p.sectionId, color: p.color, topic: p.id, transient: branchTransient });
    chains.push({ kind: "column", x1: colX, y1: p.y, x2: colX, y2: lastY, sectionId: p.sectionId, color: p.color, topic: p.id, transient: branchTransient });
  }

  // ---- cloud sections: horizontal, inside an ellipse above the helix
  let cloud: HelixLayout["cloud"] = null;
  let cloudReach = 0;
  for (const sec of clouds) {
    const color = colorOf(sec);
    const topics = topicsOf(sec);
    const total = (topics.length - 1) * T.cloudSpacing;
    let prev: PlacedNode | null = null;
    topics.forEach((id, i) => {
      const x = cx + total / 2 - i * T.cloudSpacing; // right-to-left
      const p = placeTopic(id, x, T.cloudY, x >= cx ? 1 : -1, sec.id, color);
      if (prev) chains.push({ kind: "path", x1: prev.x - prev.r + 1, y1: T.cloudY, x2: p.x + p.r + 1, y2: T.cloudY, sectionId: sec.id, color });
      const rows = branchRows(id);
      placeBranch(p, rows);
      cloudReach = Math.max(cloudReach, p.y + reach(rows));
      prev = p;
    });
    cloud = { cx, cy: T.cloudY, rx: T.cloudRx, ry: T.cloudRy };
    bands.push({
      sectionId: sec.id,
      title: sec.title,
      color,
      kind: "cloud",
      top: T.cloudY - T.cloudRy,
      height: T.cloudRy * 2,
      baseHeight: T.cloudRy * 2,
      sign: 1,
      lectureCount: nodes[sec.id].lectureCount,
      label: null,
      count: null,
      pill: { x: cx, y: T.cloudY - T.cloudRy - 10 },
      band: null,
    });
  }

  // an unfolded cloud branch pushes the whole helix down, so it ends before the first topic's slot
  let top = T.helixTop;
  if (helixSecs.length && cloudReach) {
    const first = helixSecs[0];
    const k0 = topicsOf(first).length;
    const firstSlotTop = sectionSlots(top, sectionBaseHeight(k0, T), k0, T.bandFraction).band.y0;
    top += Math.max(0, cloudReach - firstSlotTop);
  }
  const helixTop = top;

  // ---- helix sections: each one half-wave
  helixSecs.forEach((sec, s) => {
    const sign: 1 | -1 = s % 2 === 0 ? 1 : -1;
    const color = colorOf(sec);
    const topics = topicsOf(sec);
    const k = topics.length;
    const H0 = sectionBaseHeight(k, T);
    const slots = sectionSlots(top, H0, k, T.bandFraction);
    const topicSlots = slots.centres.map((_, i) => i).filter((i) => i !== slots.lettering);
    const rowsOf = topics.map(branchRows);
    // y positions with growth: each unfolded branch pushes everything after it down
    // until it ends before the next topic's slot (or the section's end)
    let push = 0;
    let letteringY = slots.centres[slots.lettering];
    const ys: number[] = [];
    let t = 0;
    for (let i = 0; i < slots.centres.length; i++) {
      if (i === slots.lettering) {
        letteringY = slots.centres[i] + push;
        continue;
      }
      const y = slots.centres[i] + push;
      ys.push(y);
      const next = t + 1 < k ? slots.centres[topicSlots[t + 1]] + push - slots.slot / 2 : top + H0 + push;
      push += Math.max(0, y + reach(rowsOf[t]) - next);
      t++;
    }
    const H = H0 + push;
    const strand = (y: number, which: 1 | -1) => cx + which * sign * T.amplitude * Math.sin((Math.PI * (y - top)) / H);
    topics.forEach((id, i) => {
      const which: 1 | -1 = i % 2 === 0 ? 1 : -1;
      const x = strand(ys[i], which);
      const p = placeTopic(id, x, ys[i], x >= cx ? 1 : -1, sec.id, color);
      rungs.push({ id, y: p.y, x1: r3(strand(p.y, 1)), x2: r3(strand(p.y, -1)), sectionId: sec.id, color });
      placeBranch(p, rowsOf[i]);
    });
    const ly = r3(letteringY);
    bands.push({
      sectionId: sec.id,
      title: sec.title,
      color,
      kind: "helix",
      top,
      height: H,
      baseHeight: H0,
      sign,
      lectureCount: nodes[sec.id].lectureCount,
      label: { x: cx, y: ly },
      count: { x: cx, y: r3(ly + T.countOffset) },
      pill: null,
      band: slots.band,
    });
    top += H;
  });
  const helixBottom = top;

  // ---- strands, sampled with a fixed count per section
  const sample = (which: 1 | -1) => {
    let d = "";
    for (const b of bands) {
      if (b.kind !== "helix") continue;
      for (let i = 0; i <= SAMPLES_PER_SECTION; i++) {
        const y = b.top + (b.height * i) / SAMPLES_PER_SECTION;
        const x = cx + which * b.sign * T.amplitude * Math.sin((Math.PI * (y - b.top)) / b.height);
        d += (d ? "L " : "M ") + x.toFixed(1) + " " + y.toFixed(1) + " ";
      }
    }
    return d.trim();
  };
  const strands = helixSecs.length ? { a: sample(1), b: sample(-1) } : { a: "", b: "" };

  // ---- ground: a row of equal figures centred under the last section (A5)
  const G = T.ground;
  const groundY = helixBottom + T.groundGap;
  const half = ((G.figures - 1) * G.figureSpacing) / 2;
  const ground: Ground = {
    y: groundY,
    x1: cx - half - G.figureSpacing,
    x2: cx + half + G.figureSpacing,
    caption: { x: cx, y: groundY + G.captionOffset },
    figures: groundFigures(groundY, cx, G),
  };

  let minX = Math.min(cx - T.amplitude - 10, ground.x1, cloud ? cx - T.cloudRx : cx);
  let maxX = Math.max(cx + T.amplitude + 10, ground.x2, cloud ? cx + T.cloudRx : cx);
  for (const p of Object.values(placed)) {
    minX = Math.min(minX, p.x - p.r, p.label.x0);
    maxX = Math.max(maxX, p.x + p.r, p.label.x1);
  }

  return {
    nodes: placed,
    rungs,
    chains,
    sections: bands,
    strands,
    cloud,
    cloudLink: cloud && helixSecs.length ? { x1: cx, y1: cloud.cy + cloud.ry, x2: cx, y2: helixTop } : null,
    ground,
    width: T.mapWidth,
    height: groundY + G.bottom,
    cx,
    bounds: { minX, maxX },
    columns: { left: cx - colOffset, right: cx + colOffset },
  };
}

/** the circle alone, in map units */
export function circleBox(p: PlacedNode): Box {
  return { x0: p.x - p.r, y0: p.y - p.r, x1: p.x + p.r, y1: p.y + p.r };
}

/** circle plus label */
export function hitBox(p: PlacedNode): Box {
  const c = circleBox(p);
  const h = p.hit;
  return { x0: Math.min(c.x0, h.x0), y0: Math.min(c.y0, h.y0), x1: Math.max(c.x1, h.x1), y1: Math.max(c.y1, h.y1) };
}

export function boxesOverlap(a: Box, b: Box, pad = 0): boolean {
  return a.x0 - pad < b.x1 && a.x1 + pad > b.x0 && a.y0 - pad < b.y1 && a.y1 + pad > b.y0;
}

/**
 * Chalk stick figures for the ground (A5): all the same height, evenly spaced,
 * centred on cx (replaced by design/watermark.* when the owner provides one).
 */
export function groundFigures(groundY: number, cx: number, G: { figures: number; figureHeight: number; figureSpacing: number }): Figure[] {
  const h = G.figureHeight;
  const r = h * 0.13;
  const f = (n: number) => n.toFixed(1);
  return Array.from({ length: G.figures }, (_, i) => {
    const x = cx + (i - (G.figures - 1) / 2) * G.figureSpacing;
    const hy = groundY - h + r;
    const neck = hy + r;
    const hip = groundY - h * 0.42;
    const leg = h * 0.17;
    const arm = h * 0.22;
    const shoulder = neck + h * 0.12;
    return {
      x,
      headY: hy,
      r,
      path: `M ${f(x)} ${f(neck)} L ${f(x)} ${f(hip)} M ${f(x)} ${f(hip)} L ${f(x - leg)} ${f(groundY)} M ${f(x)} ${f(hip)} L ${f(x + leg)} ${f(groundY)} M ${f(x)} ${f(shoulder)} L ${f(x - arm)} ${f(shoulder + h * 0.3)} M ${f(x)} ${f(shoulder)} L ${f(x + arm)} ${f(shoulder + h * 0.3)}`,
    };
  });
}
