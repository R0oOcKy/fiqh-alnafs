/**
 * The Editor's glossary edits (owner, 2026-11-26): the «تحرير» tab of the glossary panel saves one
 * term at a time into public/glossary.json. An edited term carries `edited: <date>`, and the
 * glossary project's builder (tools/site_glossary.py) keeps an edited term's texts when it
 * rebuilds the file, so the owner's wording is never overwritten. Server only.
 */
import { promises as fs } from "node:fs";
import path from "node:path";
import { WriteError } from "@/content/write";
import type { GlossaryData, GlossaryExample, GlossaryTerm } from "./search";

export type TermPatch = { term: string; variants: string[]; def: string; diff: string; examples: GlossaryExample[] };

export const GLOSSARY_PATH = path.join("public", "glossary.json");
const MAX_TEXT = 4000;
const MAX_EXAMPLES = 12;

/** one paragraph: line breaks and runs of spaces become one space */
function text(v: unknown, what: string, max = MAX_TEXT): string {
  if (typeof v !== "string") throw new WriteError(`${what}: نص مطلوب`);
  const t = v.replace(/\s+/g, " ").trim();
  if (t.length > max) throw new WriteError(`${what}: النص أطول من ${max} حرف`);
  return t;
}

/** the patch as it will be stored; throws WriteError on what cannot be saved */
export function cleanPatch(p: Partial<TermPatch>): TermPatch {
  const term = text(p.term, "المصطلح", 200);
  if (!term) throw new WriteError("اسم المصطلح فارغ");
  const def = text(p.def, "التعريف");
  if (!def) throw new WriteError("التعريف فارغ");
  const diff = text(p.diff ?? "", "الفرق");
  if (!Array.isArray(p.variants ?? [])) throw new WriteError("الأسماء الأخرى: قائمة مطلوبة");
  const variants = [...new Set((p.variants ?? []).map((v) => text(v, "اسم آخر", 200)).filter((v) => v && v !== term))];
  if (!Array.isArray(p.examples ?? [])) throw new WriteError("الشواهد: قائمة مطلوبة");
  const examples = (p.examples ?? [])
    .map((x, i) => {
      const t = text(x?.text, `الشاهد ${i + 1}`);
      const note = text(x?.note ?? "", `شرح الشاهد ${i + 1}`);
      return note ? { text: t, note } : { text: t };
    })
    .filter((x) => x.text);
  if (examples.length > MAX_EXAMPLES) throw new WriteError(`الشواهد أكثر من ${MAX_EXAMPLES}`);
  return { term, variants, def, diff, examples };
}

/** the term with the owner's texts and the day they were saved; its links and topics stay */
export function applyTermPatch(old: GlossaryTerm, patch: Partial<TermPatch>, today: string): GlossaryTerm {
  return { ...old, ...cleanPatch(patch), edited: today };
}

/** one topic and one term per line, so an edit shows in git as the one line it changed */
export function serializeGlossary(d: GlossaryData): string {
  const lines = (xs: unknown[]) => (xs.length ? "\n" + xs.map((x) => JSON.stringify(x)).join(",\n") + "\n" : "");
  return `{"version":${JSON.stringify(d.version)},"maps":${JSON.stringify(d.maps)},"topics":[${lines(d.topics)}],"terms":[${lines(d.terms)}]}\n`;
}

export async function saveGlossaryTerm(id: unknown, patch: Partial<TermPatch>, root = process.cwd(), now = new Date()): Promise<GlossaryTerm> {
  if (typeof id !== "string" || !id) throw new WriteError("المصطلح غير محدد");
  const file = path.join(root, GLOSSARY_PATH);
  let data: GlossaryData;
  try {
    data = JSON.parse(await fs.readFile(file, "utf8")) as GlossaryData;
  } catch {
    throw new WriteError("تعذّرت قراءة ملف المسرد public/glossary.json", 500);
  }
  const i = data.terms.findIndex((t) => t.id === id);
  if (i < 0) throw new WriteError(`لا مصطلح بهذا المعرّف: ${id}`, 404);
  const next = applyTermPatch(data.terms[i], patch, now.toISOString().slice(0, 10));
  data.terms[i] = next;
  // written beside the file, then moved over it: a crash never leaves half a glossary
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, serializeGlossary(data), "utf8");
  await fs.rename(tmp, file);
  return next;
}
