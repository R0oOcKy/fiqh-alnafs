import fs from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import fixture from "./fixtures/playlist.json";
import { frozenMapRoot } from "./frozenMap";
import { loadMap } from "@/content/load";
import { addLecture, newEntries, playlistEntries, syncPlaylist } from "@/sync/sync";

const MAP = "fiqh-nafs";
let root = "";
beforeEach(async () => {
  // a copy of the real map to write into, as it stood at L184 (the fixture's next video is lecture 185)
  root = await frozenMapRoot(MAP);
});
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

const pages = async () => (await fs.readdir(path.join(root, MAP, "pages"))).sort();
const withEntries = (...extra: { id: string; title: string | null }[]) => async () => ({ ...fixture, entries: [...fixture.entries, ...extra] });

describe("playlist entries", () => {
  it("drops private/deleted placeholders and keeps playlist order", () => {
    expect(playlistEntries(fixture).map((e) => e.id)).toEqual(["pa9ZI9Sz6LY", "newVideo185"]);
    expect(() => playlistEntries({})).toThrow();
  });
  it("selects only videos no page has", async () => {
    const m = await loadMap(MAP, root);
    expect(newEntries(playlistEntries(fixture), m.nodes)).toEqual([{ id: "newVideo185", title: fixture.entries[2].title }]);
  });
});

describe("syncPlaylist", () => {
  it("adds the new video through createPage, and a second run adds nothing", async () => {
    const r = await syncPlaylist({ map: MAP, root, fetch: async () => fixture });
    expect(r).toEqual({ code: 0, output: { added: [{ id: "L185", parent: "T3b", title: "فقه الاختلاف 10 | آيات قرآنية" }] } });
    const m = await loadMap(MAP, root);
    const n = m.nodes.L185;
    expect(n).toMatchObject({ parent: "T3b", courseNumber: 185, series: "لتعارفوا", seriesNumber: 58, video: "https://www.youtube.com/watch?v=newVideo185", title: "فقه الاختلاف 10 | آيات قرآنية" });
    expect(m.courseOrder.at(-1)).toBe("L185");
    expect(await syncPlaylist({ map: MAP, root, fetch: async () => fixture })).toEqual({ code: 0, output: { added: [] } });
  });

  it("dry run writes nothing", async () => {
    const before = await pages();
    const r = await syncPlaylist({ map: MAP, root, fetch: async () => fixture, dryRun: true });
    expect(r.output).toEqual({ added: [{ id: "L185", parent: "T3b", title: "فقه الاختلاف 10 | آيات قرآنية" }], dryRun: true });
    expect(await pages()).toEqual(before);
  });

  it("plans each new video against the tree after the ones before it", async () => {
    const r = await syncPlaylist({ map: MAP, root, fetch: withEntries({ id: "newVideo186", title: "مجالس فقه النفس 186 | لتعارفوا 59 | فقه الاختلاف 11 | آيات قرآنية" }) });
    expect(r.code).toBe(0);
    expect((r.output.added as { id: string; parent: string }[]).map((a) => [a.id, a.parent])).toEqual([["L185", "T3b"], ["L186", "T3b"]]);
  });

  it("all or nothing: one unplaceable video stops the whole run", async () => {
    const before = await pages();
    const r = await syncPlaylist({
      map: MAP,
      root,
      fetch: withEntries({ id: "newVideo186", title: "مجالس فقه النفس 186 | لتعارفوا 59 | فقه الرحمة 01 | كيف أرحم؟" }),
    });
    expect(r.code).toBe(2);
    expect(r.output).toEqual({
      error: "needs-owner",
      items: [{ title: "فقه الرحمة 01 | كيف أرحم؟", videoId: "newVideo186", error: "ambiguous", candidates: ["T1b3", "T9"] }],
    });
    expect(await pages()).toEqual(before);
  });

  it("refuses a video out of course order", async () => {
    const r = await syncPlaylist({ map: MAP, root, fetch: withEntries({ id: "newVideo190", title: "مجالس فقه النفس 190 | لتعارفوا 63 | فقه الفراسة 01" }) });
    expect(r.code).toBe(2);
    expect(r.output.items).toEqual([{ title: "فقه الفراسة 01", videoId: "newVideo190", error: "out-of-order", candidates: [] }]);
  });

  it("reports an unreachable playlist and writes nothing", async () => {
    const before = await pages();
    const r = await syncPlaylist({ map: MAP, root, fetch: async () => { throw new Error("yt-dlp is not installed"); } });
    expect(r).toEqual({ code: 3, output: { error: "playlist-unreachable", detail: "yt-dlp is not installed" } });
    expect(await pages()).toEqual(before);
  });
});

describe("addLecture", () => {
  it("places a refused lecture where the owner says", async () => {
    const raw = "مجالس فقه النفس 185 | لتعارفوا 58 | فقه الرحمة 01 | كيف أرحم؟";
    expect((await addLecture({ video: "v185", title: raw, map: MAP, root })).output).toMatchObject({ error: "ambiguous" });
    const r = await addLecture({ video: "v185", title: raw, parent: "T9", map: MAP, root });
    expect(r).toEqual({ code: 0, output: { added: "L185", parent: "T9", title: "فقه الرحمة 01 | كيف أرحم؟" } });
    const m = await loadMap(MAP, root);
    expect(m.nodes.L185).toMatchObject({ parent: "T9", series: "لتعارفوا", seriesNumber: 58 });
    expect((await addLecture({ video: "v185", title: "مجالس فقه النفس 186 | لتعارفوا 59 | فقه الرحمة 02", parent: "T9", map: MAP, root })).output).toMatchObject({ error: "duplicate" });
  });

  it("spells the section as the map does and falls back to the parent's section", async () => {
    const r = await addLecture({ video: "v185", title: "مجالس فقه النفس 185 | اقرأ 22 | شيء جديد", parent: "Q7", map: MAP, root, dryRun: true });
    expect(r.code).toBe(0);
    const w = await addLecture({ video: "v185", title: "مجالس فقه النفس 185 | شيء جديد", parent: "Q7", map: MAP, root });
    expect(w.code).toBe(0);
    const m = await loadMap(MAP, root);
    expect(m.nodes.L185).toMatchObject({ series: "إقرأ", seriesNumber: null });
  });
});
