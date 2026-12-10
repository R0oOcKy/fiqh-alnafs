"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/editor/api";
import type { Connection, MapData, MapSummary, NodeType } from "@/content/types";
import { layoutHelix, type HelixLayout } from "@/layout/helix";
import { layoutLine, lineRowReach, lineToggle } from "@/layout/line";
import { gardenHolder, gardenList, gardenToggle, layoutGarden } from "@/layout/garden";
import { GARDEN_GATE } from "./GardenScene";
import { branchView } from "@/layout/touch";
import { tokens } from "@/design/tokens";
import { readJson, storageKeys, writeJson } from "@/lib/storage";
import { countGlossaryOpen, countLectureView } from "@/lib/analytics";
import { EMPTY_PROGRESS, doneCounts, markOpened, parseProgress, setAllDone, setDone, setDoneThrough, type Progress } from "@/progress/progress";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
import { fitGarden, MapCanvas, PHONE_MAX_WIDTH, type View } from "./MapCanvas";
import { PageCard, typingIn } from "./PageCard";
import { GlossaryPanel } from "./GlossaryPanel";
import { ConnectionCard } from "./ConnectionCard";
import { EditorOverlays } from "./editor/EditorOverlays";
import { FeedbackDialog, type FeedbackAbout } from "./FeedbackDialog";
import type { FeedbackType } from "@/feedback/core";
import { reducedMotion } from "./useLeaving";

/** True only in `next dev`: the Editor UI is compiled out of the public site. */
export const EDITOR_BUILD = process.env.NEXT_PUBLIC_CMM_EDITOR === "1";

export type EditorDialog =
  | { kind: "newPage"; parent: string; type?: Exclude<NodeType, "root"> }
  | { kind: "rename"; id: string }
  | { kind: "move"; id: string; target?: string }
  | { kind: "delete"; id: string }
  | { kind: "color"; id: string }
  | { kind: "addTag"; id: string }
  | { kind: "import" }
  | { kind: "newMap" }
  | { kind: "renameMap" }
  | { kind: "error"; title: string; text: string; hint?: string };

export interface Toast {
  text: string;
  actions?: { label: string; onPick: () => void }[];
}

/** Viewer preferences remembered per browser (SPEC §5.5: chosen tags persist). */
export interface Prefs {
  /** tags whose connection lines are drawn */
  tags: string[];
  showPathLines: boolean;
  hiddenSections: string[];
}

export interface MapController {
  map: MapData;
  layout: HelixLayout;
  /** the map's height with every branch folded (the whole-helix fit) */
  baseHeight: number;
  selectedId: string | null;
  /** page id or connection id; null closes */
  openPage: (id: string | null) => void;
  /** screen point the next card grows out of (a clicked circle); null = the map's centre */
  openFrom: React.MutableRefObject<{ x: number; y: number } | null>;
  panTo: (id: string) => void;
  unfolded: Set<string>;
  toggleUnfold: (id: string) => void;
  /** hover preview of a node's lectures (slides in without growing the section, stays while the pointer is near the branch) */
  hoverStart: (id: string) => void;
  hoverEnd: (id: string) => void;
  /** closes any open preview at once (a tap on the empty board) */
  hoverClear: () => void;
  /** touch: bring a tapped topic and its whole branch into view, close enough to read */
  focusBranch: (id: string) => void;
  /** stops a view glide in progress (the visitor touched the map) */
  stopFly: () => void;
  /** a glide to another view (`ms`: its length, default tokens.anim.fly) */
  flyTo: (target: View, ms?: number) => void;
  /** the road (SPEC §15.2): closes the open topic and its list (Esc, a click on the empty board) */
  foldAll: () => void;
  hovered: string | null;
  view: View;
  setView: (v: View | ((v: View) => View)) => void;
  viewport: { w: number; h: number };
  // Phase 2
  prefs: Prefs;
  setPrefs: (p: Prefs | ((p: Prefs) => Prefs)) => void;
  chosenTags: Set<string>;
  hiddenSections: Set<string>;
  highlightTag: string | null;
  setHighlightTag: (tag: string | null) => void;
  connectionById: (id: string) => Connection | undefined;
  // Phase 3 — Editor
  editorBuild: boolean;
  /** true when the Editor controls are shown (editor build and mode = تحرير) */
  editor: boolean;
  mode: "edit" | "view";
  setMode: (m: "edit" | "view") => void;
  /** re-reads content/ after a write */
  refresh: () => void;
  openDialog: (d: EditorDialog | null) => void;
  dialog: EditorDialog | null;
  toast: (t: Toast | null) => void;
  /** manual fold/unfold of a branch's lectures */
  isUnfolded: (id: string) => boolean;
  // the visitor's place in the course (owner's request), kept in this browser only
  /** false in the Editor's تحرير mode: progress, like the private notes, is the visitor's */
  showProgress: boolean;
  progress: Progress;
  done: Set<string>;
  /** finished lectures under each page */
  doneCount: Record<string, number>;
  setLectureDone: (id: string, done: boolean) => void;
  /** this lecture and every one before it in course order */
  setDoneThrough: (id: string) => void;
  setAllDone: () => void;
  clearProgress: () => void;
  /** the feedback form; `about` is the page it is sent from, null from the bare map; `type` is preselected */
  openFeedback: (about: FeedbackAbout | null, type?: FeedbackType) => void;
  /** the glossary panel: opened from the top bar or from any page, it stays open until it is closed */
  glossaryOpen: boolean;
  toggleGlossary: () => void;
  closeGlossary: () => void;
}

const ALL_LECTURE_PARENTS = (map: MapData) =>
  Object.values(map.nodes)
    .filter((n) => n.children.some((c) => map.nodes[c].type === "lecture"))
    .map((n) => n.id);

/** the node itself plus every descendant that holds lectures */
function lectureParentsUnder(map: MapData, id: string): string[] {
  const out: string[] = [];
  const walk = (x: string) => {
    const n = map.nodes[x];
    if (!n) return;
    if (n.children.some((c) => map.nodes[c]?.type === "lecture")) out.push(x);
    for (const c of n.children) if (map.nodes[c]?.type !== "lecture") walk(c);
  };
  walk(id);
  return out;
}

/** the helix topic a node hangs from */
function topicOf(map: MapData, id: string): string {
  const n = map.nodes[id];
  if (!n || n.type === "topic") return id;
  for (let i = n.ancestors.length - 1; i >= 0; i--) if (map.nodes[n.ancestors[i]]?.type === "topic") return n.ancestors[i];
  return id;
}

/** the road layout with the helix's call shape (MapApp gives both the same inputs) */
function layoutLineFor(input: Parameters<typeof layoutHelix>[0]): HelixLayout {
  return layoutLine({ ...input, tokens: tokens.line, node: tokens.node, figureHeight: tokens.helix.ground.figureHeight, gold: tokens.color.gold, topicLabelSize: tokens.font.size.nodeLabel });
}

/** the garden layout with the helix's call shape (SPEC §16.2); `narrow` on a phone-sized screen */
function layoutGardenFor(narrow: boolean) {
  return (input: Parameters<typeof layoutHelix>[0]): HelixLayout =>
    layoutGarden({ nodes: input.nodes, sections: input.sections, unfolded: input.unfolded, preview: input.preview, tokens: tokens.garden, node: tokens.node, narrow, gate: GARDEN_GATE });
}

function readHash(): string | null {
  if (typeof window === "undefined") return null;
  const h = decodeURIComponent(window.location.hash.replace(/^#/, ""));
  return h || null;
}

function defaultPrefs(map: MapData): Prefs {
  return {
    tags: map.settings.showConnectionsByDefault ? Object.keys(map.tagCounts) : [],
    showPathLines: true,
    hiddenSections: [],
  };
}

export function MapApp({ map: initialMap, maps }: { map: MapData; maps: MapSummary[] }) {
  // The Editor re-reads content/ after each write without touching the URL
  // (router.refresh() would drop the #hash and close the open card).
  const [map, setMap] = useState<MapData>(initialMap);
  useEffect(() => setMap(initialMap), [initialMap]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const openFrom = useRef<{ x: number; y: number } | null>(null);
  // D3: the card stays a moment after it is closed, to shrink back (SPEC §5 v1.2 motion)
  const [shownId, setShownId] = useState<string | null>(null);
  const [closing, setClosing] = useState(false);
  useEffect(() => {
    if (selectedId) {
      setShownId(selectedId);
      setClosing(false);
      return;
    }
    if (reducedMotion()) {
      setShownId(null);
      return;
    }
    setClosing(true);
    const t = setTimeout(() => {
      setShownId(null);
      setClosing(false);
    }, tokens.anim.cardClose);
    return () => clearTimeout(t);
  }, [selectedId]);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  // on a phone the index is a drawer: closed at first, and it closes when a page opens
  const phone = useRef(false);
  useEffect(() => {
    try {
      phone.current = window.matchMedia(`(max-width: ${PHONE_MAX_WIDTH - 1}px)`).matches;
    } catch {
      phone.current = false;
    }
    if (phone.current) setSidebarOpen(false);
  }, []);
  const [unfolded, setUnfolded] = useState<Set<string>>(() => new Set());
  // `?unfold=a,b` in the URL opens those branches on load (shareable, used for screenshots)
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("unfold");
    if (q) setUnfolded(new Set(q.split(",").map((s) => s.trim()).filter((id) => initialMap.nodes[id])));
  }, [initialMap]);
  const [hovered, setHovered] = useState<string | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** the node whose branch the pending timer will close */
  const hoverEndingId = useRef<string | null>(null);
  const [view, setView] = useState<View>({ k: 1, tx: 0, ty: 0 });
  const [viewport, setViewport] = useState({ w: 0, h: 0 });
  const [prefs, setPrefsState] = useState<Prefs>(() => defaultPrefs(map));
  const [highlightTag, setHighlightTag] = useState<string | null>(null);
  const prefsLoaded = useRef(false);
  const mapRef = useRef<HTMLDivElement>(null);
  const [mode, setModeState] = useState<"edit" | "view">("edit");
  const [dialog, setDialog] = useState<EditorDialog | null>(null);
  const [feedback, setFeedback] = useState<{ about: FeedbackAbout | null; type?: FeedbackType } | null>(null);
  const openFeedback = useCallback((about: FeedbackAbout | null, type?: FeedbackType) => setFeedback({ about, type }), []);
  const closeFeedback = useCallback(() => setFeedback(null), []);
  const [glossaryOpen, setGlossaryOpen] = useState(false);
  const toggleGlossary = useCallback(() => setGlossaryOpen((o) => !o), []);
  const closeGlossary = useCallback(() => setGlossaryOpen(false), []);
  // each opening of the glossary is counted in Vercel Web Analytics, wherever it was opened from
  useEffect(() => {
    if (glossaryOpen) countGlossaryOpen();
  }, [glossaryOpen]);
  const [toastState, setToast] = useState<Toast | null>(null);
  const [progress, setProgressState] = useState<Progress>(EMPTY_PROGRESS);
  const progressLoaded = useRef(false);

  useEffect(() => {
    if (readJson<string>("cmm:mode") === "view") setModeState("view");
  }, []);
  const setMode = useCallback((m: "edit" | "view") => {
    setModeState(m);
    writeJson("cmm:mode", m);
  }, []);
  const refresh = useCallback(() => {
    api
      .loadMap(initialMap.id)
      .then((m) => setMap(m))
      .catch(() => window.location.reload());
  }, [initialMap.id]);
  useEffect(() => {
    if (!toastState) return;
    const t = setTimeout(() => setToast(null), 8000);
    return () => clearTimeout(t);
  }, [toastState]);

  const connectionById = useCallback((id: string) => map.connections.find((c) => c.id === id) ?? map.orphans.find((c) => c.id === id), [map]);

  // URL hash <-> selected page (links swap the card without closing it)
  useEffect(() => {
    const sync = () => {
      const id = readHash();
      setSelectedId(id && (map.nodes[id] || connectionById(id)) ? id : null);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, [map, connectionById]);

  const openPage = useCallback(
    (id: string | null) => {
      // an id the client does not know yet (a page the Editor just created)
      // still goes into the hash: the sync above resolves it once the map arrives
      if (id && (map.nodes[id] || connectionById(id) || EDITOR_BUILD)) {
        if (phone.current) setSidebarOpen(false);
        window.location.hash = id;
      } else if (window.location.hash) {
        history.pushState("", document.title, window.location.pathname + window.location.search);
        setSelectedId(null);
      }
    },
    [map, connectionById],
  );

  // remembered preferences (chosen tags, path lines, hidden sections);
  // `?tags=all|none|a,b` and `?tag=x` in the URL override them for shareable views
  useEffect(() => {
    const stored = readJson<Partial<Prefs>>(storageKeys.prefs(map.id));
    const d = defaultPrefs(map);
    const next: Prefs = stored
      ? {
          tags: Array.isArray(stored.tags) ? stored.tags.filter((t) => t in map.tagCounts) : d.tags,
          showPathLines: typeof stored.showPathLines === "boolean" ? stored.showPathLines : d.showPathLines,
          hiddenSections: Array.isArray(stored.hiddenSections) ? stored.hiddenSections.filter((s) => map.sections.some((x) => x.id === s)) : d.hiddenSections,
        }
      : d;
    const q = new URLSearchParams(window.location.search);
    const tags = q.get("tags");
    if (tags != null) {
      next.tags = tags === "all" ? Object.keys(map.tagCounts) : tags === "none" ? [] : tags.split(",").map((t) => t.trim()).filter((t) => t in map.tagCounts);
    }
    const tag = q.get("tag");
    if (tag && tag in map.tagCounts) setHighlightTag(tag);
    setPrefsState(next);
    prefsLoaded.current = true;
  }, [map]);

  const setPrefs = useCallback(
    (p: Prefs | ((p: Prefs) => Prefs)) => {
      setPrefsState((prev) => {
        const next = typeof p === "function" ? p(prev) : p;
        if (prefsLoaded.current) writeJson(storageKeys.prefs(map.id), next);
        return next;
      });
    },
    [map.id],
  );

  // the visitor's place: read once per map, written on every change
  useEffect(() => {
    setProgressState(parseProgress(readJson(storageKeys.progress(map.id)), map.nodes));
    progressLoaded.current = true;
  }, [map]);
  const updateProgress = useCallback(
    (f: (p: Progress) => Progress) => {
      setProgressState((prev) => {
        const next = f(prev);
        if (next !== prev && progressLoaded.current) writeJson(storageKeys.progress(map.id), next);
        return next;
      });
    },
    [map.id],
  );
  const showProgress = !(EDITOR_BUILD && mode === "edit");
  // opening a lecture is enough to remember it: there is nothing to press
  useEffect(() => {
    if (!showProgress || !selectedId || map.nodes[selectedId]?.type !== "lecture") return;
    updateProgress((p) => markOpened(p, selectedId));
  }, [selectedId, showProgress, map, updateProgress]);
  // each lecture opened is a page view in Vercel Web Analytics (the Editor's own browsing is not counted)
  const selectedLecture = selectedId && map.nodes[selectedId]?.type === "lecture" ? selectedId : null;
  useEffect(() => {
    if (selectedLecture && !EDITOR_BUILD) countLectureView(selectedLecture);
  }, [selectedLecture]);
  const setLectureDone = useCallback((id: string, done: boolean) => updateProgress((p) => setDone(p, id, done)), [updateProgress]);
  const setThrough = useCallback((id: string) => updateProgress((p) => setDoneThrough(p, id, map.courseOrder)), [updateProgress, map.courseOrder]);
  const setAll = useCallback(() => updateProgress((p) => setAllDone(p, map.courseOrder)), [updateProgress, map.courseOrder]);
  const clearProgress = useCallback(() => updateProgress(() => EMPTY_PROGRESS), [updateProgress]);
  const done = useMemo(() => new Set(progress.done), [progress.done]);
  const doneCount = useMemo(() => doneCounts(map.nodes, progress.done), [map.nodes, progress.done]);

  // Esc closes the glossary first when no page card is open (the card handles its own Esc)
  useEffect(() => {
    if (!glossaryOpen || selectedId) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setGlossaryOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [glossaryOpen, selectedId]);

  // Esc clears the highlight when no page card is open (the card handles its own Esc)
  useEffect(() => {
    if (!highlightTag || selectedId || glossaryOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHighlightTag(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [highlightTag, selectedId, glossaryOpen]);

  // «/» puts the cursor in the search box (SPEC §5 v1.2 keyboard)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "/" || e.altKey || e.ctrlKey || e.metaKey || typingIn(e.target)) return;
      const input = document.querySelector<HTMLInputElement>(".search input");
      if (!input) return;
      e.preventDefault();
      input.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // viewport size
  useEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewport({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setViewport({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  // a second map can be drawn on a road instead of the helix (SPEC §15)
  const lineMode = map.layout.mode === "line";
  // the third map winds down a garden path (SPEC §16): one node open at a time, like the road
  const gardenMode = map.layout.mode === "garden";
  const narrow = gardenMode && viewport.w > 0 && viewport.w < tokens.garden.phoneBelow;
  const stepMode = lineMode || gardenMode;
  const layoutFor = gardenMode ? layoutGardenFor(narrow) : lineMode ? layoutLineFor : layoutHelix;
  const threshold = map.settings.lecturesVisibleAtZoom ?? tokens.map.lecturesVisibleAtZoom;
  // on the road nothing opens by zooming: one topic is open at a time
  const zoomedIn = !stepMode && view.k >= threshold;
  // nodes whose lectures are shown and make room (SPEC §6 step 7): فتح الفرع on a node
  // opens every lecture holder under it; past the zoom threshold everything is open
  // (on the road only what was opened itself: one subtopic's list at a time)
  const grown = useMemo(
    () => new Set(stepMode ? unfolded : zoomedIn ? ALL_LECTURE_PARENTS(map) : [...unfolded].flatMap((id) => lectureParentsUnder(map, id))),
    [map, unfolded, zoomedIn, stepMode],
  );
  // owner's request: subtopics hide until their topic is hovered (or opened), and a
  // hovered subtopic previews its lectures; previews never push anything down
  const hoveredTopic = hovered ? topicOf(map, hovered) : null;
  const subtopicsShown = useMemo(() => (zoomedIn ? undefined : [...[...unfolded].map((id) => topicOf(map, id)), ...(hoveredTopic ? [hoveredTopic] : [])]), [map, unfolded, hoveredTopic, zoomedIn]);
  const subtopicsPreview = hoveredTopic && !zoomedIn && ![...unfolded].some((id) => topicOf(map, id) === hoveredTopic) ? hoveredTopic : null;
  const preview = hovered && !grown.has(hovered) && map.nodes[hovered]?.children.some((c) => map.nodes[c]?.type === "lecture") ? hovered : null;
  const effectiveUnfolded = useMemo(() => (preview ? new Set([...grown, preview]) : grown), [grown, preview]);

  const unfoldedKey = [...grown].sort().join(",") + "|" + (preview ?? "") + "|" + (subtopicsShown ? subtopicsShown.join(",") : "*") + "|" + (subtopicsPreview ?? "") + (narrow ? "|narrow" : "");
  const layout = useMemo(
    () =>
      layoutFor({
        nodes: map.nodes,
        sections: map.sections,
        overrides: map.layout.overrides,
        unfolded: grown,
        preview: preview ? [preview] : undefined,
        subtopicsShown,
        subtopicsPreview: subtopicsPreview ? [subtopicsPreview] : undefined,
        tokens: tokens.helix,
        node: tokens.node,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, unfoldedKey],
  );

  const baseHeight = useMemo(
    () => layoutFor({ nodes: map.nodes, sections: map.sections, overrides: map.layout.overrides, subtopicsShown: [], tokens: tokens.helix, node: tokens.node }).height,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [map, lineMode, gardenMode, narrow],
  );

  const hoverStart = useCallback((id: string) => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    setHovered(id);
  }, []);
  const hoverClear = useCallback(() => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
    setHovered(null);
  }, []);
  const hoverEnd = useCallback((id: string) => {
    // already closing this one: every further move off the branch must not restart the wait,
    // or the branch stays open for as long as the pointer keeps moving
    if (hoverTimer.current && hoverEndingId.current === id) return;
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverEndingId.current = id;
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = null;
      hoverEndingId.current = null;
      setHovered((h) => (h === id ? null : h));
    }, tokens.anim.hoverClose);
  }, []);

  // When sections grow or shrink (lectures unfolded/folded), keep the topic
  // nearest the viewport centre where it was on screen.
  const prevLayout = useRef<HelixLayout | null>(null);
  useEffect(() => {
    const prev = prevLayout.current;
    prevLayout.current = layout;
    // the road's topics never move, so neither does the view; on the garden only what lies below an open list moves
    if (!prev || prev === layout || !viewport.w || lineMode || gardenMode) return;
    setView((v) => {
      const cx = (viewport.w / 2 - v.tx) / v.k;
      const cy = (viewport.h / 2 - v.ty) / v.k;
      let best: string | null = null;
      let bestD = Infinity;
      for (const p of Object.values(prev.nodes)) {
        if (p.kind !== "topic") continue;
        const d = (p.x - cx) ** 2 + (p.y - cy) ** 2;
        if (d < bestD) {
          bestD = d;
          best = p.id;
        }
      }
      if (!best || !layout.nodes[best]) return v;
      const dy = layout.nodes[best].y - prev.nodes[best].y;
      const dx = layout.nodes[best].x - prev.nodes[best].x;
      if (!dx && !dy) return v;
      return { ...v, tx: v.tx - dx * v.k, ty: v.ty - dy * v.k };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, viewport.w, viewport.h]);

  // a short glide from one view to another (D-style motion; a jump when the visitor asks for less motion)
  const viewRef = useRef(view);
  viewRef.current = view;
  const flyRaf = useRef<number | null>(null);
  const stopFly = useCallback(() => {
    if (flyRaf.current != null) cancelAnimationFrame(flyRaf.current);
    flyRaf.current = null;
  }, []);
  const flyTo = useCallback(
    (target: View, ms: number = tokens.anim.fly) => {
      stopFly();
      if (reducedMotion()) {
        setView(target);
        return;
      }
      const from = viewRef.current;
      const t0 = performance.now();
      const step = (now: number) => {
        const u = Math.min(1, (now - t0) / ms);
        const e = 1 - (1 - u) ** 3;
        setView({ k: from.k + (target.k - from.k) * e, tx: from.tx + (target.tx - from.tx) * e, ty: from.ty + (target.ty - from.ty) * e });
        flyRaf.current = u < 1 ? requestAnimationFrame(step) : null;
      };
      flyRaf.current = requestAnimationFrame(step);
    },
    [stopFly],
  );
  // touch: a tapped topic brings its branch into view, close enough that names stay clear of it
  const focusBranchLatest = useRef<(id: string) => void>(() => {});
  focusBranchLatest.current = (id: string) => {
    const t = layout.nodes[topicOf(map, id)];
    if (!t || !viewport.w) return;
    const N = tokens.node;
    // the garden: a tapped node's list hangs right under it, already in view
    if (gardenMode) return;
    if (lineMode) {
      // the subtopics stand in a row under the topic, leftward: centre the row if it fits, else start it at the
      // screen's right edge with the topic (the rest pans); the road high on the screen, close enough to read
      const k = Math.min(tokens.map.maxZoom, Math.max(viewRef.current.k, tokens.map.minLabelPx / tokens.line.subLabelSize));
      const reach = lineRowReach(t.id, map.nodes, tokens.line);
      const pad = (k * tokens.line.subSpacing) / 2 + 16;
      const sub = map.nodes[id]?.type === "subtopic" ? layout.nodes[id] : undefined;
      if (sub) {
        // a subtopic opened from the row: its list's names run to its left, so when they would not fit
        // where it is, it goes near the screen's right edge, at the same zoom
        const v = viewRef.current;
        const x = v.tx + v.k * sub.x;
        const fits = x - v.k * (N.columnLabelWidth + 30) >= 0 && x <= viewport.w - (v.k * tokens.line.subSpacing) / 2;
        if (!fits) flyTo({ k: v.k, tx: viewport.w - (v.k * tokens.line.subSpacing) / 2 - 8 - v.k * sub.x, ty: v.ty });
        return;
      }
      const tx = reach * k + 2 * pad <= viewport.w ? viewport.w / 2 - k * (t.x - reach / 2) : viewport.w - pad - k * t.x;
      flyTo({ k, tx, ty: viewport.h * tokens.line.focusAt - k * t.y });
      return;
    }
    flyTo(
      branchView({
        topic: t,
        columnX: t.side > 0 ? layout.columns.right : layout.columns.left,
        reach: N.subtopicDiameter / 2 + 8 + N.columnLabelWidth,
        viewport,
        current: viewRef.current,
        minK: tokens.map.minLabelPx / (tokens.font.size.nodeLabel * (1 + tokens.helix.columnGap / N.topicLabelWidth)),
        maxK: tokens.map.maxZoom,
      }),
    );
  };
  const focusBranch = useCallback((id: string) => focusBranchLatest.current(id), []);

  const toggleUnfold = useCallback(
    (id: string) => {
      setUnfolded((s) => {
        if (lineMode) return lineToggle(s, id, map.nodes);
        if (gardenMode) return gardenToggle(s, id, map.nodes);
        const next = new Set(s);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
    },
    [lineMode, gardenMode, map.nodes],
  );
  const foldAll = useCallback(() => setUnfolded((s) => (s.size ? new Set() : s)), []);
  // the road: Esc closes the open topic when no page card is open
  useEffect(() => {
    if (!stepMode || selectedId || glossaryOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !typingIn(e.target)) foldAll();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [stepMode, selectedId, glossaryOpen, foldAll]);

  // the road: a node opened from a link, the search or التالي/السابق is centred once its column and list are open
  const pendingCentre = useRef<string | null>(null);
  useEffect(() => {
    const id = pendingCentre.current;
    if (!id || !layout.nodes[id] || !viewport.w) return;
    pendingCentre.current = null;
    const { x, y } = layout.nodes[id];
    setView((v) => {
      if (gardenMode) {
        const f = fitGarden(viewport, layout, map.subtitle ?? map.title);
        const g = v.k < f.k - 1e-6 ? f : v;
        return { k: g.k, tx: g.tx, ty: viewport.h / 2 - g.k * y };
      }
      const k = Math.max(v.k, 1);
      return { k, tx: viewport.w / 2 - k * x, ty: viewport.h / 2 - k * y };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, viewport]);

  const panTo = useCallback(
    (id: string) => {
      const n = map.nodes[id];
      if (!n) return;
      if (gardenMode && n.type !== "section" && n.type !== "root") {
        // open the node it sits on or hangs from (closing any other), then centre on it (SPEC §16.2 step 7)
        const holder = gardenHolder(id, map.nodes);
        if (holder && gardenList(holder, map.nodes).length && !unfolded.has(holder)) setUnfolded(new Set([holder]));
        const at = layout.nodes[id];
        if (at && (!holder || unfolded.has(holder) || !gardenList(holder, map.nodes).length)) {
          pendingCentre.current = null;
          // the garden keeps the zoom and the sideways position: its first view already fits the width; only the height scrolls
          // (from the entry's whole-map view it first comes back to the first view's zoom)
          setView((v) => {
            const f = fitGarden(viewport, layout, map.subtitle ?? map.title);
            const g = v.k < f.k - 1e-6 ? f : v;
            return { k: g.k, tx: g.tx, ty: viewport.h / 2 - g.k * at.y };
          });
        } else pendingCentre.current = id;
        return;
      }
      if (lineMode) {
        // open its topic and its subtopic's list first (closing any other), then centre on it (SPEC §15.2 step 5)
        if (n.type === "section" || n.type === "root") {
          if (map.path[0]) pendingCentre.current = map.path[0];
        } else {
          const holder = n.type === "lecture" ? n.parent : n.id;
          if (holder) setUnfolded((s) => (s.has(holder) && s.has(topicOf(map, holder)) ? s : lineToggle(new Set([...s].filter((x) => x !== holder)), holder, map.nodes)));
          pendingCentre.current = id;
        }
        // already open: centre now; else the effect above does once the column has opened
        const at = pendingCentre.current ? layout.nodes[pendingCentre.current] : null;
        if (at && (n.type !== "lecture" || unfolded.has(n.parent ?? ""))) {
          pendingCentre.current = null;
          setView((v) => {
            const k = Math.max(v.k, 1);
            return { k, tx: viewport.w / 2 - k * at.x, ty: viewport.h / 2 - k * at.y };
          });
        }
        return;
      }
      let target = layout.nodes[id];
      if (!target && n.type === "lecture" && n.parent) {
        // open the chain; its subtopic may be hidden too, so aim at the topic until it shows
        setUnfolded((s) => new Set(s).add(n.parent!));
        target = layout.nodes[n.parent] ?? layout.nodes[topicOf(map, id)];
      }
      if (!target && n.type === "subtopic") {
        const topic = topicOf(map, id);
        setUnfolded((s) => new Set(s).add(topic));
        target = layout.nodes[topic];
      }
      if (!target && n.type === "section") {
        // scroll so the section starts just under the top edge, keeping the zoom
        const band = layout.sections.find((b) => b.sectionId === id);
        if (band) setView((v) => ({ ...v, tx: viewport.w / 2 - v.k * layout.cx, ty: 24 - v.k * (band.kind === "cloud" ? 0 : band.top) }));
        return;
      }
      if (!target) return;
      const { x, y } = target;
      setView((v) => {
        const k = Math.max(v.k, 1);
        return { k, tx: viewport.w / 2 - k * x, ty: viewport.h / 2 - k * y };
      });
    },
    [map, layout, viewport, lineMode, gardenMode, unfolded],
  );
  // the road: every lecture opened (search, التالي/السابق, a link) opens its place on the road too
  useEffect(() => {
    if (stepMode && selectedId && map.nodes[selectedId]?.type === "lecture") panTo(selectedId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stepMode, selectedId]);

  const chosenTags = useMemo(() => new Set(prefs.tags), [prefs.tags]);
  const hiddenSections = useMemo(() => new Set(prefs.hiddenSections), [prefs.hiddenSections]);

  const controller: MapController = {
    map,
    layout,
    baseHeight,
    selectedId,
    openPage,
    openFrom,
    panTo,
    unfolded: effectiveUnfolded,
    toggleUnfold,
    hoverStart,
    hoverEnd,
    hoverClear,
    focusBranch,
    stopFly,
    flyTo,
    foldAll,
    hovered,
    view,
    setView,
    viewport,
    prefs,
    setPrefs,
    chosenTags,
    hiddenSections,
    highlightTag,
    setHighlightTag,
    connectionById,
    editorBuild: EDITOR_BUILD,
    editor: EDITOR_BUILD && mode === "edit",
    mode,
    setMode,
    refresh,
    openDialog: setDialog,
    dialog,
    toast: setToast,
    isUnfolded: (id) => unfolded.has(id),
    showProgress,
    progress,
    done,
    doneCount,
    setLectureDone,
    setDoneThrough: setThrough,
    setAllDone: setAll,
    clearProgress,
    openFeedback,
    glossaryOpen,
    toggleGlossary,
    closeGlossary,
  };

  const selectedNode = shownId ? map.nodes[shownId] : undefined;
  const selectedConnection = shownId && !selectedNode ? connectionById(shownId) : undefined;

  return (
    <div className="app">
      <TopBar
        c={controller}
        maps={maps}
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((o) => !o)}
        onPick={(id) => {
          panTo(id);
          openPage(id);
        }}
      />
      <div className={`body${glossaryOpen ? " body--gloss" : ""}`}>
        {sidebarOpen && <Sidebar c={controller} />}
        <main ref={mapRef} className={`map${selectedId ? " map--blurred" : ""}`}>
          <MapCanvas c={controller} />
        </main>
        {selectedNode && <PageCard c={controller} id={selectedNode.id} closing={closing} />}
        {selectedConnection && <ConnectionCard c={controller} conn={selectedConnection} closing={closing} />}
        {/* one panel for the bare map and for every page: what was searched stays when a page opens or closes */}
        {glossaryOpen && <GlossaryPanel alone={!selectedNode && !selectedConnection} editor={controller.editor} onClose={closeGlossary} />}
      </div>
      {EDITOR_BUILD && <EditorOverlays c={controller} toast={toastState} />}
      {feedback && <FeedbackDialog about={feedback.about} initialType={feedback.type} onClose={closeFeedback} />}
    </div>
  );
}
