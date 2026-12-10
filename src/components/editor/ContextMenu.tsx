"use client";

import { useEffect, useRef } from "react";

export interface MenuItem {
  label: string;
  onPick?: () => void;
  danger?: boolean;
  disabled?: boolean;
  separator?: boolean;
}

/** Right-click menu at a screen position; closes on outside click, Esc or scroll. */
export function ContextMenu({ x, y, items, onClose, heading, color }: { x: number; y: number; items: MenuItem[]; onClose: () => void; heading?: string; color?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    document.addEventListener("wheel", onClose, { passive: true });
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("wheel", onClose);
    };
  }, [onClose]);
  // keep the menu on screen
  const w = 220;
  const h = 44 + items.length * 36;
  const left = Math.min(x, (typeof window !== "undefined" ? window.innerWidth : 9999) - w - 8);
  const top = Math.min(y, (typeof window !== "undefined" ? window.innerHeight : 9999) - h - 8);
  return (
    <div className="ctx" role="menu" ref={ref} style={{ left, top, width: w }}>
      {heading && (
        <div className="ctx__head">
          {color && <span className="dot dot--filled" style={{ color }} aria-hidden="true" />}
          {heading}
        </div>
      )}
      {items.map((it, i) =>
        it.separator ? (
          <div key={i} className="ctx__sep" />
        ) : (
          <button
            key={i}
            type="button"
            role="menuitem"
            className={`ctx__item${it.danger ? " ctx__item--danger" : ""}`}
            disabled={it.disabled}
            onClick={() => {
              onClose();
              it.onPick?.();
            }}
          >
            {it.label}
          </button>
        ),
      )}
    </div>
  );
}
