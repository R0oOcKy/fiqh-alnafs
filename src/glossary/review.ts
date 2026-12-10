/**
 * The owner's sorting of the glossary (2026-12-03): on the «تحرير» tab each term can be marked
 * «يبقى» / «يُحذف» / «لست متأكدًا» and carry a note for Claude. These live in
 * reports/glossary-review.json, one term per line, never in public/: they are working notes for
 * the next rebuild of the glossary, not part of the site. Nothing here removes a term; Claude
 * reads the file and acts on it. Server only.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { WriteError } from "@/content/write";
import type { GlossaryData } from "./search";

export type Verdict = "keep" | "drop" | "unsure";
export const VERDICTS: Verdict[] = ["keep", "drop", "unsure"];
/** `term` is the term's name when it was marked, so the file reads on its own */
export type TermReview = { term: string; verdict?: Verdict; comment?: string; date: string };
export type GlossaryReview = Record<string, TermReview>;
export type ReviewPatch = { verdict?: Verdict | null; comment?: string };

export const REVIEW_PATH = path.join("reports", "glossary-review.json");
const MAX_COMMENT = 4000;

/** the verdict and note as they will be stored; an empty note is dropped, line breaks kept */
export function cleanReview(p: ReviewPatch): { verdict?: Verdict; comment?: string } {
  const out: { verdict?: Verdict; comment?: string } = {};
  if (p.verdict != null) {
    if (!VERDICTS.includes(p.verdict)) throw new WriteError(`قرار غير معروف: ${String(p.verdict)}`);
    out.verdict = p.verdict;
  }
  if (p.comment != null) {
    if (typeof p.comment !== "string") throw new WriteError("الملاحظة: نص مطلوب");
    const c = p.comment.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (c.length > MAX_COMMENT) throw new WriteError(`الملاحظة أطول من ${MAX_COMMENT} حرف`);
    if (c) out.comment = c;
  }
  return out;
}

/** one term per line, so each mark shows in git as the one line it changed */
export function serializeReview(r: GlossaryReview): string {
  const ids = Object.keys(r);
  if (!ids.length) return "{}\n";
  return "{\n" + ids.map((id) => `${JSON.stringify(id)}:${JSON.stringify(r[id])}`).join(",\n") + "\n}\n";
}

export async function readReview(root = process.cwd()): Promise<GlossaryReview> {
  try {
    return JSON.parse(await fs.readFile(path.join(root, REVIEW_PATH), "utf8")) as GlossaryReview;
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return {};
    throw new WriteError("تعذّرت قراءة ملف المراجعة reports/glossary-review.json", 500);
  }
}

/**
 * Sets one term's verdict and/or note (a field left out stays as it was; `verdict: null` clears
 * it). A term left with neither is taken out of the file. Returns the stored entry, or null.
 */
export async function saveReview(id: unknown, patch: ReviewPatch, root = process.cwd(), now = new Date()): Promise<TermReview | null> {
  if (typeof id !== "string" || !id) throw new WriteError("المصطلح غير محدد");
  let data: GlossaryData;
  try {
    data = JSON.parse(await fs.readFile(path.join(root, "public", "glossary.json"), "utf8")) as GlossaryData;
  } catch {
    throw new WriteError("تعذّرت قراءة ملف المسرد public/glossary.json", 500);
  }
  const term = data.terms.find((t) => t.id === id);
  if (!term) throw new WriteError(`لا مصطلح بهذا المعرّف: ${id}`, 404);
  const clean = cleanReview(patch);
  const all = await readReview(root);
  const old = all[id];
  const verdict = patch.verdict === null ? undefined : (clean.verdict ?? old?.verdict);
  const comment = patch.comment !== undefined ? clean.comment : old?.comment;
  let entry: TermReview | null = null;
  if (verdict || comment) {
    entry = { term: term.term, date: now.toISOString().slice(0, 10) };
    if (verdict) entry.verdict = verdict;
    if (comment) entry.comment = comment;
    all[id] = entry;
  } else delete all[id];
  const file = path.join(root, REVIEW_PATH);
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, serializeReview(all), "utf8");
  await fs.rename(tmp, file);
  return entry;
}
