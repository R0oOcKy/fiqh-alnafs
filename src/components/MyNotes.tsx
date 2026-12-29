"use client";

import { useEffect, useMemo, useState } from "react";
import type { PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import { courseCode } from "@/lib/course";
import { readText, storageKeys } from "@/lib/storage";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";

/** VisitorNotes fires this after each save, so the list below stays current while a page is open. */
export const NOTES_CHANGED = "cmm:notes-changed";

export type SavedNote = { node: PageNode; text: string };

/**
 * Every private note this browser holds for this course (a visitor's
 * suggestion, 2026-12-12): read from localStorage only, in the course's
 * own order, so a note can be found without opening each lecture.
 */
export function useSavedNotes(map: MapController["map"]): SavedNote[] {
  const [notes, setNotes] = useState<SavedNote[]>([]);
  useEffect(() => {
    // the index's order: a walk from the root, so a page's note comes before its lectures'
    const order: string[] = [];
    const walk = (id: string) => {
      order.push(id);
      for (const c of map.nodes[id]?.children ?? []) walk(c);
    };
    walk(map.rootId);
    const load = () =>
      setNotes(
        order.flatMap((id) => {
          const text = readText(storageKeys.notes(map.id, id))?.trim();
          return text ? [{ node: map.nodes[id], text }] : [];
        }),
      );
    load();
    window.addEventListener(NOTES_CHANGED, load);
    // another tab of the same site
    window.addEventListener("storage", load);
    return () => {
      window.removeEventListener(NOTES_CHANGED, load);
      window.removeEventListener("storage", load);
    };
  }, [map]);
  return notes;
}

/** «محاضرة ١٢٣» for a lecture, the page's number for the rest */
function where(n: PageNode): string {
  if (n.type === "lecture") return `${ar.lecture} ${toArabicDigits(courseCode(n))}`;
  return n.number ? toArabicDigits(n.number) : "";
}

export function MyNotes({ c, notes }: { c: MapController; notes: SavedNote[] }) {
  const [query, setQuery] = useState("");
  const [copied, setCopied] = useState(false);

  const shown = useMemo(() => {
    const q = query.trim();
    if (!q) return notes;
    return notes.filter((n) => n.text.includes(q) || n.node.label.includes(q));
  }, [notes, query]);

  const copyAll = async () => {
    const text = notes.map((n) => `${[where(n.node), n.node.label].filter(Boolean).join(" · ")}\n${n.text}`).join("\n\n");
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the clipboard can be blocked; nothing else to do */
    }
  };

  if (!notes.length) {
    return (
      <div className="mynotes mynotes--empty">
        <p>{ar.myNotes.empty}</p>
        <small>{ar.visitorNotesHint}</small>
      </div>
    );
  }

  return (
    <div className="mynotes">
      {notes.length > 3 && (
        <input className="mynotes__search" type="search" value={query} placeholder={ar.myNotes.search} aria-label={ar.myNotes.search} onChange={(e) => setQuery(e.target.value)} />
      )}
      <ul className="mynotes__list">
        {shown.map(({ node, text }) => (
          <li key={node.id}>
            <button
              type="button"
              className={`mynote${c.selectedId === node.id ? " mynote--active" : ""}`}
              title={ar.myNotes.openTitle}
              onClick={() => {
                c.openPage(node.id);
                // the page card opens with its note field further down: bring it into view, and again once
                // the card has settled (on a phone the index drawer closes and the page grows as it loads)
                const toNote = () => document.querySelector(".notes")?.scrollIntoView({ block: "center", behavior: "smooth" });
                window.setTimeout(toNote, 450);
                window.setTimeout(toNote, 1300);
              }}
            >
              <span className="mynote__where">{where(node)}</span>
              <span className="mynote__title">{node.label}</span>
              <span className="mynote__text">{text}</span>
            </button>
          </li>
        ))}
        {!shown.length && <li className="mynotes__none">{ar.myNotes.noMatch}</li>}
      </ul>
      <div className="mynotes__foot">
        <button type="button" className="sidebar__dl" onClick={copyAll}>
          <Icon.Copy />
          {copied ? ar.myNotes.copied : ar.myNotes.copyAll}
        </button>
        <small>{ar.visitorNotesHint}</small>
      </div>
    </div>
  );
}
