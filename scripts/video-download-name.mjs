/**
 * The name a lecture video is saved under when a visitor downloads it (owner, 2026-12-14: «allow people to
 * download the mp4»), e.g. «ألف باء الزواج ١ - بدايات وتنبيهات ومقدمات.mp4». It is stored on the file in the
 * cloud as its Content-Disposition, so the browser saves the file instead of playing it in a new tab; a
 * <video> player ignores that header, so playing on the site is unchanged.
 */
import fs from "node:fs";
import path from "node:path";

const titles = new Map();
const courseTitle = (map) => {
  if (!titles.has(map)) titles.set(map, JSON.parse(fs.readFileSync(path.join("content", "maps", map, "map.json"), "utf8")).title);
  return titles.get(map);
};
const eastern = (n) => String(n).replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);

/** «<course> <number> - <title>.mp4», without the characters a file name may not hold */
export function videoFileName(map, page) {
  const title = String(page.title ?? "")
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const short = title.length > 80 ? `${title.slice(0, 80).trim()}…` : title;
  const number = page.courseNumber != null ? ` ${eastern(page.courseNumber)}` : "";
  return `${courseTitle(map)}${number}${short ? ` - ${short}` : ""}.mp4`;
}

/** the header: an ASCII name for old browsers, the Arabic one (RFC 5987) for the rest */
export function videoDisposition(map, page) {
  return `attachment; filename="${map}-${page.id}.mp4"; filename*=UTF-8''${encodeURIComponent(videoFileName(map, page))}`;
}
