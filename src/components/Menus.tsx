"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";
import { api } from "@/editor/api";
import { attempt } from "./editor/EditorOverlays";
import { tokens } from "@/design/tokens";

/** Click-outside + Esc for a small popover. */
export function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // pointerdown, not mousedown: a finger on the map (which stops the mouse events) closes the menu too
    const onDoc = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return { open, setOpen, ref };
}

function useTagList(c: MapController) {
  return useMemo(
    () =>
      Object.entries(c.map.tagCounts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "ar"))
        .map(([tag, count]) => ({ tag, count })),
    [c.map.tagCounts],
  );
}

/** "الاتصالات" — which tags draw their lines (SPEC §5.5). */
export function TagChooser({ c }: { c: MapController }) {
  const { open, setOpen, ref } = usePopover();
  const active = c.chosenTags.size > 0;

  return (
    <div className="popover popover--end" ref={ref}>
      <button
        type="button"
        className={`pill pill--small pill--muted${active ? " pill--on" : ""}`}
        aria-haspopup="true"
        aria-expanded={open}
        title={ar.connectionsChooser}
        onClick={() => setOpen((o) => !o)}
      >
        <Icon.Diamond />
        {ar.connections}
        {active && <small className="pill__count">{toArabicDigits(c.chosenTags.size)}</small>}
      </button>
      {open && (
        <div className="menu menu--wide" role="group" aria-label={ar.connectionsChooser}>
          <TagChooserBody c={c} />
        </div>
      )}
    </div>
  );
}

/** What «الاتصالات» lists: all / none, then every tag with its page count (also inside the phone's «⋯» menu). */
function TagChooserBody({ c }: { c: MapController }) {
  const tags = useTagList(c);
  const chosen = c.chosenTags;
  const setTags = (next: string[]) => c.setPrefs((p) => ({ ...p, tags: next }));
  const toggle = (tag: string) => setTags(chosen.has(tag) ? [...chosen].filter((t) => t !== tag) : [...chosen, tag]);
  return (
    <>
      <div className="menu__row">
        <button type="button" className="menu__link" onClick={() => setTags(tags.map((t) => t.tag))}>
          {ar.allTags}
        </button>
        <button type="button" className="menu__link" onClick={() => setTags([])}>
          {ar.noTags}
        </button>
      </div>
      {tags.length === 0 && <div className="menu__empty">{ar.noTagsYet}</div>}
      {tags.map(({ tag, count }) => (
        <label key={tag} className="menu__check">
          <input type="checkbox" checked={chosen.has(tag)} onChange={() => toggle(tag)} />
          <span className="menu__label">#{tag}</span>
          <small>{ar.pagesCount(count)}</small>
        </label>
      ))}
    </>
  );
}

/**
 * «تقدّمي» in «العرض»: how many lectures the visitor finished, and two buttons
 * that change many at once, each asking for a second press.
 */
function ProgressGroup({ c }: { c: MapController }) {
  const total = c.map.lectureTotal;
  const done = c.progress.done.length;
  const [armed, setArmed] = useState<"all" | "clear" | null>(null);
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), tokens.progress.confirmClear);
    return () => clearTimeout(t);
  }, [armed]);
  const press = (what: "all" | "clear", act: () => void) => {
    if (armed !== what) return setArmed(what);
    act();
    setArmed(null);
  };
  return (
    <>
      <div className="menu__group">{ar.progressGroup}</div>
      <div className="menu__note">
        {done ? ar.progressSummary(done, total) : ar.progressNone}
        <small>{ar.progressHint}</small>
      </div>
      <button type="button" className={`menu__item${armed === "all" ? " menu__item--armed" : ""}`} disabled={done >= total} onClick={() => press("all", c.setAllDone)}>
        <Icon.Check />
        {armed === "all" ? ar.confirmAgain : ar.markAllDone}
      </button>
      <button type="button" className={`menu__item menu__item--danger${armed === "clear" ? " menu__item--armed" : ""}`} disabled={!done && !c.progress.last} onClick={() => press("clear", c.clearProgress)}>
        <Icon.Close />
        {armed === "clear" ? ar.confirmAgain : ar.clearProgress}
      </button>
    </>
  );
}

/** "العرض" — which sections show, the visitor's progress, and the Editor's layout tools (SPEC §5.1 v1.2: tags live only in الاتصالات). */
export function ViewMenu({ c }: { c: MapController }) {
  const { open, setOpen, ref } = usePopover();
  return (
    <div className="popover popover--end" ref={ref}>
      <button type="button" className="pill pill--small pill--muted" aria-haspopup="true" aria-expanded={open} title={ar.viewMenu} onClick={() => setOpen((o) => !o)}>
        <Icon.Sliders />
        {ar.view}
      </button>
      {open && (
        <div className="menu menu--wide" role="group" aria-label={ar.viewMenu}>
          <ViewMenuBody c={c} close={() => setOpen(false)} />
        </div>
      )}
    </div>
  );
}

/** What «العرض» holds (also inside the phone's «⋯» menu). */
function ViewMenuBody({ c, close }: { c: MapController; close: () => void }) {
  const hidden = c.hiddenSections;
  const toggleSection = (id: string) =>
    c.setPrefs((p) => ({ ...p, hiddenSections: hidden.has(id) ? p.hiddenSections.filter((s) => s !== id) : [...p.hiddenSections, id] }));
  // the Editor's items below close the menu they sit in
  const setOpen = (open: boolean) => {
    if (!open) close();
  };
  return (
        <>
          <div className="menu__group">{ar.sectionsGroup}</div>
          {c.map.sections.map((s) => (
            <label key={s.id} className="menu__check menu__check--indent">
              <input type="checkbox" checked={!hidden.has(s.id)} onChange={() => toggleSection(s.id)} />
              <span className="dot dot--filled" style={{ color: s.color }} aria-hidden="true" />
              <span className="menu__label">{s.title}</span>
            </label>
          ))}
          {c.showProgress && <ProgressGroup c={c} />}
          {c.editor && (
            <>
              <div className="menu__group">{ar.editorOnly}</div>
              <button
                type="button"
                className="menu__item"
                disabled={!Object.keys(c.map.layout.overrides).length}
                title={ar.autoLayoutHint}
                onClick={() => {
                  setOpen(false);
                  attempt(c, ar.autoLayout, () => api.updateMap(c.map.id, { clearOverrides: true }));
                }}
              >
                {ar.autoLayout}
                <small>{toArabicDigits(Object.keys(c.map.layout.overrides).length)}</small>
              </button>
              {c.map.orphans.length > 0 && (
                <>
                  <div className="menu__group" title={ar.orphanHint}>{ar.orphanConnections}</div>
                  {c.map.orphans.map((o) => (
                    <button key={o.id} type="button" className="menu__item" onClick={() => { setOpen(false); c.openPage(o.id); }}>
                      {c.map.nodes[o.a]?.title ?? o.a} ↔ {c.map.nodes[o.b]?.title ?? o.b}
                      <small>#{o.tags[0]}</small>
                    </button>
                  ))}
                </>
              )}
            </>
          )}
        </>
  );
}

/**
 * Phones: «الاتصالات», «العرض» and the feedback button in one «⋯» menu, each with its name
 * (owner, UI review 2026-11-25: three bare icons in the bar were hard to guess, and left the search no room).
 */
export function MoreMenu({ c }: { c: MapController }) {
  const { open, setOpen, ref } = usePopover();
  const [view, setView] = useState<"list" | "tags" | "view">("list");
  useEffect(() => {
    if (!open) setView("list");
  }, [open]);
  const tagsOn = c.chosenTags.size;
  return (
    <div className="popover popover--end moremenu" ref={ref}>
      <button type="button" className={`pill pill--small pill--muted${tagsOn ? " pill--on" : ""}`} aria-haspopup="true" aria-expanded={open} aria-label={ar.moreMenu} title={ar.moreMenu} onClick={() => setOpen((o) => !o)}>
        <Icon.Dots />
      </button>
      {open && (
        <div className="menu menu--wide" role="group" aria-label={ar.moreMenu}>
          {view === "list" ? (
            <>
              <button type="button" className="menu__item" onClick={() => setView("tags")}>
                <Icon.Diamond />
                {ar.connections}
                {tagsOn > 0 && <small>{toArabicDigits(tagsOn)}</small>}
              </button>
              <button type="button" className="menu__item" onClick={() => setView("view")}>
                <Icon.Sliders />
                {ar.view}
              </button>
              <button
                type="button"
                className="menu__item"
                onClick={() => {
                  setOpen(false);
                  c.toggleGlossary();
                }}
              >
                <Icon.Book />
                {ar.glossary.title}
              </button>
              <button
                type="button"
                className="menu__item"
                onClick={() => {
                  setOpen(false);
                  c.openFeedback(null);
                }}
              >
                <Icon.Message />
                {ar.feedback.buttonTitle}
              </button>
            </>
          ) : (
            <>
              <button type="button" className="menu__item menu__back" onClick={() => setView("list")}>
                <span aria-hidden="true">→</span>
                {view === "tags" ? ar.connections : ar.view}
              </button>
              {view === "tags" ? <TagChooserBody c={c} /> : <ViewMenuBody c={c} close={() => setOpen(false)} />}
            </>
          )}
        </div>
      )}
    </div>
  );
}
