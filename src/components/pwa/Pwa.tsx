"use client";

import { useEffect, useRef, useState } from "react";
import { ar } from "@/i18n/ar";
import { readJson, readSessionJson, storageKeys, writeJson, writeSessionJson } from "@/lib/storage";
import { tokens } from "@/design/tokens";
import { promptInstall, useInstall } from "@/pwa/install";
import { useOnline } from "@/pwa/online";
import { Icon } from "../icons";

const EDITOR_BUILD = process.env.NEXT_PUBLIC_CMM_EDITOR === "1";
/** counted once per browser session, so a reload is not another visit */
const VISIT_COUNTED = "cmm:visit-counted";

/**
 * The installable app's chrome (SPEC §14): registers the service worker on the
 * public site, offers the reload when a new version waits, says when there is
 * no connection, and once offers Chrome's install dialog. Nothing of this runs
 * under `next dev`, where the Editor lives.
 */
export function Pwa() {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [offer, setOffer] = useState(false);
  const reloading = useRef(false);
  const online = useOnline();
  const install = useInstall();

  useEffect(() => {
    if (EDITOR_BUILD || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker
        .register("/sw.js")
        .then((reg) => {
          const watch = (w: ServiceWorker | null) => {
            if (!w) return;
            w.addEventListener("statechange", () => {
              // installed behind a running one: it waits until the person asks for it
              if (w.state === "installed" && navigator.serviceWorker.controller) setWaiting(w);
            });
          };
          if (reg.waiting && navigator.serviceWorker.controller) setWaiting(reg.waiting);
          watch(reg.installing);
          reg.addEventListener("updatefound", () => watch(reg.installing));
        })
        .catch(() => {
          /* no service worker: the site still works, only not offline */
        });
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  const reload = () => {
    if (!waiting) return;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (reloading.current) return;
      reloading.current = true;
      window.location.reload();
    });
    waiting.postMessage({ type: "SKIP_WAITING" });
  };

  // the third visit, once, when Chrome has offered to install
  useEffect(() => {
    if (EDITOR_BUILD || install.standalone) return;
    if (!readSessionJson<boolean>(VISIT_COUNTED)) {
      writeSessionJson(VISIT_COUNTED, true);
      writeJson(storageKeys.visits, (readJson<number>(storageKeys.visits) ?? 0) + 1);
    }
    const visits = readJson<number>(storageKeys.visits) ?? 0;
    if (install.canPrompt && visits >= tokens.pwa.installOfferVisit && !readJson<boolean>(storageKeys.installOffered)) {
      writeJson(storageKeys.installOffered, true);
      setOffer(true);
    }
  }, [install.canPrompt, install.standalone]);

  return (
    <>
      {!online && (
        <div className="offline" role="status">
          {ar.offline}
        </div>
      )}
      {waiting && (
        <div className="toast toast--update" role="status">
          <span>{ar.updateReady}</span>
          <button type="button" className="toast__btn" onClick={reload}>
            {ar.updateReload}
          </button>
          <button type="button" className="toast__close" aria-label={ar.close} onClick={() => setWaiting(null)}>
            <Icon.Close />
          </button>
        </div>
      )}
      {offer && install.canPrompt && !waiting && (
        <div className="toast" role="status">
          <span>{ar.installToast}</span>
          <button
            type="button"
            className="toast__btn"
            onClick={() => {
              setOffer(false);
              promptInstall();
            }}
          >
            {ar.installApp}
          </button>
          <button type="button" className="toast__close" aria-label={ar.close} onClick={() => setOffer(false)}>
            <Icon.Close />
          </button>
        </div>
      )}
    </>
  );
}
