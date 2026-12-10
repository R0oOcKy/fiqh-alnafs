"use client";

import { useCallback, useEffect, useState } from "react";
import { ar } from "@/i18n/ar";
import { api } from "@/editor/api";
import type { MapController } from "../MapApp";

/** "نشر" (SPEC §5.7): orange dot when content/ or design/ changed; commit + push on click. */
export function PublishButton({ c }: { c: MapController }) {
  const [pending, setPending] = useState(false);
  const [busy, setBusy] = useState(false);

  const poll = useCallback(async () => {
    try {
      const s = await api.publishStatus();
      setPending(s.changed.length > 0 || s.ahead > 0);
    } catch {
      /* dev server down */
    }
  }, []);

  useEffect(() => {
    poll();
    window.addEventListener("focus", poll);
    return () => window.removeEventListener("focus", poll);
  }, [poll, c.map]);

  const publish = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const r = await api.publish();
      setPending(false);
      const zips = r.downloads ?? [];
      const failed = zips.find((d) => d.status === "failed");
      // the ZIPs of «تحميل الكل»: say when they were rebuilt, and why when one could not be (the publish itself went through)
      const note = failed ? ` · ${ar.downloads.failed(failed.error ?? "")}` : zips.length ? ` · ${ar.downloads.updated}` : "";
      c.toast({
        text: (r.committed ? ar.published : ar.nothingToPublish) + note,
        actions: [
          ...(r.siteUrl
            ? [
                {
                  label: ar.copyLink,
                  onPick: () => {
                    navigator.clipboard?.writeText(r.siteUrl!).then(() => c.toast({ text: ar.linkCopied }));
                  },
                },
              ]
            : []),
          { label: ar.viewAsVisitor, onPick: () => (r.siteUrl ? window.open(r.siteUrl, "_blank") : c.setMode("view")) },
        ],
      });
    } catch (e) {
      c.openDialog({ kind: "error", title: ar.publishFailed, text: e instanceof Error ? e.message : String(e), hint: ar.publishFailedHint });
    } finally {
      setBusy(false);
    }
  };

  return (
    <button type="button" className="pill pill--small pill--primary publish" title={pending ? ar.publishPending : ar.publish} onClick={publish} disabled={busy}>
      {busy ? ar.publishing : ar.publish}
      {pending && <span className="publish__dot" aria-label={ar.publishPending} />}
    </button>
  );
}
