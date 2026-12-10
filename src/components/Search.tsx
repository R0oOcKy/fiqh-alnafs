"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { MapData, PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import { Icon } from "./icons";
import { courseCode } from "@/lib/course";

interface Hit {
  node: PageNode;
  tag: string | null;
}

export function searchNodes(map: MapData, query: string, limit = 12): Hit[] {
  const q = query.trim();
  if (!q) return [];
  const hits: Hit[] = [];
  for (const id of map.dfsOrder) {
    const n = map.nodes[id];
    if (n.title.includes(q) || n.label.includes(q)) hits.push({ node: n, tag: null });
    else {
      const tag = n.tags.find((t) => t.includes(q));
      if (tag) hits.push({ node: n, tag });
    }
  }
  // non-lectures first, then course order
  hits.sort((a, b) => Number(a.node.type === "lecture") - Number(b.node.type === "lecture"));
  return hits.slice(0, limit);
}

export function Search({ map, onPick }: { map: MapData; onPick: (id: string) => void }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const hits = useMemo(() => searchNodes(map, query), [map, query]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  const pick = (h: Hit) => {
    onPick(h.node.id);
    setOpen(false);
    setQuery("");
  };

  const sectionColor = (n: PageNode) => map.sections.find((s) => s.id === n.section)?.color ?? "var(--color-muted)";

  return (
    <div className="search" ref={ref}>
      <label className="search__field">
        <Icon.Search />
        <span className="sr-only">{ar.search}</span>
        <input
          type="search"
          value={query}
          placeholder={ar.searchPlaceholder}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(a + 1, hits.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && hits[active]) {
              pick(hits[active]);
            } else if (e.key === "Escape") {
              setOpen(false);
              setQuery("");
            }
          }}
        />
      </label>
      {open && query.trim() && (
        <div className="search__results" role="listbox">
          {hits.length === 0 && <div className="search__empty">{ar.noResults}</div>}
          {hits.map((h, i) => (
            <button
              key={h.node.id}
              type="button"
              role="option"
              aria-selected={i === active}
              className={`search__result${i === active ? " search__result--active" : ""}`}
              onMouseEnter={() => setActive(i)}
              onClick={() => pick(h)}
            >
              <span className={`dot${h.node.type === "section" ? " dot--filled" : ""}`} style={{ color: sectionColor(h.node) }} />
              <span>
                {h.node.number && <span style={{ color: "var(--color-muted)", marginInlineEnd: 6 }}>{toArabicDigits(h.node.number)}</span>}
                {h.node.label}
              </span>
              <small>
                {h.tag ? `#${h.tag}` : ar.types[h.node.type]}
                {h.node.type === "lecture" && h.node.courseNumber != null ? ` · #${courseCode(h.node)}` : ""}
              </small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
