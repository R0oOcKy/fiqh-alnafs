/**
 * Playlist title parsing for the weekly sync (reports/auto-sync.md).
 *
 *   مجالس فقه النفس 184 | لتعارفوا 57 | فقه الاختلاف 09 | آيات قرآنية
 *   └ course number ─┘   └ section + its own number ┘   └ stored title ┘
 *
 * The early lectures have no section segment. A second course names itself
 * the same way («ألف باء الزواج 77 | أسئلة الخِطبة 10»): its name is passed
 * as `course`. Pure, no file access.
 */
import { toWesternDigits } from "@/lib/pdfMatch";

export interface ParsedTitle {
  courseNumber: number;
  /** the section name as the playlist writes it (e.g. اقرأ); undefined when there is no section segment */
  series?: string;
  seriesNumber?: number;
  /** what the page stores as `title`: everything after the course and section segments */
  title: string;
}

/** ا أ إ آ → ا, so the playlist's اقرأ matches the map's إقرأ */
export function foldAlef(s: string): string {
  return s.replace(/[أإآ]/g, "ا");
}

/** the playlist's name for فقه النفس, in front of each lecture's number */
export const FIQH_NAFS_COURSE = "مجالس فقه النفس";
const courseHead = (course: string) => new RegExp(`^${course.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+")}\\s+([0-9٠-٩]+)$`);
const SERIES = /^(\D+?)\s+([0-9٠-٩]+)$/;

/**
 * Splits a raw playlist title. Throws when the first segment is not
 * «<course> <n>» (by default «مجالس فقه النفس <n>») or nothing is left for the title.
 *
 * `sections` (the map's section names) decides whether segment 2 is a section:
 * it must be «<one of them> <n>» (alef-folded). Without the list any
 * «<words> <n>» counts, so callers pass it.
 */
export function parsePlaylistTitle(raw: string, sections?: string[], course = FIQH_NAFS_COURSE): ParsedTitle {
  const segs = raw.split("|").map((s) => s.trim().replace(/\s+/g, " "));
  const head = segs[0]?.match(courseHead(course));
  if (!head) throw new Error(`not a «${course}» title: ${raw}`);
  const courseNumber = Number(toWesternDigits(head[1]));
  let rest = segs.slice(1);
  let series: string | undefined;
  let seriesNumber: number | undefined;
  const s = rest[0]?.match(SERIES);
  if (s && rest.length > 1) {
    const name = s[1].trim();
    const known = !sections || sections.some((x) => foldAlef(x.trim()) === foldAlef(name));
    if (known) {
      series = name;
      seriesNumber = Number(toWesternDigits(s[2]));
      rest = rest.slice(1);
    }
  }
  const title = rest.filter(Boolean).join(" | ");
  if (!title) throw new Error(`no title after the course number: ${raw}`);
  return series === undefined ? { courseNumber, title } : { courseNumber, series, seriesNumber, title };
}
