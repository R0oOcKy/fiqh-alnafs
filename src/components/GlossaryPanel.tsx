"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ar } from "@/i18n/ar";
import { indexByLetter, searchGlossary, termsByTopic, type GlossaryData, type GlossaryTerm } from "@/glossary/search";
import { readJson, readText, writeJson, writeText } from "@/lib/storage";
import { toArabicDigits } from "@/lib/digits";
import { Icon } from "./icons";
import { GlossaryEditForm, GlossaryEditList, inFilter, sameDraft, toDraft, type EditFilter, type TermDraft } from "./editor/GlossaryEdit";
import { api } from "@/editor/api";
import type { GlossaryReview, Verdict } from "@/glossary/review";

/** the data file is written by the glossary project (tools/site_glossary.py) into public/ */
const GLOSSARY_URL = "/glossary.json";
const SEEN_KEY = "cmm:glossary:seen";
/** the Editor's «تحرير» tab: what is typed and not saved yet, and the terms ticked «لا يحتاج تعديلًا» */
const DRAFTS_KEY = "cmm:glossary:drafts";
const REVIEWED_KEY = "cmm:glossary:reviewed";

let cached: Promise<GlossaryData> | null = null;
function loadGlossary(): Promise<GlossaryData> {
  if (!cached) {
    cached = fetch(GLOSSARY_URL)
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<GlossaryData>;
      })
      .catch((e) => {
        cached = null;
        throw e;
      });
  }
  return cached;
}

type Tab = "guide" | "index" | "topics" | "edit";

/** «quoted words» and ﴿verses﴾ stand out from the sentence around them */
/** `**…**` = the owner's highlighted lead (the term's meaning), bold like a quote but without «» */
function plain(text: string): string {
  return text.replace(/\*\*([^*]+)\*\*/g, "$1");
}

function rich(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|«[^»]*»|﴿[^﴾]*﴾)/g).map((part, i) =>
    part.startsWith("**") ? (
      <span key={i} className="gloss__quote">
        {part.slice(2, -2)}
      </span>
    ) : part.startsWith("«") ? (
      <span key={i} className="gloss__quote">
        {part}
      </span>
    ) : part.startsWith("﴿") ? (
      <span key={i} className="gloss__verse">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

/**
 * The glossary (owner's request): one glossary for the three maps, opened from the top bar or from
 * any page as a second screen on the right. `alone` = no page is open, so it sits over the map
 * under the top bar. A guide the first time, then the index; search puts the word itself first
 * and what relates to it after (src/glossary/search.ts). `editor` (the Editor in edit mode) adds
 * the «تحرير» tab, where the owner fixes the texts (src/components/editor/GlossaryEdit.tsx).
 */
export function GlossaryPanel({ onClose, alone = false, editor = false }: { onClose: () => void; alone?: boolean; editor?: boolean }) {
  const g = ar.glossary;
  const [data, setData] = useState<GlossaryData | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [tabState, setTab] = useState<Tab>(() => (readText(SEEN_KEY) ? "index" : "guide"));
  const tab: Tab = tabState === "edit" && !editor ? "index" : tabState;
  /** the term whose texts are in the edit form */
  const [editingState, setEditing] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, TermDraft>>(() => readJson<Record<string, TermDraft>>(DRAFTS_KEY) ?? {});
  const [reviewed, setReviewed] = useState<Set<string>>(() => new Set(readJson<string[]>(REVIEWED_KEY) ?? []));
  const [editFilter, setEditFilter] = useState<EditFilter>("all");
  /** the owner's keep/drop marks and notes, from reports/glossary-review.json (Editor only) */
  const [review, setReview] = useState<GlossaryReview>({});
  /** the terms opened one after another: «رجوع» walks back through them */
  const [trail, setTrail] = useState<string[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    loadGlossary().then(
      (d) => alive && setData(d),
      () => alive && setFailed(true),
    );
    return () => {
      alive = false;
    };
  }, [attempt]);
  useEffect(() => {
    if (!editor) return;
    let alive = true;
    api.loadGlossaryReview().then(
      (r) => alive && setReview(r.review),
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [editor]);
  useEffect(() => {
    writeText(SEEN_KEY, "1");
    inputRef.current?.focus();
  }, []);

  const byId = useMemo(() => new Map((data?.terms ?? []).map((t) => [t.id, t])), [data]);
  const index = useMemo(() => (data ? indexByLetter(data.terms) : []), [data]);
  const topics = useMemo(() => (data ? termsByTopic(data) : []), [data]);
  const results = useMemo(() => (data && query.trim() ? searchGlossary(data.terms, query) : null), [data, query]);
  const current = trail.length ? byId.get(trail[trail.length - 1]) : undefined;
  const ordered = useMemo(() => index.flatMap((grp) => grp.terms), [index]);
  const editing = editor && editingState ? byId.get(editingState) : undefined;

  const open = (id: string) => {
    // on the «تحرير» tab a picked term opens in the form, anywhere else on its reading page
    if (tab === "edit") setEditing(id);
    else setTrail((t) => (t[t.length - 1] === id ? t : [...t, id]));
    setQuery("");
  };
  const edit = (id: string) => {
    setTab("edit");
    setEditing(id);
    setQuery("");
  };
  const setDraft = (t: GlossaryTerm, d: TermDraft | null) =>
    setDrafts((all) => {
      const next = { ...all };
      if (d && !sameDraft(d, toDraft(t))) next[t.id] = d;
      else delete next[t.id];
      writeJson(DRAFTS_KEY, next);
      return next;
    });
  const termSaved = (t: GlossaryTerm) => {
    if (!data) return;
    const next = { ...data, terms: data.terms.map((x) => (x.id === t.id ? t : x)) };
    setData(next);
    cached = Promise.resolve(next);
    setDraft(t, null);
  };
  const markReviewed = (id: string, on: boolean) =>
    setReviewed((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      writeJson(REVIEWED_KEY, [...next]);
      return next;
    });
  /** the next term to edit from `id`, in the index's order; «الباقي» skips what is done */
  const stepFrom = (id: string, dir: -1 | 1): string | null => {
    const left = (t: GlossaryTerm) => inFilter(editFilter, t, { drafts, reviewed, review });
    for (let i = ordered.findIndex((t) => t.id === id) + dir; i >= 0 && i < ordered.length; i += dir) if (left(ordered[i])) return ordered[i].id;
    return null;
  };
  const back = () => setTrail((t) => t.slice(0, -1));
  const saveReview = async (id: string, patch: { verdict?: Verdict | null; comment?: string }) => {
    const { entry } = await api.saveGlossaryReview(id, patch);
    setReview((all) => {
      const next = { ...all };
      if (entry) next[id] = entry;
      else delete next[id];
      return next;
    });
  };
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [current?.id, editing?.id, tab, query]);

  const termButton = (t: GlossaryTerm) => (
    <button key={t.id} type="button" className="gloss__name" onClick={() => open(t.id)}>
      {t.term}
    </button>
  );
  const resultRow = (t: GlossaryTerm) => (
    <button key={t.id} type="button" className="gloss__row" onClick={() => open(t.id)}>
      <span className="gloss__rowterm">{t.term}</span>
      <span className="gloss__rowdef">{plain(t.def)}</span>
    </button>
  );

  let body: ReactNode;
  if (!data) {
    body = failed ? (
      <div className="gloss__state">
        <p>{g.failed}</p>
        <button type="button" className="pill pill--small pill--gold" onClick={() => setAttempt((a) => a + 1)}>
          {g.retry}
        </button>
      </div>
    ) : (
      <p className="gloss__state">{g.loading}</p>
    );
  } else if (results) {
    body =
      results.direct.length + results.related.length === 0 ? (
        <p className="gloss__state">{g.noResults}</p>
      ) : (
        <>
          {results.direct.length > 0 && (
            <section className="gloss__group">
              <h4 className="gloss__label">{g.resultsDirect}</h4>
              {results.direct.map(resultRow)}
            </section>
          )}
          {results.related.length > 0 && (
            <section className="gloss__group">
              <h4 className="gloss__label">{g.resultsRelated}</h4>
              {results.related.map(resultRow)}
            </section>
          )}
        </>
      );
  } else if (editing) {
    const at = ordered.findIndex((t) => t.id === editing.id);
    const canStep = stepFrom(editing.id, 1) !== null || stepFrom(editing.id, -1) !== null;
    body = (
      <GlossaryEditForm
        key={editing.id}
        term={editing}
        draft={drafts[editing.id] ?? toDraft(editing)}
        dirty={Boolean(drafts[editing.id])}
        reviewed={reviewed.has(editing.id)}
        review={review[editing.id]}
        onReview={(patch) => saveReview(editing.id, patch)}
        position={g.edit.position(at + 1, ordered.length)}
        onChange={(d) => setDraft(editing, d)}
        onSaved={termSaved}
        onReviewed={(on) => markReviewed(editing.id, on)}
        onList={() => setEditing(null)}
        onView={() => {
          setEditing(null);
          setTab("index");
          setTrail([editing.id]);
        }}
        onStep={
          canStep
            ? (dir) => {
                const to = stepFrom(editing.id, dir);
                if (to) setEditing(to);
              }
            : null
        }
      />
    );
  } else if (tab === "edit") {
    body = <GlossaryEditList terms={ordered} drafts={drafts} reviewed={reviewed} review={review} filter={editFilter} onFilter={setEditFilter} onPick={setEditing} />;
  } else if (current) {
    const see = current.see.map((id) => byId.get(id)).filter((t): t is GlossaryTerm => Boolean(t));
    const inTopics = data.topics.filter((tp) => current.topics.includes(tp.id));
    body = (
      <article className="gloss__term">
        <button type="button" className="linkbtn gloss__back" onClick={back}>
          <Icon.Chevron />
          {g.back}
        </button>
        <h3 className="gloss__title">
          {current.term}
          {editor && (
            <button type="button" className="pill pill--small pill--muted gloss__editbtn" onClick={() => edit(current.id)}>
              {g.edit.editThis}
            </button>
          )}
        </h3>
        {current.variants.length > 0 && (
          <p className="gloss__variants">
            {g.alsoCalled} {current.variants.join("، ")}
          </p>
        )}
        <p className="gloss__def">{rich(current.def)}</p>
        {current.diff && (
          <div className="gloss__box">
            <h4 className="gloss__label">{g.diff}</h4>
            <p>{rich(current.diff)}</p>
          </div>
        )}
        {current.examples.length > 0 && (
          <div className="gloss__examples">
            <h4 className="gloss__label">{current.examples.length > 1 ? g.examples : g.example}</h4>
            {current.examples.map((x, i) => (
              <div key={i} className="gloss__example">
                <p>{rich(x.text)}</p>
                {x.note && <p className="gloss__note">{rich(x.note)}</p>}
              </div>
            ))}
          </div>
        )}
        {see.length > 0 && (
          <div className="gloss__see">
            <h4 className="gloss__label">{g.seeAlso}</h4>
            <div className="gloss__names">{see.map(termButton)}</div>
          </div>
        )}
        {inTopics.length > 0 && (
          <p className="gloss__intopics">
            {g.inTopics}: {inTopics.map((tp) => tp.title).join(" · ")}
          </p>
        )}
      </article>
    );
  } else if (tab === "guide") {
    body = (
      <article className="gloss__guide">
        <h3 className="gloss__title">{g.guideTitle}</h3>
        {g.guide(!!data?.terms.some((t) => t.examples.length > 0)).map((s) => (
          <section key={s.h}>
            <h4 className="gloss__label">{s.h}</h4>
            <p>{s.p}</p>
          </section>
        ))}
        <button type="button" className="pill pill--small pill--gold" onClick={() => setTab("index")}>
          {g.tabIndex} · {g.count(data.terms.length)}
        </button>
      </article>
    );
  } else if (tab === "index") {
    body = (
      <>
        <nav className="gloss__letters" aria-label={g.letters}>
          {index.map((grp) => (
            <button key={grp.letter} type="button" className="gloss__letter" onClick={() => document.getElementById(`gloss-l-${grp.letter}`)?.scrollIntoView({ block: "start" })}>
              {grp.letter}
            </button>
          ))}
        </nav>
        {index.map((grp) => (
          <section key={grp.letter} id={`gloss-l-${grp.letter}`} className="gloss__group">
            <h4 className="gloss__letterhead">{grp.letter}</h4>
            <div className="gloss__names">{grp.terms.map(termButton)}</div>
          </section>
        ))}
      </>
    );
  } else {
    body = (
      <>
        {data.maps.map((m) => {
          const mine = topics.filter((x) => x.topic.map === m.id);
          if (!mine.length) return null;
          return (
            <section key={m.id} className="gloss__group">
              <h4 className="gloss__maphead">{m.title}</h4>
              {mine.map(({ topic, terms }) => (
                <details key={topic.id} className="gloss__topic">
                  <summary>
                    <span className="gloss__topicname">{topic.title}</span>
                    <small>{g.topicCount(terms.length)}</small>
                  </summary>
                  <div className="gloss__names">{terms.map(termButton)}</div>
                </details>
              ))}
            </section>
          );
        })}
      </>
    );
  }

  const pick = (t: Tab) => {
    setTab(t);
    setTrail([]);
    setEditing(null);
    setQuery("");
  };
  const tabs: Tab[] = editor ? ["guide", "index", "topics", "edit"] : ["guide", "index", "topics"];
  // a term open for reading belongs to no tab; the edit form belongs to «تحرير»
  const onTab = (t: Tab) => !results && (editing ? t === "edit" : !current && tab === t);
  const draftCount = Object.keys(drafts).length;
  return (
    <aside className={`gloss${alone ? " gloss--alone" : ""}${editor && tab === "edit" ? " gloss--wide" : ""}`} aria-label={g.title} onMouseDown={(e) => e.stopPropagation()}>
      <div className="gloss__head">
        <h2 className="gloss__heading">{g.title}</h2>
        {data && <span className="gloss__count">{g.count(data.terms.length)}</span>}
        <button type="button" className="iconbtn" aria-label={g.close} onClick={onClose}>
          <Icon.Close />
        </button>
      </div>
      <label className="search__field gloss__search">
        <Icon.Search />
        <input ref={inputRef} type="search" value={query} placeholder={g.searchPlaceholder} aria-label={g.searchPlaceholder} autoComplete="off" onChange={(e) => setQuery(e.target.value)} />
      </label>
      <div className="seg gloss__tabs" role="tablist" aria-label={g.tabs}>
        {tabs.map((t) => (
          <button key={t} type="button" role="tab" aria-selected={onTab(t)} className={`seg__btn${onTab(t) ? " seg__btn--on" : ""}`} onClick={() => pick(t)}>
            {t === "guide" ? g.tabGuide : t === "index" ? g.tabIndex : t === "topics" ? g.tabTopics : g.edit.tab}
            {t === "edit" && draftCount > 0 && <small className="gloss__tabcount">{toArabicDigits(draftCount)}</small>}
          </button>
        ))}
      </div>
      <div className="gloss__body" ref={bodyRef}>
        {body}
      </div>
    </aside>
  );
}
