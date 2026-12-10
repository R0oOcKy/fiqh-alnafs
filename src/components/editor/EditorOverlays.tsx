"use client";

import { useState } from "react";
import type { NodeType, PageNode } from "@/content/types";
import { ar } from "@/i18n/ar";
import { tokens } from "@/design/tokens";
import { toArabicDigits } from "@/lib/digits";
import { api } from "@/editor/api";
import type { EditorDialog, MapController, Toast } from "../MapApp";
import { Dialog, Field } from "./Dialog";
import { ImportDialog } from "./ImportDialog";

/** Hosts every Editor dialog and the toast (rendered once in MapApp). */
export function EditorOverlays({ c, toast }: { c: MapController; toast: Toast | null }) {
  const d = c.dialog;
  const close = () => c.openDialog(null);
  return (
    <>
      {d && <DialogFor c={c} d={d} close={close} />}
      {toast && (
        <div className="toast" role="status">
          <span>{toast.text}</span>
          {toast.actions?.map((a) => (
            <button key={a.label} type="button" className="toast__btn" onClick={a.onPick}>
              {a.label}
            </button>
          ))}
          <button type="button" className="toast__close" aria-label={ar.close} onClick={() => c.toast(null)}>
            ✕
          </button>
        </div>
      )}
    </>
  );
}

/** Runs a write, refreshes, and turns failures into an error dialog. */
export async function attempt(c: MapController, title: string, fn: () => Promise<unknown>): Promise<boolean> {
  try {
    await fn();
    c.refresh();
    return true;
  } catch (e) {
    c.openDialog({ kind: "error", title, text: e instanceof Error ? e.message : String(e) });
    return false;
  }
}

function DialogFor({ c, d, close }: { c: MapController; d: EditorDialog; close: () => void }) {
  switch (d.kind) {
    case "newPage":
      return <NewPageDialog c={c} parent={d.parent} type={d.type} close={close} />;
    case "rename":
      return <RenameDialog c={c} id={d.id} close={close} />;
    case "move":
      return <MoveDialog c={c} id={d.id} target={d.target} close={close} />;
    case "delete":
      return <DeleteDialog c={c} id={d.id} close={close} />;
    case "color":
      return <ColorDialog c={c} id={d.id} close={close} />;
    case "addTag":
      return <AddTagDialog c={c} id={d.id} close={close} />;
    case "import":
      return <ImportDialog c={c} close={close} />;
    case "newMap":
      return <NewMapDialog c={c} close={close} />;
    case "renameMap":
      return <RenameMapDialog c={c} close={close} />;
    case "error":
      return (
        <Dialog title={d.title} onClose={close} actions={<button type="button" className="pill pill--small pill--primary" onClick={close}>{ar.ok}</button>}>
          <pre className="dlg__pre">{d.text}</pre>
          {d.hint && <p className="dlg__hint">{d.hint}</p>}
        </Dialog>
      );
  }
}

const allowedChildren: Record<NodeType, Exclude<NodeType, "root">[]> = {
  root: ["section"],
  section: ["topic", "lecture"],
  topic: ["subtopic", "lecture"],
  subtopic: ["subtopic", "lecture"],
  lecture: [],
};

function NewPageDialog({ c, parent, type, close }: { c: MapController; parent: string; type?: Exclude<NodeType, "root">; close: () => void }) {
  const { map } = c;
  const [parentId, setParentId] = useState(parent);
  const p = map.nodes[parentId];
  const options = allowedChildren[p?.type ?? "root"];
  const [kind, setKind] = useState<Exclude<NodeType, "root">>(type && options.includes(type) ? type : options[0]);
  const [title, setTitle] = useState("");
  const [sectionId, setSectionId] = useState("");
  const [video, setVideo] = useState("");
  const [seriesNumber, setSeriesNumber] = useState("");
  const [busy, setBusy] = useState(false);
  const parents = map.dfsOrder.map((id) => map.nodes[id]).filter((n) => allowedChildren[n.type].length);
  const effectiveKind = options.includes(kind) ? kind : options[0];

  const submit = async () => {
    if (!title.trim() || busy) return;
    setBusy(true);
    const ok = await attempt(c, ar.newTopic, async () => {
      const r = await api.createPage(map.id, {
        type: effectiveKind,
        title: title.trim(),
        parent: parentId,
        id: effectiveKind === "section" ? sectionId.trim() : undefined,
        video: video.trim() || null,
        seriesNumber: seriesNumber.trim() ? Number(seriesNumber) : null,
      });
      close();
      c.openPage(r.id);
    });
    if (!ok) setBusy(false);
  };

  return (
    <Dialog
      title={ar.newTopic}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" disabled={!title.trim() || busy} onClick={submit}>{ar.create}</button>
        </>
      }
    >
      <Field label={ar.newPageParent}>
        <select value={parentId} onChange={(e) => setParentId(e.target.value)}>
          {[map.nodes[map.rootId], ...parents.filter((n) => n.id !== map.rootId)].map((n) => (
            <option key={n.id} value={n.id}>
              {n.number ? `${toArabicDigits(n.number)} ` : ""}{n.title} · {ar.types[n.type]}
            </option>
          ))}
        </select>
      </Field>
      <Field label={ar.newPageType}>
        <select value={effectiveKind} onChange={(e) => setKind(e.target.value as Exclude<NodeType, "root">)}>
          {options.map((t) => (
            <option key={t} value={t}>{ar.types[t]}</option>
          ))}
        </select>
      </Field>
      <Field label={ar.newPageTitle}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </Field>
      {effectiveKind === "section" && (
        <Field label={ar.sectionId}>
          <input value={sectionId} onChange={(e) => setSectionId(e.target.value)} dir="ltr" />
        </Field>
      )}
      {effectiveKind === "lecture" && (
        <>
          <Field label={ar.videoUrl}>
            <input value={video} onChange={(e) => setVideo(e.target.value)} dir="ltr" placeholder="https://www.youtube.com/watch?v=…" />
          </Field>
          <Field label={ar.seriesNumber}>
            <input value={seriesNumber} onChange={(e) => setSeriesNumber(e.target.value)} inputMode="numeric" dir="ltr" />
          </Field>
        </>
      )}
    </Dialog>
  );
}

function RenameDialog({ c, id, close }: { c: MapController; id: string; close: () => void }) {
  const n = c.map.nodes[id];
  const [title, setTitle] = useState(n?.title ?? "");
  const submit = async () => {
    const t = title.trim();
    if (!t || !n) return;
    await attempt(c, ar.rename, async () => {
      if (n.type === "section") await api.updateMap(c.map.id, { section: { id, title: t } });
      else await api.updatePage(c.map.id, id, { frontmatter: { title: t } });
      close();
    });
  };
  if (!n) return null;
  return (
    <Dialog
      title={`${ar.rename} · ${n.title}`}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" disabled={!title.trim()} onClick={submit}>{ar.save}</button>
        </>
      }
    >
      <Field label={ar.newName}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </Field>
    </Dialog>
  );
}

function MoveDialog({ c, id, target, close }: { c: MapController; id: string; target?: string; close: () => void }) {
  const { map } = c;
  const n = map.nodes[id];
  const candidates = map.dfsOrder
    .map((x) => map.nodes[x])
    .filter((p) => n && p.id !== id && !p.ancestors.includes(id) && allowedChildren[p.type].includes(n.type as Exclude<NodeType, "root">) && p.id !== n.parent);
  const [to, setTo] = useState(target && candidates.some((p) => p.id === target) ? target : candidates[0]?.id ?? "");
  if (!n) return null;
  const submit = async () => {
    if (!to) return;
    await attempt(c, ar.moveUnder, async () => {
      await api.updatePage(map.id, id, { moveTo: to });
      close();
    });
  };
  return (
    <Dialog
      title={ar.moveUnderTitle(n.title)}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" disabled={!to} onClick={submit}>{ar.save}</button>
        </>
      }
    >
      {target && map.nodes[target] && <p className="dlg__hint">{ar.moveConfirm(n.title, map.nodes[target].title)}</p>}
      <Field label={ar.newPageParent}>
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          {candidates.map((p) => (
            <option key={p.id} value={p.id}>
              {p.number ? `${toArabicDigits(p.number)} ` : ""}{p.title} · {ar.types[p.type]}
            </option>
          ))}
        </select>
      </Field>
    </Dialog>
  );
}

function countDescendants(map: MapController["map"], id: string): number {
  let n = 0;
  const walk = (x: string) => {
    for (const ch of map.nodes[x].children) {
      n++;
      walk(ch);
    }
  };
  walk(id);
  return n;
}

function DeleteDialog({ c, id, close }: { c: MapController; id: string; close: () => void }) {
  const n = c.map.nodes[id];
  if (!n) return null;
  const kids = countDescendants(c.map, id);
  const submit = async () => {
    await attempt(c, ar.delete, async () => {
      await api.deletePage(c.map.id, id, true);
      close();
      if (c.selectedId === id || (c.selectedId && c.map.nodes[c.selectedId]?.ancestors.includes(id))) c.openPage(null);
    });
  };
  return (
    <Dialog
      title={ar.deleteConfirm(n.title)}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--danger" onClick={submit}>{ar.delete}</button>
        </>
      }
    >
      <p className="dlg__hint">{kids ? ar.deleteCascade(kids) : ar.deleteNoUndo}</p>
    </Dialog>
  );
}

function ColorDialog({ c, id, close }: { c: MapController; id: string; close: () => void }) {
  const s = c.map.sections.find((x) => x.id === id);
  const [color, setColor] = useState(s?.color ?? tokens.color.gold);
  if (!s) return null;
  const submit = async () => {
    await attempt(c, ar.changeColor, async () => {
      await api.updateMap(c.map.id, { section: { id, color } });
      close();
    });
  };
  return (
    <Dialog
      title={`${ar.changeColor} · ${s.title}`}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" onClick={submit}>{ar.save}</button>
        </>
      }
    >
      <Field label={ar.color}>
        <span className="colorrow">
          <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          <input value={color} onChange={(e) => setColor(e.target.value)} dir="ltr" />
          <span className="dot dot--filled" style={{ color, width: 22, height: 22 }} aria-hidden="true" />
        </span>
      </Field>
    </Dialog>
  );
}

function AddTagDialog({ c, id, close }: { c: MapController; id: string; close: () => void }) {
  const n = c.map.nodes[id];
  const [tag, setTag] = useState("");
  if (!n) return null;
  const suggestions = Object.entries(c.map.tagCounts)
    .filter(([t]) => !n.tags.includes(t) && (!tag.trim() || t.includes(tag.trim())))
    .sort((a, b) => b[1] - a[1]);
  const submit = async (t: string) => {
    const v = t.trim().replace(/^#/, "");
    if (!v || n.tags.includes(v)) return;
    await attempt(c, ar.addTag, async () => {
      await api.updatePage(c.map.id, id, { frontmatter: { tags: [...n.tags, v] } });
      close();
    });
  };
  return (
    <Dialog title={`${ar.addTag} · ${n.title}`} onClose={close}>
      <Field label={ar.addTagShort}>
        <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder={ar.tagInputPlaceholder} onKeyDown={(e) => e.key === "Enter" && submit(tag)} />
      </Field>
      <div className="dlg__hint">{ar.existingTags}</div>
      <div className="tags">
        {suggestions.map(([t, count]) => (
          <button key={t} type="button" className="chip chip--link" onClick={() => submit(t)}>
            #{t} <small>{toArabicDigits(count)}</small>
          </button>
        ))}
      </div>
    </Dialog>
  );
}

function NewMapDialog({ c, close }: { c: MapController; close: () => void }) {
  const [id, setId] = useState("");
  const [title, setTitle] = useState("");
  const submit = async () => {
    if (!id.trim() || !title.trim()) return;
    await attempt(c, ar.newMap, async () => {
      await api.createMap(id.trim(), title.trim());
      close();
      window.location.href = `/maps/${encodeURIComponent(id.trim())}/`;
    });
  };
  return (
    <Dialog
      title={ar.newMap}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" disabled={!id.trim() || !title.trim()} onClick={submit}>{ar.create}</button>
        </>
      }
    >
      <Field label={ar.mapTitle}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label={ar.mapId}>
        <input value={id} onChange={(e) => setId(e.target.value.replace(/[^A-Za-z0-9_-]/g, ""))} dir="ltr" placeholder="fiqh-nafs" />
      </Field>
    </Dialog>
  );
}

function RenameMapDialog({ c, close }: { c: MapController; close: () => void }) {
  const [title, setTitle] = useState(c.map.title);
  const submit = async () => {
    if (!title.trim()) return;
    await attempt(c, ar.renameMap, async () => {
      await api.updateMap(c.map.id, { title: title.trim() });
      close();
    });
  };
  return (
    <Dialog
      title={ar.renameMap}
      onClose={close}
      actions={
        <>
          <button type="button" className="pill pill--small" onClick={close}>{ar.cancel}</button>
          <button type="button" className="pill pill--small pill--primary" disabled={!title.trim()} onClick={submit}>{ar.save}</button>
        </>
      }
    >
      <Field label={ar.mapTitle}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && submit()} />
      </Field>
    </Dialog>
  );
}

export type { PageNode };
