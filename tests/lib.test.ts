import { describe, expect, it } from "vitest";
import { toArabicDigits } from "@/lib/digits";
import { playerError, playerReport, resumeStart, watchedToEnd, youtubeId } from "@/lib/youtube";
import { ar } from "@/i18n/ar";
import { tokensToCssVars } from "@/design/tokens";

describe("helpers", () => {
  it("converts digits", () => {
    expect(toArabicDigits(2026)).toBe("٢٠٢٦");
    expect(toArabicDigits("4.1.2.1")).toBe("٤.١.٢.١");
  });
  it("extracts youtube ids", () => {
    expect(youtubeId("https://www.youtube.com/watch?v=u3qKQnG9P2U")).toBe("u3qKQnG9P2U");
    expect(youtubeId("https://youtu.be/abc")).toBe("abc");
    expect(youtubeId("not a url")).toBeNull();
  });
  it("agrees Arabic counts", () => {
    expect(ar.lecturesCount(1)).toBe("مجلس واحد");
    expect(ar.lecturesCount(2)).toBe("مجلسان");
    expect(ar.lecturesCount(3)).toBe("٣ مجالس");
    expect(ar.lecturesCount(25)).toBe("٢٥ مجلسًا");
  });
  it("flattens tokens into css variables", () => {
    const css = tokensToCssVars();
    expect(css).toContain("--color-gold: #C6A676;");
    expect(css).toContain("--node-topic-diameter: 40px;");
    expect(css).toContain("--helix-amplitude: 238;");
    expect(css).toContain("--layout-sidebar-width: 280px;");
    expect(css).not.toContain("$comment");
  });
});

describe("embedded player reports", () => {
  it("reads the state and the time from YouTube's messages, and nothing else", () => {
    expect(playerReport('{"event":"onStateChange","info":0}')).toEqual({ state: 0 });
    expect(playerReport({ event: "infoDelivery", info: { currentTime: 3500, duration: 3600 } })).toEqual({ state: undefined, time: 3500, duration: 3600 });
    expect(playerReport('{"event":"infoDelivery","info":{"playerState":1}}')).toEqual({ state: 1, time: undefined, duration: undefined });
    expect(playerReport("not json")).toBeNull();
    expect(playerReport({ event: "infoDelivery", info: { volume: 50 } })).toBeNull();
    expect(playerReport({ type: "other" })).toBeNull();
  });

  it("counts a lecture as watched at its end or in its last few percent", () => {
    expect(watchedToEnd({ state: 0 })).toBe(true);
    expect(watchedToEnd({ time: 3500, duration: 3600 })).toBe(true);
    expect(watchedToEnd({ time: 1800, duration: 3600 })).toBe(false);
    expect(watchedToEnd({ state: 1 })).toBe(false);
    expect(watchedToEnd({ time: 10, duration: 0 })).toBe(false);
  });
});

describe("embedded player errors", () => {
  it("reads YouTube's onError code and nothing else", () => {
    expect(playerError('{"event":"onError","info":150}')).toBe(150);
    expect(playerError({ event: "onError", info: 100 })).toBe(100);
    expect(playerError('{"event":"onStateChange","info":0}')).toBeNull();
    expect(playerError("not json")).toBeNull();
    expect(playerError({ event: "onError" })).toBeNull();
  });
});

describe("resumeStart", () => {
  it("starts a few seconds before the saved place, and from the beginning without one", () => {
    expect(resumeStart(600)).toBe(595);
    expect(resumeStart(612.7)).toBe(607);
    expect(resumeStart(undefined)).toBe(0);
    expect(resumeStart("600")).toBe(0);
    expect(resumeStart(3)).toBe(0);
  });
});
