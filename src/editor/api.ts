"use client";

/** Client calls to the Editor's write endpoints (SPEC §8). */
import type { MapData, NodeType } from "@/content/types";
import type { PdfKind } from "@/lib/pdfUrl";
import type { GlossaryExample, GlossaryTerm } from "@/glossary/search";
import type { GlossaryReview, TermReview, Verdict } from "@/glossary/review";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

async function call<T = { ok: true }>(url: string, init: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? res.statusText, res.status);
  return data;
}

const jsonInit = (method: string, body: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const enc = encodeURIComponent;

export const api = {
  loadMap: (map: string) => call<MapData>(`/api/map/${enc(map)}/`, { method: "GET" }),
  updatePage: (map: string, id: string, patch: { frontmatter?: Record<string, unknown>; body?: string; unset?: string[]; moveTo?: string }) =>
    call(`/api/page/${enc(map)}/${enc(id)}/`, jsonInit("PUT", patch)),
  createPage: (map: string, input: { type: Exclude<NodeType, "root">; title: string; parent: string; id?: string; video?: string | null; series?: string | null; seriesNumber?: number | null; color?: string | null }) =>
    call<{ id: string }>("/api/page/", jsonInit("POST", { map, ...input })),
  deletePage: (map: string, id: string, cascade: boolean) => call<{ deleted: string[] }>(`/api/page/${enc(map)}/${enc(id)}/?cascade=${cascade ? 1 : 0}`, { method: "DELETE" }),
  updateMap: (map: string, body: { title?: string; settings?: Record<string, unknown>; override?: { id: string; xy: { x: number; y: number } | null }; clearOverrides?: boolean; section?: { id: string; title?: string; color?: string } }) =>
    call(`/api/map/${enc(map)}/`, jsonInit("PUT", body)),
  createMap: (id: string, title: string) => call("/api/map/", jsonInit("POST", { id, title })),
  uploadPdf: (map: string, id: string, kind: PdfKind, file: File) => {
    const form = new FormData();
    form.set("kind", kind);
    form.set("file", file, file.name);
    return call<{ file: string }>(`/api/pdf/${enc(map)}/${enc(id)}/`, { method: "POST", body: form });
  },
  removePdf: (map: string, id: string, kind: PdfKind) => call(`/api/pdf/${enc(map)}/${enc(id)}/?kind=${kind}`, { method: "DELETE" }),
  writeConnection: (map: string, id: string, body: { a: string; b: string; tag: string; title?: string; body?: string }) => call<{ id: string }>(`/api/connection/${enc(map)}/${enc(id)}/`, jsonInit("PUT", body)),
  saveGlossaryTerm: (id: string, patch: { term: string; variants: string[]; def: string; diff: string; examples: GlossaryExample[] }) => call<{ term: GlossaryTerm }>("/api/glossary/", jsonInit("PUT", { id, ...patch })),
  loadGlossaryReview: () => call<{ review: GlossaryReview }>("/api/glossary/review/", { method: "GET" }),
  saveGlossaryReview: (id: string, patch: { verdict?: Verdict | null; comment?: string }) => call<{ entry: TermReview | null }>("/api/glossary/review/", jsonInit("PUT", { id, ...patch })),
  publishStatus: () => call<{ changed: string[]; branch: string; ahead: number }>("/api/publish/", { method: "GET" }),
  publish: () =>
    call<{ committed: boolean; output: string; siteUrl: string | null; downloads?: { map: string; kind: PdfKind; status: "built" | "removed" | "failed"; error?: string }[] }>("/api/publish/", { method: "POST" }),
};
