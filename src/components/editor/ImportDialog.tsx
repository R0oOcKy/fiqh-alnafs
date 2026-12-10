"use client";

import { useMemo, useState } from "react";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import type { PdfKind } from "@/lib/pdfUrl";
import { matchPdfFiles, type LectureRef, type MatchProposal } from "@/lib/pdfMatch";
import { api } from "@/editor/api";
import type { MapController } from "../MapApp";
import { Dialog, Field } from "./Dialog";

type KindChoice = PdfKind | "auto";

/** Bulk PDF import (SPEC §9): pick files, choose the topic and kind, confirm the proposed mapping, upload. */
export function ImportDialog({ c, close }: { c: MapController; close: () => void }) {
  const { map } = c;
  const [files, setFiles] = useState<File[]>([]);
  const [target, setTarget] = useState("");
  const [kind, setKind] = useState<KindChoice>("auto");
  const [overrides, setOverrides] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState<{ done: number; total: number; errors: string[] } | null>(null);

  const lectures: LectureRef[] = useMemo(
    () => map.courseOrder.map((id) => map.nodes[id]).map((l) => ({ id: l.id, title: l.title, label: l.label, courseNumber: l.courseNumber ?? null, series: l.series ?? null, seriesNumber: l.seriesNumber ?? null })),
    [map],
  );
  const scope = useMemo(() => {
    if (!target) return lectures;
    const ids = new Set<string>();
    const walk = (x: string) => {
      for (const ch of map.nodes[x].children) {
        if (map.nodes[ch].type === "lecture") ids.add(ch);
        walk(ch);
      }
    };
    walk(target);
    return lectures.filter((l) => ids.has(l.id));
  }, [target, lectures, map]);
  const topics = map.dfsOrder.map((id) => map.nodes[id]).filter((n) => n.type !== "lecture" && n.type !== "root" && n.lectureCount > 0);

  const proposals: MatchProposal[] = useMemo(() => matchPdfFiles(files.map((f) => f.name), lectures, kind === "auto" ? "notes" : kind, scope).map((p) => (kind === "auto" ? p : { ...p, kind })), [files, lectures, scope, kind]);
  const finalFor = (p: MatchProposal) => (p.file in overrides ? overrides[p.file] || null : p.lectureId);
  const ready = proposals.filter((p) => finalFor(p));

  const run = async () => {
    setProgress({ done: 0, total: ready.length, errors: [] });
    const errors: string[] = [];
    let done = 0;
    for (const p of ready) {
      const file = files.find((f) => f.name === p.file)!;
      try {
        await api.uploadPdf(map.id, finalFor(p)!, p.kind, file);
      } catch (e) {
        errors.push(`${p.file}: ${e instanceof Error ? e.message : String(e)}`);
      }
      done++;
      setProgress({ done, total: ready.length, errors: [...errors] });
    }
    c.refresh();
    if (!errors.length) {
      c.toast({ text: ar.importDone(done) });
      close();
    }
  };

  return (
    <Dialog
      title={ar.importTitle}
      onClose={close}
      wide
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" disabled={!ready.length || Boolean(progress && progress.done < progress.total)} onClick={run}>
            {ar.importRun(ready.length)}
          </button>
        </>
      }
    >
      <div className="import__row">
        <label className="pill pill--small">
          {ar.importPick}
          <input type="file" accept="application/pdf,.pdf" multiple hidden onChange={(e) => setFiles(Array.from(e.target.files ?? []))} />
        </label>
        <Field label={ar.importTarget}>
          <select value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">{ar.importWholeMap}</option>
            {topics.map((t) => (
              <option key={t.id} value={t.id}>
                {t.number ? `${toArabicDigits(t.number)} ` : ""}{t.title}
              </option>
            ))}
          </select>
        </Field>
        <Field label={ar.importKind}>
          <select value={kind} onChange={(e) => setKind(e.target.value as KindChoice)}>
            <option value="auto">{ar.importKindAuto}</option>
            <option value="notes">{ar.pdfNotes}</option>
            <option value="slides">{ar.pdfSlides}</option>
          </select>
        </Field>
      </div>
      {files.length > 0 && (
        <table className="import__table">
          <thead>
            <tr>
              <th>{ar.importFile}</th>
              <th>{ar.importLecture}</th>
              <th>{ar.importKind}</th>
            </tr>
          </thead>
          <tbody>
            {proposals.map((p) => (
              <tr key={p.file} className={finalFor(p) ? "" : "import__none"}>
                <td dir="ltr">{p.file}</td>
                <td>
                  <select value={finalFor(p) ?? ""} onChange={(e) => setOverrides((o) => ({ ...o, [p.file]: e.target.value }))}>
                    <option value="">{ar.importNoMatch}</option>
                    {scope.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label ?? l.title}
                      </option>
                    ))}
                  </select>
                  {p.reason !== "none" && <small> {ar.importReason[p.reason]}</small>}
                </td>
                <td>{p.kind === "notes" ? ar.pdfNotes : ar.pdfSlides}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {progress && (
        <div className="dlg__hint">
          {toArabicDigits(progress.done)} / {toArabicDigits(progress.total)}
          {progress.errors.map((e) => (
            <div key={e} className="import__error">{e}</div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
