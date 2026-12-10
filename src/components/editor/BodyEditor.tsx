"use client";

import { useEffect, useRef, useState } from "react";
import { ar } from "@/i18n/ar";
import { markdownToHtml } from "@/content/markdown";
import type { MapController } from "../MapApp";

/**
 * Body editing with live preview (SPEC §7.2): a textarea beside the rendered
 * Markdown, saved on blur and every 2 s while changed. `save` writes the raw
 * body; the page re-renders from the file after the refresh.
 */
export function BodyEditor({ c, initial, save, onDone }: { c: MapController; initial: string; save: (body: string) => Promise<unknown>; onDone: () => void }) {
  const [text, setText] = useState(initial);
  const [html, setHtml] = useState("");
  const [status, setStatus] = useState<"idle" | "dirty" | "saving" | "saved" | "error">("idle");
  const dirty = useRef(false);
  const latest = useRef(initial);
  latest.current = text;

  useEffect(() => {
    let alive = true;
    // the card shows the title in its pill, so the preview drops a leading "# Title" like the page does
    markdownToHtml(text.replace(/^\s*#\s+[^\n]*\n?/, "")).then((h) => alive && setHtml(h));
    return () => {
      alive = false;
    };
  }, [text]);

  const flush = async () => {
    if (!dirty.current) return;
    dirty.current = false;
    setStatus("saving");
    try {
      await save(latest.current);
      setStatus("saved");
    } catch {
      dirty.current = true;
      setStatus("error");
    }
  };
  useEffect(() => {
    const t = setInterval(flush, 2000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = async () => {
    await flush();
    c.refresh();
    onDone();
  };

  return (
    <div className="bodyedit">
      <div className="bodyedit__bar">
        <small>{status === "saving" ? ar.saving : status === "error" ? ar.saveFailed : status === "saved" ? ar.saved : ar.autosave}</small>
        <button type="button" className="pill pill--small pill--primary" onClick={finish}>
          {ar.doneEditing}
        </button>
      </div>
      <div className="bodyedit__cols">
        <textarea
          className="bodyedit__text"
          value={text}
          dir="rtl"
          onChange={(e) => {
            setText(e.target.value);
            dirty.current = true;
            setStatus("dirty");
          }}
          onBlur={flush}
        />
        <div className="bodyedit__preview">
          <div className="bodyedit__label">{ar.preview}</div>
          <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
        </div>
      </div>
    </div>
  );
}
