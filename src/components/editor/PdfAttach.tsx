"use client";

import { useState } from "react";
import type { PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import type { PdfKind } from "@/lib/pdfUrl";
import { api } from "@/editor/api";
import type { MapController } from "../MapApp";
import { attempt } from "./EditorOverlays";

/** Drop zones / replace controls for a lecture's PDFs (SPEC §7.4, Editor). */
export function PdfAttach({ c, n, onKeepBlank }: { c: MapController; n: PageNode; onKeepBlank?: () => void }) {
  const [busy, setBusy] = useState<PdfKind | null>(null);
  const [over, setOver] = useState<PdfKind | null>(null);
  const has = (k: PdfKind) => Boolean(n.pdfs?.[k]);

  const upload = async (kind: PdfKind, file: File | undefined | null) => {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) && file.type !== "application/pdf") {
      c.openDialog({ kind: "error", title: ar.attachPdfShort, text: ar.onlyPdf });
      return;
    }
    setBusy(kind);
    await attempt(c, ar.attachPdfShort, () => api.uploadPdf(c.map.id, n.id, kind, file));
    setBusy(null);
  };
  const remove = (kind: PdfKind) => attempt(c, ar.removeFile, () => api.removePdf(c.map.id, n.id, kind));

  const zone = (kind: PdfKind) => (
    <div
      key={kind}
      className={`dropzone${over === kind ? " dropzone--over" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(kind);
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(null);
        upload(kind, e.dataTransfer.files[0]);
      }}
    >
      <div className="dropzone__title">{kind === "notes" ? ar.lectureNotes : ar.slidesFile}</div>
      <div className="dropzone__hint">{busy === kind ? ar.uploading : kind === "notes" ? ar.dropNotesHere : ar.dropSlidesHere}</div>
      <label className="pill pill--small">
        {ar.chooseFile}
        <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => upload(kind, e.target.files?.[0])} />
      </label>
    </div>
  );

  if (!has("notes") && !has("slides")) {
    return (
      <section className="attach">
        <div className="attach__zones">{(["notes", "slides"] as PdfKind[]).map(zone)}</div>
        <div className="attach__foot">
          <small>{ar.attachOneOrBoth}</small>
          {onKeepBlank && (
            <button type="button" className="linkbtn" onClick={onKeepBlank}>
              {ar.keepBlank}
            </button>
          )}
        </div>
      </section>
    );
  }
  return (
    <section className="attach attach--row">
      {(["notes", "slides"] as PdfKind[]).map((kind) =>
        has(kind) ? (
          <span key={kind} className="attach__file">
            <small>{kind === "notes" ? ar.pdfNotes : ar.pdfSlides}</small>
            <label className="pill pill--small">
              {busy === kind ? ar.uploading : ar.replace}
              <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => upload(kind, e.target.files?.[0])} />
            </label>
            <button type="button" className="linkbtn" onClick={() => remove(kind)}>
              {ar.removeFile}
            </button>
          </span>
        ) : (
          <label key={kind} className="pill pill--small pill--muted">
            {busy === kind ? ar.uploading : kind === "notes" ? ar.addNotes : ar.addSlides}
            <input type="file" accept="application/pdf,.pdf" hidden onChange={(e) => upload(kind, e.target.files?.[0])} />
          </label>
        ),
      )}
    </section>
  );
}
