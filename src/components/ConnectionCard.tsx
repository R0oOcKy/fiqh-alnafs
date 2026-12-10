"use client";

import { useEffect, useRef, useState } from "react";
import type { Connection, PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import { connectionsOf } from "@/connections/visible";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";
import { useCardOpen } from "./cardMotion";
import { VisitorNotes } from "./VisitorNotes";
import { api } from "@/editor/api";
import { BodyEditor } from "./editor/BodyEditor";

/** Text of an HTML fragment, to tell an empty list ("- ") from real content. */
function textOf(html: string): string {
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}

/** Connection page (SPEC §7.3, screen 10). */
export function ConnectionCard({ c, conn, closing = false }: { c: MapController; conn: Connection; closing?: boolean }) {
  const { map } = c;
  const cardRef = useRef<HTMLElement>(null);
  useCardOpen(cardRef, c);
  const a = map.nodes[conn.a];
  const b = map.nodes[conn.b];
  const bodyRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [conn.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") c.openPage(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [c]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [conn.id]);

  if (!a || !b) return null;
  const colorOf = (n: PageNode) => map.sections.find((s) => s.id === n.section)?.color ?? "var(--color-gold)";
  const tagText = conn.tags.map((t) => `#${t}`).join("، ");
  const title = conn.title ?? `${a.title} ↔ ${b.title}`;
  const how = conn.sections.find((s) => s.heading === ar.howTheyConnect);
  const mentions = conn.sections.find((s) => s.heading === ar.lecturesMentioning);
  const extra = conn.sections.filter((s) => s.heading && s !== how && s !== mentions);
  const others = [...connectionsOf(map.connections, a.id), ...connectionsOf(map.connections, b.id)].filter((x, i, arr) => x.id !== conn.id && arr.findIndex((y) => y.id === x.id) === i);

  const highlight = (tag: string) => {
    c.setHighlightTag(tag);
    c.openPage(null);
  };

  return (
    <div className={`scrim${closing ? " scrim--closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && c.openPage(null)}>
      <article ref={cardRef} className={`card card--conn${closing ? " card--closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="page-title">
        <div className="card__stripe" aria-hidden="true" style={{ background: `linear-gradient(90deg, ${colorOf(a)} 0 50%, ${colorOf(b)} 50% 100%)` }} />
        <div className="card__head">
          <nav className="crumbs" aria-label="مسار الصفحة">
            <span className="crumbs__diamond" aria-hidden="true" />
            <span className="current">{ar.connection}</span>
            <span aria-hidden="true">/</span>
            {conn.tags.map((t) => (
              <button key={t} type="button" title={ar.highlightTag} onClick={() => highlight(t)}>
                #{t}
              </button>
            ))}
          </nav>
          {c.editor && !editing && (
            <button type="button" className="pill pill--small pill--gold" onClick={() => setEditing(true)}>
              {conn.hasFile ? ar.edit : ar.write}
            </button>
          )}
          <button type="button" className="iconbtn" aria-label={ar.close} onClick={() => c.openPage(null)}>
            <Icon.Close />
          </button>
        </div>
        <div className="card__body" ref={bodyRef}>
          <div>
            <div className="card__meta">
              {ar.connectionPage} · {ar.viaTag(conn.tags[0])}
              {conn.tags.length > 1 ? ` (${tagText})` : ""}
            </div>
            <h2 id="page-title" className="card__title">
              {title}
            </h2>
          </div>

          <div className="pair">
            <EndpointCard c={c} n={a} />
            <div className="pair__arrow" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28">
                <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />
              </svg>
            </div>
            <EndpointCard c={c} n={b} />
          </div>

          {editing ? (
            <BodyEditor
              c={c}
              initial={conn.body || `# ${title}\n\n${ar.viaTag(conn.tags[0])}\n\n## ${ar.howTheyConnect}\n\n\n## ${ar.lecturesMentioning}\n\n- \n`}
              save={(body) => api.writeConnection(map.id, conn.id, { a: conn.a, b: conn.b, tag: conn.tags[0], body })}
              onDone={() => setEditing(false)}
            />
          ) : (
            <>
              <section className="section">
                <h3>{ar.howTheyConnect}</h3>
                {how && textOf(how.html) ? <div className="prose" dangerouslySetInnerHTML={{ __html: how.html }} /> : <p className="empty">{ar.noConnectionText}</p>}
              </section>

              <section className="section section--sub">
                <h3>{ar.lecturesMentioning}</h3>
                {mentions && textOf(mentions.html) ? <div className="prose" dangerouslySetInnerHTML={{ __html: mentions.html }} /> : <p className="empty">{ar.noLecturesMentioned}</p>}
              </section>

              {extra.map((s, i) => (
                <section key={i} className="section section--sub">
                  <h3>{s.heading}</h3>
                  <div className="prose" dangerouslySetInnerHTML={{ __html: s.html }} />
                </section>
              ))}
            </>
          )}

          {others.length > 0 && (
            <section className="section section--sub">
              <h3>{ar.otherConnections}</h3>
              <div className="tags">
                {others.map((o) => (
                  <button key={o.id} type="button" className="chip chip--link" onClick={() => c.openPage(o.id)}>
                    <span className="chip__diamond" aria-hidden="true" />
                    {map.nodes[o.a]?.title} ↔ {map.nodes[o.b]?.title} · #{o.tags[0]}
                  </button>
                ))}
              </div>
            </section>
          )}

          {!c.editor && <VisitorNotes mapId={map.id} pageId={conn.id} />}
          <button type="button" className="feedback__link" onClick={() => c.openFeedback({ id: conn.id, title })}>
            {ar.feedback.onPage}
          </button>
        </div>
      </article>
    </div>
  );
}

function EndpointCard({ c, n }: { c: MapController; n: PageNode }) {
  const { map } = c;
  const section = map.sections.find((s) => s.id === n.section);
  const parent = n.parent ? map.nodes[n.parent] : null;
  const sub = n.type === "subtopic" && parent ? ar.withinParent(parent.title) : null;
  const firstChild = n.children.map((id) => map.nodes[id]).find((x) => x.type === "subtopic");
  const line = sub ?? (firstChild ? ar.includes(firstChild.title, ar.lecturesCount(firstChild.lectureCount)) : null);
  return (
    <button type="button" className="endpoint" style={{ borderColor: section?.color ?? "var(--color-gold)" }} onClick={() => c.openPage(n.id)}>
      <small>
        {section?.title ?? ar.types[n.type]}
        {n.number ? ` · ${toArabicDigits(n.number)}` : ""} · {ar.lecturesCount(n.lectureCount)}
      </small>
      <strong>{n.title}</strong>
      {line && <span>{line}</span>}
    </button>
  );
}
