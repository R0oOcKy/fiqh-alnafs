"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { BodySection, PageNode } from "@/content/types";
import { isTransparent } from "@/content/tree";
import { ar } from "@/i18n/ar";
import { toArabicDigits } from "@/lib/digits";
import { countDownloadAll, countLectureAction, forgetLectureActions } from "@/lib/analytics";
import { PLAYER_ENDED, YOUTUBE_EMBED_ORIGIN, playerError, playerReport, resumeStart, watchedToEnd, youtubeEmbedUrl, youtubeId } from "@/lib/youtube";
import hostedVideos from "@/content/hostedVideos.json";

/** YouTube id → our own copy of the lecture in the cloud (scripts/host-videos.mjs) */
const HOSTED_VIDEOS: Record<string, string> = hostedVideos;
import { readJson, readText, storageKeys, writeJson, writeText } from "@/lib/storage";
import { shouldAskEarlier, unfinishedBefore } from "@/progress/progress";
import { connectionsOf, relatedByTag } from "@/connections/visible";
import type { MapController } from "./MapApp";
import { Icon } from "./icons";
import { useCardOpen } from "./cardMotion";
import { VisitorNotes } from "./VisitorNotes";
import { PdfViewer, hasPdf } from "./PdfViewer";
import { useOnline } from "@/pwa/online";
import { setReferencesOpen, useReferencesOpen } from "./useReferencesOpen";
import { api } from "@/editor/api";
import { TagEditor } from "./editor/TagEditor";
import { BodyEditor } from "./editor/BodyEditor";
import { PdfAttach } from "./editor/PdfAttach";
import { attempt } from "./editor/EditorOverlays";
import { courseCode } from "@/lib/course";
import { extraDownloadsOf } from "@/content/extraDownloads";

export function PageCard({ c, id, closing = false }: { c: MapController; id: string; closing?: boolean }) {
  const { map } = c;
  const n = map.nodes[id];
  const cardRef = useRef<HTMLElement>(null);
  useCardOpen(cardRef, c);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(false);
  const [attachOpen, setAttachOpen] = useState(true);
  // the glossary beside the page (owner's request): the app holds it, so it stays open from one page to the next
  const glossaryOpen = c.glossaryOpen;
  useEffect(() => {
    setEditing(false);
    setAttachOpen(true);
  }, [id]);
  const editor = c.editor;
  const showAttach = editor && n.type === "lecture" && (hasPdf(n) || attachOpen);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Escape closes the glossary first, then the page
      if (glossaryOpen) c.closeGlossary();
      else c.openPage(null);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [c, glossaryOpen]);

  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [id]);

  const sectionColor = (node: PageNode) => map.sections.find((s) => s.id === node.section)?.color ?? "var(--color-gold)";
  const crumbs = n.ancestors.map((aid) => map.nodes[aid]);

  return (
    <div className={`scrim${closing ? " scrim--closing" : ""}`} onMouseDown={(e) => e.target === e.currentTarget && c.openPage(null)}>
      <article ref={cardRef} className={`card${hasPdf(n) ? " card--pdf" : ""}${closing ? " card--closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="page-title">
        <div className="card__head">
          <nav className="crumbs" aria-label="مسار الصفحة">
            <span className="dot" style={{ background: sectionColor(n) }} aria-hidden="true" />
            {crumbs.map((a) => (
              <span key={a.id} style={{ display: "contents" }}>
                <button type="button" onClick={() => c.openPage(a.id)}>
                  {a.number ? `${toArabicDigits(a.number)} ` : ""}
                  {a.title}
                </button>
                <span aria-hidden="true">/</span>
              </span>
            ))}
            <span className="current">
              {n.number ? `${toArabicDigits(n.number)} ` : ""}
              {n.label}
            </span>
          </nav>
          {editor && (
            <>
              {n.type === "lecture" && !hasPdf(n) && !attachOpen && (
                <button type="button" className="pill pill--small pill--muted" onClick={() => setAttachOpen(true)}>
                  {ar.attachPdfShort}
                </button>
              )}
              <button type="button" className="pill pill--small pill--muted" onClick={() => c.openDialog({ kind: "rename", id })}>
                {ar.rename}
              </button>
              {!editing && (
                <button type="button" className="pill pill--small pill--gold" onClick={() => setEditing(true)}>
                  {ar.edit}
                </button>
              )}
            </>
          )}
          <button type="button" className={`pill pill--small ${glossaryOpen ? "pill--gold" : "pill--muted"} glossbtn`} aria-pressed={glossaryOpen} title={ar.glossary.openTitle} onClick={c.toggleGlossary}>
            {ar.glossary.open}
          </button>
          <button type="button" className="iconbtn" aria-label={ar.close} onClick={() => c.openPage(null)}>
            <Icon.Close />
          </button>
        </div>
        <div className="card__body" ref={bodyRef}>
          <div>
            <div className="card__meta">
              {n.type === "lecture" ? ar.lectureMeta(courseCode(n), map.lectureTotal, n.series, n.seriesNumber) : `${ar.types[n.type]} · ${ar.lecturesCount(n.lectureCount)}`}
            </div>
            <h2 id="page-title" className="card__title">
              {n.label}
            </h2>
            {editor && <TagEditor c={c} n={n} />}
            {!editor && n.tags.length > 0 && (
              <div className="tags">
                {n.tags.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className="chip chip--link"
                    title={ar.highlightTag}
                    onClick={() => {
                      c.setHighlightTag(t);
                      c.openPage(null);
                    }}
                  >
                    #{t}
                  </button>
                ))}
              </div>
            )}
          </div>
          {showAttach && <PdfAttach c={c} n={n} onKeepBlank={() => setAttachOpen(false)} />}
          {editing ? (
            <BodyEditor c={c} initial={n.body} save={(body) => api.updatePage(map.id, n.id, { body })} onDone={() => setEditing(false)} />
          ) : n.type === "lecture" ? (
            <LectureBody key={n.id} c={c} n={n} />
          ) : (
            <TopicBody c={c} n={n} />
          )}
          {!editor && <VisitorNotes mapId={map.id} pageId={n.id} />}
          <button type="button" className="feedback__link" onClick={() => c.openFeedback({ id: n.id, title: n.title, lecture: n.type === "lecture" })}>
            {ar.feedback.onPage}
          </button>
        </div>
      </article>
    </div>
  );
}

/** true while the visitor types in a field or works in a dialog (shortcuts stay out of the way) */
export function typingIn(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  if (!el || !el.tagName) return false;
  return el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.closest(".dlg") !== null;
}

/**
 * The lecture's video. The player is asked to report how far it has played
 * (YouTube's postMessage API): the place is kept on this device so the video
 * picks up where the visitor stopped, and `onWatched` runs once when it
 * reaches its end. `onPlay` runs when the visitor presses play.
 */
function Video({ url, onWatched, onPlay, onDownload }: { url: string; onWatched?: () => void; onPlay?: () => void; onDownload?: () => void }) {
  const id = youtubeId(url);
  // our own copy of the lecture, when there is one (owner, 2026-12-08): it plays from our cloud, YouTube stays the link
  const own = id ? HOSTED_VIDEOS[id] : undefined;
  // YouTube plays first and our copy is the backup (owner, 2026-12-14): the visitor may choose either (kept on this
  // device), and when the chosen one fails or does not start, the other takes over by itself
  const [source, setSource] = useState<"own" | "youtube">("youtube");
  useEffect(() => {
    if (readText(storageKeys.videoSource) === "own") setSource("own");
  }, []);
  const [failed, setFailed] = useState(false);
  const [started, setStarted] = useState(false);
  const useOwn = Boolean(own) && (source === "own") !== failed;
  const choose = (next: "own" | "youtube") => {
    setSource(next);
    setFailed(false);
    setStarted(false);
    writeText(storageKeys.videoSource, next);
  };
  const frame = useRef<HTMLIFrameElement>(null);
  const watched = useRef(onWatched);
  watched.current = onWatched;
  const [heard, setHeard] = useState(false);
  const [loaded, setLoaded] = useState(false);
  // the video's picture and a play button until it is tapped; only then YouTube's player loads (owner, UI review
  // 2026-11-25: a black box sat there while the player loaded, and every lecture page fetched it)
  const [playing, setPlaying] = useState(false);
  const online = useOnline();
  /** how far the player has played (either player reports here): the place is kept, the end ticks the lecture */
  const track = useRef<(r: { state?: number; time?: number; duration?: number }) => void>(() => {});
  useEffect(() => {
    if (!id) return;
    let fired = false;
    let duration: number | undefined;
    let kept: number | null | undefined;
    track.current = (r) => {
      if (r.duration) duration = r.duration;
      // where the visitor is, kept every few seconds; forgotten once the video is as good as finished
      const ended = watchedToEnd({ ...r, duration: r.duration ?? duration });
      const at = ended ? null : r.time != null && r.time >= 15 ? Math.floor(r.time) : undefined;
      if (at !== undefined && at !== kept && (at == null || kept == null || Math.abs(at - kept) >= 5)) {
        const all = readJson<Record<string, number>>(storageKeys.videoAt) ?? {};
        if (at == null) delete all[id];
        else all[id] = at;
        writeJson(storageKeys.videoAt, all);
        kept = at;
      }
      if (!fired && ended) {
        fired = true;
        watched.current?.();
      }
    };
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== YOUTUBE_EMBED_ORIGIN || e.source !== frame.current?.contentWindow) return;
      // YouTube cannot play it here (removed, not allowed to be embedded…): our copy takes over, when there is one
      if (playerError(e.data) != null) {
        setFailed(true);
        return;
      }
      const r = playerReport(e.data);
      if (!r) return;
      setHeard(true);
      track.current(r);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [id]);
  // the player only reports once told someone is listening; it may not be ready at load, so say it again until it answers
  useEffect(() => {
    if (useOwn || !loaded || heard || !playing) return;
    const say = () => {
      const w = frame.current?.contentWindow;
      if (!w) return;
      w.postMessage(JSON.stringify({ event: "listening", id: 1, channel: "widget" }), YOUTUBE_EMBED_ORIGIN);
      w.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" }), YOUTUBE_EMBED_ORIGIN);
      w.postMessage(JSON.stringify({ event: "command", func: "addEventListener", args: ["onError"], id: 1, channel: "widget" }), YOUTUBE_EMBED_ORIGIN);
    };
    say();
    const t = setInterval(say, 500);
    const stop = setTimeout(() => clearInterval(t), 15000);
    return () => {
      clearInterval(t);
      clearTimeout(stop);
    };
  }, [useOwn, loaded, heard, playing]);
  // the chosen player has 15 seconds to start (a slow or refused cloud, YouTube blocked on this network), else the
  // other takes over; once it has fallen back it stays there, so the two never swap back and forth
  useEffect(() => {
    if (!own || failed || !playing || !online) return;
    if (useOwn ? started : heard) return;
    const t = setTimeout(() => setFailed(true), 15000);
    return () => clearTimeout(t);
  }, [own, failed, useOwn, playing, online, started, heard]);
  // read once, when the player opens: where this video was stopped last time
  // (read again when the player changes, so a switch picks up where the other player was)
  const startAt = useMemo(
    () => (playing && id ? resumeStart(readJson<Record<string, number>>(storageKeys.videoAt)?.[id]) : 0),
    [playing, id, useOwn],
  );
  if (!id) return null;
  const api = typeof window !== "undefined" ? `&enablejsapi=1&origin=${encodeURIComponent(window.location.origin)}` : "";
  return (
    <div>
      <div className="video">
        {online && !playing ? (
          <button
            type="button"
            className="video__poster"
            aria-label={ar.playVideo}
            onClick={() => {
              setPlaying(true);
              onPlay?.();
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async" />
            <span className="video__play" aria-hidden="true">
              <Icon.Play />
            </span>
          </button>
        ) : online && useOwn ? (
          <video
            src={own}
            controls
            autoPlay
            playsInline
            preload="metadata"
            poster={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`}
            onLoadedMetadata={(e) => {
              setStarted(true);
              if (startAt) e.currentTarget.currentTime = startAt;
            }}
            onError={() => setFailed(true)}
            onTimeUpdate={(e) => track.current({ time: e.currentTarget.currentTime, duration: e.currentTarget.duration })}
            onEnded={(e) => track.current({ state: PLAYER_ENDED, time: e.currentTarget.duration, duration: e.currentTarget.duration })}
          />
        ) : online ? (
          <iframe
            ref={frame}
            onLoad={() => setLoaded(true)}
            src={`${youtubeEmbedUrl(id)}?rel=0&autoplay=1${startAt ? `&start=${startAt}` : ""}${api}`}
            title="YouTube"
            loading="lazy"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share; fullscreen"
            allowFullScreen
          />
        ) : (
          /* offline (SPEC §14.3): the videos are not kept, only this line and the link under it */
          <p className="video__offline">{ar.videoOffline}</p>
        )}
      </div>
      {failed && own ? (
        <p className="video__note" role="status">
          {source === "own" ? ar.videoFellBackToYoutube : ar.videoFellBackToSite}
        </p>
      ) : null}
      <div className="video__links">
        {own ? (
          <div className="seg video__source" role="group" aria-label={ar.videoSource}>
            {(["youtube", "own"] as const).map((k) => {
              const on = k === "own" ? useOwn : !useOwn;
              return (
                <button key={k} type="button" className={`seg__btn${on ? " seg__btn--on" : ""}`} aria-pressed={on} onClick={() => choose(k)}>
                  {k === "own" ? ar.videoSourceOwn : ar.videoSourceYoutube}
                </button>
              );
            })}
          </div>
        ) : null}
        {own && online ? (
          // the file in the cloud carries its download name (scripts/video-download-name.mjs), so it is saved, not opened
          <a className="ytchip ytchip--line" href={own} download title={ar.downloadVideoTitle} onClick={() => onDownload?.()}>
            <Icon.Download />
            {ar.downloadVideo}
          </a>
        ) : null}
        <a className="ytchip" href={url} target="_blank" rel="noopener noreferrer">
          <Icon.Play />
          {ar.openOnYoutube}
        </a>
      </div>
    </div>
  );
}

function Sections({ sections }: { sections: BodySection[] }) {
  return (
    <>
      {sections
        .filter((s) => s.html.trim() !== "")
        .map((s, i) => {
          if (s.references != null) return <References key={i} section={s} />;
          const west = s.heading === ar.westernPsychologyHeading;
          return (
            <section key={i} className={`section${west ? " section--west" : ""}`}>
              {s.heading && <h3>{s.heading}</h3>}
              <div className="prose" dangerouslySetInnerHTML={{ __html: s.html }} />
            </section>
          );
        })}
    </>
  );
}

/** The references section as a collapsible panel: a pill with the count, open or closed for the whole site (owner's brief). */
function References({ section }: { section: BodySection }) {
  const open = useReferencesOpen();
  const id = useId();
  return (
    <section className="section section--refs">
      <button type="button" className="pill pill--small refs__toggle" aria-expanded={open} aria-controls={id} title={open ? ar.referencesHide : ar.referencesShow} onClick={() => setReferencesOpen(!open)}>
        <Icon.Chevron />
        {ar.references}
        <small className="pill__count">{toArabicDigits(section.references ?? 0)}</small>
      </button>
      {open && <div id={id} className="prose" dangerouslySetInnerHTML={{ __html: section.html }} />}
    </section>
  );
}

/**
 * A lecture without references asks visitors for them (owner's request). In the
 * Editor the owner can hide the ask on a lecture; the choice is saved in the
 * page (`askReferences: false`) and goes to the site with نشر.
 */
function ReferencesAsk({ c, n }: { c: MapController; n: PageNode }) {
  const f = ar.feedback;
  const [busy, setBusy] = useState(false);
  const set = async (ask: boolean) => {
    setBusy(true);
    // hiding writes askReferences: false; showing removes the key, so the file is as it was
    await attempt(c, ask ? f.showAsk : f.hideAsk, () => api.updatePage(c.map.id, n.id, ask ? { unset: ["askReferences"] } : { frontmatter: { askReferences: false } }));
    setBusy(false);
  };
  if (n.askReferences === false) {
    if (!c.editor) return null;
    return (
      <p className="refs-missing__off">
        {f.askHidden}{" "}
        <button type="button" className="linkbtn" disabled={busy} onClick={() => set(true)}>
          {f.showAsk}
        </button>
      </p>
    );
  }
  return (
    <section className="section refs-missing">
      <p className="refs-missing__text">{f.missingReferences}</p>
      <button type="button" className="pill pill--small pill--gold" onClick={() => c.openFeedback({ id: n.id, title: n.title, lecture: true }, "مرجع ناقص")}>
        {f.missingReferencesButton}
      </button>
      {c.editor && (
        <button type="button" className="linkbtn refs-missing__hide" title={f.hideAskTitle} disabled={busy} onClick={() => set(false)}>
          {f.hideAsk}
        </button>
      )}
    </section>
  );
}

function pdfLabel(n: PageNode): string | null {
  const notes = Boolean(n.pdfs?.notes);
  const slides = Boolean(n.pdfs?.slides);
  if (notes && slides) return ar.notesAndSlides;
  if (notes) return ar.notesOnly;
  if (slides) return ar.slidesOnly;
  return null;
}

/** The tab a lecture page opens on when it was opened from a lecture list's «التفريغ» / «الشرائح» chip (read once). */
let openOnTab: "notes" | "slides" | null = null;

function LectureRow({ c, n }: { c: MapController; n: PageNode }) {
  const pdf = pdfLabel(n);
  const done = c.showProgress && c.done.has(n.id);
  return (
    <div className={`lrow${done ? " lrow--done" : ""}`}>
      <span className="lrow__num">{n.seriesNumber != null ? toArabicDigits(n.seriesNumber) : ""}</span>
      <span className="lrow__course">#{courseCode(n)}</span>
      <button type="button" className="lrow__title" onClick={() => c.openPage(n.id)}>
        {n.label}
      </button>
      {done && (
        <span className="tick" title={ar.doneMark} aria-label={ar.doneMark}>
          <Icon.Check />
        </span>
      )}
      {n.video && (
        <button type="button" className="ytchip" onClick={() => c.openPage(n.id)} aria-label={`${ar.youtube}: ${n.label}`}>
          <Icon.Play />
          {ar.youtube}
        </button>
      )}
      {pdf && (
        // it looked like a button and did nothing (owner, UI review 2026-11-25): it opens the lecture on its التفريغ (or الشرائح)
        <button
          type="button"
          className="pdfchip"
          onClick={() => {
            openOnTab = n.pdfs?.notes ? "notes" : "slides";
            c.openPage(n.id);
          }}
        >
          {pdf}
        </button>
      )}
      {!pdf && c.editor && (
        <button type="button" className="pdfchip pdfchip--add" onClick={() => c.openPage(n.id)}>
          {ar.addPdf}
        </button>
      )}
    </div>
  );
}

function lectureDescendants(c: MapController, id: string): PageNode[] {
  const out: PageNode[] = [];
  const walk = (x: string) => {
    const n = c.map.nodes[x];
    if (n.type === "lecture") out.push(n);
    for (const ch of n.children) walk(ch);
  };
  walk(id);
  return out.sort((a, b) => (a.courseNumber ?? 0) - (b.courseNumber ?? 0));
}

function rangeLabel(ls: PageNode[]): string {
  if (!ls.length) return "";
  const nums = ls.map((l) => l.seriesNumber).filter((x): x is number => x != null);
  if (nums.length === ls.length && nums.length) return `${toArabicDigits(Math.min(...nums))} – ${toArabicDigits(Math.max(...nums))}`;
  return `#${courseCode(ls[0])} – #${courseCode(ls[ls.length - 1])}`;
}

/**
 * The lectures' range above their list: the series and its numbers, then the course codes. Lectures without
 * series numbers showed the codes twice («المدخل #004 – #006 · #004 – #006»); the codes are isolated from the
 * Arabic line, which scrambled «#004 – #006».
 */
function LecturesRange({ all }: { all: PageNode[] }) {
  const codes = `#${courseCode(all[0])} – #${courseCode(all[all.length - 1])}`;
  const series = all[0].series && all[0].series === all[all.length - 1].series ? all[0].series : null;
  const nums = rangeLabel(all);
  return (
    <small>
      {series && (nums === codes ? `${series} · ` : `${series} ${nums} · `)}
      {/* «#004 – #006» reads left to right; «#٤٦ – #٤٩» right to left */}
      <bdi dir={/[0-9]/.test(codes) ? "ltr" : "rtl"}>{codes}</bdi>
    </small>
  );
}

function TopicBody({ c, n }: { c: MapController; n: PageNode }) {
  // a subtopic that only repeats this page's name gets no group header: its lectures are listed directly (SPEC §7.2 v1.2)
  const kids = n.children.map((id) => c.map.nodes[id]);
  const direct = kids.flatMap((x) => (x.type === "lecture" ? [x] : isTransparent(x, c.map.nodes) ? lectureDescendants(c, x.id) : []));
  const groups = kids.filter((x) => x.type !== "lecture" && !isTransparent(x, c.map.nodes));
  const [open, setOpen] = useState<Set<string>>(() => new Set(groups.length ? [groups[0].id] : []));
  const all = lectureDescendants(c, n.id);
  const colorOf = (x: PageNode) => c.map.sections.find((s) => s.id === x.section)?.color ?? "var(--color-gold)";

  return (
    <>
      {n.video && <Video url={n.video} />}
      <Sections sections={n.sections.filter((s) => s.heading !== "ملاحظاتي" || s.html.trim() !== "")} />
      {n.type === "root" && <DownloadAll c={c} />}
      {all.length > 0 && (
        <section className="section">
          <div className="section__head">
            <h3>{ar.lecturesHeading}</h3>
            <LecturesRange all={all} />
          </div>
          {direct.length > 0 && (
            <div className="group">
              {direct.map((l) => (
                <LectureRow key={l.id} c={c} n={l} />
              ))}
            </div>
          )}
          {groups.map((g) => {
            const ls = lectureDescendants(c, g.id);
            if (!ls.length) return null;
            const isOpen = open.has(g.id);
            return (
              <div key={g.id} className="group">
                <button
                  type="button"
                  className="group__head"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpen((s) => {
                      const next = new Set(s);
                      if (next.has(g.id)) next.delete(g.id);
                      else next.add(g.id);
                      return next;
                    })
                  }
                >
                  <span className={`row__arrow${isOpen ? " row__arrow--open" : ""}`}>
                    <Icon.ChevronLeft />
                  </span>
                  <span className="dot" style={{ color: colorOf(g) }} />
                  <span className="title">
                    {g.number ? `${toArabicDigits(g.number)} ` : ""}
                    {g.title}
                  </span>
                  <small>
                    {rangeLabel(ls)} · {ar.lecturesCount(ls.length)}
                  </small>
                </button>
                {isOpen && ls.map((l) => <LectureRow key={l.id} c={c} n={l} />)}
              </div>
            );
          })}
        </section>
      )}
      <PageConnections c={c} n={n} />
    </>
  );
}

/**
 * «تحميل الكل» on a course's own page (owner, 2026-11-29): one ZIP of every التفريغ and one of
 * every الشرائح, built by «نشر». Nothing is shown for a course that has no ZIP yet.
 */
function DownloadAll({ c }: { c: MapController }) {
  const d = c.map.downloads;
  const kinds = (["notes", "slides"] as const).filter((k) => d?.[k]);
  const extras = extraDownloadsOf(c.map.id);
  if (!kinds.length && !extras.length) return null;
  return (
    <section className="section dlall">
      <h3>{ar.downloads.heading}</h3>
      <div className="dlall__row">
        {kinds.map((k) => (
          <a key={k} className="pill dlall__btn" href={d![k]!.url} download title={ar.downloads.title(ar.downloads[k], d![k]!.files, d![k]!.bytes)} onClick={() => !c.editorBuild && countDownloadAll(c.map.id, k)}>
            <Icon.Download />
            <span>{ar.downloads[k]}</span>
            <small>
              {ar.downloads.filesCount(d![k]!.files)} · {ar.downloads.size(d![k]!.bytes)}
            </small>
          </a>
        ))}
        {extras.map((x) => {
          const t = ar.downloads.extra[x.key];
          return (
            <a key={x.key} className="pill dlall__btn" href={x.href} download={x.saveAs} title={t?.title} onClick={() => !c.editorBuild && countDownloadAll(c.map.id, x.key)}>
              <Icon.Download />
              <span>{t?.label ?? x.key}</span>
              <small>
                {ar.downloads.pages(x.pages)} · {ar.downloads.size(x.bytes)}
              </small>
            </a>
          );
        })}
      </div>
      {kinds.length > 0 && <p className="dlall__hint">{ar.downloads.hint}</p>}
    </section>
  );
}

/** "الاتصالات" on a page (SPEC §7.2): tag + other page, each opening the connection page. */
function PageConnections({ c, n }: { c: MapController; n: PageNode }) {
  const { map } = c;
  const colorOf = (x: PageNode) => map.sections.find((s) => s.id === x.section)?.color ?? "var(--color-gold)";
  const conns = n.type === "lecture" ? [] : connectionsOf(map.connections, n.id);
  const related = n.type === "lecture" ? relatedByTag(map.nodes, n.id, map.dfsOrder) : [];
  if (!conns.length && !related.length) return null;
  return (
    <section className="section">
      <h3>{ar.connectionsOfPage}</h3>
      <div className="group">
        {conns.map((k) => {
          const other = map.nodes[k.a === n.id ? k.b : k.a];
          return (
            <button key={k.id} type="button" className="crow" onClick={() => c.openPage(k.id)}>
              <span className="crow__diamond" aria-hidden="true" />
              <span className="crow__tags">{k.tags.map((t) => `#${t}`).join(" · ")}</span>
              <span className="dot" style={{ color: colorOf(other) }} aria-hidden="true" />
              <span className="crow__title">
                {other.number ? `${toArabicDigits(other.number)} ` : ""}
                {other.title}
              </span>
              <small>{k.hasFile ? ar.openConnection : ar.noConnectionText}</small>
            </button>
          );
        })}
        {related.map((r) => {
          const other = map.nodes[r.id];
          return (
            <button key={`${r.tag}-${r.id}`} type="button" className="crow" onClick={() => c.openPage(r.id)}>
              <span className="crow__diamond" aria-hidden="true" />
              <span className="crow__tags">#{r.tag}</span>
              <span className="dot" style={{ color: colorOf(other) }} aria-hidden="true" />
              <span className="crow__title">
                {other.number ? `${toArabicDigits(other.number)} ` : ""}
                {other.title}
              </span>
              <small>{ar.types[other.type]}</small>
            </button>
          );
        })}
      </div>
    </section>
  );
}

function LectureBody({ c, n }: { c: MapController; n: PageNode }) {
  const order = c.map.courseOrder;
  const i = order.indexOf(n.id);
  const prev = i > 0 ? c.map.nodes[order[i - 1]] : null;
  const next = i >= 0 && i < order.length - 1 ? c.map.nodes[order[i + 1]] : null;
  // The body usually repeats the meta line; keep only real sections.
  const sections = n.sections.filter((s) => s.heading !== null && s.html.trim() !== "");
  // the video and the files each get the whole card, one at a time (owner, UI review)
  type LectureTab = "video" | "notes" | "slides" | "both";
  // «معًا» puts everything on one page: the video first, then التفريغ and الشرائح under it
  // (owner's request); it is offered whenever there are two things to show together
  const hasVideo = Boolean(n.video && youtubeId(n.video));
  const pdfCount = Number(Boolean(n.pdfs?.notes)) + Number(Boolean(n.pdfs?.slides));
  const tabs: LectureTab[] = [];
  if (hasVideo) tabs.push("video");
  if (n.pdfs?.notes) tabs.push("notes");
  if (n.pdfs?.slides) tabs.push("slides");
  if (Number(hasVideo) + pdfCount >= 2) tabs.push("both");
  const [picked, setTab] = useState<LectureTab | undefined>(() => {
    const wanted = openOnTab;
    openOnTab = null;
    return wanted && tabs.includes(wanted) ? wanted : tabs[0];
  });
  // a file attached or removed in the Editor changes the tabs: fall back to the first one
  const tab = picked && tabs.includes(picked) ? picked : tabs[0];
  // ← next, → previous: the reading order of a right-to-left page (SPEC §5 v1.2 keyboard)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || typingIn(e.target)) return;
      if (e.key === "ArrowLeft" && next) {
        e.preventDefault();
        c.openPage(next.id);
      } else if (e.key === "ArrowRight" && prev) {
        e.preventDefault();
        c.openPage(prev.id);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [c, prev, next]);
  // the visitor's place: a finished lecture is ticked by hand, or by itself when its video ends;
  // whenever one is finished with unfinished ones before it, the card asks whether those are finished too
  const isDone = c.done.has(n.id);
  const [asking, setAsking] = useState(false);
  const finish = (done: boolean) => {
    if (done && shouldAskEarlier(c.progress, n.id, order)) setAsking(true);
    if (!done) setAsking(false);
    c.setLectureDone(n.id, done);
  };
  const finishLatest = useRef(finish);
  finishLatest.current = finish;
  const earlier = asking ? unfinishedBefore(c.progress, n.id, order) : 0;
  // what the visitor does with the lecture is counted, once per opening: التفريغ or الشرائح shown, and
  // (below) the video started; like the lecture's own count, the Editor's browsing is left out
  const shownNotes = Boolean(n.pdfs?.notes) && (tab === "notes" || tab === "both");
  const shownSlides = Boolean(n.pdfs?.slides) && (tab === "slides" || tab === "both");
  useEffect(() => {
    if (c.editorBuild) return;
    if (shownNotes) countLectureAction(n.id, "notes");
    if (shownSlides) countLectureAction(n.id, "slides");
  }, [c.editorBuild, n.id, shownNotes, shownSlides]);
  useEffect(() => () => forgetLectureActions(n.id), [n.id]);
  const tabLabel = (t: LectureTab) => (t === "video" ? ar.tabVideo : t === "notes" ? ar.pdfNotes : t === "slides" ? ar.pdfSlides : ar.pdfBoth);
  return (
    <>
      {tabs.length > 1 && (
        <div className="seg lecturetabs" role="tablist" aria-label={ar.lectureTabs}>
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={tab === t} className={`seg__btn${tab === t ? " seg__btn--on" : ""}`} onClick={() => setTab(t)}>
              {tabLabel(t)}
            </button>
          ))}
        </div>
      )}
      {(tab === "video" || tab === "both") && hasVideo && <Video
          url={n.video!}
          onWatched={c.showProgress ? () => !c.done.has(n.id) && finishLatest.current(true) : undefined}
          onPlay={c.editorBuild ? undefined : () => countLectureAction(n.id, "video")}
          onDownload={c.editorBuild ? undefined : () => countLectureAction(n.id, "download")}
        />}
      {tab && tab !== "video" && pdfCount > 0 && <PdfViewer mapId={c.map.id} n={n} only={tab} />}
      {c.showProgress && (
        <div className="donebar">
          <button type="button" className={`donebtn${isDone ? " donebtn--on" : ""}`} aria-pressed={isDone} title={isDone ? ar.markDoneOff : ar.markDoneOn} onClick={() => finish(!isDone)}>
            <span className="donebtn__box" aria-hidden="true">
              <Icon.Check />
            </span>
            {ar.markDone}
          </button>
          {earlier > 0 && (
            <div className="askearlier" role="group" aria-label={ar.askEarlier}>
              <span className="askearlier__text">
                {ar.askEarlier}
                <small>{ar.askEarlierCount(earlier)}</small>
              </span>
              <span className="askearlier__actions">
                <button
                  type="button"
                  className="pill pill--small pill--gold"
                  onClick={() => {
                    c.setDoneThrough(n.id);
                    setAsking(false);
                  }}
                >
                  {ar.askEarlierYes}
                </button>
                <button type="button" className="pill pill--small pill--muted" onClick={() => setAsking(false)}>
                  {ar.askEarlierNo}
                </button>
              </span>
            </div>
          )}
        </div>
      )}
      <Sections sections={sections} />
      {!sections.some((s) => s.references != null) && <ReferencesAsk c={c} n={n} />}
      <PageConnections c={c} n={n} />
      <nav className="pager" aria-label={`${ar.prevLecture} / ${ar.nextLecture}`}>
        <button type="button" className="pager__btn pager__btn--prev" disabled={!prev} onClick={() => prev && c.openPage(prev.id)} title={prev?.label}>
          <span className="pager__arrow" aria-hidden="true">→</span>
          <span className="pager__text">
            <small>{ar.prevLecture}</small>
            <span className="pager__title">{prev ? prev.title : "—"}</span>
          </span>
        </button>
        <button type="button" className="pager__btn pager__btn--next" disabled={!next} onClick={() => next && c.openPage(next.id)} title={next?.label}>
          <span className="pager__text">
            <small>{ar.nextLecture}</small>
            <span className="pager__title">{next ? next.title : "—"}</span>
          </span>
          <span className="pager__arrow" aria-hidden="true">←</span>
        </button>
      </nav>
    </>
  );
}
