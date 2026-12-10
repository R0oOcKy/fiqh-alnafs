import { describe, expect, it } from "vitest";
import { kindFromName, matchPdfFiles, toWesternDigits, type LectureRef } from "@/lib/pdfMatch";

const L = (id: string, courseNumber: number, series: string, seriesNumber: number): LectureRef => ({ id, title: id, courseNumber, series, seriesNumber });
const lectures = [L("L056", 56, "ونفس", 28), L("L057", 57, "ونفس", 29), L("L157", 157, "لتعارفوا", 30), L("L029", 29, "إقرأ", 29)];

describe("pdf import matching", () => {
  it("matches by id, series+number, course number and plain number in scope", () => {
    const scope = lectures.filter((l) => l.series === "ونفس");
    const out = matchPdfFiles(["L057.slides.pdf", "ونفس 29 - notes.pdf", "057 سؤال الشر 01.pdf", "29.pdf", "x.pdf", "ملاحظات ٢٨.pdf"], lectures, "notes", scope);
    expect(out.map((o) => [o.lectureId, o.kind, o.reason])).toEqual([
      ["L057", "slides", "id"],
      ["L057", "notes", "series"],
      ["L057", "notes", "course"],
      ["L057", "notes", "number"],
      [null, "notes", "none"],
      ["L056", "notes", "number"],
    ]);
  });
  it("reads kind from the name and converts digits", () => {
    expect(kindFromName("شرائح 29", "notes")).toBe("slides");
    expect(kindFromName("تفريغ فقه النفس 01- قصة فقه النفس", "slides")).toBe("notes");
    expect(kindFromName("29", "slides")).toBe("slides");
    expect(toWesternDigits("٠٥٧")).toBe("057");
  });
});
