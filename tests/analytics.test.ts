import { beforeEach, describe, expect, it, vi } from "vitest";

const sent: { route: string; path: string }[] = [];
vi.mock("@vercel/analytics", () => ({ pageview: (p: { route: string; path: string }) => void sent.push(p) }));

import { countGlossaryOpen, countLectureAction, countLectureView, forgetLectureActions } from "@/lib/analytics";

beforeEach(() => {
  sent.length = 0;
  vi.stubGlobal("window", {});
  for (const id of ["L057", "L058", "L05"]) forgetLectureActions(id);
});

describe("what is counted in Vercel Web Analytics", () => {
  it("counts an opened lecture as a page of its own", () => {
    countLectureView("L057");
    expect(sent).toEqual([{ route: "/lecture/[id]", path: "/lecture/L057" }]);
  });

  it("counts each opening of the glossary as a page named /glossary", () => {
    countGlossaryOpen();
    countGlossaryOpen();
    expect(sent).toEqual([
      { route: "/glossary", path: "/glossary" },
      { route: "/glossary", path: "/glossary" },
    ]);
  });

  it("counts the video started and each file shown under the lecture's address", () => {
    expect(countLectureAction("L057", "video")).toBe(true);
    expect(countLectureAction("L057", "notes")).toBe(true);
    expect(countLectureAction("L057", "slides")).toBe(true);
    expect(sent).toEqual([
      { route: "/lecture/[id]/video", path: "/lecture/L057/video" },
      { route: "/lecture/[id]/notes", path: "/lecture/L057/notes" },
      { route: "/lecture/[id]/slides", path: "/lecture/L057/slides" },
    ]);
  });

  it("counts each of them once while the lecture stays open", () => {
    countLectureAction("L057", "video");
    expect(countLectureAction("L057", "video")).toBe(false);
    countLectureAction("L057", "notes");
    expect(countLectureAction("L057", "notes")).toBe(false);
    expect(sent).toHaveLength(2);
  });

  it("counts them again after the lecture was closed and opened again", () => {
    countLectureAction("L057", "video");
    forgetLectureActions("L057");
    expect(countLectureAction("L057", "video")).toBe(true);
    expect(sent).toHaveLength(2);
  });

  it("keeps the lectures apart", () => {
    countLectureAction("L057", "video");
    expect(countLectureAction("L058", "video")).toBe(true);
    // closing L05 does not forget L057
    forgetLectureActions("L05");
    expect(countLectureAction("L057", "video")).toBe(false);
  });

  it("queues the count when the analytics script has not loaded yet", () => {
    const w = window as unknown as { va?: (e: string, p?: unknown) => void; vaq?: unknown[] };
    countLectureAction("L057", "video");
    expect(typeof w.va).toBe("function");
    w.va!("pageview", { path: "/x" });
    expect(w.vaq).toEqual([["pageview", { path: "/x" }]]);
  });
});
