"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PageNode } from "@/content/types";
import { tokens } from "@/design/tokens";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import { readJson, readSessionJson, storageKeys, writeJson, writeSessionJson } from "@/lib/storage";
import { boxesOverlap, circleBox, type Box, type Chain, type HelixLayout, type PlacedNode, type RoadDrawing, type SectionBand } from "@/layout/helix";
import { HOUSE_GROUND, lineTitle } from "@/layout/line";
import { gardenLectureTitle, gardenName, gardenTextWidth, type GardenDrawing } from "@/layout/garden";
import { keepOnScreen, wheelView } from "@/layout/wheel";
import { GARDEN_DRAW_MS, GardenScene } from "./GardenScene";
import { visibleConnections, type VisibleConnection } from "@/connections/visible";
import { routeLines, routePoint, type Pt, type Route, type RouteEnd } from "@/connections/arcs";
import { placeChips } from "@/connections/chips";
import { tagColor } from "@/connections/colors";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";
import { api } from "@/editor/api";
import { ContextMenu, type MenuItem } from "./editor/ContextMenu";
import { attempt } from "./editor/EditorOverlays";
import { usePopover } from "./Menus";
import { reducedMotion, useLeaving } from "./useLeaving";
import { hoverTarget, topicOf } from "@/layout/hover";
import { isTouchPointer, pinchStart, pinchView, tapAction, type PinchStart } from "@/layout/touch";
import { allDone, continueTarget } from "@/progress/progress";
import { promptInstall, useInstall } from "@/pwa/install";
import { courseCode } from "@/lib/course";

/** A press that wanders less than this (in screen px) is a click, not a drag. */
const DRAG_THRESHOLD_PX = 6;
/** a tag longer than this is shortened on the diamond chip (review 1, item 3) */
const CHIP_TAG_MAX = 14;
/** screen px kept above the map's top / below its bottom when scrolling */
const SCROLL_MARGIN = 60;

interface NodeDrag {
  id: string;
  x0: number;
  y0: number;
  dx: number;
  dy: number;
  moved: boolean;
  over: string | null;
  pointerId: number;
}

export interface View {
  k: number;
  tx: number;
  ty: number;
}

/** the map whose chalk draw-in this visit played last (sessionStorage): a reload keeps the board, opening or switching to a map draws it */
const DRAWN_KEY = "cmm:drawn";
const A = tokens.anim;

/** remembers that the visitor has closed the help once */
const HELP_SEEN_KEY = "cmm:help-seen";

/** stored views from earlier layouts carry another version and are ignored */
const VIEW_VERSION = 5;

/** map text never renders smaller than this on screen (SPEC §5.3 v1.2) */
const MIN_PX = tokens.map.minLabelPx;
/** below this zoom the numbers inside circles are hidden */
const NUMBERS_HIDE = tokens.map.numbersHideBelow;
/** how much a label of base size `base` grows at zoom k so it stays MIN_PX on screen */
export const textGrowth = (base: number, k: number) => Math.max(1, MIN_PX / (base * k));
/**
 * The zoom the board's text is sized for: above 100% nothing grows, below it the
 * zoom is rounded to steps of about 4%, so a wheel zoom redraws the board only
 * when a size actually changes (the zoom itself is one transform).
 */
export function textZoom(k: number): number {
  if (k >= 1) return 1;
  return Math.min(1, 2 ** (Math.round(Math.log2(k) * 16) / 16));
}
const FS = tokens.font.size;

const MAX = tokens.map.maxZoom;
const H = tokens.helix;
const AR = tokens.arc;
const LN = tokens.line;
/**
 * The road's draw-in, slower than the helix's (owner's request): the edges draw
 * over line.drawIn; then the figures and the house draw stroke by stroke.
 */
const ROAD_FIGURES_AT = LN.drawIn + LN.figureDelay;
const ROAD_HOUSE_AT = LN.drawIn + LN.houseDelay;
const ROAD_INTRO_END = ROAD_HOUSE_AT + 2 * LN.houseStagger + LN.houseDraw;
const P = tokens.progress;
const G = tokens.garden;
/** the garden's draw-in (SPEC §16.2 step 8): the path from the top down, the areas as it reaches them, then the garden */
const GARDEN_SCENE_AT = G.drawIn + G.sceneDelay;
const GARDEN_INTRO_END = GARDEN_SCENE_AT + GARDEN_DRAW_MS;
const GS = tokens.gardenScene;

function markerId(color: string): string {
  return "arrow-" + color.replace(/[^a-z0-9]/gi, "");
}

/** the welcome block above the cloud at 100%: title size, gap, button height (map units) */
const WELCOME = { title: 30, gap: 12, button: 36, margin: 13 };

/**
 * The welcome line and the cloud's name pill above the cloud: they grow with
 * the minimum text size when zoomed far out, upward, so they never cover the
 * cloud. Returns their growth and the top of the map's content at zoom k.
 */
export function headerAt(k: number) {
  const pillGrowth = textGrowth(14, k);
  const titleSize = Math.max(WELCOME.title, MIN_PX / k);
  const buttonGrowth = textGrowth(15, k);
  const welcomeH = 2 * WELCOME.margin + titleSize * 1.25 + WELCOME.gap + WELCOME.button * buttonGrowth;
  const pillBottom = H.cloudY - H.cloudRy + 5;
  const welcomeTop = pillBottom - 30 * pillGrowth - 10 - welcomeH;
  return { pillGrowth, titleSize, buttonGrowth, welcomeH, welcomeTop, top: Math.min(0, welcomeTop) };
}

/** below this width the screen is treated as a phone */
export const PHONE_MAX_WIDTH = 700;

/**
 * The first view (SPEC §5.3 v1.2): the whole helix, from the welcome line to
 * the ground, fitted into the map area and centred on the helix's axis. Its
 * zoom is the smallest the map allows on this screen, so the helix never
 * floats in empty space. `height` is the map's height with every branch
 * folded. Text grows when zoomed far out (MIN_PX), so the fit is solved by
 * a few rounds of refinement.
 */
export function fitView(viewport: { w: number; h: number }, height: number, cx: number): View {
  const phone = viewport.w < PHONE_MAX_WIDTH;
  const margin = phone ? 10 : 20;
  // on a phone the «الأقسام» button and the zoom bar sit over the helix's top and bottom
  const insetTop = phone ? 52 : margin;
  const insetBottom = phone ? 68 : margin;
  let k = viewport.h / height;
  for (let i = 0; i < 8; i++) {
    const top = headerAt(k).top;
    const kh = (viewport.h - insetTop - insetBottom) / (height - top);
    const core = H.amplitude + tokens.node.topicDiameter / 2 + 8 + tokens.node.topicLabelWidth * textGrowth(FS.nodeLabel, k) + 12;
    const kw = (viewport.w - 2 * margin) / (2 * core);
    k = Math.min(kh, kw, MAX);
  }
  const top = headerAt(k).top;
  return { k, tx: viewport.w / 2 - k * cx, ty: insetTop + (viewport.h - insetTop - insetBottom - k * (height - top)) / 2 - k * top };
}

/**
 * The road's first view (SPEC §15.2 step 7): the whole road fitted to the
 * width, the road a touch above the middle of the screen (roadAt, owner's
 * request); on a phone only the first `firstViewTopics` topics, from the
 * right, and the rest pans. `whole` gives the whole-road fit, which is also
 * the smallest zoom.
 */
export function fitLine(viewport: { w: number; h: number }, layout: HelixLayout, whole = false): View {
  const phone = viewport.w < PHONE_MAX_WIDTH;
  const margin = phone ? 10 : 20;
  const insetTop = phone ? 52 : margin;
  const topics = Object.values(layout.nodes)
    .filter((p) => p.kind === "topic")
    .sort((a, b) => b.x - a.x);
  if (!topics.length) return { k: 1, tx: 0, ty: 0 };
  const first = phone && !whole ? firstViewSpan(layout) : null;
  const x1 = first ? first.x1 : layout.width;
  const x0 = first ? first.x0 : layout.bounds.minX;
  // the title above the names must stay on the screen too (on a phone it may take two lines over the first topics)
  const top = Math.min(...topics.map((p) => p.label.y0)) - roadHeader(1, phone ? 2 : 1).h;
  const roadY = viewport.h * LN.roadAt;
  const k = Math.min(MAX, (viewport.w - 2 * margin) / (x1 - x0), (roadY - insetTop) / (LN.lineY - top));
  const tx = first ? viewport.w - margin - k * x1 : viewport.w / 2 - (k * (x0 + x1)) / 2;
  return { k, tx, ty: roadY - k * LN.lineY };
}

/**
 * The garden's first view (SPEC §16.2 step 6): the top of the map (the title and
 * the start buttons), at 50% on a computer or tablet (owner, 2026-11-25) or
 * fitted to the width where that is smaller, and on a phone.
 */
export function fitGarden(viewport: { w: number; h: number }, layout: HelixLayout, title: string): View {
  const phone = viewport.w < PHONE_MAX_WIDTH;
  const margin = phone ? 6 : 20;
  const insetTop = phone ? 52 : 12;
  const fitWidth = Math.min(MAX, (viewport.w - 2 * margin) / layout.width);
  // on a computer or tablet the first view is no closer than garden.firstViewZoom (owner: 50%), centred; a phone fits the width
  const k = phone ? fitWidth : Math.min(fitWidth, G.firstViewZoom);
  // the title above the first area grows when zoomed out: keep its top on the screen
  const top = layout.garden ? gardenHeader(textZoom(k), layout.garden, title).top : 0;
  return { k, tx: viewport.w / 2 - (k * layout.width) / 2, ty: insetTop - k * top };
}

/**
 * The garden's entry view (§16 entry, owner's request): the whole map, title to garden, fitted
 * into the screen and centred. The only zoom below the first view's; the visitor's own zoom
 * never goes there. `top` is where the title starts at the first view's text size.
 */
export function fitGardenWhole(viewport: { w: number; h: number }, layout: HelixLayout, top: number): View {
  const phone = viewport.w < PHONE_MAX_WIDTH;
  const margin = phone ? 10 : 20;
  const insetTop = phone ? 52 : margin;
  const insetBottom = phone ? 68 : margin;
  const h = layout.height - top;
  const k = Math.min((viewport.w - 2 * margin) / layout.width, (viewport.h - insetTop - insetBottom) / h);
  return { k, tx: viewport.w / 2 - (k * layout.width) / 2, ty: insetTop + (viewport.h - insetTop - insetBottom - k * h) / 2 - k * top };
}

/** the road's welcome above the topic names: its title (in `lines` lines) and, as on the helix, «ابدأ» or «تابع من المجلس …» (owner's request) */
function roadHeader(k: number, lines = 1) {
  const size = Math.max(WELCOME.title, MIN_PX / k);
  return { size, h: 2 * WELCOME.margin + lines * size * 1.25 + WELCOME.gap + WELCOME.button * textGrowth(15, k) };
}

/**
 * How many lines the road's title takes: one on a computer; on a phone as many as its box (`span`) needs,
 * the letters growing when zoomed out (it had room for two and ran over the start button and the names).
 */
function roadTitleLines(k: number, title: string, span: { x0: number; x1: number } | null): number {
  if (!span) return 1;
  const size = Math.max(WELCOME.title, MIN_PX / k);
  return Math.max(1, Math.ceil((title.length * size * G.titleCharWidth) / (span.x1 - span.x0)));
}

/**
 * The road title's box on a phone: over the first view's topics, from the right, and when zoomed out
 * as wide as the screen (still from the first topic leftwards), so the growing letters keep to few lines.
 */
function roadTitleSpan(layout: HelixLayout, screenW: number, k: number): { x0: number; x1: number } | null {
  const s = firstViewSpan(layout);
  if (!s) return null;
  const wide = (screenW - 20) / k;
  return wide > s.x1 - s.x0 ? { x0: s.x1 - wide, x1: s.x1 } : s;
}

/**
 * The top of the names above the road at text zoom `k`: they grow upward from the road to stay MIN_PX on
 * screen (`grownBox`), so zoomed out they reach far above their base box; the title goes above that
 * (owner, 2026-11-25: zoomed out on a phone the names ran over the start button).
 */
function roadNamesTop(nodes: PlacedNode[], k: number): number {
  return Math.min(...nodes.map((p) => (p.labelPos === "above" ? p.label.y1 - (p.label.y1 - p.label.y0) * textGrowth(labelBase(p, true), k) : p.label.y0)));
}

/** What a phone's first view of the road shows: the first `firstViewTopics` topics' names, from the right. */
function firstViewSpan(layout: HelixLayout): { x0: number; x1: number } | null {
  const first = Object.values(layout.nodes)
    .filter((p) => p.kind === "topic")
    .sort((a, b) => b.x - a.x)
    .slice(0, LN.firstViewTopics);
  return first.length ? { x0: first[first.length - 1].label.x0, x1: first[0].label.x1 } : null;
}

export function MapCanvas({ c }: { c: MapController }) {
  const { map, layout, view, setView, viewport, hiddenSections, highlightTag } = c;
  const road = layout.road ?? null;
  const onRoad = Boolean(road);
  const garden = layout.garden ?? null;
  const onGarden = Boolean(garden);
  const phone = viewport.w > 0 && viewport.w < PHONE_MAX_WIDTH;
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState(false);
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; moved: boolean; line?: string } | null>(null);
  /** the connection line under the pointer, and where the pointer is on the board (screen px) */
  const [lineHover, setLineHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const restored = useRef(false);
  // Editor: right-click menus and node dragging
  const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(null);
  const [sectionMenu, setSectionMenu] = useState<{ x: number; y: number; sectionId: string } | null>(null);
  const [nodeDrag, setNodeDrag] = useState<NodeDrag | null>(null);
  const nodeDragRef = useRef<NodeDrag | null>(null);
  const suppressClick = useRef(false);
  // phones and tablets: fingers on the board, the kind of the last press, a pinch in progress
  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const lastPointer = useRef<string>("mouse");
  const pinch = useRef<PinchStart | null>(null);
  const touchDrag = useRef<{ pointerId: number; captured: boolean } | null>(null);
  // help: a «؟» button instead of a box on the board; open by itself on the first visit only
  const [touch, setTouch] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  // the first visit on a computer: a one-line hint by «؟» instead of the whole help over the map (owner, UI review 2026-11-25)
  const [helpHint, setHelpHint] = useState(false);
  useEffect(() => {
    try {
      setTouch(window.matchMedia("(hover: none) and (pointer: coarse)").matches);
    } catch {
      /* old browser: the mouse help */
    }
    // once per browser: marked as seen when it opens, so a reload or another page never brings it back;
    // never by itself on a phone-sized screen, where it would cover the map (owner) — «؟» still opens it
    const phoneSized = window.innerWidth < PHONE_MAX_WIDTH;
    if (!phoneSized && !readJson<boolean>(HELP_SEEN_KEY)) {
      setHelpHint(true);
      writeJson(HELP_SEEN_KEY, true);
    }
  }, []);
  const closeHelp = () => setHelpOpen(false);
  const helpOpenRef = useRef(false);
  helpOpenRef.current = helpOpen;
  // D1: the chalk draw-in, each time a map is opened or switched to (a reload of the same map skips it); hidden until the first view is set, so nothing flashes
  const [intro, setIntro] = useState<"pending" | "run" | "done">("pending");
  // the installable app: Chrome's install offer in the help, and no pulse once the app has run before
  const install = useInstall();
  // a phone's install pill (owner, 2026-11-25: the install button was hard to find in the help panel)
  const [pillHidden, setPillHidden] = useState(true);
  useEffect(() => setPillHidden(readJson<boolean>(storageKeys.installPillHidden) === true), []);
  const hidePill = () => {
    writeJson(storageKeys.installPillHidden, true);
    setPillHidden(true);
  };
  // Chrome/Edge/Samsung: the browser's own dialog; iPhone and Firefox: the help panel's steps
  const installFromPill = () => {
    if (install.canPrompt) {
      void promptInstall();
      return;
    }
    setHelpOpen(true);
    requestAnimationFrame(() => document.querySelector(".help__install")?.scrollIntoView({ block: "nearest" }));
  };
  /** starts the draw-in unless this map was the last one drawn; says whether the map was opened or switched to (not reloaded) */
  const startIntro = useCallback(() => {
    const switched = readSessionJson<string | boolean>(DRAWN_KEY) !== map.id;
    writeSessionJson(DRAWN_KEY, map.id);
    setIntro(switched && !reducedMotion() ? "run" : "done");
    return switched;
  }, [map.id]);
  // a phone's road: the draw-in plays over the whole road, its text sized for the first view so the names stay apart, then the view glides in to the first view (owner's request)
  const [overview, setOverview] = useState(false);
  const fittedRef = useRef<View | null>(null);
  useEffect(() => {
    if (intro !== "run") return;
    const t = setTimeout(
      () => {
        setIntro("done");
        // the road's phone entry and the garden's entry: after the draw-in, glide in to the first view
        if (overview && fittedRef.current) c.flyTo(fittedRef.current, onGarden ? GS.entryGlide : LN.overviewGlide);
      },
      // the garden holds its finished picture entryHold before the glide (owner's request)
      onGarden ? GARDEN_INTRO_END + GS.entryHold : (onRoad ? ROAD_INTRO_END : A.drawIn + A.rungFade + A.cloudDelay) + 500,
    );
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [intro, onRoad, onGarden]);
  useEffect(() => {
    // never leave the board hidden, whatever happens to the first view
    const t = setTimeout(() => setIntro((i) => (i === "pending" ? "done" : i)), 2500);
    return () => clearTimeout(t);
  }, []);
  const lastSwitch = useRef(0);
  const holdClicks = () => {
    suppressClick.current = true;
    setTimeout(() => (suppressClick.current = false), 0);
  };

  // the whole-helix fit is also the smallest zoom on this screen
  // (the road: its first view, and the whole road as the smallest zoom; the topics never move, so any layout will do)
  const fitted = useMemo(
    () => (viewport.w && viewport.h ? (road ? fitLine(viewport, layout) : garden ? fitGarden(viewport, layout, map.subtitle ?? map.title) : fitView(viewport, c.baseHeight, layout.cx)) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [viewport, c.baseHeight, layout.cx, layout.width, Boolean(road), Boolean(garden), map.id],
  );
  fittedRef.current = fitted;
  // the visitor may always zoom out to map.zoomOutTo (50%) at least, even where the first view is closer (owner, 2026-11-25);
  // on the garden to garden.zoomOutTo (owner, 2026-12-06: 40% on ألف باء التربية)
  const minK = Math.min(garden ? tokens.garden.zoomOutTo : tokens.map.zoomOutTo,(road && viewport.w ? Math.min(fitted?.k ?? 1, fitLine(viewport, layout, true).k) : fitted?.k) ?? tokens.map.minZoom);
  // the overview ends once the view is back at the first view's zoom (the glide, a pinch, the fit button)
  /**
   * The garden's entry (whole map, draw-in, hold, glide): any wheel, drag, tap or key, a search or a
   * link skips straight to its end, everything drawn on the first view (§16 entry).
   */
  const gardenEntry = useRef(false);
  const skipEntry = useCallback(
    (keepView = false) => {
      if (!gardenEntry.current) return false;
      gardenEntry.current = false;
      c.stopFly();
      setOverview(false);
      setIntro((i) => (i === "pending" ? i : "done"));
      if (!keepView && fittedRef.current) setView(fittedRef.current);
      return true;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setView],
  );
  useEffect(() => {
    if (!overview) gardenEntry.current = false;
  }, [overview]);
  useEffect(() => {
    if (!overview || !onGarden) return;
    const onKey = () => skipEntry();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overview, onGarden, skipEntry]);
  // a search result or a link opens a page during the entry: the entry ends, the page's own move stands
  useEffect(() => {
    if (c.selectedId) skipEntry(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.selectedId]);
  useEffect(() => {
    if (overview && fitted && view.k >= fitted.k - 1e-3) setOverview(false);
  }, [overview, fitted, view.k]);
  const clamp = useCallback((k: number) => Math.min(MAX, Math.max(minK, k)), [minK]);
  const fit = useCallback(() => {
    if (fitted) setView(fitted);
  }, [fitted, setView]);
  // the window changes size (a phone turns, a window is resized): keep the same spot in the
  // middle, so the view (and the one saved for a reload) stays on the helix; never stay zoomed
  // out past the new fit
  const lastViewport = useRef(viewport);
  useEffect(() => {
    const prev = lastViewport.current;
    lastViewport.current = viewport;
    if (!restored.current || !fitted) return;
    // the garden's entry sits below the first view's zoom on purpose; a real resize ends it
    if (gardenEntry.current) {
      if (prev.w && (prev.w !== viewport.w || prev.h !== viewport.h)) skipEntry();
      return;
    }
    setView((v) => {
      const moved = prev.w && (prev.w !== viewport.w || prev.h !== viewport.h) ? { ...v, tx: v.tx + (viewport.w - prev.w) / 2, ty: v.ty + (viewport.h - prev.h) / 2 } : v;
      return moved.k < minK - 1e-6 ? fitted : moved;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitted]);

  // a new visit, or switching to this map, opens on the first view; a reload keeps the view
  // (sessionStorage); `?at=<id>` in the URL scrolls to a section or node instead (shareable)
  useEffect(() => {
    if (restored.current || !fitted) return;
    restored.current = true;
    const at = new URLSearchParams(window.location.search).get("at");
    const switched = startIntro();
    if (at && map.nodes[at]) {
      setView(fitted);
      c.panTo(at);
      return;
    }
    // a view saved for another window size (a turned phone, a resized window) would aim off the screen
    const v = readSessionJson<View & { v?: number; w?: number; h?: number }>(storageKeys.view(map.id));
    const sameSize = v != null && Math.abs((v.w ?? 0) - viewport.w) < 2 && Math.abs((v.h ?? 0) - viewport.h) < 2;
    if (!switched && v && sameSize && v.v === VIEW_VERSION && Number.isFinite(v.k) && Number.isFinite(v.tx) && Number.isFinite(v.ty)) {
      setView({ k: clamp(v.k), tx: v.tx, ty: v.ty });
      return;
    }
    // the garden opens on the whole map, draws itself there, holds, then glides in (§16 entry); a link (#id) goes straight to its page
    if (switched && garden && !reducedMotion() && window.location.hash.length <= 1) {
      gardenEntry.current = true;
      setOverview(true);
      setView(fitGardenWhole(viewport, layout, gardenHeader(textZoom(fitted.k), garden, map.subtitle ?? map.title).top));
      return;
    }
    if (switched && road && phone && !reducedMotion()) {
      setOverview(true);
      setView(fitLine(viewport, layout, true));
      return;
    }
    setView(fitted);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitted, map.id, setView]);

  useEffect(() => {
    if (!restored.current) return;
    const t = setTimeout(() => writeSessionJson(storageKeys.view(map.id), { ...view, v: VIEW_VERSION, w: viewport.w, h: viewport.h }), 300);
    return () => clearTimeout(t);
  }, [view, map.id, viewport.w, viewport.h]);

  // the map's edges for the wheel and for every zoom (filled in each render, below)
  const wheelCtx = useRef<{ extent: { x0: number; x1: number; y0: number; y1: number }; margin: number; road: boolean }>({ extent: { x0: 0, x1: 0, y0: 0, y1: 0 }, margin: 20, road: false });
  const viewportRef = useRef(viewport);
  viewportRef.current = viewport;
  /** after a zoom: the map back inside the screen's edges (zoomed out on a phone it was left half off the screen) */
  const onScreen = (v: View) => (viewportRef.current.w ? keepOnScreen(v, { viewport: viewportRef.current, extent: wheelCtx.current.extent, margin: wheelCtx.current.margin }) : v);

  const zoomAt = useCallback(
    (factor: number, px: number, py: number) => {
      setView((v) => {
        const k = clamp(v.k * factor);
        const f = k / v.k;
        return onScreen({ k, tx: px - (px - v.tx) * f, ty: py - (py - v.ty) * f });
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [setView, clamp],
  );

  // the wheel and a two-finger swipe move the board; Ctrl/⌘+wheel and a trackpad pinch zoom
  // around the pointer (SPEC §5.3; the owner returned to it on 2026-11-25, on every map)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (helpOpenRef.current) setHelpOpen(false);
      if (skipEntry()) return;
      c.stopFly();
      setIntro((i) => (i === "run" ? "done" : i));
      const rect = el.getBoundingClientRect();
      const w = wheelCtx.current;
      const input = { deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, px: e.clientX - rect.left, py: e.clientY - rect.top };
      setView((v) => wheelView(v, input, { viewport: { w: rect.width, h: rect.height }, extent: w.extent, margin: w.margin, road: w.road, clampK: clamp }));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setView, clamp]);

  const onPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    lastPointer.current = e.pointerType;
    if (skipEntry()) {
      if (helpOpen) closeHelp();
      // the tap that ends the entry opens nothing
      suppressClick.current = true;
      setTimeout(() => (suppressClick.current = false), 400);
      return;
    }
    c.stopFly();
    // any touch of the map dismisses the help (SPEC §5.3 v1.2) and ends the draw-in at once
    if (helpOpen) closeHelp();
    if (intro === "run") setIntro("done");
    if (isTouchPointer(e.pointerType)) {
      const rect = e.currentTarget.getBoundingClientRect();
      fingers.current.set(e.pointerId, { x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (fingers.current.size === 2) {
        // second finger: zoom with both, forget any pan or node drag
        const [a, b] = [...fingers.current.values()];
        pinch.current = pinchStart(view, a, b);
        drag.current = null;
        touchDrag.current = null;
        nodeDragRef.current = null;
        setNodeDrag(null);
        for (const id of fingers.current.keys()) {
          try {
            e.currentTarget.setPointerCapture(id);
          } catch {
            /* pointer already gone */
          }
        }
        return;
      }
      if (fingers.current.size > 2) return;
      if (!c.editor || !(e.target as Element).closest(".node")) {
        // one finger pans from anywhere, a circle included; capture only once it really moves,
        // so a plain tap still reaches the circle
        drag.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false };
        touchDrag.current = { pointerId: e.pointerId, captured: false };
        return;
      }
    }
    if (e.button !== 0) return;
    const target = e.target as Element;
    const nodeEl = target.closest<SVGElement>(".node");
    if (nodeEl && c.editor) {
      const id = nodeEl.dataset.id;
      // the garden places every node itself: dragging is off on that layout (SPEC §16.3)
      if (id && !garden && layout.nodes[id] && layout.nodes[id].kind !== "lecture") {
        // No pointer capture yet: capturing on press would make the browser deliver
        // the click to the canvas instead of the circle, so plain clicks would never
        // open the page. Capture starts in onPointerMove once a real drag begins.
        const d: NodeDrag = { id, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, moved: false, over: null, pointerId: e.pointerId };
        nodeDragRef.current = d;
        setNodeDrag(d);
      }
      return;
    }
    // buttons on the board (the welcome line's «ابدأ», chips, the section names) keep their click:
    // capturing the pointer for a drag here would hand the click to the board instead
    if (target.closest(".node, .tagchip, .seclabel, button, a")) return;
    // a press on a connection line still pans; released without moving, it opens the line's page
    drag.current = { x: e.clientX, y: e.clientY, tx: view.tx, ty: view.ty, moved: false, line: target.closest<SVGElement>(".archit")?.dataset.line };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    setDragging(true);
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isTouchPointer(e.pointerType) && fingers.current.has(e.pointerId)) {
      const rect = e.currentTarget.getBoundingClientRect();
      fingers.current.set(e.pointerId, { x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (pinch.current && fingers.current.size >= 2) {
        const [a, b] = [...fingers.current.values()];
        setView(onScreen(pinchView(pinch.current, a, b, clamp)));
        return;
      }
    }
    const td = touchDrag.current;
    if (td && drag.current) {
      const d = drag.current;
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (!d.moved && Math.abs(dx) + Math.abs(dy) > DRAG_THRESHOLD_PX) {
        d.moved = true;
        setDragging(true);
        try {
          e.currentTarget.setPointerCapture(td.pointerId);
          td.captured = true;
        } catch {
          /* pointer already gone */
        }
      }
      if (d.moved) setView((v) => ({ ...v, tx: d.tx + dx, ty: d.ty + dy }));
      return;
    }
    const nd = nodeDragRef.current;
    if (nd) {
      const dx = (e.clientX - nd.x0) / view.k;
      const dy = (e.clientY - nd.y0) / view.k;
      const moved = nd.moved || Math.abs(e.clientX - nd.x0) + Math.abs(e.clientY - nd.y0) > DRAG_THRESHOLD_PX;
      if (moved && !nd.moved) {
        try {
          e.currentTarget.setPointerCapture(nd.pointerId);
        } catch {
          /* pointer already gone */
        }
      }
      let over: string | null = null;
      if (moved) {
        const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<SVGElement>(".node");
        const oid = el?.dataset.id ?? null;
        if (oid && oid !== nd.id && layout.nodes[oid] && layout.nodes[oid].kind !== "lecture" && !map.nodes[oid].ancestors.includes(nd.id)) over = oid;
      }
      const next = { ...nd, dx, dy, moved, over };
      nodeDragRef.current = next;
      setNodeDrag(next);
      return;
    }
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.x;
      const dy = e.clientY - d.y;
      if (Math.abs(dx) + Math.abs(dy) > 2) d.moved = true;
      setView((v) => ({ ...v, tx: d.tx + dx, ty: d.ty + dy }));
      return;
    }
    // fingers have no hover: on touch a tap opens a branch instead
    if (e.pointerType === "mouse") updateHover(e.clientX, e.clientY);
  };
  // Proximity hover: the lecture preview opens when the pointer is near a circle
  // and stays while it is anywhere near the open branch (circle, labels, chain).
  const updateHover = (cx: number, cy: number) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = (cx - rect.left - view.tx) / view.k;
    const y = (cy - rect.top - view.ty) / view.k;
    const next = hoverTarget({
      layout,
      nodes: map.nodes,
      hovered: c.hovered,
      x,
      y,
      k: view.k,
      exclude: (p) => sectionHidden(p.sectionId),
      // names grow when zoomed far out: they count where they are drawn
      labelOf: (p) => labelBoxAt(p, tk, layout.columns, branchTopics.has(p.id), Boolean(road)),
    });
    // moving between siblings of one column moves the rows below; let them settle before the next switch
    const now = performance.now();
    if (next && c.hovered && next !== c.hovered && topicOf(next, map.nodes) === topicOf(c.hovered, map.nodes)) {
      if (now - lastSwitch.current < tokens.anim.settle) return;
      lastSwitch.current = now;
    }
    if (next) c.hoverStart(next);
    else if (c.hovered) c.hoverEnd(c.hovered);
  };
  const onPointerLeave = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === "mouse" && c.hovered) c.hoverEnd(c.hovered);
    setLineHover(null);
  };
  /** a connection line's own page (how the two topics connect), growing out of where it was clicked */
  const openLine = (id: string, x: number, y: number) => {
    setLineHover(null);
    c.openFrom.current = { x, y };
    c.openPage(id);
  };
  /** the pointer is on a line: remember which, and where along it */
  const overLine = (id: string, e: React.PointerEvent) => {
    if (e.pointerType !== "mouse" || drag.current || nodeDragRef.current) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    // in steps of a few pixels: the note follows the pointer without redrawing on every move
    const x = Math.round((e.clientX - rect.left) / 4) * 4;
    const y = Math.round((e.clientY - rect.top) / 4) * 4;
    setLineHover((h) => (h && h.id === id && h.x === x && h.y === y ? h : { id, x, y }));
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (isTouchPointer(e.pointerType)) {
      fingers.current.delete(e.pointerId);
      if (pinch.current) {
        // the pinch ends when a finger lifts; the other finger does not start a pan or a tap
        if (fingers.current.size < 2) pinch.current = null;
        holdClicks();
        return;
      }
      if (touchDrag.current) {
        if (drag.current?.moved) holdClicks();
        touchDrag.current = null;
        drag.current = null;
        setDragging(false);
        return;
      }
    }
    const nd = nodeDragRef.current;
    if (nd) {
      nodeDragRef.current = null;
      setNodeDrag(null);
      if (nd.moved) {
        suppressClick.current = true;
        setTimeout(() => (suppressClick.current = false), 0);
        if (nd.over) c.openDialog({ kind: "move", id: nd.id, target: nd.over });
        else {
          const p = layout.nodes[nd.id];
          attempt(c, ar.dragHint, () => api.updateMap(map.id, { override: { id: nd.id, xy: { x: p.x + nd.dx, y: p.y + nd.dy } } }));
        }
      }
      return;
    }
    // the road: a pan that ends is not a click on the empty board (which closes the open topic)
    if (road && drag.current?.moved) holdClicks();
    const pressed = drag.current;
    if (pressed?.line && !pressed.moved && !isTouchPointer(e.pointerType)) openLine(pressed.line, e.clientX, e.clientY);
    drag.current = null;
    setDragging(false);
  };

  const nodeMenuItems = (id: string): MenuItem[] => {
    const n = map.nodes[id];
    const lecture = n.type === "lecture";
    const items: MenuItem[] = [
      { label: ar.openPage, onPick: () => c.openPage(id) },
      { label: ar.rename, onPick: () => c.openDialog({ kind: "rename", id }) },
    ];
    if (!lecture) {
      items.push({ label: ar.addSubtopic, onPick: () => c.openDialog({ kind: "newPage", parent: id, type: "subtopic" }) });
      items.push({ label: ar.addLecture, onPick: () => c.openDialog({ kind: "newPage", parent: id, type: "lecture" }) });
    }
    if (lecture) items.push({ label: ar.attachPdf, onPick: () => c.openPage(id) });
    items.push({ label: ar.addTag, onPick: () => c.openDialog({ kind: "addTag", id }) });
    if (!lecture && n.children.length) {
      items.push({ label: c.isUnfolded(id) ? ar.foldBranch : ar.unfoldBranch, onPick: () => c.toggleUnfold(id) });
    }
    items.push({ label: ar.moveUnder, onPick: () => c.openDialog({ kind: "move", id }) });
    items.push({ separator: true, label: "" });
    items.push({ label: ar.delete, danger: true, onPick: () => c.openDialog({ kind: "delete", id }) });
    return items;
  };
  const sectionMenuItems = (sectionId: string): MenuItem[] => [
    { label: ar.openPage, onPick: () => c.openPage(sectionId) },
    { label: ar.rename, onPick: () => c.openDialog({ kind: "rename", id: sectionId }) },
    { label: ar.changeColor, onPick: () => c.openDialog({ kind: "color", id: sectionId }) },
    { label: ar.newTopic, onPick: () => c.openDialog({ kind: "newPage", parent: sectionId, type: "topic" }) },
    { separator: true, label: "" },
    { label: ar.delete, danger: true, onPick: () => c.openDialog({ kind: "delete", id: sectionId }) },
  ];

  // --- section visibility, connections, highlight ---
  const sectionHidden = (id: string | null | undefined) => Boolean(id && hiddenSections.has(id));
  const placed = useMemo(() => Object.values(layout.nodes).filter((p) => !(p.sectionId && hiddenSections.has(p.sectionId))), [layout.nodes, hiddenSections]);
  const sections = useMemo(() => layout.sections.filter((s) => !hiddenSections.has(s.sectionId)), [layout.sections, hiddenSections]);
  const rungs = useMemo(() => layout.rungs.filter((r) => !hiddenSections.has(r.sectionId)), [layout.rungs, hiddenSections]);
  const chains = useMemo(() => layout.chains.filter((e) => !hiddenSections.has(e.sectionId)), [layout.chains, hiddenSections]);
  const cloudHidden = layout.sections.some((s) => s.kind === "cloud" && sectionHidden(s.sectionId));

  const colors = useMemo(() => [...new Set(chains.filter((e) => e.kind === "path" || e.arrow).map((e) => e.color))], [chains]);

  // a line ends on a node that is shown to stay; a branch that only opens while its topic is under the pointer
  // does not take the line's end, so the lines stand still on hover (owner, 2026-12-05)
  const isPlaced = useCallback((id: string) => Boolean(layout.nodes[id]) && !layout.nodes[id].transient, [layout.nodes]);
  const lines = useMemo(
    () =>
      visibleConnections({
        connections: map.connections,
        nodes: map.nodes,
        isPlaced,
        hiddenSections,
        chosenTags: c.chosenTags,
        highlightTag,
      }),
    [map.connections, map.nodes, isPlaced, hiddenSections, c.chosenTags, highlightTag],
  );
  // connection lines stay quiet unless they touch the topic being looked at (hovered, or
  // the open page's), carry the highlighted tag, or are under the pointer; then the others fade (SPEC §5.5)
  const focusId = c.hovered ?? (c.selectedId && map.nodes[c.selectedId] ? c.selectedId : null);
  const focusTopic = focusId ? topicOf(focusId, map.nodes) : null;
  const tk = textZoom(overview && fitted ? Math.max(view.k, fitted.k) : view.k);
  // topics whose branch is drawn: zoomed far out, their grown names stop short of the column
  const branchTopics = useMemo(() => new Set(layout.chains.filter((ch) => ch.kind === "link").map((ch) => ch.topic)), [layout.chains]);
  // the least two lines over the same stretch are apart: wider in map units when zoomed out, so they stay apart on screen
  const laneGap = Math.min(AR.laneGapMax, Math.max(AR.laneGap, AR.laneGapPx / tk));
  // every line's path: out to the edge beyond the topic names, half a circle outward, and back in
  // where each name beside a circle is drawn at this zoom (names grow when zoomed far out)
  const names = useMemo(() => new Map(placed.filter((p) => p.labelPos === "side").map((p) => [p.id, labelBoxAt(p, tk, layout.columns, branchTopics.has(p.id))])), [placed, tk, layout.columns, branchTopics]);
  // the names that are shown to stay (not the rows of a branch that is only open under the pointer), as the lines
  // see them: a line is routed by these alone, so it stands still while a topic is hovered (owner, 2026-12-05)
  const restNames = useMemo(() => {
    const kept = new Set(layout.chains.filter((ch) => ch.kind === "link" && !ch.transient).map((ch) => ch.topic));
    return new Map(placed.filter((p) => p.labelPos === "side" && !p.transient).map((p) => [p.id, labelBoxAt(p, tk, layout.columns, kept.has(p.id))]));
  }, [placed, tk, layout.columns, layout.chains]);
  const routes = useMemo(() => {
    /** the free channel past a name: midway to the next name above or below it, no further than labelClear */
    const channel = (id: string, box: Box, dir: 1 | -1) => {
      let room = AR.labelClear * 2;
      for (const [other, q] of restNames) {
        if (other === id || q.x1 <= box.x0 || q.x0 >= box.x1) continue;
        // only names on that side of this one; two boxes that touch leave no room, and the line takes the seam between them
        if (dir > 0 ? q.y0 + q.y1 <= box.y0 + box.y1 : q.y0 + q.y1 >= box.y0 + box.y1) continue;
        room = Math.min(room, Math.max(0, dir > 0 ? q.y0 - box.y1 : box.y0 - q.y1));
      }
      return { at: (dir > 0 ? box.y1 : box.y0) + (dir * room) / 2, room };
    };
    const end = (id: string): RouteEnd | null => {
      const p = layout.nodes[id];
      if (!p) return null;
      const box = restNames.get(id) ?? circleBox(p);
      const over = channel(id, box, -1).at;
      let under = channel(id, box, 1);
      // a topic's branch hangs under it, a row every chainStep from its own row: the line passes between two rows
      // (the first gap clear of the topic's name), so it is not struck through a subtopic's name when the branch opens
      if (p.kind === "topic" && map.nodes[id]?.children.some((ch) => map.nodes[ch]?.type === "subtopic")) {
        const gap = p.y + (Math.max(0, Math.ceil((box.y1 - p.y) / H.chainStep - 0.5)) + 0.5) * H.chainStep;
        if (gap <= box.y1 + under.room) under = { at: gap, room: under.room };
      }
      return { id, x: p.x, y: p.y, r: p.r, side: p.side, over, under: under.at, row: layout.nodes[topicOf(id, map.nodes)]?.y ?? p.y, onStrand: p.kind === "topic" };
    };
    if (road) {
      // the road (owner, 2026-12-06: «curves, without weird up and downs»): each line is one smooth curve under the
      // road, from its topic's circle straight to the other's, dipping just below the counts; a longer line dips a
      // little deeper, so the lines lie inside one another and never run round the end of the road
      const topics = placed.filter((p) => p.kind === "topic" && !p.transient);
      const below = Math.max(...topics.map((p) => (p.under ? p.under.y0 + (p.under.y1 - p.under.y0) * textGrowth(LN.countSize, tk) : p.y + p.r)));
      const out: Route[] = [];
      for (const l of lines) {
        const a = layout.nodes[topicOf(l.from, map.nodes)];
        const b = layout.nodes[topicOf(l.to, map.nodes)];
        if (!a || !b || Math.abs(a.x - b.x) < 1) continue;
        const span = Math.abs(a.x - b.x);
        const depth = below - a.y + AR.minDepth * 0.5 + Math.min(span * 0.08, AR.laneGapMax * 6);
        // leave each circle on its lower side, leaning toward the other topic
        const leave = (p: PlacedNode, q: PlacedNode) => ({ x: p.x + Math.sign(q.x - p.x) * p.r * 0.7, y: p.y + p.r * 0.7 });
        const p0 = leave(a, b);
        const p3 = leave(b, a);
        // a cubic with both handles at h reaches 3/4 of h
        const h = (a.y + depth - p0.y) / 0.75;
        const lean = Math.sign(b.x - a.x) * span * 0.15;
        const arch: [Pt, Pt, Pt, Pt] = [p0, { x: p0.x + lean, y: p0.y + h }, { x: p3.x - lean, y: p3.y + h }, p3];
        const f1 = (n: number) => Math.round(n * 10) / 10;
        out.push({
          id: l.id,
          side: 1,
          edge: a.y,
          depth,
          x: (a.x + b.x) / 2,
          y0: p0.y,
          y1: p3.y,
          d: `M ${f1(p0.x)} ${f1(p0.y)} C ${arch.slice(1).map((p) => `${f1(p.x)} ${f1(p.y)}`).join(" ")}`,
          arch,
        });
      }
      return new Map(out.map((r) => [r.id, r]));
    }
    if (garden) {
      // the garden (owner, 2026-12-06: «curves, without weird up and downs»): each line is one smooth bow, out of its
      // topic sideways, round beyond the area frames and back into the other topic; no hop over the path, no kink
      // at its ends. A longer line bows a little further out, and one round a shorter one a gap beyond it.
      const frame = layout.width < G.width ? G.phoneMargin : G.margin;
      const names = placed.filter((p) => p.kind === "topic" && restNames.has(p.id)).map((p) => restNames.get(p.id)!);
      const edge = { [1]: Math.max(layout.width - frame, ...names.map((b) => b.x1)), [-1]: Math.min(frame, ...names.map((b) => b.x0)) } as Record<1 | -1, number>;
      const node = (id: string) => layout.nodes[id] ?? layout.nodes[topicOf(id, map.nodes)];
      const pairs = lines.flatMap((l) => {
        const a = node(l.from);
        const b = node(l.to);
        return a && b && a.id !== b.id && Math.abs(a.y - b.y) >= 1 ? [{ l, a, b, span: Math.abs(a.y - b.y) }] : [];
      });
      const count: Record<1 | -1, number> = { [1]: 0, [-1]: 0 };
      const done: { s: 1 | -1; y0: number; y1: number; depth: number }[] = [];
      const out: Route[] = [];
      for (const { l, a, b, span } of [...pairs].sort((p, q) => p.span - q.span || (p.l.id < q.l.id ? -1 : 1))) {
        const sa: 1 | -1 = a.x >= layout.cx ? 1 : -1;
        const sb: 1 | -1 = b.x >= layout.cx ? 1 : -1;
        // both on one side: that side; else the side with fewer lines, a tie going to the upper topic's side
        const s: 1 | -1 = sa === sb ? sa : count[1] !== count[-1] ? (count[1] < count[-1] ? 1 : -1) : a.y <= b.y ? sa : sb;
        count[s]++;
        const [y0, y1] = [Math.min(a.y, b.y), Math.max(a.y, b.y)];
        const inner = done.filter((q) => q.s === s && q.y0 >= y0 - 0.5 && q.y1 <= y1 + 0.5);
        const depth = Math.min(AR.minDepth + span * 0.06, AR.laneGapMax * 8);
        const reach = Math.max(depth, ...inner.map((q) => q.depth + laneGap));
        done.push({ s, y0, y1, depth: reach });
        // out of the topic straight to just past the frame, then half an oval round the outside and back in: the
        // oval leaves and meets that straight run level, so the line has no corner and no kink
        const e = edge[s] + s * laneGap;
        const ym = (a.y + b.y) / 2;
        const ry = (b.y - a.y) / 2;
        const QT = 0.5523;
        const arch: [Pt, Pt, Pt, Pt] = [{ x: e, y: a.y }, { x: e + s * QT * reach, y: a.y }, { x: e + s * reach, y: ym - QT * ry }, { x: e + s * reach, y: ym }];
        const back: [Pt, Pt, Pt, Pt] = [{ x: e + s * reach, y: ym }, { x: e + s * reach, y: ym + QT * ry }, { x: e + s * QT * reach, y: b.y }, { x: e, y: b.y }];
        const peak = e + s * reach;
        const f1 = (n: number) => Math.round(n * 10) / 10;
        const c = (k: [Pt, Pt, Pt, Pt]) => `C ${k.slice(1).map((p) => `${f1(p.x)} ${f1(p.y)}`).join(" ")}`;
        const d = `M ${f1(a.x + s * a.r)} ${f1(a.y)} L ${f1(e)} ${f1(a.y)} ${c(arch)} ${c(back)} L ${f1(b.x + s * b.r)} ${f1(b.y)}`;
        out.push({
          id: l.id,
          side: s,
          edge: e,
          depth: reach,
          x: peak,
          y0: a.y,
          y1: b.y,
          d,
        });
      }
      return new Map(out.map((r) => [r.id, r]));
    }
    const input = lines.flatMap((l) => {
      const a = end(l.from);
      const b = end(l.to);
      return a && b ? [{ id: l.id, a, b }] : [];
    });
    // the edge on each side lies just beyond the topic names: from there a line is free to sweep out and round
    const topicNames = placed.filter((p) => p.kind === "topic" && restNames.has(p.id)).map((p) => restNames.get(p.id)!);
    const edge = {
      right: Math.max(layout.cx + H.amplitude, ...topicNames.map((b) => b.x1)) + AR.laneOffset,
      left: Math.min(layout.cx - H.amplitude, ...topicNames.map((b) => b.x0)) - AR.laneOffset,
    };
    // what a straight run should not cross: only what is shown to stay, so a hover never sends a line to the other side
    const blocks = placed
      .filter((p) => !p.transient)
      .flatMap((p) => [
        { id: p.id, box: circleBox(p) },
        { id: p.id, box: p.label },
      ]);
    return new Map(routeLines(input, { edge, minDepth: AR.minDepth, gap: Math.max(laneGap, AR.laneStep), obstacles: blocks, arch: { rows: AR.archRows, lift: AR.archLift }, hop: { rows: AR.hopRows, bulge: AR.hopBulge }, maxDepth: AR.depthMax, axis: layout.cx, lift: AR.liftOff }).map((r) => [r.id, r]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, layout, map.nodes, placed, restNames, laneGap, tk, Boolean(road), Boolean(garden)]);
  const hoverLineId = lineHover?.id ?? null;
  /**
   * On the road and the garden a line takes the colour of the later of its two topics, in the order they are read
   * (the road right to left, the garden top down), so the lines keep to the map's own colours (owner, 2026-12-06);
   * the later one, since the first topics, which share one colour, join most of the others.
   */
  const ownColor = (from: string, to: string) => {
    const [a, b] = [layout.nodes[topicOf(from, map.nodes)], layout.nodes[topicOf(to, map.nodes)]];
    const later = !a ? b : !b ? a : road ? (a.x <= b.x ? a : b) : a.y >= b.y ? a : b;
    return later?.color || tokens.color.chalk;
  };
  const arcs = useMemo(
    () =>
      lines.flatMap((l) => {
        const route = routes.get(l.id);
        if (!route) return [];
        const hi = l.id === hoverLineId || l.highlighted || Boolean(focusTopic && (topicOf(l.from, map.nodes) === focusTopic || topicOf(l.to, map.nodes) === focusTopic));
        return [{ l, route, hi, color: road || garden ? ownColor(l.from, l.to) : tagColor(l.tags[0], map.tagOrder, tokens.color.tagPalette) }];
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lines, routes, map.nodes, map.tagOrder, focusTopic, hoverLineId, layout],
  );
  const anyHi = arcs.some((x) => x.hi);
  // the road title's box follows the same zoom as the letters (the overview keeps the first view's)
  const titleSpan = road && phone ? roadTitleSpan(layout, viewport.w, overview && fitted ? Math.max(view.k, fitted.k) : view.k) : null;
  const header = useMemo(() => headerAt(tk), [tk]);
  // where a wheel move stops: the map's edges, the title above it included
  wheelCtx.current = {
    extent: {
      // the lanes of the connection lines lie beyond the names: the board must scroll that far
      x0: Math.min(layout.bounds.minX, ...arcs.map((x) => x.route.x - laneGap)),
      x1: Math.max(layout.bounds.maxX, ...arcs.map((x) => x.route.x + laneGap)),
      y0: road ? roadNamesTop(Object.values(layout.nodes), tk) - roadHeader(tk, roadTitleLines(tk, map.subtitle ?? "", titleSpan)).h : garden ? gardenHeader(tk, garden, map.subtitle ?? map.title).top : header.top,
      // the road's curves dip under the counts: the board scrolls past the deepest
      y1: Math.max(layout.height, ...arcs.map((x) => (road ? x.route.edge + x.route.depth + laneGap : -Infinity))),
    },
    margin: phone ? 10 : 20,
    road: Boolean(road),
  };

  // D2: the hovered branch stays bright, the rest dims; D1: each part's delay in the draw-in
  const hoverTopic = c.hovered ? topicOf(c.hovered, map.nodes) : null;
  const helixBands = layout.sections.filter((b) => b.kind === "helix");
  const helixTop = helixBands[0]?.top ?? 0;
  const helixHeight = helixBands.length ? helixBands[helixBands.length - 1].top + helixBands[helixBands.length - 1].height - helixTop : 1;
  const drawDelay = (y: number) => Math.round(A.drawIn * Math.min(1, Math.max(0, (y - helixTop) / helixHeight)));
  // the road draws itself in from the right edge to the house
  const roadDelay = (x: number) => (road ? Math.round(LN.drawIn * Math.min(1, Math.max(0, (road.centre.x1 - x) / Math.max(1, road.centre.x1 - road.house.x)))) : 0);
  // the garden's path draws from the top down; an area and its nodes appear as it reaches them
  const gardenDelay = (y: number) => (garden ? Math.round(G.drawIn * Math.min(1, Math.max(0, y / Math.max(1, garden.scene.y)))) : 0);
  const nodeDelay = (p: PlacedNode) =>
    road ? roadDelay(p.x) + A.rungFade : garden ? gardenDelay(p.y) + A.rungFade : p.sectionId && layout.sections.find((b) => b.sectionId === p.sectionId)?.kind === "cloud" ? A.drawIn + A.cloudDelay : drawDelay(p.y) + A.rungFade;
  const introOn = intro !== "done";
  // what lies under an open column fades further, so the branch reads on its own
  const underBranch = useMemo(() => {
    const out = new Set<string>();
    if (!hoverTopic) return out;
    const branch = placed.filter((p) => p.topic === hoverTopic && p.kind !== "topic");
    if (!branch.length) return out;
    const boxes = branch.flatMap((p) => [circleBox(p), labelBoxAt(p, tk, layout.columns, branchTopics.has(p.id), Boolean(road))]);
    for (const p of placed) {
      if (p.topic === hoverTopic) continue;
      const mine = [circleBox(p), labelBoxAt(p, tk, layout.columns, branchTopics.has(p.id), Boolean(road))];
      if (mine.some((m) => boxes.some((b) => boxesOverlap(m, b, 2)))) out.add(p.id);
    }
    return out;
  }, [hoverTopic, placed, tk, layout.columns, branchTopics]);
  // a hover preview that closes fades out instead of vanishing
  const transientNodes = useMemo(() => placed.filter((p) => p.transient), [placed]);
  const leftNodes = useLeaving(transientNodes, (p) => p.id, A.hoverOut, intro === "done");
  const leavingNodes = useMemo(() => leftNodes.filter((p) => !layout.nodes[p.id]), [leftNodes, layout.nodes]);
  const leftArcs = useLeaving(arcs, (x) => x.l.id, A.arcOut, intro === "done");
  const leavingArcs = useMemo(() => leftArcs.filter((x) => !arcs.some((a) => a.l.id === x.l.id)), [leftArcs, arcs]);
  // what a diamond chip must not cover: every circle and label on the board, and the chips before it
  const obstacles = useMemo(() => placed.flatMap((p) => [circleBox(p), names.get(p.id) ?? p.label]), [placed, names]);
  const chips = useMemo(() => {
    const g = textGrowth(12, tk);
    const h = 24 * g;
    const sized = arcs
      .filter((x) => x.hi)
      .map(({ l, route, color }) => {
        const full = l.tags.map((t) => `#${t}`).join(" · ");
        const short = l.tags.map((t) => `#${t.length > CHIP_TAG_MAX ? t.slice(0, CHIP_TAG_MAX - 1) + "…" : t}`).join(" · ");
        return { l, route, color, w: Math.min(240, 34 + short.length * 6.6) * g, h, g, short, full };
      });
    const at = placeChips(
      sized.map((x) => ({ id: x.l.id, route: x.route, w: x.w, h: x.h })),
      obstacles,
    );
    return sized.map(({ l, color, w, g, short, full }) => ({ l, color, pt: at.get(l.id)!, w, h, g, short, full }));
  }, [arcs, obstacles, tk]);
  // the line under the pointer says what it joins, beside the pointer
  const lineTip = useMemo(() => {
    if (!lineHover) return null;
    const hit = arcs.find((x) => x.l.id === lineHover.id);
    const conn = map.connections.find((k) => k.id === lineHover.id);
    if (!hit || !conn) return null;
    return {
      x: lineHover.x,
      y: lineHover.y,
      color: hit.color,
      tags: conn.tags.map((t) => `#${t}`).join(" · "),
      names: `${map.nodes[conn.a]?.title ?? ""} ↔ ${map.nodes[conn.b]?.title ?? ""}`,
    };
  }, [lineHover, arcs, map.connections, map.nodes]);

  const highlightCount = useMemo(() => {
    if (!highlightTag) return 0;
    return Object.values(map.nodes).filter((n) => n.tags.includes(highlightTag)).length;
  }, [map.nodes, highlightTag]);

  const toggleSection = (id: string) =>
    c.setPrefs((p) => ({ ...p, hiddenSections: p.hiddenSections.includes(id) ? p.hiddenSections.filter((s) => s !== id) : [...p.hiddenSections, id] }));

  const strandStyle = (d: string, opacity: number, glow: boolean): React.CSSProperties =>
    ({ d: `path("${d}")`, fill: "none", stroke: "var(--color-chalk)", strokeWidth: glow ? H.strand.glowWidth : H.strand.width, strokeLinecap: "round", strokeLinejoin: "round", opacity: glow ? H.strand.glowOpacity : opacity }) as React.CSSProperties;

  // the welcome button opens the visitor's next lecture, the card growing out of the button
  const resumeId = c.showProgress ? continueTarget(c.progress, map.courseOrder) : null;
  const resume = resumeId ? map.nodes[resumeId] : null;
  // every lecture finished: the button says so and opens nothing (owner's request); a new lecture brings «تابع» back
  const upToDate = c.showProgress && allDone(c.progress, map.courseOrder);
  const start = (e: React.MouseEvent<HTMLElement>, id: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    c.openFrom.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    c.openPage(id);
  };

  // Everything on the board, built only when what it shows changes: a pan moves
  // the one transform above it and leaves these thousands of elements alone.
  const board = useMemo(
    () => (
      <>
      {road && <RoadScene r={road} />}
      {road && map.subtitle && (
        <RoadTitle x={layout.cx} y={roadNamesTop(placed.filter((p) => p.kind === "topic"), tk)} k={tk} title={map.subtitle} span={titleSpan}>
          {map.courseOrder[0] && <StartButtons first={map.courseOrder[0]} resume={resume} upToDate={upToDate} still={install.ranBefore} growth={textGrowth(15, tk)} start={start} fromRight={phone} />}
        </RoadTitle>
      )}
      {garden && (
        <GardenBoard g={garden} bands={sections} c={c} k={tk} delay={gardenDelay} title={map.subtitle ?? map.title}>
          {map.courseOrder[0] && <StartButtons first={map.courseOrder[0]} resume={resume} upToDate={upToDate} still={install.ranBefore} growth={textGrowth(15, tk)} start={start} />}
        </GardenBoard>
      )}
      {/* the connection lines lie under the helix: where one crosses to the other side it passes behind the strands and along its topic's bar (SPEC §5.5 v1.3) */}
      <g className="arcs">
        {leavingArcs.map(({ l, route, color }) => (
          <path key={`out-${l.id}`} className="arc arc--leaving" d={route.d} pathLength={1} style={{ stroke: color, strokeWidth: tokens.arc.width * Math.max(1, 1 / tk), opacity: tokens.arc.opacityQuiet }} />
        ))}
        {arcs.map(({ l, route, hi, color }) => (
          <path
            key={l.id}
            className={`arc${hi ? " arc--hi" : anyHi ? " arc--other" : ""}`}
            d={route.d}
            pathLength={1}
            style={{ stroke: color, strokeWidth: (l.id === hoverLineId ? AR.widthHover : AR.width) * Math.max(1, 1 / tk), opacity: hi ? AR.opacityHi : anyHi ? AR.opacityOther : AR.opacityQuiet }}
          />
        ))}
      </g>
      {/* strands and the ground line: a soft glow under each chalk line, with a chalky edge (SPEC §6.3, v1.2 texture) */}
      {!road && !garden && (
      <g className="chalk" filter="url(#chalk)" aria-hidden="true">
        <g className="strands">
          <path className="strand" pathLength={1} style={strandStyle(layout.strands.a, H.strand.opacityA, true)} />
          <path className="strand" pathLength={1} style={strandStyle(layout.strands.a, H.strand.opacityA, false)} />
          <path className="strand" pathLength={1} style={strandStyle(layout.strands.b, H.strand.opacityB, true)} />
          <path className="strand" pathLength={1} style={strandStyle(layout.strands.b, H.strand.opacityB, false)} />
        </g>
        <g className="helix-move" style={{ transform: `translate(0px, ${layout.ground.y}px)` }}>
          <path d={`M ${layout.ground.x1} 0 Q ${layout.cx} -10 ${layout.ground.x2} 0`} className="ground__line" pathLength={1} />
        </g>
      </g>
      )}
      {layout.cloud && !cloudHidden && (
        <g className="cloud" aria-hidden="true" style={{ ["--d" as string]: `${A.drawIn + A.cloudDelay}ms` }}>
          <ellipse cx={layout.cloud.cx} cy={layout.cloud.cy} rx={layout.cloud.rx} ry={layout.cloud.ry} className="cloud__ellipse" strokeDasharray={H.cloudDash} />
          {layout.cloudLink && <line x1={layout.cloudLink.x1} y1={layout.cloudLink.y1} x2={layout.cloudLink.x2} y2={layout.cloudLink.y2} className="cloud__link" />}
        </g>
      )}
      {rungs.map((r) => (
        <g key={r.id} className={`rung helix-move${r.id === hoverTopic ? " rung--focus" : ""}`} style={{ transform: `translate(0px, ${r.y}px)`, ["--d" as string]: `${drawDelay(r.y)}ms` }} aria-hidden="true">
          <line x1={r.x1} y1={0} x2={r.x2} y2={0} stroke={r.color} strokeWidth={H.rung.width} strokeOpacity={H.rung.opacity} strokeLinecap="round" />
        </g>
      ))}
      <g className="archits">
        {/* what the pointer meets: a wide unseen strip along each line, one lane wide, so every line can be pointed at and clicked */}
        {arcs.map(({ l, route }) => (
          <path
            key={`hit-${l.id}`}
            className="archit"
            data-line={l.id}
            d={route.d}
            style={{ strokeWidth: laneGap }}
            onPointerEnter={(e) => overLine(l.id, e)}
            onPointerMove={(e) => overLine(l.id, e)}
            onPointerLeave={() => setLineHover((h) => (h?.id === l.id ? null : h))}
            onClick={(e) => {
              // a finger's tap; a mouse click is read on release (the press starts a pan)
              if (suppressClick.current || !isTouchPointer(lastPointer.current)) return;
              e.stopPropagation();
              openLine(l.id, e.clientX, e.clientY);
            }}
          />
        ))}
      </g>
      {chains.map((e) => (
        <ChainLine key={`${e.kind}-${e.topic ?? e.x1}${e.arrow ? `-${e.x2}-${e.y2}` : ""}`} e={e} focus={Boolean(hoverTopic && e.topic === hoverTopic)} />
      ))}
      {sections.filter((s) => s.kind !== "garden").map((s) => (
        <SectionLabel key={s.sectionId} s={s} c={c} k={tk} delay={s.label ? drawDelay(s.label.y) + A.rungFade : A.drawIn + A.cloudDelay} onMenu={c.editor ? (id, e) => setSectionMenu({ x: e.clientX, y: e.clientY, sectionId: id }) : undefined} />
      ))}
      {!road && !garden && (
      <g className="ground helix-move" style={{ transform: `translate(0px, ${layout.ground.y}px)`, ["--d" as string]: `${A.drawIn}ms` }} aria-hidden="true">
        <g transform={`translate(0 ${-layout.ground.y})`} className="ground__figures" style={{ strokeWidth: H.ground.figureStroke }}>
          {layout.ground.figures.map((f, i) => (
            <g key={i} className="ground__figure">
              <circle cx={f.x} cy={f.headY} r={f.r} />
              <path d={f.path} />
            </g>
          ))}
        </g>
        <foreignObject x={layout.cx - 300} y={H.ground.captionOffset - 15 * textGrowth(FS.small, tk)} width={600} height={30 * textGrowth(FS.small, tk)}>
          <div className="ground__caption" dir="rtl" style={{ fontSize: FS.small * textGrowth(FS.small, tk) }}>
            {ar.groundCaption(map.sections[map.sections.length - 1]?.title ?? "")}
          </div>
        </foreignObject>
      </g>
      )}
      {map.subtitle && !road && !garden && (
        // wide enough for «تابع» with its lecture's title and «من البداية» when they grow far out
        <foreignObject x={layout.cx - 1800} y={header.welcomeTop} width={3600} height={header.welcomeH}>
          <div className="welcome" dir="rtl" style={{ height: header.welcomeH, gap: WELCOME.gap }}>
            <div className="welcome__title" style={{ fontSize: header.titleSize }}>
              {map.subtitle}
            </div>
            {map.courseOrder[0] && <StartButtons first={map.courseOrder[0]} resume={resume} upToDate={upToDate} still={install.ranBefore} growth={header.buttonGrowth} start={start} />}
          </div>
        </foreignObject>
      )}
      {leavingNodes.map((p) => (
        <Node key={`out-${p.id}`} p={p} c={c} drag={null} dropTarget={false} suppressClick={suppressClick} lastPointer={lastPointer} k={tk} leaving />
      ))}
      {placed.map((p) => (
        <Node
          key={p.id}
          focus={Boolean(hoverTopic && p.topic === hoverTopic)}
          under={underBranch.has(p.id)}
          delay={introOn ? nodeDelay(p) : 0}
          p={p}
          c={c}
          drag={nodeDrag?.id === p.id ? nodeDrag : null}
          dropTarget={nodeDrag?.over === p.id}
          suppressClick={suppressClick}
          lastPointer={lastPointer}
          onMenu={c.editor ? (id, e) => setMenu({ x: e.clientX, y: e.clientY, id }) : undefined}
          k={tk}
        />
      ))}
      {chips.map(({ l, color, pt, w, h, g, short, full }) => (
        <ArcChip key={l.id} l={l} c={c} color={color} pt={pt} w={w} h={h} g={g} short={short} full={full} />
      ))}
      </>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [layout, placed, sections, rungs, chains, cloudHidden, tk, header, arcs, chips, hoverLineId, laneGap, anyHi, leavingNodes, leavingArcs, hoverTopic, underBranch, introOn, nodeDrag, c.hovered, c.selectedId, c.unfolded, c.map, c.editor, highlightTag, obstacles, branchTopics, c.showProgress, c.doneCount, resumeId, upToDate, phone],
  );

  return (
    <>
      {/* the board's grain: its own layer under the map, so panning never redraws it (SPEC §5.3 v1.2) */}
      <svg className="board-noise" aria-hidden="true">
        <filter id="board-noise">
          <feTurbulence type="fractalNoise" baseFrequency={tokens.texture.noiseFrequency} numOctaves={tokens.texture.noiseOctaves} stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#board-noise)" opacity={tokens.texture.noiseOpacity} />
      </svg>
      <svg
        ref={svgRef}
        className={`canvas${dragging ? " dragging" : ""}${highlightTag ? " canvas--hi" : ""}${c.editor ? " canvas--editor" : ""}${hoverTopic ? " canvas--focus" : ""} canvas--intro-${intro}`}
        role="img"
        aria-label={map.title}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onPointerLeave={onPointerLeave}
        onClick={(e) => {
          if (road || garden) {
            // the road: a click or tap on the empty board closes the open topic (SPEC §15.2 step 3); the garden: its open node (§16.2 step 4)
            if (suppressClick.current || (e.target as Element).closest(".node, .tagchip, .seclabel, button, a")) return;
            c.foldAll();
            c.hoverClear();
            return;
          }
          if (!isTouchPointer(lastPointer.current) || suppressClick.current) return;
          if (!(e.target as Element).closest(".node, .tagchip, .seclabel")) c.hoverClear();
        }}
      >
        <defs>
          <filter id="chalk" x="-5%" y="-2%" width="110%" height="104%">
            <feTurbulence type="fractalNoise" baseFrequency={tokens.texture.chalkFrequency} numOctaves={2} seed={3} result="grain" />
            <feDisplacementMap in="SourceGraphic" in2="grain" scale={tokens.texture.chalkScale} xChannelSelector="R" yChannelSelector="G" />
          </filter>
          {colors.map((color) => (
            <marker key={color} id={markerId(color)} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" markerUnits="userSpaceOnUse" orient="auto">
              <path d="M0 0L10 5L0 10z" style={{ fill: color }} />
            </marker>
          ))}
        </defs>
        <g className="board" transform={`translate(${view.tx} ${view.ty}) scale(${view.k})`} style={{ ["--pulse-delay" as string]: `${intro === "run" ? A.drawIn + A.rungFade : 0}ms` }}>
          {/* the garden's layout depends on the screen's width (a phone gets the narrow one): nothing is drawn until
              it is measured, so the first frame is the right layout and the draw-in plays once, on it (SPEC §16 follow-up) */}
          {!garden || viewport.w > 0 ? board : null}
        </g>
      </svg>
      {menu && map.nodes[menu.id] && (
        <ContextMenu x={menu.x} y={menu.y} items={nodeMenuItems(menu.id)} onClose={() => setMenu(null)} heading={map.nodes[menu.id].label} color={layout.nodes[menu.id]?.color} />
      )}
      {sectionMenu && (
        <ContextMenu
          x={sectionMenu.x}
          y={sectionMenu.y}
          items={sectionMenuItems(sectionMenu.sectionId)}
          onClose={() => setSectionMenu(null)}
          heading={map.nodes[sectionMenu.sectionId]?.title}
          color={map.sections.find((s) => s.id === sectionMenu.sectionId)?.color}
        />
      )}

      {phone && !helpOpen && !pillHidden && !install.standalone && (install.canPrompt || install.ios || install.menu) && (
        <div className="installpill">
          <button type="button" className="secmenu__btn installpill__btn" onClick={installFromPill}>
            <Icon.Download />
            {ar.installApp}
          </button>
          <button type="button" className="iconbtn installpill__close" aria-label={ar.installHide} title={ar.installHide} onClick={hidePill}>
            <Icon.Close />
          </button>
        </div>
      )}
      <SectionsMenu c={c} toggleSection={toggleSection} />

      {lineTip && (
        <div
          className="linetip"
          dir="rtl"
          role="status"
          style={{
            left: Math.min(viewport.w - 170, Math.max(170, lineTip.x)),
            top: Math.max(96, lineTip.y),
            borderColor: lineTip.color,
          }}
        >
          <span className="tagchip__diamond" style={{ background: lineTip.color }} aria-hidden="true" />
          <b>{lineTip.tags}</b>
          <span className="linetip__names">{lineTip.names}</span>
          <small>{ar.openConnection}</small>
        </div>
      )}

      {highlightTag && (
        <div className="hibar" role="status">
          <Icon.Diamond />
          <span>
            {ar.taggedPages(highlightTag)} · {ar.pagesCount(highlightCount)}
          </span>
          <button type="button" className="hibar__clear" onClick={() => c.setHighlightTag(null)}>
            {ar.clear}
          </button>
        </div>
      )}

      {helpOpen && (
        <div className="help" role="dialog" aria-label={ar.help}>
          <button type="button" className="iconbtn help__close" aria-label={ar.close} onClick={closeHelp}>
            <Icon.Close />
          </button>
          <p className="help__disclaimer">{ar.helpDisclaimer}</p>
          <ul className="help__list">
            {(road ? (touch ? ar.helpTouchLine : ar.helpMouseLine) : garden ? (touch ? ar.helpTouchGarden : ar.helpMouseGarden) : touch ? ar.helpTouch : ar.helpMouse).map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
          {map.connections.length > 0 && <p>{ar.helpConnections}</p>}
          {c.editor && <p>{ar.helpEditor}</p>}
          {install.canPrompt && (
            <p className="help__install">
              {ar.installHelp}{" "}
              <button type="button" className="help__installbtn" onClick={() => promptInstall()}>
                {ar.installApp}
              </button>
            </p>
          )}
          {install.ios && (
            <p className="help__install">
              <Icon.Share />
              {ar.installIos}
            </p>
          )}
          {install.menu && <p className="help__install">{ar.installMenu}</p>}
        </div>
      )}
      {helpHint && !helpOpen && (
        <div className="helphint" role="status">
          <span>{ar.helpHint}</span>
          <button
            type="button"
            className="helphint__open"
            onClick={() => {
              setHelpHint(false);
              setHelpOpen(true);
            }}
          >
            {ar.helpHintOpen}
          </button>
          <button type="button" className="iconbtn helphint__close" aria-label={ar.close} title={ar.close} onClick={() => setHelpHint(false)}>
            <Icon.Close />
          </button>
        </div>
      )}
      <div className="zoom" role="group" aria-label={ar.zoomIn}>
        <button type="button" className={`iconbtn${helpOpen ? " iconbtn--on" : ""}`} aria-label={ar.help} title={ar.help} aria-pressed={helpOpen} onClick={() => (helpOpen ? closeHelp() : setHelpOpen(true))}>
          <Icon.Help />
        </button>
        <button type="button" className="iconbtn" aria-label={ar.zoomOut} onClick={() => zoomAt(1 / 1.25, viewport.w / 2, viewport.h / 2)}>
          <Icon.Minus />
        </button>
        <span className="zoom__value">{toArabicDigits(Math.round(view.k * 100))}٪</span>
        <button type="button" className="iconbtn" aria-label={ar.zoomIn} onClick={() => zoomAt(1.25, viewport.w / 2, viewport.h / 2)}>
          <Icon.Plus />
        </button>
        <button type="button" className="iconbtn" aria-label={ar.fit} title={ar.fit} onClick={fit}>
          <Icon.Fit />
        </button>
      </div>
    </>
  );
}

/**
 * The road's chalk (SPEC §15.2 step 1): two wobbly edges and a dashed centre
 * line through the chalk filter, the edges narrowing into a dotted trail, two
 * stick figures and the house from design/reference/line-house.svg (without
 * its ground stroke). Every size and opacity is a token.
 */
function RoadScene({ r }: { r: RoadDrawing }) {
  const chalk = { fill: "none", stroke: "var(--color-chalk)", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const sw = H.ground.figureStroke;
  /** a stroke that draws itself in during the draw-in (the helix's strand animation, with its own start and length) */
  const drawn = (at: number, ms: number) => ({ className: "strand", pathLength: 1, style: { animationDelay: `${at}ms`, animationDuration: `${ms}ms` } });
  const box = (x: number, y: number, w: number, h: number) => `M${x},${y} h${w} v${h} h${-w} Z`;
  return (
    <g className="chalk" filter="url(#chalk)" aria-hidden="true" style={{ ["--d" as string]: `${LN.drawIn}ms`, ["--anim-draw-in" as string]: LN.drawIn }}>
      {r.edges.map((d, i) => (
        <path key={i} className="strand" pathLength={1} d={d} {...chalk} strokeWidth={LN.edgeStroke} opacity={LN.edgeOpacity} />
      ))}
      {/* the draw-in: the edges draw from the start, the centre line fades in behind them, the trail fades in where they end, then the figures and the house draw */}
      <g className="rung" style={{ ["--d" as string]: `${Math.round(LN.drawIn / 3)}ms` }}>
        <line x1={r.centre.x1} y1={r.centre.y} x2={r.centre.x2} y2={r.centre.y} {...chalk} strokeWidth={LN.edgeStroke / 2} strokeDasharray={LN.centreDash} opacity={LN.centreOpacity} />
      </g>
      <g className="ground" style={{ ["--d" as string]: `${LN.drawIn}ms` }}>
        {r.trail.map((d, i) => (
          <path key={i} d={d} {...chalk} strokeWidth={LN.edgeStroke} strokeDasharray={LN.trailDash} opacity={LN.edgeOpacity} />
        ))}
      </g>
      <g className="ground__figures" style={{ strokeWidth: sw }}>
        {r.figures.map((f, i) => (
          <g key={i} className="ground__figure">
            <path d={`M${f.x - f.r},${f.headY} a${f.r},${f.r} 0 1 0 ${2 * f.r},0 a${f.r},${f.r} 0 1 0 ${-2 * f.r},0`} {...drawn(ROAD_FIGURES_AT + i * LN.houseStagger, LN.figureDraw)} />
            <path d={f.path} {...drawn(ROAD_FIGURES_AT + i * LN.houseStagger, LN.figureDraw)} />
          </g>
        ))}
      </g>
      <g transform={`translate(${r.house.x} ${r.house.y}) scale(${r.house.scale}) translate(0 ${-HOUSE_GROUND})`} {...chalk} strokeWidth={sw / r.house.scale} opacity={LN.edgeOpacity}>
        <path d={box(-120, -70, 240, 90)} {...drawn(ROAD_HOUSE_AT, LN.houseDraw)} />
        <path d="M-135,-70 L0,-150 L135,-70" {...drawn(ROAD_HOUSE_AT + LN.houseStagger, LN.houseDraw)} />
        <path d="M-26,20 L-26,-30 A26,26 0 0 1 26,-30 L26,20" {...drawn(ROAD_HOUSE_AT + 2 * LN.houseStagger, LN.houseDraw)} />
        <path d={box(-95, -50, 34, 30)} {...drawn(ROAD_HOUSE_AT + 2 * LN.houseStagger, LN.houseDraw)} />
        <path d={box(61, -50, 34, 30)} {...drawn(ROAD_HOUSE_AT + 2 * LN.houseStagger, LN.houseDraw)} />
      </g>
    </g>
  );
}

/**
 * The map's welcome above the road, in the helix's welcome style: its title, then the start buttons.
 * Centred over the road; on a phone (`span`) over the first topics its first view shows, from the right,
 * the title on up to two lines, so the buttons are on the screen.
 */
function RoadTitle({ x, y, k, title, span, children }: { x: number; y: number; k: number; title: string; span: { x0: number; x1: number } | null; children?: React.ReactNode }) {
  const { size, h } = roadHeader(k, roadTitleLines(k, title, span));
  return (
    <g className="cloud" style={{ ["--d" as string]: "0ms" }}>
      <foreignObject x={span ? span.x0 : x - 1800} y={y - h} width={span ? span.x1 - span.x0 : 3600} height={h}>
        <div className="welcome" dir="rtl" style={{ height: h, gap: WELCOME.gap, ...(span ? { alignItems: "flex-start", justifyContent: "flex-end", textAlign: "right" } : null) }}>
          <div className="welcome__title" style={{ fontSize: size }}>
            {title}
          </div>
          {children}
        </div>
      </foreignObject>
    </g>
  );
}

/**
 * «ابدأ», or for a visitor coming back «تابع من المجلس …» where they are with «من البداية» keeping the first lecture one press away.
 * Once every lecture is finished the button reads «أنت على آخر ما نُشر» and opens nothing; «من البداية» stays.
 */
function StartButtons({ first, resume, upToDate, still, growth, start, fromRight = false }: { first: string; resume: PageNode | null; upToDate: boolean; still: boolean; growth: number; start: (e: React.MouseEvent<HTMLElement>, id: string) => void; fromRight?: boolean }) {
  return (
    <div className="welcome__row" style={growth > 1 || fromRight ? { ...(growth > 1 ? { zoom: growth } : null), ...(fromRight ? { justifyContent: "flex-start" } : null) } : undefined}>
      {upToDate ? (
        <button type="button" className="welcome__start welcome__start--done" aria-disabled="true">
          {ar.upToDate}
          <span aria-hidden="true">✓</span>
        </button>
      ) : (
        <button type="button" className={`welcome__start${resume ? " welcome__start--resume" : ""}${still ? " welcome__start--still" : ""}`} title={resume ? resume.label : undefined} onClick={(e) => start(e, resume ? resume.id : first)}>
          {resume ? (
            <>
              {ar.continueFrom(courseCode(resume))}
              <span className="welcome__what">{resume.title}</span>
            </>
          ) : (
            ar.startHere
          )}
          <span aria-hidden="true">←</span>
        </button>
      )}
      {(resume || upToDate) && (
        <button type="button" className="welcome__again" onClick={(e) => start(e, first)}>
          {ar.fromStart}
        </button>
      )}
    </div>
  );
}

/**
 * One «الأقسام» button in place of the row of section chips (owner, UI review):
 * its list jumps to a section; a hidden section is shown again on the way.
 * Hiding and showing sections lives in the العرض menu.
 */
function SectionsMenu({ c, toggleSection }: { c: MapController; toggleSection: (id: string) => void }) {
  const { map, hiddenSections } = c;
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="secmenu popover" ref={ref}>
      <button type="button" className="secmenu__btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {ar.sectionsGroup}
        <span className="iconbtn" style={{ width: 16, height: 16 }} aria-hidden="true">
          <Icon.Chevron />
        </span>
      </button>
      {open && (
        <div className="menu secmenu__list" role="menu">
          {map.sections.map((s) => {
            const hidden = hiddenSections.has(s.id);
            return (
              <button
                key={s.id}
                type="button"
                role="menuitem"
                className={`menu__item${hidden ? " menu__item--off" : ""}`}
                title={hidden ? ar.showSection : ar.scrollToSection}
                onClick={() => {
                  setOpen(false);
                  if (hidden) toggleSection(s.id);
                  c.panTo(s.id);
                }}
              >
                <span className="dot dot--filled" style={{ color: s.color }} aria-hidden="true" />
                <span className="menu__label">{s.title}</span>
                <small>{ar.lecturesCount(map.nodes[s.id]?.lectureCount ?? 0)}</small>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * The section's name in the chalk display font in its lettering slot, the
 * lecture count as plain text under it (SPEC §6.8 v1.2); the cloud keeps its
 * name pill above the ellipse. Both open the section's page.
 */
function SectionLabel({ s, c, k, delay, onMenu }: { s: SectionBand; c: MapController; k: number; delay: number; onMenu?: (id: string, e: React.MouseEvent) => void }) {
  const onContextMenu = onMenu
    ? (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onMenu(s.sectionId, e);
      }
    : undefined;
  if (s.label) {
    const nameSize = Math.max(FS.sectionLabel, MIN_PX / k);
    const countSize = Math.max(FS.sectionCount, MIN_PX / k);
    // the count sits countOffset under the name, further when it has grown for a far zoom
    const dy = Math.max(s.count ? s.count.y - s.label.y : H.countOffset, nameSize * 0.42 + countSize * 0.7);
    return (
      <g className="seclabel helix-move" style={{ transform: `translate(0px, ${s.label.y}px)`, ["--d" as string]: `${delay}ms` }} onContextMenu={onContextMenu}>
        <foreignObject x={s.label.x - 260} y={-50} width={520} height={dy + 72}>
          <div className="seclabel__wrap" dir="rtl">
            <button type="button" className="seclabel__name" style={{ fontSize: nameSize }} title={ar.openPage} onClick={() => c.openPage(s.sectionId)}>
              {s.title}
            </button>
            {/* far out the count would sit on the next rung: it hides with the circles' numbers */}
            {k >= NUMBERS_HIDE && (
              <button type="button" className="seclabel__count" style={{ top: 50 + dy, fontSize: countSize }} onClick={() => c.openPage(s.sectionId)}>
                {s.lectureCount ? countText(c, s) : ar.notTaughtYet}
              </button>
            )}
          </div>
        </foreignObject>
      </g>
    );
  }
  if (!s.pill) return null;
  const g = textGrowth(14, k);
  const pillW = 260 * g;
  return (
    <g className="seclabel helix-move" style={{ transform: `translate(0px, ${s.pill.y}px)`, ["--d" as string]: `${delay}ms` }} onContextMenu={onContextMenu}>
      <foreignObject x={s.pill.x - pillW / 2} y={15 - 30 * g} width={pillW} height={30 * g}>
        <div dir="rtl" className="seclabel__pillwrap">
          <button type="button" className="bandpill" style={g > 1 ? { zoom: g } : undefined} onClick={() => c.openPage(s.sectionId)} title={ar.openPage}>
            {s.title}
            <small>{countText(c, s)}</small>
          </button>
        </div>
      </foreignObject>
    </g>
  );
}

/** "١٠٠ مجلسًا", or "٣٢ من ١٠٠ مجلسًا" once the visitor has finished some of the section */
function countText(c: MapController, s: SectionBand): string {
  const done = c.showProgress ? (c.doneCount[s.sectionId] ?? 0) : 0;
  return done ? ar.doneOf(done, s.lectureCount) : ar.lecturesCount(s.lectureCount);
}

/**
 * The gold ring a topic or subtopic fills as its lectures are finished,
 * clockwise from the top. Zoomed out it thickens so it stays visible on screen.
 */
function ProgressRing({ r, share, k }: { r: number; share: number; k: number }) {
  const width = Math.max(P.ringWidth, P.ringMinPx / k);
  const R = r + Math.max(P.ringGap, (P.ringMinPx * 0.75) / k) + width / 2 - P.ringWidth / 2;
  return (
    <g className="ring" aria-hidden="true">
      <circle r={R} fill="none" stroke="var(--color-gold)" strokeOpacity={P.trackOpacity} strokeWidth={width} />
      <circle r={R} fill="none" stroke="var(--color-gold)" strokeWidth={width} strokeLinecap={share < 1 ? "round" : undefined} pathLength={1} strokeDasharray={`${share} 1`} transform="rotate(-90)" />
    </g>
  );
}

/** A finished lecture's tick, on the circle's upper edge away from its name. */
function DoneTick({ r, side }: { r: number; side: 1 | -1 }) {
  const t = P.tickRadius;
  return (
    <g className="tick-badge" transform={`translate(${-side * r * 0.75} ${-r * 0.75})`} aria-hidden="true">
      <circle r={t} fill="var(--color-gold)" stroke="var(--color-board-edge)" strokeWidth={1.5} />
      <path d={`M ${-t * 0.45} ${t * 0.02} L ${-t * 0.12} ${t * 0.35} L ${t * 0.45} ${-t * 0.32}`} fill="none" stroke="var(--color-board-edge)" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** A thin branch line; drawn relative to its start so it slides with the nodes when a section grows. */
function ChainLine({ e, focus }: { e: Chain; focus: boolean }) {
  const move = { transform: `translate(${e.x1}px, ${e.y1}px)` };
  return (
    <g className="helix-move" style={move}>
      <line
        className={`edge edge--${e.kind}${e.transient ? " edge--in" : ""}${focus ? " edge--focus" : ""}`}
        x1={0}
        y1={0}
        x2={e.x2 - e.x1}
        y2={e.y2 - e.y1}
        stroke={e.color}
        strokeOpacity={e.kind === "path" ? 0.7 : 0.5}
        strokeWidth={1.5}
        strokeLinecap="round"
        markerEnd={e.kind === "path" || e.arrow ? `url(#${markerId(e.color)})` : undefined}
        pointerEvents="none"
      />
    </g>
  );
}

/** The diamond chip of a highlighted line (SPEC §5.5): on its line near the middle, or beside it where the line has no free place, so that it covers no name and no other chip (`placeChips`). */
function ArcChip({ l, c, color, pt, w, h, g, short, full }: { l: VisibleConnection; c: MapController; color: string; pt: { x: number; y: number }; w: number; h: number; g: number; short: string; full: string }) {
  return (
    <foreignObject className="arcchip" x={pt.x - w / 2} y={pt.y - h / 2} width={w} height={h}>
      <div dir="rtl" className="tagchip__wrap">
        <button
          type="button"
          className="tagchip"
          style={{ zoom: g, borderColor: color }}
          title={`${full} · ${ar.openConnection}`}
          onClick={(e) => {
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect();
            c.openFrom.current = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            c.openPage(l.id);
          }}
        >
          <span className="tagchip__diamond" style={{ background: color }} aria-hidden="true" />
          {short}
        </button>
      </div>
    </foreignObject>
  );
}

/**
 * A column label grown by g keeps two lines while they still fit between two rows; past that it
 * goes to one line, so the rows stay apart when zoomed far out.
 */
const oneLine = (base: number, g: number) => g > 1 && 2 * 1.25 * base * g > H.chainStep;

/**
 * A label's box at the zoom: grown from the circle side so its text stays MIN_PX on screen;
 * `line` widens it for one line; `cap` is the most it may widen (a topic's name stops short of its column).
 */
function grownBox(p: PlacedNode, g: number, line: boolean, cap = Infinity) {
  if (p.labelPos === "above") {
    // a road topic's name above the road grows upward from it, centred on the circle
    const aw = (p.label.x1 - p.label.x0) * g;
    const ah = (p.label.y1 - p.label.y0) * g;
    return { x: (p.label.x0 + p.label.x1) / 2 - p.x - aw / 2, y: p.label.y1 - p.y - ah, w: aw, h: ah };
  }
  if (p.labelPos === "below") {
    // a name under its circle (a road row) grows downward from it, centred
    const bw = (p.label.x1 - p.label.x0) * g;
    return { x: (p.label.x0 + p.label.x1) / 2 - p.x - bw / 2, y: p.label.y0 - p.y, w: bw, h: (p.label.y1 - p.label.y0) * g };
  }
  const w = Math.min(cap, (p.label.x1 - p.label.x0) * g * (line ? 2 : 1));
  const h = (p.label.y1 - p.label.y0) * g;
  const x0 = p.side > 0 ? p.label.x0 : p.label.x1 - w;
  return { x: x0 - p.x, y: -h / 2, w, h };
}

/** How wide a topic's name may grow: up to its branch column, never over it. */
function topicCap(p: PlacedNode, columns: { left: number; right: number }): number {
  const edge = tokens.node.subtopicDiameter / 2 + 8;
  const w = p.side > 0 ? columns.right - edge - p.label.x0 : p.label.x1 - (columns.left + edge);
  return Math.max(p.label.x1 - p.label.x0, w);
}

/** The same box in map units, for any node at zoom k. */
/** the base size of a node's name; a subtopic in a road column is Tajawal 700 at line.subLabelSize (SPEC §15.2 step 3) */
function labelBase(p: PlacedNode, onRoad: boolean): number {
  // a node on the garden's path: Tajawal 700 at garden.labelSize (SPEC §16.2 step 3)
  if (p.onPath) return G.labelSize;
  if (p.kind === "topic") return FS.nodeLabel;
  if (p.kind === "lecture") return FS.lectureTitle;
  return onRoad ? LN.subLabelSize : FS.subLabel;
}

function labelBoxAt(p: PlacedNode, k: number, columns: { left: number; right: number }, capped: boolean, onRoad = false): Box {
  const base = labelBase(p, onRoad);
  const g = textGrowth(base, k);
  const b = grownBox(p, g, p.kind !== "topic" && oneLine(base, g), p.kind === "topic" && capped && p.labelPos === "side" ? topicCap(p, columns) : Infinity);
  return { x0: p.x + b.x, y0: p.y + b.y, x1: p.x + b.x + b.w, y1: p.y + b.y + b.h };
}

function Node({
  p,
  c,
  drag,
  dropTarget,
  suppressClick,
  lastPointer,
  onMenu,
  k,
  focus = false,
  under = false,
  capLabel = false,
  delay = 0,
  leaving = false,
}: {
  k: number;
  focus?: boolean;
  under?: boolean;
  capLabel?: boolean;
  delay?: number;
  leaving?: boolean;
  p: PlacedNode;
  c: MapController;
  drag: NodeDrag | null;
  dropTarget: boolean;
  suppressClick: React.MutableRefObject<boolean>;
  lastPointer: React.MutableRefObject<string>;
  onMenu?: (id: string, e: React.MouseEvent) => void;
}) {
  const n = c.map.nodes[p.id];
  const onRoad = Boolean(c.layout.road);
  const onGarden = Boolean(c.layout.garden);
  // the road and the garden open one thing at a time, by click or tap (SPEC §15.2, §16.2 step 4)
  const onStep = onRoad || onGarden;
  const selected = c.selectedId === p.id;
  const empty = p.kind !== "lecture" && n.lectureCount === 0;
  const unfolded = c.unfolded.has(p.id);
  const hi = c.highlightTag;
  const hiClass = hi ? (n.tags.includes(hi) ? " node--hi" : " node--dim") : "";
  const x = p.x + (drag?.moved ? drag.dx : 0);
  const y = p.y + (drag?.moved ? drag.dy : 0);
  const editClass = `${drag?.moved ? " node--dragging" : ""}${dropTarget ? " node--droptarget" : ""}${focus ? " node--focus" : ""}${c.hovered === p.id && !leaving ? " node--focusroot" : ""}${leaving ? " node--leaving" : ""}${under ? " node--under" : ""}`;
  const motion = { ["--d" as string]: `${delay}ms` };
  const numbers = k >= NUMBERS_HIDE;

  const open = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (suppressClick.current) return;
    // the road: the first click or tap on a topic or subtopic keeps it open, the second shows its page (SPEC §15.2 steps 3–4)
    if (onStep && p.kind !== "lecture" && n.children.length > 0 && !c.isUnfolded(p.id)) {
      c.toggleUnfold(p.id);
      c.hoverStart(p.id);
      // on a phone: a topic brings its row into view, a subtopic its list (names to its left, so the circle near the right edge)
      if (isTouchPointer(lastPointer.current)) c.focusBranch(p.id);
      return;
    }
    // on a phone the first tap opens the branch, the second shows the page (owner's request)
    if (!onStep && isTouchPointer(lastPointer.current)) {
      const act = tapAction({ id: p.id, hasChildren: n.children.length > 0, isLecture: p.kind === "lecture", open: c.hovered });
      if (act === "expand") {
        c.hoverStart(p.id);
        // a topic's branch comes into view, close enough to read and clear of the other names
        if (p.kind === "topic") c.focusBranch(p.id);
        return;
      }
    }
    // D3: the card grows out of this circle
    const r = (e.currentTarget as Element).closest(".node")?.querySelector("circle.body")?.getBoundingClientRect();
    c.openFrom.current = r ? { x: r.left + r.width / 2, y: r.top + r.height / 2 } : null;
    c.openPage(p.id);
  };
  const onContextMenu = onMenu
    ? (e: React.MouseEvent) => {
        e.preventDefault();
        e.stopPropagation();
        onMenu(p.id, e);
      }
    : undefined;

  if (p.kind === "lecture" && p.onPath) {
    // a lecture standing on the garden's path by itself: a small filled circle with a dark dot, its short name beside it (SPEC §16.2 step 3)
    const base = G.labelSize;
    const g = textGrowth(base, k);
    const box = grownBox(p, g, false);
    const aside = Boolean(n.aside);
    return (
      <g className={`node node--lecture node--onpath${hiClass}${editClass} helix-move`} data-id={leaving ? undefined : p.id} style={{ transform: `translate(${p.x}px, ${p.y}px)`, ...motion }} onClick={open} onContextMenu={onContextMenu}>
        <title>{n.label}</title>
        {selected && <circle r={p.r + 2} fill="none" stroke={p.color} strokeOpacity={0.35} strokeWidth={4} />}
        <circle className="body" r={p.r} fill={p.color} stroke={aside ? "var(--color-board-edge)" : "none"} strokeWidth={aside ? 1.5 : 0} strokeDasharray={aside ? "3 3" : undefined} />
        <circle r={G.dotRadius} fill="var(--color-board-edge)" pointerEvents="none" />
        {c.showProgress && c.done.has(p.id) && <DoneTick r={p.r} side={p.side} />}
        <foreignObject x={box.x} y={box.y} width={box.w} height={box.h}>
          <div className={`labelwrap labelwrap--${p.side > 0 ? "right" : "left"}`}>
            <div className={`label ${p.side > 0 ? "label--right" : "label--left"}`} style={{ fontSize: base * g }} tabIndex={-1} title={n.label}>
              {gardenName(n)}
            </div>
          </div>
        </foreignObject>
      </g>
    );
  }

  if (p.kind === "lecture") {
    // a badge replaces the number (SPEC §15.1); the road shows course numbers, as its mockup does
    const label = n.badge
      ? n.badge
      : !onStep && n.seriesNumber != null
        ? toArabicDigits(n.seriesNumber)
        : n.courseNumber != null
          ? toArabicDigits(n.courseNumber)
          : "";
    const aside = Boolean(n.aside);
    const g = textGrowth(FS.lectureTitle, k);
    // the garden's lists keep their names inside the area's frame: one line, or two in a list that needs them,
    // and «…» past that (SPEC §16 follow-up); the box never grows past the frame
    // zoomed out, the text grows but the row does not: a name takes only as many lines as fit in its row
    // (two lines become one with «…»), so neighbouring names never overlap
    const rowH = p.label.y1 - p.label.y0;
    const gardenLines = onGarden ? Math.max(1, Math.min(p.wrap ? 2 : 1, Math.floor(rowH / (FS.lectureTitle * g * 1.2)))) : 0;
    const line = onGarden ? gardenLines === 1 : oneLine(FS.lectureTitle, g);
    const below = p.labelPos === "below";
    const grown = grownBox(p, g, line && !below, onGarden ? p.label.x1 - p.label.x0 : Infinity);
    const box = onGarden ? { ...grown, y: -rowH / 2, h: rowH } : grown;
    const fit: React.CSSProperties | null = onGarden
      ? line
        ? { overflow: "hidden", textOverflow: "ellipsis", maxWidth: "100%", lineHeight: 1.2 }
        : { display: "-webkit-box", WebkitLineClamp: gardenLines, WebkitBoxOrient: "vertical", overflow: "hidden", whiteSpace: "normal", lineHeight: 1.2 }
      : null;
    return (
      <g
        className={`node node--lecture${hiClass}${editClass}${onStep ? " helix-move" : ""}`}
        data-id={leaving ? undefined : p.id}
        transform={onStep ? undefined : `translate(${p.x} ${p.y})`}
        style={onStep ? { transform: `translate(${p.x}px, ${p.y}px)`, ...motion, ...(aside ? { opacity: 0.75 } : null) } : motion}
        onClick={open}
        onContextMenu={onContextMenu}
      >
        <g className={p.transient ? "lecture-in" : undefined} style={p.transient ? { animationDelay: `${(p.row ?? 0) * tokens.anim.stagger}ms` } : undefined}>
          <title>{n.label}</title>
          {selected && <circle r={p.r + 2} fill="none" stroke={p.color} strokeOpacity={0.35} strokeWidth={4} />}
          {aside ? (
            // a session in the sequence that is not one of the numbered مجالس: dashed ring (SPEC §15.1)
            <circle className="body" r={p.r} fill="var(--color-panel)" stroke={p.color} strokeWidth={2} strokeDasharray="3 3" />
          ) : (
            <circle className="body" r={p.r} fill={p.color} fillOpacity={onGarden ? 0.8 : 0.85} />
          )}
          {c.showProgress && c.done.has(p.id) && <DoneTick r={p.r} side={p.side} />}
          {numbers && (
            <text className="badge" textAnchor="middle" dominantBaseline="central" fontSize={Math.max(label.length > 2 ? tokens.font.size.tiny - 2 : 11, MIN_PX / k)} fill={aside ? p.color : "var(--color-board-edge)"}>
              {label}
            </text>
          )}
          <foreignObject x={box.x} y={box.y} width={box.w} height={box.h}>
            <div className={`labelwrap${below ? "" : ` labelwrap--${p.side > 0 ? "right" : "left"}`}`} style={below ? { alignItems: "flex-start" } : undefined}>
              <div
                className={`lecture-title${line && !below ? " label--line" : ""}`}
                style={{ ...(below ? { textAlign: "center" } : null), ...(g > 1 ? { fontSize: FS.lectureTitle * g } : null), ...fit }}
                title={n.label}
              >
                {onGarden ? gardenLectureTitle(n, c.map.nodes) : onStep ? lineTitle(n, c.map.nodes) : n.label}
              </div>
            </div>
          </foreignObject>
        </g>
      </g>
    );
  }

  const topic = p.level === 0;
  const badge = empty ? "—" : toArabicDigits(n.lectureCount);
  const doneHere = c.showProgress ? (c.doneCount[p.id] ?? 0) : 0;
  const fontSize = Math.max(topic ? FS.badge : 12, MIN_PX / k);
  const base = labelBase(p, onRoad);
  const above = p.labelPos === "above";
  const below = p.labelPos === "below";
  const g = textGrowth(base, k);
  const line = !topic && !below && oneLine(base, g);
  const box = grownBox(p, g, line, topic && capLabel ? topicCap(p, c.layout.columns) : Infinity);

  return (
    <g
      className={`node node--${p.kind}${empty ? " node--empty" : ""}${hiClass}${unfolded ? " node--open" : ""}${editClass}${drag?.moved ? "" : " helix-move"}`}
      data-id={leaving ? undefined : p.id}
      style={{ transform: `translate(${x}px, ${y}px)`, ...motion }}
      onContextMenu={onContextMenu}
    >
      <g className={p.transient ? "lecture-in" : undefined} style={p.transient ? { animationDelay: `${(p.row ?? 0) * tokens.anim.stagger}ms` } : undefined}>
      <title>{n.title}</title>
      {(selected || hiClass === " node--hi") && <circle r={p.r + 2} fill="none" stroke={p.color} strokeOpacity={0.35} strokeWidth={4} />}
      <circle
        className="body"
        r={p.r}
        fill={empty ? "var(--color-panel)" : topic ? p.color : "var(--color-panel)"}
        stroke={empty ? "var(--color-muted)" : p.color}
        strokeWidth={topic ? 2.5 : 2}
        strokeDasharray={empty ? "3 3" : undefined}
        onClick={open}
      />
      {doneHere > 0 && !empty && <ProgressRing r={p.r} share={Math.min(1, doneHere / n.lectureCount)} k={k} />}
      {numbers && (
        <text className="badge" textAnchor="middle" dominantBaseline="central" fontSize={fontSize} fill={empty ? "var(--color-muted)" : topic ? "var(--color-board-edge)" : p.color}>
          {badge}
        </text>
      )}
      <foreignObject x={box.x} y={box.y} width={box.w} height={box.h}>
        {/* the box is the space a label may use; the visible label only as wide as its text, next to the circle */}
        {/* (a road topic's name sits on the road, centred above its circle) */}
        <div className={`labelwrap${above || below ? "" : ` labelwrap--${p.side > 0 ? "right" : "left"}`}`} style={above ? { alignItems: "flex-end" } : below ? { alignItems: "flex-start" } : undefined}>
          <div
            className={`label${topic || onRoad ? "" : " label--sub"}${empty ? " label--muted" : ""}${above || below ? "" : p.side > 0 ? " label--right" : " label--left"}${line ? " label--line" : ""}`}
            style={{ ...(above || below ? { textAlign: "center" } : null), ...(g > 1 || (onRoad && !topic) || p.onPath ? { fontSize: base * g } : null) }}
            tabIndex={-1}
            onClick={open}
          >
            {n.title}
          </div>
        </div>
      </foreignObject>
      {p.under && (
        // the count in words under the road, in the topic's colour; «قريبًا» under an empty one (SPEC §15.2 step 2)
        <foreignObject x={p.under.x0 - p.x} y={p.under.y0 - p.y} width={p.under.x1 - p.under.x0} height={(p.under.y1 - p.under.y0) * textGrowth(LN.countSize, k)}>
          <div className="labelwrap" style={{ alignItems: "flex-start" }}>
            <div className="lecture-title" style={{ color: empty ? "var(--color-untaught)" : p.color, fontSize: Math.max(LN.countSize, MIN_PX / k) }}>
              {empty ? ar.comingSoon : doneHere ? ar.doneOf(doneHere, n.lectureCount) : ar.lecturesCount(n.lectureCount)}
            </div>
          </div>
        </foreignObject>
      )}
      </g>
    </g>
  );
}

/**
 * The garden's board (SPEC §16.2): the title and the start buttons at the top,
 * each area's dotted frame with a tint of its colour, its name top-right in the
 * section lettering and «order · count» top-left, the chalk path from the top
 * through every area, and the garden at the end. Frames slide and grow with the
 * helix's motion when a list opens; the path's shape follows (its `d` animates).
 */
/** the garden's title and start buttons above the first area at zoom k: their size, height and top */
function gardenHeader(k: number, g: GardenDrawing, title: string) {
  const titleSize = Math.max(WELCOME.title, MIN_PX / k);
  // the phone's narrow garden: the title wraps inside the map's width (it ran off the screen at both ends on one line)
  const room = g.scene.width < G.width ? g.scene.width - 2 * G.phoneMargin : null;
  const lines = room ? Math.max(1, Math.ceil(gardenTextWidth(title, titleSize, G.titleCharWidth) / room)) : 1;
  const headH = 2 * WELCOME.margin + lines * titleSize * 1.25 + WELCOME.gap + WELCOME.button * textGrowth(15, k);
  return { titleSize, headH, room, top: Math.min(0, g.top - 40 - headH) };
}

function GardenBoard({ g, bands, c, k, delay, title, children }: { g: GardenDrawing; bands: SectionBand[]; c: MapController; k: number; delay: (y: number) => number; title: string; children?: React.ReactNode }) {
  const nameSize = Math.max(G.nameSize, MIN_PX / k);
  const countSize = Math.max(G.countSize, MIN_PX / k);
  const { titleSize, headH, room, top } = gardenHeader(k, g, title);
  const chalk = { fill: "none", stroke: "var(--color-chalk)", strokeLinecap: "round", strokeLinejoin: "round" } as const;
  const pathStyle = (d: string): React.CSSProperties => ({ d: `path("${d}")` }) as React.CSSProperties;
  const grow = { transition: "transform 0.2s ease-out, height 0.2s ease-out" };
  return (
    <>
      <g className="cloud" style={{ ["--d" as string]: "0ms" }}>
        <foreignObject x={room ? (g.scene.width - room) / 2 : g.scene.width / 2 - 1800} y={top} width={room ?? 3600} height={headH}>
          <div className="welcome" dir="rtl" style={{ height: headH, gap: WELCOME.gap }}>
            <div className="welcome__title" style={{ fontSize: titleSize, ...(room ? { textWrap: "balance" } : null) }}>
              {title}
            </div>
            {children}
          </div>
        </foreignObject>
      </g>
      {bands.map((b) =>
        b.frame ? (
          <g key={b.sectionId} className="ground" style={{ ["--d" as string]: `${delay(b.frame.y0)}ms` }}>
            <rect
              x={b.frame.x0}
              y={0}
              width={b.frame.x1 - b.frame.x0}
              rx={G.radius}
              fill={b.color}
              fillOpacity={G.tint}
              stroke={b.color}
              strokeOpacity={G.borderOpacity}
              strokeWidth={1.5}
              strokeDasharray={G.borderDash}
              style={{ transform: `translate(0px, ${b.frame.y0}px)`, height: b.frame.y1 - b.frame.y0, ...grow }}
            />
          </g>
        ) : null,
      )}
      <g className="chalk" filter="url(#chalk)" aria-hidden="true" style={{ ["--anim-draw-in" as string]: G.drawIn }}>
        <path className="ground" style={{ ...pathStyle(g.surface), fill: "var(--color-board-edge)", fillOpacity: G.pathFill, ["--d" as string]: "0ms" } as React.CSSProperties} />
        {g.edges.map((d, i) => (
          <path key={i} className="strand" pathLength={1} {...chalk} strokeWidth={G.edgeStroke} opacity={G.edgeOpacity} style={pathStyle(d)} />
        ))}
        <g className="ground" style={{ ["--d" as string]: `${Math.round(G.drawIn / 3)}ms` }}>
          <path {...chalk} strokeWidth={G.edgeStroke / 2} strokeDasharray={G.centreDash} opacity={G.centreOpacity} style={pathStyle(g.centre)} />
        </g>
      </g>
      {bands.map((b) =>
        b.frame && b.label && b.count ? (
          <g key={`name-${b.sectionId}`} className="ground helix-move" style={{ transform: `translate(0px, ${b.label.y}px)`, ["--d" as string]: `${delay(b.frame.y0)}ms` }}>
            <foreignObject x={b.frame.x0} y={-nameSize} width={b.frame.x1 - b.frame.x0} height={2 * nameSize}>
              <div dir="rtl" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: "100%", padding: `0 ${b.frame.x1 - b.label.x}px 0 ${b.count.x - b.frame.x0}px` }}>
                <button type="button" className="seclabel__name" style={{ position: "static", height: "auto", fontSize: nameSize, textShadow: "0 0 10px rgba(233, 229, 218, 0.45)" }} title={ar.openPage} onClick={() => c.openPage(b.sectionId)}>
                  {b.title}
                </button>
                <button type="button" className="seclabel__count" style={{ position: "static", transform: "none", fontSize: countSize, fontWeight: 700, color: b.color, opacity: 1 }} onClick={() => c.openPage(b.sectionId)}>
                  {ar.areaCount(b.order ?? 0, countText(c, b))}
                </button>
              </div>
            </foreignObject>
          </g>
        ) : null,
      )}
      <g className="helix-move" style={{ transform: `translate(0px, ${g.scene.y}px)` }}>
        <GardenScene y={0} width={g.scene.width} at={GARDEN_SCENE_AT} colors={tokens.color.topics.garden} />
      </g>
    </>
  );
}
