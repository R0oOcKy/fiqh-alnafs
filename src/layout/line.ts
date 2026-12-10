/**
 * Road layout (SPEC §15.2 v1.5.1): the second map's topics fixed on one chalk
 * road, read right to left. Pure functions, no DOM; same output type as the
 * helix so the renderer, the hover logic and the motion code draw it unchanged.
 *
 * - Nothing on the road ever moves: topic i sits at mapWidth − margin − i ·
 *   topicSpacing on the road's centre line, whatever is open.
 * - One topic is open at a time (a hover preview first, else the last one
 *   opened). Its subtopics stand in one row under the road (owner's request),
 *   read right to left from under the topic: at lineY + columnFirst, every
 *   subSpacing, each name under its circle, thin arrows from the topic to the
 *   first and between consecutive items. A topic with lectures only lists them
 *   straight down under it instead.
 * - One subtopic in the row at a time opens its lectures as a list straight
 *   down under its name (an accordion), every lectureStep; nothing else moves.
 * - Overrides move topics along the road only (x).
 */
import type { PageNode, Section } from "@/content/types";
import { isTransparent } from "@/content/tree";
import { COLUMN_LABEL_H, groundFigures, type Box, type Chain, type HelixLayout, type NodeTokens, type PlacedNode, type RoadDrawing, type SectionBand } from "./helix";

export interface LineTokens {
  lineY: number;
  roadWidth: number;
  margin: number;
  topicSpacing: number;
  columnFirst: number;
  subStep: number;
  /** between the subtopics of an open topic's row */
  subSpacing: number;
  /** lines a subtopic's name may take under its circle */
  subLabelLines: number;
  subLabelSize: number;
  lectureStep: number;
  trailStart: number;
  trail: number;
  houseWidth: number;
  figures: number;
  figureSpacing: number;
  wobbleStep: number;
  wobble: number;
  topicLabelWidth: number;
  /** lines a topic's name may take above the road (the mockup's longest names take three) */
  topicLabelLines: number;
  countSize: number;
  countGap: number;
  bottom: number;
}

export interface LineInput {
  nodes: Record<string, PageNode>;
  sections: Section[];
  overrides?: Record<string, { x: number; y: number }>;
  /** topics and subtopics opened by the visitor (the last one of each kind wins) */
  unfolded?: Iterable<string>;
  /** a hovered subtopic whose list opens as a preview */
  preview?: Iterable<string>;
  /** topics whose column is drawn (any id resolves to its topic); omitted or empty → none */
  subtopicsShown?: Iterable<string>;
  /** the hovered topic, whose column is a preview */
  subtopicsPreview?: Iterable<string>;
  tokens: LineTokens;
  node: NodeTokens;
  /** stick figures beside the house: their height (tokens.helix.ground.figureHeight) */
  figureHeight: number;
  /** the core lectures' colour (tokens.color.gold) */
  gold: string;
  /** the topic names' size (tokens.font.size.nodeLabel, the helix's topic labels) */
  topicLabelSize: number;
}

/** the reference house (design/reference/line-house.svg): roof span and the y of its ground line */
export const HOUSE_SPAN = 270;
export const HOUSE_GROUND = 20;
const LABEL_GAP = 8;
/** gap between the trail's end, the figures and the house */
const HOUSE_GAP = 12;
/** how far the trail's upper edge stays above the ground where it meets the house */
const TRAIL_MOUTH = 14;

const r3 = (n: number) => Math.round(n * 1000) / 1000;
const byOrder = (nodes: Record<string, PageNode>) => (a: string, b: string) => nodes[a].order - nodes[b].order || a.localeCompare(b);

/** The topic a node hangs from (itself for a topic). */
function topicOfId(nodes: Record<string, PageNode>, id: string): string {
  const n = nodes[id];
  if (!n || n.type === "topic") return id;
  for (let i = n.ancestors.length - 1; i >= 0; i--) if (nodes[n.ancestors[i]]?.type === "topic") return n.ancestors[i];
  return id;
}

/** The road's width with nothing open: margin, the topics, the trail, the figures and the house, margin. */
export function lineWidth(topicCount: number, T: LineTokens): number {
  return T.margin + Math.max(0, topicCount - 1) * T.topicSpacing + T.trailStart + T.trail + houseReach(T) + T.margin;
}

/** from the trail's end to the house's far side */
function houseReach(T: LineTokens): number {
  return HOUSE_GAP + (T.figures - 1) * T.figureSpacing + HOUSE_GAP + T.houseWidth;
}

/** a fixed pseudo-random wobble in [-1, 1] (the same on server and client) */
function wobble(i: number, edge: number): number {
  const v = Math.sin(i * 12.9898 + edge * 78.233) * 43758.5453;
  return (v - Math.floor(v)) * 2 - 1;
}

/** a chalk edge from x1 to x2 (right to left) at y, a point every `step` moved up or down by up to `amp` */
function wobblyEdge(x1: number, x2: number, y: number, step: number, amp: number, edge: number): string {
  const n = Math.max(1, Math.round((x1 - x2) / step));
  let d = "";
  for (let i = 0; i <= n; i++) {
    const x = x1 - ((x1 - x2) * i) / n;
    const yy = i === 0 || i === n ? y : y + amp * wobble(i, edge);
    d += (d ? "L " : "M ") + x.toFixed(1) + " " + yy.toFixed(1) + " ";
  }
  return d.trim();
}

/**
 * The open-state rule of the road (one topic, one open list): toggling `id`
 * in `prev` gives the next set. Opening a topic closes any other topic;
 * opening a subtopic closes the other topics and its sibling lists and keeps
 * its topic open; closing a topic closes what was open under it.
 */
export function lineToggle(prev: Set<string>, id: string, nodes: Record<string, PageNode>): Set<string> {
  const topic = topicOfId(nodes, id);
  if (prev.has(id)) {
    const next = new Set(prev);
    next.delete(id);
    if (id === topic) for (const x of prev) if (topicOfId(nodes, x) === topic) next.delete(x);
    return next;
  }
  const next = new Set<string>();
  for (const x of prev) if (topicOfId(nodes, x) === topic && (x === topic || nodes[id]?.type === "topic")) next.add(x);
  next.add(topic);
  next.add(id);
  return next;
}

/**
 * A lecture's name on the road: its number in the course (its badge when it has
 * one, as in its circle; owner's request), then its title without its topic's
 * name in front ("بين الرجولة والأنوثة · فقه الرجولة 01" → "54 | فقه الرجولة 01",
 * as in the mockup); the full label stays in the tooltip.
 */
export function lineTitle(n: PageNode, nodes: Record<string, PageNode>): string {
  const topic = nodes[topicOfId(nodes, n.id)];
  const prefix = topic && topic.id !== n.id ? `${topic.title} · ` : null;
  const title = prefix && n.title.startsWith(prefix) ? n.title.slice(prefix.length) : n.title;
  const number = n.badge || (n.courseNumber != null ? String(n.courseNumber).padStart(2, "0") : null);
  return n.type === "lecture" && number ? `${number} | ${title}` : title;
}

/** What opens under a topic: its subtopics and direct lectures in order; a transparent subtopic gives its lectures instead. */
export function lineColumn(topicId: string, nodes: Record<string, PageNode>): string[] {
  const sorted = (ids: string[]) => [...ids].sort(byOrder(nodes));
  return sorted(nodes[topicId]?.children ?? []).flatMap((c) => {
    const n = nodes[c];
    if (!n || (n.type !== "subtopic" && n.type !== "lecture")) return [];
    return isTransparent(n, nodes) ? sorted(n.children.filter((x) => nodes[x]?.type === "lecture")) : [c];
  });
}

/** How far left of its topic an open topic's row reaches (0 for a topic with lectures only, which lists them under it). */
export function lineRowReach(topicId: string, nodes: Record<string, PageNode>, T: LineTokens): number {
  const column = lineColumn(topicId, nodes);
  return column.some((c) => nodes[c].type === "subtopic") ? (column.length - 1) * T.subSpacing : 0;
}

export function layoutLine(input: LineInput): HelixLayout {
  const { nodes, tokens: T, node: N } = input;
  const topicLabelH = T.topicLabelLines * input.topicLabelSize * 1.25 + 4;
  const overrides = input.overrides ?? {};
  const sorted = (ids: string[]) => [...ids].sort(byOrder(nodes));
  const sec = [...input.sections].sort((a, b) => a.order - b.order).find((s) => nodes[s.id]);
  const topics = sec ? sorted(nodes[sec.id].children.filter((c) => nodes[c]?.type === "topic")) : [];
  const width = lineWidth(topics.length, T);
  const y = T.lineY;
  const half = T.roadWidth / 2;

  // which topic is open: the hover preview first, else the last one shown
  const previewTopics = [...(input.subtopicsPreview ?? [])].map((id) => topicOfId(nodes, id)).filter((t) => topics.includes(t));
  const shownTopics = [...(input.subtopicsShown ?? [])].map((id) => topicOfId(nodes, id)).filter((t) => topics.includes(t));
  const openTopic = previewTopics[0] ?? shownTopics[shownTopics.length - 1] ?? null;
  const columnTransient = Boolean(openTopic && previewTopics[0] === openTopic);

  const column = openTopic ? lineColumn(openTopic, nodes) : [];

  // which subtopic's list is open: the hover preview first, else the last one opened
  const holds = (id: string) => nodes[id]?.type === "subtopic" && column.includes(id) && nodes[id].children.length > 0;
  const previews = [...(input.preview ?? [])].filter(holds);
  const opened = [...(input.unfolded ?? [])].filter(holds);
  const listId = previews[0] ?? opened[opened.length - 1] ?? null;
  const listTransient = columnTransient || Boolean(listId && !opened.includes(listId));

  const placed: Record<string, PlacedNode> = {};
  const chains: Chain[] = [];
  const color = sec?.color || "#999";
  const colorOf = (id: string) => nodes[id]?.color || color;
  const radius = (n: PageNode, level: number) =>
    (n.type === "topic" ? N.topicDiameter : n.type === "lecture" ? N.lectureDiameter : level === 1 ? N.subtopicDiameter : N.subSubtopicDiameter) / 2;

  /** a column item: circle on the column, name to its left (the helix's left column) */
  const columnNode = (id: string, kind: PlacedNode["kind"], level: number, x: number, cy: number, topic: string, tc: string, row: number, transient: boolean): PlacedNode => {
    const r = radius(nodes[id], level);
    const label: Box = { x0: r3(x - r - LABEL_GAP - N.columnLabelWidth), y0: r3(cy - COLUMN_LABEL_H / 2), x1: r3(x - r - LABEL_GAP), y1: r3(cy + COLUMN_LABEL_H / 2) };
    const step = kind === "lecture" && level > 1 ? T.lectureStep : T.subStep;
    const hit: Box = { x0: r3(x - r - LABEL_GAP - N.subLabelWidth), y0: r3(cy - step / 2), x1: r3(x + r), y1: r3(cy + step / 2) };
    const c = kind === "lecture" && nodes[id].core ? input.gold : tc;
    return { id, kind, level, x, y: cy, r, side: -1, sectionId: sec!.id, color: c, topic, label, hit, labelPos: "side", row, transient: transient || undefined };
  };

  topics.forEach((id, i) => {
    const o = overrides[id];
    const tx = r3(o ? o.x : width - T.margin - i * T.topicSpacing);
    const n = nodes[id];
    const r = radius(n, 0);
    const w = T.topicLabelWidth;
    const label: Box = { x0: r3(tx - w / 2), y0: r3(y - half - LABEL_GAP / 2 - topicLabelH), x1: r3(tx + w / 2), y1: r3(y - half - LABEL_GAP / 2) };
    const under: Box = { x0: r3(tx - w / 2), y0: r3(y + half + T.countGap), x1: r3(tx + w / 2), y1: r3(y + half + T.countGap + T.countSize * 1.6) };
    const hit: Box = { x0: label.x0, y0: label.y0, x1: label.x1, y1: under.y1 };
    const tc = colorOf(id);
    placed[id] = { id, kind: "topic", level: 0, x: tx, y, r, side: -1, sectionId: sec!.id, color: tc, topic: id, label, hit, under, labelPos: "above" };
    if (id !== openTopic) return;

    const link = (x1: number, y1: number, x2: number, y2: number) =>
      chains.push({ kind: "link", arrow: true, x1: r3(x1), y1: r3(y1), x2: r3(x2), y2: r3(y2), sectionId: sec!.id, color: tc, topic: id, transient: columnTransient || undefined });
    /** a list of lectures straight down from `top`, names to the left, a thin line along it */
    const list = (ids: string[], x: number, top: number, transient: boolean) => {
      ids.forEach((lid, k) => {
        placed[lid] = columnNode(lid, nodes[lid].type === "lecture" ? "lecture" : "subtopic", 2, x, r3(top + T.lectureStep / 2 + k * T.lectureStep), id, tc, k, transient);
      });
      return ids.length ? placed[ids[ids.length - 1]].y : top;
    };

    if (!column.some((c) => nodes[c].type === "subtopic")) {
      // lectures only: a list straight down under the topic
      const first = y + T.columnFirst - T.lectureStep / 2;
      const last = list(column, tx, first, columnTransient);
      if (column.length) {
        const p = placed[column[0]];
        link(tx, under.y1 + 3, tx, p.y - p.r - 3);
        if (column.length > 1) chains.push({ kind: "column", x1: tx, y1: r3(p.y + p.r + 3), x2: tx, y2: last, sectionId: sec!.id, color: tc, topic: id, transient: columnTransient || undefined });
      }
      return;
    }

    // the row under the road, right to left from under the topic; moved along only to stay on the map
    const S = T.subSpacing;
    const rowY = r3(y + T.columnFirst);
    const shift = Math.max(0, S / 2 - (tx - (column.length - 1) * S)) + Math.min(0, width - S / 2 - tx);
    const nameH = T.subLabelLines * T.subLabelSize * 1.25 + 4;
    column.forEach((cid, j) => {
      const cn = nodes[cid];
      const kind = cn.type === "lecture" ? "lecture" : "subtopic";
      const x = r3(tx + shift - j * S);
      const r = radius(cn, 1);
      const label: Box = { x0: r3(x - S / 2 + LABEL_GAP), y0: r3(rowY + r + 4), x1: r3(x + S / 2 - LABEL_GAP), y1: r3(rowY + r + 4 + nameH) };
      const hit: Box = { x0: label.x0, y0: r3(rowY - r), x1: label.x1, y1: label.y1 };
      const c = kind === "lecture" && cn.core ? input.gold : tc;
      const p: PlacedNode = { id: cid, kind, level: 1, x, y: rowY, r, side: -1, sectionId: sec!.id, color: c, topic: id, label, hit, labelPos: "below", row: j, transient: columnTransient || undefined };
      placed[cid] = p;
      if (j === 0) link(tx, under.y1 + 3, x, rowY - r - 3);
      else {
        const prev = placed[column[j - 1]];
        link(prev.x - prev.r - 3, rowY, x + r + 3, rowY);
      }
      if (cid === listId) {
        // the list, straight down under its name
        const lectures = sorted(cn.children.filter((l) => nodes[l]));
        const last = list(lectures, x, label.y1, listTransient);
        if (lectures.length) chains.push({ kind: "column", x1: x, y1: r3(label.y1 + 2), x2: x, y2: last, sectionId: sec!.id, color: tc, topic: id, transient: listTransient || undefined });
      }
    });
  });

  // the road, the trail, the figures and the house
  const last = topics.length ? placed[topics[topics.length - 1]] : null;
  const roadEnd = r3((last ? last.x : width - T.margin) - T.trailStart);
  const roadStart = width;
  const ground = y + half;
  const tx2 = roadEnd - T.trail;
  const fig0 = tx2 - HOUSE_GAP;
  const figures = groundFigures(ground, fig0 - ((T.figures - 1) * T.figureSpacing) / 2, { figures: T.figures, figureHeight: input.figureHeight, figureSpacing: T.figureSpacing });
  const houseRight = fig0 - (T.figures - 1) * T.figureSpacing - HOUSE_GAP;
  const house = { x: r3(houseRight - T.houseWidth / 2), y: r3(ground), scale: r3(T.houseWidth / HOUSE_SPAN) };
  const road: RoadDrawing = {
    edges: [wobblyEdge(roadStart, roadEnd, y - half, T.wobbleStep, T.wobble, 1), wobblyEdge(roadStart, roadEnd, y + half, T.wobbleStep, T.wobble, 2)],
    centre: { x1: roadStart, x2: roadEnd, y },
    trail: [`M ${roadEnd} ${y - half} L ${r3(tx2)} ${r3(ground - TRAIL_MOUTH)}`, `M ${roadEnd} ${y + half} L ${r3(tx2)} ${r3(ground)}`],
    house,
    figures,
  };

  const bands: SectionBand[] = sec
    ? [{ sectionId: sec.id, title: sec.title, color, kind: "line", top: 0, height: ground + T.bottom, baseHeight: ground + T.bottom, sign: 1, lectureCount: nodes[sec.id].lectureCount, label: null, count: null, pill: null, band: null }]
    : [];

  let minX = house.x - T.houseWidth / 2;
  let maxX = roadStart;
  let maxY = ground;
  for (const p of Object.values(placed)) {
    minX = Math.min(minX, p.x - p.r, p.label.x0);
    maxX = Math.max(maxX, p.x + p.r, p.label.x1);
    maxY = Math.max(maxY, p.label.y1, p.under?.y1 ?? 0);
  }
  return {
    nodes: placed,
    rungs: [],
    chains,
    sections: bands,
    strands: { a: "", b: "" },
    cloud: null,
    cloudLink: null,
    ground: { y: ground, x1: house.x, x2: house.x, caption: { x: house.x, y: ground }, figures },
    width,
    height: r3(maxY + T.bottom),
    cx: r3(width / 2),
    bounds: { minX: r3(minX), maxX: r3(maxX) },
    columns: { left: 0, right: width },
    road,
  };
}
