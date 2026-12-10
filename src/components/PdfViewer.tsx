"use client";

import { useRef, useState } from "react";
import type { PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import { pdfUrl, type PdfKind } from "@/lib/pdfUrl";
import { Icon } from "./icons";

type PdfView = "notes" | "slides" | "both";

export function hasPdf(n: PageNode): boolean {
  return Boolean(n.pdfs?.notes || n.pdfs?.slides);
}

/**
 * PDF page (SPEC §7.4): notes / slides / both, rendered by the browser's own
 * PDF viewer in an <iframe>. Page and zoom controls are the native viewer's;
 * the app adds the switch, download and open-in-new-tab.
 */
export function PdfViewer({ mapId, n, only }: { mapId: string; n: PageNode; only?: PdfView }) {
  const kinds: PdfKind[] = (["notes", "slides"] as PdfKind[]).filter((k) => Boolean(n.pdfs?.[k]));
  const [own, setView] = useState<PdfView>(kinds.length === 2 ? "both" : kinds[0]);
  const cols = useRef<HTMLDivElement>(null);
  if (!kinds.length) return null;
  // the lecture page's tabs choose what to show; without them the viewer has its own switch
  const view = only ?? own;
  const shown: PdfKind[] = view === "both" ? kinds : kinds.includes(view) ? [view] : [kinds[0]];
  const label = (k: PdfKind) => (k === "notes" ? ar.pdfNotes : ar.pdfSlides);
  const options: PdfView[] = only ? [] : kinds.length === 2 ? ["notes", "slides", "both"] : kinds;
  const fullscreen = () => {
    try {
      void cols.current?.requestFullscreen?.();
    } catch {
      /* not allowed here: the open-in-new-window button still works */
    }
  };

  return (
    <section className="pdf" aria-label={ar.pdfPage}>
      <div className="pdf__bar">
        {options.length > 1 && (
          <div className="seg" role="group" aria-label={ar.pdfView}>
            {options.map((o) => (
              <button key={o} type="button" className={`seg__btn${view === o ? " seg__btn--on" : ""}`} aria-pressed={view === o} onClick={() => setView(o)}>
                {o === "both" ? ar.pdfBoth : label(o)}
              </button>
            ))}
          </div>
        )}
        <span className="pdf__spacer" />
        <button type="button" className="iconbtn" title={ar.fullscreen} aria-label={ar.fullscreen} onClick={fullscreen}>
          <Icon.Fullscreen />
        </button>
        {shown.map((k) => {
          const url = pdfUrl(mapId, n.id, k, n.pdfs?.[k]);
          return (
            <span key={k} className="pdf__actions">
              {shown.length > 1 && <small>{label(k)}</small>}
              <a className="iconbtn" href={url} download title={`${ar.download} · ${label(k)}`} aria-label={`${ar.download} · ${label(k)}`}>
                <Icon.Download />
              </a>
              <a className="iconbtn" href={url} target="_blank" rel="noopener noreferrer" title={`${ar.openInNewTab} · ${label(k)}`} aria-label={`${ar.openInNewTab} · ${label(k)}`}>
                <Icon.External />
              </a>
            </span>
          );
        })}
      </div>
      <div ref={cols} className={`pdf__cols${shown.length > 1 ? " pdf__cols--two" : ""}${only ? " pdf__cols--tall" : ""}`}>
        {shown.map((k) => {
          const url = pdfUrl(mapId, n.id, k, n.pdfs?.[k]);
          return (
            <div key={k} className="pdf__col">
              <iframe src={url} title={`${label(k)} · ${n.label}`} loading="lazy" />
              <noscript>
                <a href={url}>{ar.pdfUnavailable}</a>
              </noscript>
            </div>
          );
        })}
      </div>
    </section>
  );
}
