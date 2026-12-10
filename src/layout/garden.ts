/**
 * Garden layout (SPEC §16.2): the third map read top to bottom. Pure functions,
 * no DOM; same output type as the helix and the road, so the renderer, the
 * hover logic and the motion code draw it unchanged.
 *
 * - Areas: each section is a full-width framed band, stacked down the board,
 *   its name top-right and «order · count» top-left in a header strip.
 * - One path swings side to side through every area: every node on it (a
 *   section's `topic` pages and its direct lectures, in order) sits at
 *   centre ± amplitude, alternating sides over the whole map, one every step;
 *   consecutive nodes are joined by an S-curve with vertical tangents.
 * - An open node (unfolded or previewed) hangs its lectures on its outer side,
 *   under its name: the first lectureFirst under it, then every lectureStep.
 *   Everything below moves down by the list's height; nothing moves sideways.
 * - The path ends in the garden: it curves to the gate post of the drawing.
 */
import type { PageNode, Section } from "@/content/types";
import type { Box, Chain, HelixLayout, NodeTokens, PlacedNode, SectionBand } from "./helix";

export interface GardenTokens {
  width: number;
  margin: number;
  radius: number;
  header: number;
  top: number;
  firstOffset: number;
  bottomPad: number;
  gap: number;
  nameSize: number;
  countSize: number;
  labelSize: number;
  labelLines: number;
  labelWidth: number;
  amplitude: number;
  step: number;
  pathWidth: number;
  nodeDiameter: number;
  directDiameter: number;
  lectureFirst: number;
  lectureStep: number;
  lectureOffset: number;
  listPadding: number;
  charWidth: number;
  gardenHeight: number;
  phoneWidth: number;
  phoneAmplitude: number;
  phoneMargin: number;
  phoneLectureOffset: number;
  phoneLectureStep: number;
  segments: number;
}

export interface GardenInput {
  nodes: Record<string, PageNode>;
  sections: Section[];
  /** the open node (one at a time; any extra ids are open too) */
  unfolded?: Iterable<string>;
  /** a hovered node whose lectures show as a preview */
  preview?: Iterable<string>;
  tokens: GardenTokens;
  node: NodeTokens;
  /** a phone-sized screen: the narrow map (phoneWidth, phoneAmplitude) */
  narrow?: boolean;
  /** the garden drawing's gate post, in its own 1100-wide frame (GARDEN_GATE) */
  gate: { x: number; y: number };
  /** the width the garden drawing is authored for */
  sceneWidth?: number;
}

export interface GardenDrawing {
  /** the path's two chalk edges and its dashed centre line (SVG path data, a fixed number of points so a change can animate) */
  edges: [string, string];
  centre: string;
  /** the path's surface between the edges (a closed shape) */
  surface: string;
  /** the garden drawing: its top, the width it is drawn at */
  scene: { y: number; width: number };
  /** where the first area starts (the title and the start buttons sit above it) */
  top: number;
}

const LABEL_GAP = 8;
const r3 = (n: number) => Math.round(n * 1000) / 1000;
const r1 = (n: number) => Math.round(n * 10) / 10;
const byOrder = (nodes: Record<string, PageNode>) => (a: string, b: string) => nodes[a].order - nodes[b].order || a.localeCompare(b);

/** The nodes on the path of one area, in order: its topic pages and its direct lectures. */
export function gardenPath(sectionId: string, nodes: Record<string, PageNode>): string[] {
  return [...(nodes[sectionId]?.children ?? [])].filter((c) => nodes[c]?.type === "topic" || nodes[c]?.type === "subtopic" || nodes[c]?.type === "lecture").sort(byOrder(nodes));
}

/** The lectures a path node hangs when open (a direct lecture hangs none). */
export function gardenList(id: string, nodes: Record<string, PageNode>): string[] {
  const n = nodes[id];
  if (!n || n.type === "lecture") return [];
  return n.children.filter((c) => nodes[c]?.type === "lecture").sort(byOrder(nodes));
}

/** The path node a page sits on or hangs from (itself for a path node; null for root and sections). */
export function gardenHolder(id: string, nodes: Record<string, PageNode>): string | null {
  const n = nodes[id];
  if (!n || n.type === "root" || n.type === "section") return null;
  if (n.type === "lecture" && n.parent && nodes[n.parent]?.type !== "section") return n.parent;
  return id;
}

/**
 * The open-state rule of the garden (one open node at a time): toggling `id`
 * closes it when open, else opens it alone. A lecture toggles its holder.
 */
export function gardenToggle(prev: Set<string>, id: string, nodes: Record<string, PageNode>): Set<string> {
  const holder = gardenHolder(id, nodes) ?? id;
  if (prev.has(holder)) return new Set();
  return gardenList(holder, nodes).length ? new Set([holder]) : new Set();
}

/** The name drawn beside a path node: a direct lecture's short name on the path (`pathTitle`), else its title. */
export function gardenName(n: PageNode): string {
  const short = n.frontmatter?.pathTitle;
  return typeof short === "string" && short.trim() ? short.trim() : n.title;
}

/**
 * A lecture's name in an open list on the path: its number in the course (its badge when it has one),
 * then its title without the area's name in front ("جهالات ومخادعات ومغالطات 06 · حول الطفل والطفولة 01"
 * → "١٠ | حول الطفل والطفولة 01", as in the mockup); the full label stays in the tooltip.
 */
export function gardenLectureTitle(n: PageNode, nodes: Record<string, PageNode>): string {
  const area = n.ancestors.map((a) => nodes[a]).find((a) => a?.type === "section");
  let title = n.title;
  if (area && title.startsWith(area.title)) {
    const cut = title.indexOf(" · ");
    if (cut > 0) title = title.slice(cut + 3);
  }
  const number = n.badge || (n.courseNumber != null ? String(n.courseNumber).padStart(2, "0") : null);
  return number ? `${number} | ${title}` : title;
}

/** A name's width on one line, estimated from its length (Tajawal at `size`, charWidth em a character). */
export function gardenTextWidth(text: string, size: number, charWidth: number): number {
  return text.length * size * charWidth;
}

/** Whether an open list's names need two lines: any of them wider than `room`. */
export function gardenListWraps(list: string[], room: number, nodes: Record<string, PageNode>, T: Pick<GardenTokens, "labelSize" | "charWidth">): boolean {
  return list.some((id) => nodes[id] && gardenTextWidth(gardenLectureTitle(nodes[id], nodes), T.labelSize, T.charWidth) > room);
}

/** points of the cubic from p to q with vertical tangents at both ends, `n` samples after p */
function sCurve(p: { x: number; y: number }, q: { x: number; y: number }, n: number): { x: number; y: number; tx: number; ty: number }[] {
  const h = (q.y - p.y) / 2;
  const c1 = { x: p.x, y: p.y + h };
  const c2 = { x: q.x, y: q.y - h };
  const out = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    const x = u * u * u * p.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * q.x;
    const y = u * u * u * p.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * q.y;
    const tx = 3 * u * u * (c1.x - p.x) + 6 * u * t * (c2.x - c1.x) + 3 * t * t * (q.x - c2.x);
    const ty = 3 * u * u * (c1.y - p.y) + 6 * u * t * (c2.y - c1.y) + 3 * t * t * (q.y - c2.y);
    out.push({ x, y, tx, ty });
  }
  return out;
}

export function layoutGarden(input: GardenInput): HelixLayout {
  const { nodes, tokens: T, node: N } = input;
  const width = input.narrow ? T.phoneWidth : T.width;
  const amp = input.narrow ? T.phoneAmplitude : T.amplitude;
  const margin = input.narrow ? T.phoneMargin : T.margin;
  const lectureOffset = input.narrow ? T.phoneLectureOffset : T.lectureOffset;
  const cx = width / 2;
  const open = new Set([...(input.unfolded ?? [])]);
  const preview = new Set([...(input.preview ?? [])].filter((id) => !open.has(id)));
  const sections = [...input.sections].sort((a, b) => a.order - b.order).filter((s) => nodes[s.id]);
  const labelH = T.labelLines * T.labelSize * 1.25 + 4;
  const frameX0 = margin;
  const frameX1 = width - margin;
  // a name runs from beside its circle to near the frame's edge, at most labelWidth
  const labelRoom = Math.min(T.labelWidth, frameX1 - 16 - (cx + amp + T.nodeDiameter / 2 + LABEL_GAP));

  const placed: Record<string, PlacedNode> = {};
  const chains: Chain[] = [];
  const bands: SectionBand[] = [];
  const pathPoints: { x: number; y: number }[] = [{ x: cx, y: T.top - 40 }];
  let y = T.top;
  let g = 0;
  let minX = 0;
  let maxX = width;

  sections.forEach((sec, si) => {
    const color = nodes[sec.id].color || sec.color;
    const frameTop = y;
    let ny = y + T.firstOffset;
    let last = ny;
    const ids = gardenPath(sec.id, nodes);
    ids.forEach((id, j) => {
      const n = nodes[id];
      const side: 1 | -1 = g % 2 === 0 ? 1 : -1;
      g++;
      const x = cx + side * amp;
      const direct = n.type === "lecture";
      const r = (direct ? T.directDiameter : T.nodeDiameter) / 2;
      const lx0 = side > 0 ? x + r + LABEL_GAP : x - r - LABEL_GAP - labelRoom;
      const label: Box = { x0: r3(lx0), y0: r3(ny - labelH / 2), x1: r3(lx0 + labelRoom), y1: r3(ny + labelH / 2) };
      const hit: Box = side > 0 ? { x0: r3(x - r), y0: r3(ny - T.step / 2), x1: r3(x + r + LABEL_GAP + labelRoom), y1: r3(ny + T.step / 2) } : { x0: r3(x - r - LABEL_GAP - labelRoom), y0: r3(ny - T.step / 2), x1: r3(x + r), y1: r3(ny + T.step / 2) };
      placed[id] = { id, kind: direct ? "lecture" : "topic", level: 0, x: r3(x), y: r3(ny), r, side, sectionId: sec.id, color, topic: id, label, hit, labelPos: "side", onPath: true };
      pathPoints.push({ x, y: ny });
      let bottom = ny;
      const shown = open.has(id) || preview.has(id);
      const list = shown ? gardenList(id, nodes) : [];
      if (list.length) {
        const transient = !open.has(id);
        const lx = x + side * lectureOffset;
        // a name has the room from its circle to the frame's inner edge; a list with a name too long for one line
        // wraps all its names to two lines, its rows further apart (SPEC §16 follow-up)
        const room = side > 0 ? frameX1 - T.listPadding - (lx + N.lectureDiameter / 2 + LABEL_GAP) : lx - N.lectureDiameter / 2 - LABEL_GAP - (frameX0 + T.listPadding);
        const wrap = gardenListWraps(list, room, nodes, T);
        const lectureStep = wrap ? T.phoneLectureStep : T.lectureStep;
        const lr = N.lectureDiameter / 2;
        list.forEach((lid, k) => {
          const ly = ny + T.lectureFirst + k * lectureStep;
          const tx0 = side > 0 ? lx + lr + LABEL_GAP : lx - lr - LABEL_GAP - room;
          const lab: Box = { x0: r3(tx0), y0: r3(ly - lectureStep / 2), x1: r3(tx0 + room), y1: r3(ly + lectureStep / 2) };
          const lhit: Box = side > 0 ? { x0: r3(lx - lr), y0: r3(ly - lectureStep / 2), x1: r3(lx + lr + LABEL_GAP + N.subLabelWidth), y1: r3(ly + lectureStep / 2) } : { x0: r3(lx - lr - LABEL_GAP - N.subLabelWidth), y0: r3(ly - lectureStep / 2), x1: r3(lx + lr), y1: r3(ly + lectureStep / 2) };
          placed[lid] = { id: lid, kind: "lecture", level: 1, x: r3(lx), y: r3(ly), r: lr, side, sectionId: sec.id, color, topic: id, label: lab, hit: lhit, labelPos: "side", row: k, transient: transient || undefined, wrap: wrap || undefined };
          minX = Math.min(minX, lab.x0);
          maxX = Math.max(maxX, lab.x1);
          bottom = ly;
        });
        chains.push({ kind: "column", x1: r3(lx), y1: r3(ny + r * 0.4), x2: r3(lx), y2: r3(bottom), sectionId: sec.id, color, topic: id, transient: transient || undefined });
      }
      last = bottom;
      if (j < ids.length - 1) ny = bottom + T.step;
    });
    const frameBottom = r3(last + T.bottomPad);
    bands.push({
      sectionId: sec.id,
      title: sec.title,
      color,
      kind: "garden",
      top: r3(frameTop),
      height: r3(frameBottom - frameTop),
      baseHeight: r3(frameBottom - frameTop),
      sign: 1,
      lectureCount: nodes[sec.id].lectureCount,
      label: { x: r3(frameX1 - 30), y: r3(frameTop + T.header / 2 + 4) },
      count: { x: r3(frameX0 + 30), y: r3(frameTop + T.header / 2 + 4) },
      pill: null,
      band: null,
      frame: { x0: frameX0, y0: r3(frameTop), x1: frameX1, y1: frameBottom },
      order: si + 1,
    });
    y = frameBottom + T.gap;
  });

  // the garden: the path curves out to the drawing's gate post
  const sceneTop = r3(y - T.gap + 10);
  const sceneW = input.sceneWidth ?? 1100;
  const scale = width / sceneW;
  const gate = { x: input.gate.x * scale, y: sceneTop + input.gate.y * scale };
  pathPoints.push(gate);

  // the path: S-curves between consecutive points, sampled the same number of times each, offset to both edges
  const samples: { x: number; y: number; tx: number; ty: number }[] = [{ ...pathPoints[0], tx: 0, ty: 1 }];
  for (let i = 1; i < pathPoints.length; i++) samples.push(...sCurve(pathPoints[i - 1], pathPoints[i], T.segments));
  const half = T.pathWidth / 2;
  const edge = (s: number) =>
    samples
      .map((p, i) => {
        const len = Math.hypot(p.tx, p.ty) || 1;
        // the normal points to the path's right (screen) for s = 1
        const x = p.x + (s * half * -p.ty) / len;
        const yy = p.y + (s * half * p.tx) / len;
        return `${i ? "L" : "M"} ${r1(x)} ${r1(yy)}`;
      })
      .join(" ");
  const centre = samples.map((p, i) => `${i ? "L" : "M"} ${r1(p.x)} ${r1(p.y)}`).join(" ");
  const a = edge(1);
  const b = edge(-1);
  const back = b
    .split(" L ")
    .map((s) => s.replace(/^M /, ""))
    .reverse()
    .join(" L ");
  const garden: GardenDrawing = { edges: [a, b], centre, surface: `${a} L ${back} Z`, scene: { y: sceneTop, width }, top: T.top };

  const height = r3(sceneTop + T.gardenHeight * scale + 20);
  return {
    nodes: placed,
    rungs: [],
    chains,
    sections: bands,
    strands: { a: "", b: "" },
    cloud: null,
    cloudLink: null,
    ground: { y: height, x1: 0, x2: width, caption: { x: cx, y: height }, figures: [] },
    width,
    height,
    cx: r3(cx),
    bounds: { minX: r3(minX), maxX: r3(maxX) },
    columns: { left: 0, right: width },
    garden,
  };
}
