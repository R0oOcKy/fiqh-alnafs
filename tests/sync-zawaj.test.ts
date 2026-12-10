import fs from "node:fs/promises";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ZAWAJ_FROZEN_AT, frozenMapRoot } from "./frozenMap";
import { loadMap } from "@/content/load";
import { nextCourseNumber } from "@/content/ids";
import type { MapData } from "@/content/types";
import { FIQH_NAFS_STYLE, planLecture, syncPlaylist, titleStyleOf } from "@/sync/sync";
import { parsePlaylistTitle } from "@/sync/title";
import { youtubeId } from "@/lib/youtube";

// the map as it stood at lecture 77, so the lectures the Friday sync adds never change these tests
let map: MapData;
let root = "";
beforeAll(async () => {
  root = await frozenMapRoot("alif-ba-zawaj", ZAWAJ_FROZEN_AT);
  map = await loadMap("alif-ba-zawaj", root);
});
afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe("the Friday sync on «ألف باء الزواج»", () => {
  it("reads the course's own name in front of the number", () => {
    expect(parsePlaylistTitle("ألف باء الزواج 77 | أسئلة الخِطبة 10", ["ألف باء الزواج"], "ألف باء الزواج")).toEqual({ courseNumber: 77, title: "أسئلة الخِطبة 10" });
    expect(() => parsePlaylistTitle("ألف باء الزواج 77 | أسئلة الخِطبة 10")).toThrow();
  });

  it("keeps فقه النفس's style for the helix and uses the road's for the second map", () => {
    expect(titleStyleOf({ title: "فقه النفس", layout: { mode: "helix", overrides: {} } } as never)).toBe(FIQH_NAFS_STYLE);
    expect(titleStyleOf(map)).toEqual({ course: "ألف باء الزواج", joiner: " · ", seriesByTopic: true });
  });

  it("does not count a session between two numbered ones", () => {
    const n = Object.fromEntries(Object.entries(map.nodes).filter(([, x]) => x.type !== "lecture" || (x.courseNumber ?? 0) <= 12.5));
    expect(nextCourseNumber(n)).toBe(13);
    expect(nextCourseNumber(map.nodes)).toBe(78);
  });

  it("places the next أسئلة الخِطبة under its topic, numbered in it, as its pages are written", () => {
    const r = planLecture("ألف باء الزواج 78 | أسئلة الخِطبة 11", "AAAAAAAAAAA", map.nodes, undefined, titleStyleOf(map));
    const inZ7 = map.nodes.Z7.lectureCount;
    expect(r).toEqual({ videoId: "AAAAAAAAAAA", parent: "Z7", courseNumber: 78, series: map.nodes.Z7.title, seriesNumber: inZ7 + 1, title: "أسئلة الخِطبة 11" });
    // the segments after the number are joined with · like the map's other pages
    const s = planLecture("ألف باء الزواج 78 | أسئلة الخِطبة 11 | فقه المال", "AAAAAAAAAAA", map.nodes, "Z7", titleStyleOf(map));
    expect("title" in s && s.title).toBe("أسئلة الخِطبة 11 · فقه المال");
  });

  it("refuses rather than guesses a title that names no topic", () => {
    const r = planLecture("ألف باء الزواج 78 | شيء جديد", "AAAAAAAAAAA", map.nodes, undefined, titleStyleOf(map));
    expect(r).toMatchObject({ error: "no-match" });
  });

  it("adds nothing when the playlist has nothing new, and plans a new upload in a dry run", async () => {
    const known = map.courseOrder.map((id) => ({ id: youtubeId(map.nodes[id].video ?? null)!, title: map.nodes[id].title }));
    const none = await syncPlaylist({ map: "alif-ba-zawaj", root, dryRun: true, fetch: async () => ({ entries: known }) });
    expect(none.output).toEqual({ added: [], dryRun: true });
    const one = await syncPlaylist({ map: "alif-ba-zawaj", root, dryRun: true, fetch: async () => ({ entries: [...known, { id: "BBBBBBBBBBB", title: "ألف باء الزواج 78 | أسئلة الخِطبة 11" }] }) });
    expect(one).toEqual({ code: 0, output: { added: [{ id: "L078", parent: "Z7", title: "أسئلة الخِطبة 11" }], dryRun: true } });
  });
});
