"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ar } from "@/i18n/ar";
import { api } from "@/editor/api";
import { fold, type GlossaryTerm } from "@/glossary/search";
import type { GlossaryReview, TermReview, Verdict } from "@/glossary/review";
import { toArabicDigits } from "@/lib/digits";

/**
 * The glossary's «تحرير» tab (owner, 2026-11-26), Editor only: a list of every term to work
 * through, and a form for one term's texts. What is typed and not yet saved is a draft, kept in
 * the browser (the panel holds it), so closing the panel or moving to another term loses nothing.
 */
export type TermDraft = { term: string; variants: string; def: string; diff: string; examples: { text: string; note: string }[] };

export const toDraft = (t: GlossaryTerm): TermDraft => ({
  term: t.term,
  variants: t.variants.join("، "),
  def: t.def,
  diff: t.diff,
  examples: t.examples.map((x) => ({ text: x.text, note: x.note ?? "" })),
});
export const sameDraft = (a: TermDraft, b: TermDraft) => JSON.stringify(a) === JSON.stringify(b);
const toPatch = (d: TermDraft) => ({
  term: d.term,
  variants: d.variants.split(/[،,]/).map((v) => v.trim()).filter(Boolean),
  def: d.def,
  diff: d.diff,
  examples: d.examples.filter((x) => x.text.trim()).map((x) => (x.note.trim() ? { text: x.text, note: x.note } : { text: x.text })),
});

/** «الباقي»: texts not yet edited or ticked; the others follow the owner's keep/drop sorting */
export type EditFilter = "all" | "left" | "undecided" | "drop" | "unsure" | "noted";
export type FilterCtx = { drafts: Record<string, TermDraft>; reviewed: Set<string>; review: GlossaryReview };

export function inFilter(f: EditFilter, t: GlossaryTerm, { drafts, reviewed, review }: FilterCtx): boolean {
  const r = review[t.id];
  switch (f) {
    case "all":
      return true;
    case "left":
      return !(t.edited || reviewed.has(t.id)) || Boolean(drafts[t.id]);
    case "undecided":
      return !r?.verdict;
    case "drop":
      return r?.verdict === "drop";
    case "unsure":
      return r?.verdict === "unsure";
    case "noted":
      return Boolean(r?.comment);
  }
}

/** a text box as tall as its text */
function AutoText({ label, value, onChange, minRows = 2, placeholder }: { label: string; value: string; onChange: (v: string) => void; minRows?: number; placeholder?: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${el.scrollHeight + 2}px`;
  }, [value]);
  return (
    <label className="field glossedit__field">
      <span className="field__label">{label}</span>
      <textarea ref={ref} rows={minRows} value={value} dir="rtl" placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />
    </label>
  );
}

export function GlossaryEditList({
  terms,
  drafts,
  reviewed,
  review,
  filter,
  onFilter,
  onPick,
}: {
  /** in the index's order */
  terms: GlossaryTerm[];
  drafts: Record<string, TermDraft>;
  reviewed: Set<string>;
  review: GlossaryReview;
  filter: EditFilter;
  onFilter: (f: EditFilter) => void;
  onPick: (id: string) => void;
}) {
  const e = ar.glossary.edit;
  const isDone = (t: GlossaryTerm) => Boolean(t.edited) || reviewed.has(t.id);
  const done = terms.filter(isDone).length;
  const ctx: FilterCtx = { drafts, reviewed, review };
  const shown = terms.filter((t) => inFilter(filter, t, ctx));
  const count = (f: EditFilter) => terms.filter((t) => inFilter(f, t, ctx)).length;
  const label: Record<EditFilter, string> = {
    all: e.filterAll,
    left: e.filterLeft(terms.length - done),
    undecided: e.filterUndecided(count("undecided")),
    drop: e.filterDrop(count("drop")),
    unsure: e.filterUnsure(count("unsure")),
    noted: e.filterNoted(count("noted")),
  };
  const verdictMark: Record<Verdict, string> = { keep: e.markKeep, drop: e.markDrop, unsure: e.markUnsure };
  return (
    <div className="glossedit">
      <p className="glossedit__intro">{e.intro}</p>
      <div className="glossedit__bar">
        <span className="glossedit__progress">
          {e.sortProgress(terms.length - count("undecided"), terms.length, count("drop"))}
          <br />
          {e.progress(done, terms.length)}
        </span>
        <div className="seg" role="group" aria-label={e.filter}>
          {(["all", "undecided", "drop", "unsure", "noted", "left"] as EditFilter[]).map((f) => (
            <button key={f} type="button" className={`seg__btn${filter === f ? " seg__btn--on" : ""}`} aria-pressed={filter === f} onClick={() => onFilter(f)}>
              {label[f]}
            </button>
          ))}
        </div>
      </div>
      {shown.length === 0 ? (
        <p className="gloss__state">{e.allDone}</p>
      ) : (
        shown.map((t) => (
          <button key={t.id} type="button" className="gloss__row glossedit__row" onClick={() => onPick(t.id)}>
            <span className="gloss__rowterm">
              {t.term}
              {review[t.id]?.verdict && <small className={`glossedit__mark glossedit__mark--${review[t.id].verdict}`}>{verdictMark[review[t.id].verdict!]}</small>}
              {review[t.id]?.comment && <small className="glossedit__mark glossedit__mark--noted">{e.markNoted}</small>}
              {drafts[t.id] ? <small className="glossedit__mark glossedit__mark--draft">{e.markDraft}</small> : t.edited ? <small className="glossedit__mark">{e.markEdited}</small> : reviewed.has(t.id) ? <small className="glossedit__mark">{e.markReviewed}</small> : null}
            </span>
            <span className="gloss__rowdef">{t.def}</span>
          </button>
        ))
      )}
    </div>
  );
}

export function GlossaryEditForm({
  term,
  draft,
  dirty,
  reviewed,
  review,
  onReview,
  position,
  onChange,
  onSaved,
  onReviewed,
  onList,
  onView,
  onStep,
}: {
  term: GlossaryTerm;
  draft: TermDraft;
  dirty: boolean;
  reviewed: boolean;
  /** the owner's keep/drop mark and note for this term */
  review: TermReview | undefined;
  onReview: (patch: { verdict?: Verdict | null; comment?: string }) => Promise<void>;
  /** «١٢ من ٣٦٩» */
  position: string;
  onChange: (d: TermDraft) => void;
  onSaved: (t: GlossaryTerm) => void;
  onReviewed: (on: boolean) => void;
  onList: () => void;
  onView: () => void;
  /** the term before (-1) or after (+1) in the list; null at its end */
  onStep: ((dir: -1 | 1) => void) | null;
}) {
  const e = ar.glossary.edit;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const set = (patch: Partial<TermDraft>) => {
    setSaved(false);
    onChange({ ...draft, ...patch });
  };
  const setExample = (i: number, patch: Partial<TermDraft["examples"][number]>) => set({ examples: draft.examples.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const moveExample = (i: number, dir: -1 | 1) => {
    const xs = [...draft.examples];
    const j = i + dir;
    if (j < 0 || j >= xs.length) return;
    [xs[i], xs[j]] = [xs[j], xs[i]];
    set({ examples: xs });
  };
  const canSave = dirty && !busy && fold(draft.term) !== "" && draft.def.trim() !== "";
  const save = async () => {
    if (!canSave) return;
    setBusy(true);
    setError("");
    try {
      const r = await api.saveGlossaryTerm(term.id, toPatch(draft));
      onSaved(r.term);
      setSaved(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      className="glossedit glossedit--form"
      onSubmit={(ev) => {
        ev.preventDefault();
        save();
      }}
      onKeyDown={(ev) => {
        // ⌘S / Ctrl+S saves
        if ((ev.metaKey || ev.ctrlKey) && ev.key.toLowerCase() === "s") {
          ev.preventDefault();
          save();
        }
      }}
    >
      <div className="glossedit__nav">
        <button type="button" className="linkbtn" onClick={onList}>
          {e.backToList}
        </button>
        <span className="glossedit__pos">{position}</span>
        <button type="button" className="linkbtn" onClick={onView}>
          {e.view}
        </button>
      </div>
      <SortBox review={review} onReview={onReview} />
      <label className="field glossedit__field">
        <span className="field__label">{e.term}</span>
        <input type="text" value={draft.term} dir="rtl" autoComplete="off" onChange={(ev) => set({ term: ev.target.value })} />
      </label>
      <label className="field glossedit__field">
        <span className="field__label">{e.variants}</span>
        <input type="text" value={draft.variants} dir="rtl" autoComplete="off" placeholder={e.variantsHint} onChange={(ev) => set({ variants: ev.target.value })} />
      </label>
      <AutoText label={e.def} value={draft.def} minRows={3} onChange={(v) => set({ def: v })} />
      <AutoText label={e.diff} value={draft.diff} onChange={(v) => set({ diff: v })} />
      {draft.examples.map((x, i) => (
        <fieldset key={i} className="glossedit__example">
          <legend>
            {e.example(i + 1)}
            <span className="glossedit__extools">
              <button type="button" className="linkbtn" disabled={i === 0} title={e.up} aria-label={e.up} onClick={() => moveExample(i, -1)}>
                ↑
              </button>
              <button type="button" className="linkbtn" disabled={i === draft.examples.length - 1} title={e.down} aria-label={e.down} onClick={() => moveExample(i, 1)}>
                ↓
              </button>
              <button type="button" className="linkbtn glossedit__remove" onClick={() => set({ examples: draft.examples.filter((_, j) => j !== i) })}>
                {e.remove}
              </button>
            </span>
          </legend>
          <AutoText label={e.exampleText} value={x.text} onChange={(v) => setExample(i, { text: v })} />
          <AutoText label={e.exampleNote} value={x.note} onChange={(v) => setExample(i, { note: v })} />
        </fieldset>
      ))}
      <button type="button" className="pill pill--small pill--muted glossedit__add" onClick={() => set({ examples: [...draft.examples, { text: "", note: "" }] })}>
        {e.addExample}
      </button>
      <p className="glossedit__hint">{e.quoteHint}</p>
      {error && (
        <p className="glossedit__error" role="alert">
          {e.failed} {error}
        </p>
      )}
      <div className="glossedit__actions">
        <button type="submit" className="pill pill--small pill--gold" disabled={!canSave}>
          {busy ? e.saving : e.save}
        </button>
        {dirty && (
          <button type="button" className="pill pill--small pill--muted" disabled={busy} onClick={() => onChange(toDraft(term))}>
            {e.revert}
          </button>
        )}
        <span className="glossedit__status" aria-live="polite">
          {dirty ? e.unsaved : saved ? e.saved : term.edited ? e.editedOn(toArabicDigits(term.edited)) : ""}
        </span>
      </div>
      <div className="glossedit__actions">
        {!term.edited && (
          <label className="glossedit__check">
            <input type="checkbox" checked={reviewed} onChange={(ev) => onReviewed(ev.target.checked)} />
            {e.reviewed}
          </label>
        )}
        <span className="glossedit__steps">
          <button type="button" className="pill pill--small pill--muted" disabled={!onStep} onClick={() => onStep?.(-1)}>
            {e.prev}
          </button>
          <button type="button" className="pill pill--small pill--muted" disabled={!onStep} onClick={() => onStep?.(1)}>
            {e.next}
          </button>
        </span>
      </div>
    </form>
  );
}

/**
 * Keep / drop / unsure and a note for Claude (owner, 2026-12-03). A verdict saves when it is
 * pressed (pressing it again clears it); the note saves itself a moment after typing stops, and
 * when the term is left.
 */
function SortBox({ review, onReview }: { review: TermReview | undefined; onReview: (patch: { verdict?: Verdict | null; comment?: string }) => Promise<void> }) {
  const e = ar.glossary.edit;
  const [comment, setComment] = useState(review?.comment ?? "");
  const [status, setStatus] = useState<"" | "saving" | "saved">("");
  const [error, setError] = useState("");
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const send = async (patch: { verdict?: Verdict | null; comment?: string }) => {
    setStatus("saving");
    setError("");
    try {
      await onReview(patch);
      setStatus("saved");
    } catch (err) {
      setStatus("");
      setError(err instanceof Error ? err.message : String(err));
    }
  };
  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current !== null) {
      const c = pending.current;
      pending.current = null;
      void send({ comment: c });
    }
  };
  // a note typed and not yet sent goes out when the form closes (another term, the list)
  const flushRef = useRef(flush);
  flushRef.current = flush;
  useEffect(() => () => flushRef.current(), []);
  const type = (v: string) => {
    setComment(v);
    setStatus("");
    pending.current = v;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, 800);
  };
  const verdicts: Verdict[] = ["keep", "drop", "unsure"];
  return (
    <div className="glossedit__sort">
      <div className="glossedit__sorthead">
        <span className="glossedit__sorttitle">{e.sortTitle}</span>
        <div className="seg" role="group" aria-label={e.sortTitle}>
          {verdicts.map((v) => (
            <button
              key={v}
              type="button"
              className={`seg__btn glossedit__verdict--${v}${review?.verdict === v ? " seg__btn--on" : ""}`}
              aria-pressed={review?.verdict === v}
              onClick={() => send({ verdict: review?.verdict === v ? null : v })}
            >
              {e[v]}
            </button>
          ))}
        </div>
      </div>
      <AutoText label={e.comment} value={comment} placeholder={e.commentHint} onChange={type} />
      <p className="glossedit__hint">
        {status === "saving" ? e.sortSaving : status === "saved" ? e.sortSaved : error ? `${e.sortFailed} ${error}` : e.sortHint}
      </p>
    </div>
  );
}
