/**
 * The mouse wheel and the trackpad (SPEC §5.3, again from 2026-11-25): a plain
 * wheel or two-finger swipe moves the board, Shift+wheel moves it sideways,
 * Ctrl/⌘+wheel (and a trackpad pinch, which arrives as Ctrl+wheel) zooms
 * around the pointer. A wheel move stops at the map's edges; dragging is not
 * clamped. After any zoom (wheel, buttons, pinch) the map is put back inside
 * the same edges (`keepOnScreen`), so zooming out never leaves it half off the screen. On the road, when the whole map fits the screen's height and is
 * wider than the screen, a plain vertical wheel moves along the road (scrolling
 * down reveals what lies further left). Pure; no DOM.
 */
export interface View {
  k: number;
  tx: number;
  ty: number;
}

export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** 0 pixels, 1 lines, 2 pages (WheelEvent.deltaMode) */
  deltaMode: number;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  /** the pointer, in the board's screen coordinates */
  px: number;
  py: number;
}

export interface WheelContext {
  viewport: { w: number; h: number };
  /** the map's extent in map units: everything drawn, the title included */
  extent: { x0: number; x1: number; y0: number; y1: number };
  /** how far inside the screen's edges the map's edges may come (screen px) */
  margin: number;
  /** the road layout: its vertical-to-sideways rule */
  road?: boolean;
  /** the allowed zoom (min and max) */
  clampK: (k: number) => number;
}

/** pixels per line and per page, for deltaMode 1 and 2 */
const LINE = 40;
const PAGE = 800;
/** how strongly a Ctrl/⌘ wheel zooms (per pixel) */
const ZOOM_RATE = 0.0015;

/**
 * Moves `t` by `-d` (the board follows the wheel), never past [lo, hi] in the
 * direction of the move; a view already outside (after a drag) may move back
 * in but not further out.
 */
export function clampMove(t: number, d: number, a: number, b: number): number {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const next = t - d;
  if (d > 0) return Math.min(t, Math.max(next, lo));
  if (d < 0) return Math.max(t, Math.min(next, hi));
  return t;
}

/**
 * The view moved the least so the map keeps to the screen (owner, 2026-11-25: zoomed out on a phone,
 * parts of the map were left off the screen): a map smaller than the screen stays wholly on it, a map
 * larger than the screen leaves no empty band past its edges (each within `margin`).
 */
export function keepOnScreen(v: View, c: Pick<WheelContext, "viewport" | "extent" | "margin">): View {
  const { w, h } = c.viewport;
  const { x0, x1, y0, y1 } = c.extent;
  const m = c.margin;
  const within = (t: number, a: number, b: number) => Math.min(Math.max(t, Math.min(a, b)), Math.max(a, b));
  return { k: v.k, tx: within(v.tx, w - m - v.k * x1, m - v.k * x0), ty: within(v.ty, h - m - v.k * y1, m - v.k * y0) };
}

/** The view after one wheel event. */
export function wheelView(v: View, e: WheelInput, c: WheelContext): View {
  const unit = e.deltaMode === 1 ? LINE : e.deltaMode === 2 ? PAGE : 1;
  let dx = e.deltaX * unit;
  let dy = e.deltaY * unit;
  if (e.ctrlKey || e.metaKey) {
    const k = c.clampK(v.k * Math.exp(-dy * ZOOM_RATE));
    const f = k / v.k;
    return keepOnScreen({ k, tx: e.px - (e.px - v.tx) * f, ty: e.py - (e.py - v.ty) * f }, c);
  }
  if (e.shiftKey) {
    dx = dy || dx;
    dy = 0;
  }
  const { w, h } = c.viewport;
  const { x0, x1, y0, y1 } = c.extent;
  const m = c.margin;
  if (c.road && !e.shiftKey && Math.abs(dy) > Math.abs(dx) && (y1 - y0) * v.k + 2 * m <= h && (x1 - x0) * v.k + 2 * m > w) {
    // the road reads right to left: scrolling down goes further along it
    dx = -dy;
    dy = 0;
  }
  return {
    k: v.k,
    tx: clampMove(v.tx, dx, w - m - v.k * x1, m - v.k * x0),
    ty: clampMove(v.ty, dy, h - m - v.k * y1, m - v.k * y0),
  };
}
