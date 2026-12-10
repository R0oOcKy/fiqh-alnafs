/**
 * Connection lines (SPEC §5.5 v1.3, owner 2026-12-05). Pure, no DOM.
 *
 * A line keeps away from the topic names and has no straight part to see
 * (owner, 2026-12-05: «all curves»). Each of its two ends comes out past the
 * names on one side, up to the "edge" (a vertical just beyond every name on
 * that side), leaving its row as a gentle curve on the way; from the edge the
 * line sweeps outward, round and back in as half an ellipse: an arc diagram
 * beside the helix. Lines that run side by side never lie on one
 * another, so each can be pointed at and clicked even with every line shown.
 *
 * - A topic's name hangs on its outer side, so a line prefers the OTHER side:
 *   it leaves the circle inward, behind the helix along the topic's bar, and
 *   comes out at the far strand, where that row is empty. Only when its two
 *   topics are on opposite strands must one end pass its own name; it is the
 *   lower topic's, which the line passes OVER, in the free channel above the
 *   name: a topic's branch opens under its name, and no line of its own
 *   should lie there.
 * - The side is the one where the line meets less, then the one with fewer
 *   lines over that stretch (a tie goes right).
 * - The bow is as round as a curve can be: a half circle, as deep as half
 *   its own height, measured between the two heights at which it leaves the
 *   names (owner, 2026-12-05: «perfectly curvy, no sharp bends … except when
 *   you see overlap make it less so»). So the taller bow is always the
 *   further out, and the lines leaving one topic lie inside one another. Only
 *   where two bows over the same stretch would lie on one another does the
 *   taller give way: it goes a `gap` beyond the deepest one inside it, a
 *   little deeper than its half circle. A bow taller than twice `maxDepth` is
 *   flattened to that depth.
 * - Two topics next to each other on one strand, with nothing between them on
 *   that side, are joined directly: a small curve from one circle to the
 *   other, bulging outward between their two names (owner: «why not just
 *   curve to the topic?»).
 * - Two topics on neighbouring rows, one on each strand, are too near for
 *   that: the trip out to the edge and back would be two long lines side by
 *   side with a tiny bow. Their line is a short arch inside the helix instead:
 *   up from the upper topic, over, and down into the lower one (owner,
 *   2026-12-05).
 * - Side and depth come from the topics' rows alone, so nothing that appears
 *   only while a topic is under the pointer can move a line.
 */
export interface Pt {
  x: number;
  y: number;
}

export interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface RouteEnd {
  /** the node the line ends on: its own boxes among the obstacles are ignored */
  id: string;
  x: number;
  y: number;
  r: number;
  /** +1 when the node's name is on its right, -1 on its left */
  side: 1 | -1;
  /** the heights of the free channels over and under the node's name, where a line may pass it */
  over: number;
  under: number;
  /** the height that orders the lanes: the topic's row, which stays put while a branch opens */
  row: number;
  /** the end is a topic's own circle on a strand: a neighbour across the helix may be reached by an arch */
  onStrand?: boolean;
}

export interface RouteLine {
  id: string;
  a: RouteEnd;
  b: RouteEnd;
}

export interface RouteOptions {
  /** x of the edge on each side: beyond every name there */
  edge: { left: number; right: number };
  /** the least a bow reaches out past the edge */
  minDepth: number;
  /** the least two bows over the same stretch differ in depth */
  gap: number;
  /** a bow is a half circle up to this depth; a longer line is flattened to it */
  maxDepth?: number;
  /** x of the helix's axis: a line that crosses to the far side comes out from behind the helix at the far strand, mirrored across it */
  axis?: number;
  /** how far a line rises off its row, toward its bow, by the time it has passed the names (it leaves the row as a gentle curve) */
  lift?: number;
  /** circles and names a straight run should not cross */
  obstacles?: { id: string; box: Box }[];
  /** two topics on opposite strands whose rows are no further apart than `rows` are joined by an arch that rises `lift` of that distance over the upper one */
  arch?: { rows: number; lift: number };
  /** two topics on one strand whose rows are no further apart than `rows`, with nothing between them on that side, are joined by a curve that bulges `bulge` of that distance outward */
  hop?: { rows: number; bulge: number };
}

export interface Route {
  id: string;
  side: 1 | -1;
  /** the edge the bow starts and ends on, and how far it bows out */
  edge: number;
  depth: number;
  /** the bow's outermost x */
  x: number;
  /** the bow: from a's height on the edge to b's */
  y0: number;
  y1: number;
  d: string;
  /** set when the line joins two near topics directly (an arch across the helix, or a hop along one strand): the four points of its curve */
  arch?: [Pt, Pt, Pt, Pt];
}

const f = (n: number) => Math.round(n * 10) / 10;

/** how many obstacles (not the end's own) a straight run from the end to x crosses */
function crossed(e: RouteEnd, x: number, obstacles: { id: string; box: Box }[]): number {
  const x0 = Math.min(e.x, x);
  const x1 = Math.max(e.x, x);
  return obstacles.filter((o) => o.id !== e.id && o.box.x1 > x0 && o.box.x0 < x1 && o.box.y0 < e.y && o.box.y1 > e.y).length;
}

/**
 * What a line meets on its way to a side. Passing its own name counts once when it goes over the name (toward a
 * higher topic), more when it goes under it, where the topic's branch opens; a name it would strike through
 * counts most of all. So a line between the two strands bows on the lower topic's side, and a line between two
 * topics of one strand on the far side.
 */
const OVER = 1;
const UNDER = 2;
const STRUCK = 3;

/** The side, depth and path of every line. */
export function routeLines(lines: RouteLine[], o: RouteOptions): Route[] {
  const span = (l: RouteLine) => Math.abs(l.a.row - l.b.row);
  const order = [...lines].sort((p, q) => span(p) - span(q) || (p.id < q.id ? -1 : p.id > q.id ? 1 : 0));
  const edgeOf = (side: 1 | -1) => (side > 0 ? o.edge.right : o.edge.left);
  const blocks = o.obstacles ?? [];
  const cost = (l: RouteLine, s: 1 | -1) =>
    [
      [l.a, l.b],
      [l.b, l.a],
    ].reduce((n, [e, other]) => n + (e.side === s ? (other.y > e.y ? UNDER : OVER) : STRUCK * crossed(e, edgeOf(s), blocks)), 0);
  const out = new Map<string, Route>();

  // near topics are joined directly, with no trip to the edge; a second line between the same two lies a gap outside the first
  const direct = new Map<string, number>();
  const nth = (l: RouteLine) => {
    const key = [l.a.id, l.b.id].sort().join(" ");
    const n = direct.get(key) ?? 0;
    direct.set(key, n + 1);
    return n;
  };
  const lanes: { l: RouteLine; side: 1 | -1; y0: number; y1: number }[] = [];
  /** the lines already given a side, to share the two sides out */
  const taken: Record<1 | -1, { y0: number; y1: number }[]> = { 1: [], [-1]: [] };
  const over = <T extends { y0: number; y1: number }>(list: T[], y0: number, y1: number) => list.filter((p) => p.y0 < y1 && p.y1 > y0);
  for (const l of order) {
    const y0 = Math.min(l.a.row, l.b.row);
    const y1 = Math.max(l.a.row, l.b.row);
    const strands = l.a.onStrand && l.b.onStrand && y1 > y0;
    if (o.arch && strands && l.a.side !== l.b.side && y1 - y0 <= o.arch.rows) {
      out.set(l.id, arch(l, o.arch.lift, nth(l) * o.gap));
      continue;
    }
    if (o.hop && strands && l.a.side === l.b.side && y1 - y0 <= o.hop.rows && hopFree(l, o.hop.bulge, blocks)) {
      out.set(l.id, hop(l, o.hop.bulge, nth(l) * o.gap));
      continue;
    }
    const [cr, cl] = [cost(l, 1), cost(l, -1)];
    const side: 1 | -1 = cr !== cl ? (cr < cl ? 1 : -1) : over(taken[-1], y0, y1).length < over(taken[1], y0, y1).length ? -1 : 1;
    taken[side].push({ y0, y1 });
    lanes.push({ l, side, y0, y1 });
  }

  // A bow is a half circle: as deep as half its own height, from where it leaves the names at one end to where it
  // meets them at the other. Lowest first, one that would lie on another over the same stretch goes a gap beyond the
  // deepest inside it, so the taller is always the further out and only those give up a little of their roundness.
  const ways = lanes.map(({ l, side }) => approach(l, side, edgeOf(side), o));
  const rank: { side: 1 | -1; y0: number; y1: number; depth: number }[] = [];
  const depth: number[] = [];
  const height = (i: number) => Math.abs(ways[i].b.at - ways[i].a.at);
  lanes
    .map((_, i) => i)
    .sort((i, j) => height(i) - height(j) || i - j)
    .forEach((i) => {
      const side = lanes[i].side;
      const y0 = Math.min(ways[i].a.at, ways[i].b.at);
      const y1 = Math.max(ways[i].a.at, ways[i].b.at);
      const inner = over(
        rank.filter((q) => q.side === side),
        y0,
        y1,
      );
      const round = Math.min((y1 - y0) / 2, o.maxDepth ?? Infinity);
      depth[i] = Math.max(o.minDepth, round, ...inner.map((q) => q.depth + o.gap));
      rank.push({ side, y0, y1, depth: depth[i] });
    });
  lanes.forEach(({ l, side }, i) => out.set(l.id, { id: l.id, side, ...bow(l, side, edgeOf(side), depth[i], ways[i]) }));
  return lines.map((l) => out.get(l.id)!);
}

/** a quarter of an ellipse drawn as one curve: the length of its handles, as a share of the radius */
const QUARTER = 0.5523;
/** how far beyond its channel the handle of a line's climb off its circle reaches, as a share of the climb: the further, the sooner it is clear of the name's corner */
const CLIMB = 0.8;

/** An end's way out to the edge: at what height it arrives, going which way, and the pieces of its path from the circle. */
interface Way {
  at: number;
  out: Pt;
  outward: string[];
  inward: string[];
}

/**
 * How each end of a line reaches the edge on `side`. It comes out beside the names: across the helix behind its
 * bar, or round its own name into the free channel. From there it leaves its row as a gentle curve, a `lift` off
 * it by the edge (less where the two ends arrive close together, so that the bow between them keeps its height).
 */
function approach(l: RouteLine, side: 1 | -1, edge: number, o: RouteOptions): { a: Way; b: Way } {
  const down: 1 | -1 = l.b.y >= l.a.y ? 1 : -1;
  const rowOf = (e: RouteEnd, heading: 1 | -1) => (e.side === side ? (heading > 0 ? e.under : e.over) : e.y);
  const lift = Math.min(o.lift ?? 0, Math.abs(rowOf(l.b, down > 0 ? -1 : 1) - rowOf(l.a, down)) / 6);
  const way = (e: RouteEnd, heading: 1 | -1): Way => {
    const own = e.side === side;
    const row = rowOf(e, heading);
    // behind the helix it comes out at the far strand; otherwise it starts at its circle
    const behind = !own && e.onStrand && o.axis !== undefined && side * (edge - (o.axis + side * Math.abs(e.x - o.axis))) > 1;
    const from = behind ? o.axis! + side * Math.abs(e.x - o.axis!) : side * (edge - e.x) > 1 ? e.x : edge;
    const run = Math.abs(edge - from);
    const rise = run > 1 ? heading * lift : 0;
    const len = Math.hypot(run / 2, rise) || 1;
    // the direction it is going as it meets the edge, outward
    const out = run > 1 ? { x: (side * run) / 2 / len, y: rise / len } : { x: side, y: 0 };
    const at = row + rise;
    const mid = `${f((from + edge) / 2)} ${f(row)}`;
    const end = `${f(edge)} ${f(at)}`;
    const circle = `${f(e.x)} ${f(e.y)}`;
    // round its own name: one wide curve that climbs steeply off the circle, past the name's corner, and eases into the channel
    const climb = `${f(e.x)} ${f(row + (row - e.y) * CLIMB)}`;
    const outward = own && row !== e.y ? [`C ${climb} ${mid} ${end}`] : [behind ? `L ${f(from)} ${f(row)}` : "", `Q ${mid} ${end}`];
    const inward = own && row !== e.y ? [`C ${mid} ${climb} ${circle}`] : [`Q ${mid} ${f(from)} ${f(row)}`, behind ? `L ${circle}` : ""];
    return { at, out, outward, inward };
  };
  return { a: way(l.a, down), b: way(l.b, down > 0 ? -1 : 1) };
}

/**
 * A line by way of the edge, with no straight part to see (owner, 2026-12-05: «all curves», then «perfectly curvy,
 * no sharp bends»). Each end comes to the edge by its `approach`; between the two the line sweeps out to `depth`,
 * round, and back in without a break. With `depth` half the height between the ends that sweep is a half circle.
 */
function bow(l: RouteLine, side: 1 | -1, edge: number, depth: number, ways: { a: Way; b: Way }): Omit<Route, "id" | "side"> {
  const { a: wa, b: wb } = ways;
  const ym = (wa.at + wb.at) / 2;
  const hh = (wb.at - wa.at) / 2;
  const peak = edge + side * depth;
  const k = QUARTER * depth;
  const d = [
    `M ${f(l.a.x)} ${f(l.a.y)}`,
    ...wa.outward,
    `C ${f(edge + k * wa.out.x)} ${f(wa.at + k * wa.out.y)} ${f(peak)} ${f(ym - QUARTER * hh)} ${f(peak)} ${f(ym)}`,
    `C ${f(peak)} ${f(ym + QUARTER * hh)} ${f(edge + k * wb.out.x)} ${f(wb.at + k * wb.out.y)} ${f(edge)} ${f(wb.at)}`,
    ...wb.inward,
  ]
    .filter(Boolean)
    .join(" ");
  return { edge, depth, x: peak, y0: wa.at, y1: wb.at, d };
}

/** an arch between two neighbours: up from the upper end, over, and straight down into the lower one; `extra` higher for a second line */
function arch(l: RouteLine, lift: number, extra = 0): Route {
  const [up, low] = l.a.y <= l.b.y ? [l.a, l.b] : [l.b, l.a];
  // a curve of this kind peaks at three quarters of its handles' height
  const top = up.y - ((low.y - up.y) * lift + extra) / 0.75;
  const side: 1 | -1 = low.x >= up.x ? 1 : -1;
  return curve(l.id, side, [
    { x: up.x, y: up.y },
    { x: up.x, y: top },
    { x: low.x, y: top },
    { x: low.x, y: low.y },
  ]);
}

/** how far down from each end a hop's handles reach, as a share of the distance: far enough to leave the circle downward, clear of its name */
const HOP_HANDLE = 0.45;

/** a hop along one strand: from the upper circle to the lower, bulging outward between their names; `extra` further for a second line */
function hop(l: RouteLine, bulge: number, extra = 0): Route {
  const [up, low] = l.a.y <= l.b.y ? [l.a, l.b] : [l.b, l.a];
  const side = up.side;
  const dy = low.y - up.y;
  // the curve reaches three quarters of its handles' offset
  const reach = (dy * bulge + extra) / 0.75;
  return curve(l.id, side, [
    { x: up.x, y: up.y },
    { x: up.x + side * reach, y: up.y + dy * HOP_HANDLE },
    { x: low.x + side * reach, y: low.y - dy * HOP_HANDLE },
    { x: low.x, y: low.y },
  ]);
}

/** nothing but the two ends' own circles and names lies where a hop would bulge */
function hopFree(l: RouteLine, bulge: number, obstacles: { id: string; box: Box }[]): boolean {
  const [up, low] = l.a.y <= l.b.y ? [l.a, l.b] : [l.b, l.a];
  const out = up.side * (low.y - up.y) * bulge;
  const x0 = Math.min(up.x, low.x, up.x + out, low.x + out);
  const x1 = Math.max(up.x, low.x, up.x + out, low.x + out);
  return !obstacles.some((b) => b.id !== up.id && b.id !== low.id && b.box.x1 > x0 && b.box.x0 < x1 && b.box.y1 > up.y && b.box.y0 < low.y);
}

function curve(id: string, side: 1 | -1, pts: [Pt, Pt, Pt, Pt]): Route {
  const [a, b, c, e] = pts;
  const d = `M ${f(a.x)} ${f(a.y)} C ${f(b.x)} ${f(b.y)} ${f(c.x)} ${f(c.y)} ${f(e.x)} ${f(e.y)}`;
  // its outermost x, for the board's width: a quarter and three quarters of the way are near enough
  const xs = [0.25, 0.5, 0.75].map((t) => bezier(pts, t).x);
  return { id, side, edge: a.x, depth: 0, x: side > 0 ? Math.max(...xs) : Math.min(...xs), y0: a.y, y1: e.y, d, arch: pts };
}

function bezier([a, b, c, e]: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t;
  const at = (k: "x" | "y") => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * e[k];
  return { x: at("x"), y: at("y") };
}

/** The point at t (0…1) along a route's bow, by height; along an arch, by its curve. */
export function routePoint(route: Route, t: number): Pt {
  if (route.arch) return bezier(route.arch, t);
  const y = route.y0 + t * (route.y1 - route.y0);
  const w = Math.sqrt(Math.max(0, 1 - (2 * t - 1) ** 2));
  return { x: route.edge + route.side * route.depth * w, y };
}
