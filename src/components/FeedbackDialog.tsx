"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ar } from "@/i18n/ar";
import { LIMITS, feedbackTypesFor, messageLength, plausibleEmail, type FeedbackType } from "@/feedback/core";
import { readJson, storageKeys, writeJson } from "@/lib/storage";
import { useOnline } from "@/pwa/online";
import { Dialog } from "./editor/Dialog";

/** the page the suggestion is about; null when sent from the bare map */
export interface FeedbackAbout {
  id: string;
  title: string;
  /** a lecture page: only there is «مرجع ناقص» offered (owner's request) */
  lecture?: boolean;
}


/** the Vercel Function on the site (api/feedback.ts); under `npm run dev`, app/api/feedback */
const FEEDBACK_URL = "/api/feedback";
const DAY_MS = 24 * 60 * 60 * 1000;
const SENDS_PER_DAY = 5;
const CLOSE_AFTER_MS = 2000;

/** this browser's sends in the last 24 hours */
function recentSends(now: number): number[] {
  const all = readJson<unknown>(storageKeys.feedbackSent);
  return Array.isArray(all) ? all.filter((t): t is number => typeof t === "number" && now - t >= 0 && now - t < DAY_MS) : [];
}

/**
 * The feedback form (owner's request): each send becomes a row in the owner's Notion database.
 * What is typed lives in this component only, never in storage; a failed send keeps it.
 */
export function FeedbackDialog({ about, initialType, onClose }: { about: FeedbackAbout | null; initialType?: FeedbackType; onClose: () => void }) {
  const f = ar.feedback;
  const openedAt = useRef(Date.now());
  const types = feedbackTypesFor(about?.lecture === true);
  const [type, setType] = useState<FeedbackType>(initialType && types.includes(initialType) ? initialType : "اقتراح");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  // the first seconds after opening count as a bot: the button waits them out
  const [ready, setReady] = useState(false);
  const [limited] = useState(() => recentSends(Date.now()).length >= SENDS_PER_DAY);
  const online = useOnline();
  const counterId = useId();
  const emailId = useId();

  useEffect(() => {
    const t = setTimeout(() => setReady(true), LIMITS.minOpenMs);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (state !== "sent") return;
    const t = setTimeout(onClose, CLOSE_AFTER_MS);
    return () => clearTimeout(t);
  }, [state, onClose]);

  const length = messageLength(message);
  const emailBad = email.trim() !== "" && !plausibleEmail(email.trim());
  const valid = length >= LIMITS.messageMin && length <= LIMITS.messageMax && !emailBad;
  const canSend = valid && ready && online && !limited && state !== "sending" && state !== "sent";

  const send = async () => {
    if (!canSend || Date.now() - openedAt.current < LIMITS.minOpenMs) return;
    setState("sending");
    try {
      const res = await fetch(FEEDBACK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, message, pageId: about?.id ?? "", pageTitle: about?.title ?? "", email, website, openedAt: openedAt.current }),
      });
      const reply = (await res.json().catch(() => null)) as { ok?: boolean } | null;
      if (!res.ok || !reply?.ok) throw new Error("not sent");
      const now = Date.now();
      writeJson(storageKeys.feedbackSent, [...recentSends(now), now]);
      setState("sent");
    } catch {
      setState("failed");
    }
  };

  const blocked = !online ? f.offline : limited ? f.dailyLimit : null;

  return (
    <Dialog
      title={f.title}
      onClose={onClose}
      actions={
        state === "sent" ? undefined : (
          <div className="feedback__actions">
            <button type="button" className="pill pill--small pill--primary" disabled={!canSend} onClick={send}>
              {state === "sending" ? f.sending : f.send}
            </button>
            {blocked && <span className="feedback__note">{blocked}</span>}
            <p className="feedback__privacy">{f.privacy}</p>
          </div>
        )
      }
    >
      {state === "sent" ? (
        <p className="feedback__sent" role="status">
          {f.sent}
        </p>
      ) : (
        <>
          {about && <p className="feedback__about">{f.about(about.id, about.title)}</p>}
          <div className="field">
            <span className="field__label" id={`${counterId}-type`}>
              {f.typeLabel}
            </span>
            <div className="feedback__types" role="group" aria-labelledby={`${counterId}-type`}>
              {types.map((t) => (
                <button key={t} type="button" className={`pill pill--small${t === type ? " pill--on" : " pill--muted"}`} aria-pressed={t === type} onClick={() => setType(t)}>
                  {t}
                </button>
              ))}
            </div>
          </div>
          <label className="field">
            <span className="field__label">{f.message}</span>
            <textarea
              data-autofocus
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={5}
              maxLength={LIMITS.messageMax}
              required
              aria-describedby={counterId}
              aria-invalid={message !== "" && length < LIMITS.messageMin}
            />
            <span id={counterId} className="feedback__counter">
              {message !== "" && length < LIMITS.messageMin ? `${f.tooShort(LIMITS.messageMin)} · ` : ""}
              {f.counter(length, LIMITS.messageMax)}
            </span>
          </label>
          <label className="field">
            <span className="field__label">{f.email}</span>
            <input
              type="email"
              dir="ltr"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              maxLength={LIMITS.emailMax}
              autoComplete="email"
              aria-invalid={emailBad}
              aria-describedby={emailBad ? emailId : undefined}
            />
            {emailBad && (
              <span id={emailId} className="feedback__error">
                {f.badEmail}
              </span>
            )}
          </label>
          {/* a field people never see: bots that fill every input fill this one too */}
          <div className="feedback__hp" aria-hidden="true">
            <label>
              website
              <input name="website" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
            </label>
          </div>
          {state === "failed" && (
            <p className="feedback__error" role="alert">
              {f.failed}
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
