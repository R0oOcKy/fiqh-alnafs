import { describe, expect, it } from "vitest";
import { cacheVersion, precachePaths, renderSw, toUrl } from "../scripts/precache.mjs";

const MB = 1024 * 1024;

describe("the service worker's precache list", () => {
  const files = [
    { path: "index.html", size: 40_000 },
    { path: "maps/fiqh-nafs/index.html", size: 40_000 },
    { path: "404.html", size: 5_000 },
    { path: "_next/static/chunks/app.js", size: 300_000 },
    { path: "_next/static/css/a.css", size: 20_000 },
    { path: "_next/static/media/tajawal-arabic-400.woff2", size: 60_000 },
    { path: "_next/static/media/tajawal-arabic-400.woff", size: 90_000 },
    { path: "icons/icon-192.png", size: 45_000 },
    { path: "icon.svg", size: 3_000 },
    { path: "manifest.webmanifest", size: 800 },
    { path: "opengraph-image.png", size: 3 * MB },
    { path: "content/maps/fiqh-nafs/pdfs/L001.notes.pdf", size: 900_000 },
    { path: "sw.js", size: 4_000 },
    { path: "glossary.json", size: 700_000 },
    { path: "other.json", size: 1_000 },
    { path: "_next/static/chunks/app.js.map", size: 1_000 },
  ];
  it("lists the shell and leaves PDFs, big files and the worker out", () => {
    const paths = precachePaths(files, 2 * MB);
    expect(paths).toEqual([
      "/",
      "/404.html",
      "/_next/static/chunks/app.js",
      "/_next/static/css/a.css",
      "/_next/static/media/tajawal-arabic-400.woff2",
      "/glossary.json",
      "/icon.svg",
      "/icons/icon-192.png",
      "/manifest.webmanifest",
      "/maps/fiqh-nafs/",
    ]);
    expect(paths).not.toContain("/opengraph-image.png");
    // the glossary's data is the only JSON file kept for offline use
    expect(paths).not.toContain("/other.json");
    expect(paths.some((p) => p.includes("content/"))).toBe(false);
  });
  it("serves index.html at its folder", () => {
    expect(toUrl("index.html")).toBe("/");
    expect(toUrl("maps/x/index.html")).toBe("/maps/x/");
    expect(toUrl("404.html")).toBe("/404.html");
  });
  it("changes the version with the commit and the build time", () => {
    const t = new Date("2026-11-04T07:15:00Z");
    expect(cacheVersion("8b138c329f10", t)).toBe("8b138c3-202611040715");
    expect(cacheVersion("8b138c329f10", t)).not.toBe(cacheVersion("745d355", t));
    expect(cacheVersion("8b138c3", t)).not.toBe(cacheVersion("8b138c3", new Date("2026-11-04T07:16:00Z")));
    expect(cacheVersion(undefined, t)).toBe("local-202611040715");
  });
  it("fills the worker's placeholders", () => {
    const sw = renderSw('const V = "__VERSION__"; const P = __PRECACHE__; const C = __CONFIG__;', { version: "v1", paths: ["/", "/a.js"], config: { navTimeoutMs: 3000, pdfCacheMax: 30 } });
    expect(sw).toBe('const V = "v1"; const P = ["/","/a.js"]; const C = {"navTimeoutMs":3000,"pdfCacheMax":30};');
  });
});
