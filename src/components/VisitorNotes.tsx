"use client";

import { useEffect, useRef, useState } from "react";
import { ar } from "@/i18n/ar";
import { readText, storageKeys, writeText } from "@/lib/storage";
import { NOTES_CHANGED } from "./MyNotes";

/**
 * Private notes per page (SPEC §7.5): localStorage only, never sent anywhere.
 * Hidden in Editor mode (Phase 3) — the author's notes live in the file.
 */
export function VisitorNotes({ mapId, pageId }: { mapId: string; pageId: string }) {
  const key = storageKeys.notes(mapId, pageId);
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setText(readText(key) ?? "");
    setStatus("idle");
  }, [key]);

  const onChange = (value: string) => {
    setText(value);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const ok = value.trim() ? writeText(key, value) : removeKey(key);
      setStatus(ok ? "saved" : "error");
      window.dispatchEvent(new Event(NOTES_CHANGED));
    }, 400);
  };

  return (
    <section className="notes">
      <label className="notes__label" htmlFor={`notes-${pageId}`}>
        {ar.visitorNotes}
        <small>{status === "error" ? ar.visitorNotesUnavailable : status === "saved" ? ar.saved : ar.visitorNotesHint}</small>
      </label>
      <textarea id={`notes-${pageId}`} className={`notes__field${status === "error" ? " notes__field--error" : ""}`} value={text} placeholder={ar.visitorNotesPlaceholder} rows={3} onChange={(e) => onChange(e.target.value)} />
    </section>
  );
}

function removeKey(key: string): boolean {
  try {
    window.localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
