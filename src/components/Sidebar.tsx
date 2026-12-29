"use client";

import { useMemo, useState } from "react";
import type { PageNode } from "@/content/types";
import { isTransparent } from "@/content/tree";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";
import { courseCode } from "@/lib/course";
import { extraDownloadsOf } from "@/content/extraDownloads";
import { MyNotes, useSavedNotes } from "./MyNotes";

export function Sidebar({ c }: { c: MapController }) {
  const { map } = c;
  const root = map.nodes[map.rootId];
  const sections = root.children.filter((id) => map.nodes[id].type === "section");
  // the road has one section: its topics are the index's first rows, numbered ١–٨ in their own colours (owner's request)
  const road = map.layout.mode === "line";
  const tops = road ? sections.flatMap((id) => map.nodes[id].children) : sections;
  // starts collapsed (owner's request): only the section names show until opened
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  // the second tab: every private note in one list
  const [tab, setTab] = useState<"index" | "notes">("index");
  const notes = useSavedNotes(map);

  const allWithChildren = useMemo(() => Object.values(map.nodes).filter((n) => n.children.length).map((n) => n.id), [map]);

  const toggle = (id: string) =>
    setExpanded((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const colorOf = (n: PageNode): string => {
    if (road) {
      // a topic's colour, inherited by what hangs under it
      for (const id of [n.id, ...[...n.ancestors].reverse()]) if (map.nodes[id]?.color) return map.nodes[id].color!;
    }
    return map.sections.find((s) => s.id === n.section)?.color ?? "var(--color-muted)";
  };
  /** the row's number; on the road without the one section's "١." in front */
  const numberOf = (n: PageNode) => toArabicDigits(road ? n.number.replace(/^\d+\./, "") : n.number);

  const rows: React.ReactNode[] = [];
  // a subtopic that only repeats its parent's name gets no row: its lectures sit under the parent (SPEC §5.2 v1.2)
  const kids = (n: PageNode): string[] => n.children.flatMap((c) => (isTransparent(map.nodes[c], map.nodes) ? kids(map.nodes[c]) : [c]));
  const walk = (id: string, depth: number) => {
    const n = map.nodes[id];
    const hasKids = kids(n).length > 0;
    const isOpen = expanded.has(id);
    const empty = n.type !== "lecture" && n.lectureCount === 0;
    const active = c.selectedId === id;
    const isLecture = n.type === "lecture";
    // the visitor's progress: a tick on a finished lecture, "٧/٢٥" on the pages above it
    const doneHere = c.showProgress ? (c.doneCount[id] ?? 0) : 0;
    rows.push(
      <div key={id} className={`row row--${n.type}${active ? " row--active" : ""}`} style={{ paddingInlineStart: 16 * depth }}>
        <button
          type="button"
          className="row__main"
          aria-expanded={hasKids ? isOpen : undefined}
          title={isLecture && n.courseNumber != null ? `${ar.lecture} ${toArabicDigits(courseCode(n))}` : undefined}
          onClick={() => {
            // the index never moves the map (owner's request): a branch row
            // expands or collapses, a leaf opens its page
            if (hasKids) toggle(id);
            else c.openPage(id);
          }}
        >
          <span className={`row__arrow${isOpen ? " row__arrow--open" : ""}`}>{hasKids && <Icon.ChevronLeft />}</span>
          {!isLecture && (
            <span
              className={`dot${n.type === "section" || (road && depth === 0) ? " dot--filled" : ""}${empty ? " dot--dashed" : ""}${depth > 1 ? " dot--small" : ""}`}
              style={{ color: colorOf(n) }}
            />
          )}
          <span className="row__num">{isLecture ? (n.seriesNumber != null ? toArabicDigits(n.seriesNumber) : "·") : numberOf(n)}</span>
          <span className="row__label">{n.label}</span>
          {isLecture && doneHere > 0 && (
            <span className="tick" title={ar.doneMark} aria-label={ar.doneMark}>
              <Icon.Check />
            </span>
          )}
          {!isLecture && n.lectureCount > 0 && (
            <span className={`row__count${doneHere ? " row__count--progress" : ""}`}>{doneHere ? `${toArabicDigits(doneHere)}/${toArabicDigits(n.lectureCount)}` : toArabicDigits(n.lectureCount)}</span>
          )}
        </button>
        {hasKids && (
          <button type="button" className="row__open" aria-label={`${ar.openPage}: ${n.label}`} onClick={() => c.openPage(id)}>
            <Icon.Page />
          </button>
        )}
      </div>,
    );
    if (hasKids && isOpen) for (const child of kids(n)) walk(child, depth + 1);
  };
  for (const s of tops) walk(s, 0);

  return (
    <aside className="sidebar" aria-label={ar.contents}>
      <div className="sidebar__tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === "index"} className={`sidebar__tab${tab === "index" ? " sidebar__tab--on" : ""}`} onClick={() => setTab("index")}>
          {ar.myNotes.tabIndex}
        </button>
        <button type="button" role="tab" aria-selected={tab === "notes"} className={`sidebar__tab${tab === "notes" ? " sidebar__tab--on" : ""}`} onClick={() => setTab("notes")}>
          {ar.myNotes.tab}
          {notes.length > 0 && <small>{toArabicDigits(notes.length)}</small>}
        </button>
      </div>
      {tab === "notes" ? (
        <MyNotes c={c} notes={notes} />
      ) : (
        <>
        <div className="sidebar__head">
          <h2>{ar.contents}</h2>
          <button type="button" className="iconbtn" aria-label={ar.expandAll} onClick={() => setExpanded(new Set(allWithChildren))}>
            <Icon.ExpandAll />
          </button>
          <button type="button" className="iconbtn" aria-label={ar.collapseAll} onClick={() => setExpanded(new Set())}>
            <Icon.CollapseAll />
          </button>
        </div>
        <nav className="tree" aria-label={ar.contents}>
          {rows}
        </nav>
        {(map.downloads?.notes || map.downloads?.slides || extraDownloadsOf(map.id).length > 0) && (
          <div className="sidebar__foot">
            {/* the course's own page holds the «تحميل الكل» buttons and has no row in the index: this opens it there */}
            <button
              type="button"
              className="sidebar__dl"
              title={ar.downloads.openTitle}
              onClick={() => {
                c.openPage(map.rootId);
                window.setTimeout(() => document.querySelector(".dlall")?.scrollIntoView({ block: "center", behavior: "smooth" }), 450);
              }}
            >
              <Icon.Download />
              {ar.downloads.open}
            </button>
          </div>
        )}
        </>
      )}
    </aside>
  );
}
