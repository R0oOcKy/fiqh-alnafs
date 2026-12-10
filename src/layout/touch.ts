/**
 * Phone and tablet input (pure, no DOM). On touch there is no hover, so a tap
 * does what hovering does with a mouse (owner's request): the first tap on a
 * circle opens its branch (a topic's subtopics, a subtopic's lectures), a
 * second tap on the same circle shows its page. Two fingers zoom.
 */

export interface View {
  k: number;
  tx: number;
  ty: number;
}

export interface Point {
  x: number;
  y: number;
}

/** what a tap on a circle should do */
export function tapAction(args: { id: string; hasChildren: boolean; isLecture: boolean; open: string | null }): "expand" | "page" {
  if (args.isLecture || !args.hasChildren) return "page";
  return args.open === args.id ? "page" : "expand";
}

/** a pointer that is not a mouse (finger or pen) */
export const isTouchPointer = (pointerType: string | null | undefined) => pointerType === "touch" || pointerType === "pen";

const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mid = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export interface PinchStart {
  view: View;
  d0: number;
  m0: Point;
}

export function pinchStart(view: View, a: Point, b: Point): PinchStart {
  return { view, d0: Math.max(1, dist(a, b)), m0: mid(a, b) };
}

/**
 * The view while two fingers move: the zoom follows the change in their
 * distance, and the map point that was under their midpoint stays under it
 * (so the board also pans with the fingers).
 */
export function pinchView(start: PinchStart, a: Point, b: Point, clamp: (k: number) => number): View {
  const { view, d0, m0 } = start;
  const k = clamp(view.k * (dist(a, b) / d0));
  const m = mid(a, b);
  const mapX = (m0.x - view.tx) / view.k;
  const mapY = (m0.y - view.ty) / view.k;
  return { k, tx: m.x - mapX * k, ty: m.y - mapY * k };
}

/**
 * Where a tapped topic takes the map on a touch screen (owner: on a phone the
 * branch dropped over the topics below it). At the first view names are drawn
 * large to stay readable and reach into the branch's column, and there is no
 * room to push the column further out on a narrow screen. So the map comes
 * close enough that names are near their normal size and stay clear of the
 * column (`minK`), and frames the topic with its whole branch, titles
 * included: centred when it fits, else from the topic's side. The topic sits
 * `topAt` of the way down, so the branch hanging below it is in view. Never
 * zooms out, and stays within `maxK`.
 */
export function branchView(args: {
  topic: { x: number; y: number; r: number; side: 1 | -1 };
  /** x of the branch's column, and how far its titles reach past it */
  columnX: number;
  reach: number;
  viewport: { w: number; h: number };
  current: View;
  minK: number;
  maxK: number;
  margin?: number;
  topAt?: number;
}): View {
  const { topic: t, columnX, reach, viewport, current, minK, maxK } = args;
  const m = args.margin ?? 12;
  const start = t.x - t.side * (t.r + 16);
  const end = columnX + t.side * reach;
  const x0 = Math.min(start, end);
  const x1 = Math.max(start, end);
  const fitK = (viewport.w - 2 * m) / (x1 - x0);
  const k = Math.min(maxK, Math.max(current.k, Math.min(1, Math.max(minK, fitK))));
  const tx = k * (x1 - x0) <= viewport.w - 2 * m ? viewport.w / 2 - (k * (x0 + x1)) / 2 : t.side > 0 ? m - k * x0 : viewport.w - m - k * x1;
  const ty = viewport.h * (args.topAt ?? 0.28) - k * t.y;
  return { k, tx, ty };
}
