"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ar } from "@/i18n/ar";
import { Icon } from "../icons";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Small modal used by every Editor dialog and the feedback form. Esc or the scrim closes it;
 * Tab stays inside it; on close the focus goes back where it was. `[data-autofocus]` picks the
 * first field to focus. The page's shortcuts (← → between lectures, /) skip it through typingIn.
 */
export function Dialog({ title, onClose, children, actions, wide }: { title: string; onClose: () => void; children: ReactNode; actions?: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        closeRef.current();
      } else if (e.key === "Tab" && ref.current) {
        const items = [...ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const inside = ref.current.contains(document.activeElement);
        if (e.shiftKey && (!inside || document.activeElement === first)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey, true);
    const first =
      ref.current?.querySelector<HTMLElement>("[data-autofocus]") ??
      ref.current?.querySelector<HTMLElement>('.dlg__body input:not([tabindex="-1"]), .dlg__body textarea, .dlg__body select, .dlg__body button, .dlg__actions button');
    first?.focus();
    return () => {
      document.removeEventListener("keydown", onKey, true);
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  return (
    <div className="dlg__scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`dlg${wide ? " dlg--wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} ref={ref}>
        <div className="dlg__head">
          <h3>{title}</h3>
          <button type="button" className="iconbtn" aria-label={ar.close} onClick={onClose}>
            <Icon.Close />
          </button>
        </div>
        <div className="dlg__body">{children}</div>
        {actions && <div className="dlg__actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span className="field__label">{label}</span>
      {children}
    </label>
  );
}
