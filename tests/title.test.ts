import { describe, expect, it } from "vitest";
import { parsePlaylistTitle } from "@/sync/title";

const SECTIONS = ["المدخل", "إقرأ", "ونفس", "لتعارفوا"];

describe("parsePlaylistTitle", () => {
  it("splits course, section and the stored title", () => {
    expect(parsePlaylistTitle("مجالس فقه النفس 184 | لتعارفوا 57 | فقه الاختلاف 09 | آيات قرآنية", SECTIONS)).toEqual({
      courseNumber: 184,
      series: "لتعارفوا",
      seriesNumber: 57,
      title: "فقه الاختلاف 09 | آيات قرآنية",
    });
    expect(parsePlaylistTitle("مجالس فقه النفس 101 | ونفس 73 | فقه عمل اليوم والليلة 01 | لماذا العمل؟", SECTIONS)).toEqual({
      courseNumber: 101,
      series: "ونفس",
      seriesNumber: 73,
      title: "فقه عمل اليوم والليلة 01 | لماذا العمل؟",
    });
  });

  it("accepts the playlist's اقرأ for the map's إقرأ, and keeps the playlist spelling", () => {
    expect(parsePlaylistTitle("مجالس فقه النفس 012 | اقرأ 06 | آثار الحس والمدخلات والجهل وعلاقته بالصحة النفسية", SECTIONS)).toEqual({
      courseNumber: 12,
      series: "اقرأ",
      seriesNumber: 6,
      title: "آثار الحس والمدخلات والجهل وعلاقته بالصحة النفسية",
    });
  });

  it("reads early titles without a section segment", () => {
    expect(parsePlaylistTitle("مجالس فقه النفس 004 | تاريخ النفس عند غير المسلمين", SECTIONS)).toEqual({ courseNumber: 4, title: "تاريخ النفس عند غير المسلمين" });
    expect(parsePlaylistTitle("مجالس فقه النفس 003 | الحيل النفسية والمُخادَعات 02 | الأعراض والعلاج", SECTIONS)).toEqual({
      courseNumber: 3,
      title: "الحيل النفسية والمُخادَعات 02 | الأعراض والعلاج",
    });
  });

  it("refuses what is not a course title", () => {
    expect(() => parsePlaylistTitle("بث مباشر | أسئلة", SECTIONS)).toThrow();
    expect(() => parsePlaylistTitle("مجالس فقه النفس 185", SECTIONS)).toThrow();
  });
});
