/**
 * Bulk PDF import matching (SPEC §9): map file names to lectures by the page
 * id, the course number (`057`), the series + number (`ونفس 29`) or a plain
 * number inside the chosen topic. Pure and tested.
 */
import type { PdfKind } from "./pdfUrl";

export interface LectureRef {
  id: string;
  title: string;
  /** what the Editor shows (lectures: "فقه النفس 47 | …"); defaults to the title */
  label?: string;
  courseNumber: number | null;
  series: string | null;
  seriesNumber: number | null;
}

export interface MatchProposal {
  file: string;
  lectureId: string | null;
  kind: PdfKind;
  /** why it matched (for the confirmation dialog) */
  reason: "id" | "course" | "series" | "number" | "none";
}

const ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩";
export function toWesternDigits(s: string): string {
  return s.replace(/[٠-٩]/g, (d) => String(ARABIC_DIGITS.indexOf(d)));
}

export function kindFromName(name: string, fallback: PdfKind): PdfKind {
  const n = name.toLowerCase();
  if (/slides?|شرائح|عرض/.test(n)) return "slides";
  if (/notes?|تفريغ|ملاحظات|مذكرات/.test(n)) return "notes";
  return fallback;
}

export function matchPdfFiles(files: string[], lectures: LectureRef[], defaultKind: PdfKind, scope: LectureRef[] = lectures): MatchProposal[] {
  const byId = new Map(lectures.map((l) => [l.id.toLowerCase(), l]));
  const byCourse = new Map(lectures.filter((l) => l.courseNumber != null).map((l) => [l.courseNumber!, l]));
  return files.map((file) => {
    const base = toWesternDigits(file.split("/").pop() ?? file).replace(/\.pdf$/i, "");
    const kind = kindFromName(base, defaultKind);
    // 1. page id anywhere in the name: L057, N5b
    const idHit = base.match(/\b([A-Za-z]\d{1,3}[a-z]?\d?)\b/);
    if (idHit && byId.has(idHit[1].toLowerCase())) return { file, lectureId: byId.get(idHit[1].toLowerCase())!.id, kind, reason: "id" };
    // 2. series name + number: "ونفس 29"
    for (const l of scope) {
      if (l.series && l.seriesNumber != null) {
        const re = new RegExp(`${escapeRe(l.series)}\\s*0*${l.seriesNumber}(?!\\d)`);
        if (re.test(base)) return { file, lectureId: l.id, kind, reason: "series" };
      }
    }
    // 3. three-digit course number: 057
    const three = base.match(/(?<!\d)(\d{3})(?!\d)/);
    if (three && byCourse.has(Number(three[1]))) return { file, lectureId: byCourse.get(Number(three[1]))!.id, kind, reason: "course" };
    // 4. a plain number: the series number inside the chosen scope
    const nums = [...base.matchAll(/(?<!\d)(\d{1,3})(?!\d)/g)].map((m) => Number(m[1]));
    for (const n of nums) {
      const hit = scope.find((l) => l.seriesNumber === n);
      if (hit) return { file, lectureId: hit.id, kind, reason: "number" };
    }
    return { file, lectureId: null, kind, reason: "none" };
  });
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
