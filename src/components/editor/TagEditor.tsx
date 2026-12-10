"use client";

import { useEffect, useRef, useState } from "react";
import type { PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import { api } from "@/editor/api";
import type { MapController } from "../MapApp";
import { attempt } from "./EditorOverlays";

/** Tag chips with × and "+ وسم" with suggestions (SPEC §7.1, screen 2). */
export function TagEditor({ c, n }: { c: MapController; n: PageNode }) {
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [active, setActive] = useState(0);
  const [navigated, setNavigated] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const save = (tags: string[]) => attempt(c, ar.addTag, () => api.updatePage(c.map.id, n.id, { frontmatter: { tags } }));
  const q = draft.trim().replace(/^#/, "");
  const suggestions = Object.entries(c.map.tagCounts)
    .filter(([t]) => !n.tags.includes(t) && (!q || t.includes(q)))
    .sort((a, b) => Number(b[0] === q) - Number(a[0] === q) || b[1] - a[1])
    .slice(0, 8);
  const commit = async (value: string) => {
    const v = value.trim().replace(/^#/, "");
    if (!v || n.tags.includes(v)) return;
    setDraft("");
    setAdding(false);
    await save([...n.tags, v]);
  };

  return (
    <div className="tags">
      {n.tags.map((t) => (
        <span key={t} className="chip chip--edit">
          <button
            type="button"
            className="chip__text"
            title={ar.highlightTag}
            onClick={() => {
              c.setHighlightTag(t);
              c.openPage(null);
            }}
          >
            #{t}
          </button>
          <button type="button" className="chip__x" aria-label={ar.removeTag(t)} onClick={() => save(n.tags.filter((x) => x !== t))}>
            ✕
          </button>
        </span>
      ))}
      {adding ? (
        <span className="tagadd">
          <input
            ref={inputRef}
            value={draft}
            placeholder={ar.tagInputPlaceholder}
            onChange={(e) => {
              setDraft(e.target.value);
              setActive(0);
              setNavigated(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                // Enter = the typed name, unless an existing tag was picked with the arrows or matches exactly
                const pick = suggestions[active];
                commit(pick && (navigated || pick[0] === q) ? pick[0] : draft);
              } else if (e.key === "Escape") {
                setAdding(false);
                setDraft("");
              } else if (e.key === "ArrowDown") {
                e.preventDefault();
                setNavigated(true);
                setActive((a) => Math.min(a + 1, suggestions.length - 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setNavigated(true);
                setActive((a) => Math.max(a - 1, 0));
              }
            }}
            onBlur={() => setTimeout(() => setAdding(false), 150)}
          />
          {suggestions.length > 0 && (
            <div className="tagadd__list" role="listbox">
              <div className="tagadd__hint">{ar.existingTags}</div>
              {suggestions.map(([t, count], i) => (
                <button key={t} type="button" role="option" aria-selected={i === active} className={`tagadd__item${i === active ? " tagadd__item--active" : ""}`} onMouseDown={(e) => e.preventDefault()} onClick={() => commit(t)}>
                  #{t}
                  <small>{toArabicDigits(count)}</small>
                </button>
              ))}
            </div>
          )}
        </span>
      ) : (
        <button type="button" className="chip chip--add" onClick={() => setAdding(true)}>
          {ar.addTagShort}
        </button>
      )}
    </div>
  );
}
