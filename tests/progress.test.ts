import { beforeAll, describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import type { MapData } from "@/content/types";
import { EMPTY_PROGRESS, allDone, continueTarget, doneCounts, markOpened, parseProgress, setAllDone, setDone, setDoneThrough, shouldAskEarlier, unfinishedBefore } from "@/progress/progress";

let m: MapData;
beforeAll(async () => {
  m = await loadMap("fiqh-nafs");
});

describe("saved progress", () => {
  it("keeps only this map's lectures from what was stored", () => {
    expect(parseProgress(null, m.nodes)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress("x", m.nodes)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress({ last: "N5", done: ["L001", "L001", "N5", "L999", 3, "L002"] }, m.nodes)).toEqual({ last: null, done: ["L001", "L002"] });
    // a key from an older version (the ask-once flag) is dropped
    expect(parseProgress({ last: "L057", done: "L001", asked: true }, m.nodes)).toEqual({ last: "L057", done: [] });
  });

  it("marks and unmarks without duplicates", () => {
    let p = setDone(EMPTY_PROGRESS, "L001", true);
    expect(setDone(p, "L001", true)).toBe(p);
    p = setDone(p, "L002", true);
    expect(p.done).toEqual(["L001", "L002"]);
    expect(setDone(p, "L001", false).done).toEqual(["L002"]);
    expect(markOpened(p, "L003").last).toBe("L003");
  });

  it("continues with the last lecture until it is finished, then the next unfinished one", () => {
    const order = m.courseOrder;
    const p = (last: string | null, done: string[]) => ({ last, done });
    expect(continueTarget(EMPTY_PROGRESS, order)).toBeNull();
    expect(continueTarget(p("L057", []), order)).toBe("L057");
    expect(continueTarget(p("L057", ["L057"]), order)).toBe("L058");
    expect(continueTarget(p("L057", ["L057", "L058", "L059"]), order)).toBe("L060");
    // marked without opening anything: from the start
    expect(continueTarget(p(null, ["L001"]), order)).toBe("L002");
    // the last lecture finished: back to the first one still open
    const last = order[order.length - 1];
    expect(continueTarget(p(last, [last, "L001"]), order)).toBe("L002");
    expect(continueTarget(p(last, [...order]), order)).toBeNull();
  });

  it("asks about the earlier lectures every time some are unfinished", () => {
    const order = m.courseOrder;
    let p = setDone(EMPTY_PROGRESS, "L057", true);
    expect(unfinishedBefore(p, "L057", order)).toBe(56);
    expect(shouldAskEarlier(p, "L057", order)).toBe(true);
    expect(shouldAskEarlier(p, "L001", order)).toBe(false);
    // saying no leaves them unfinished, so the next lecture asks again
    expect(shouldAskEarlier(setDone(p, "L058", true), "L058", order)).toBe(true);
    p = setDoneThrough(p, "L057", order);
    expect(p.done.length).toBe(57);
    expect(p.done[0]).toBe("L057");
    expect(unfinishedBefore(p, "L057", order)).toBe(0);
    expect(shouldAskEarlier(p, "L057", order)).toBe(false);
    expect(setDoneThrough(p, "L057", order)).toBe(p);
    const all = setAllDone(p, order);
    expect(new Set(all.done).size).toBe(order.length);
    expect(continueTarget(all, order)).toBeNull();
  });

  it("is up to date only when every lecture is finished, and not once a new one is added", () => {
    const order = m.courseOrder;
    expect(allDone(EMPTY_PROGRESS, order)).toBe(false);
    expect(allDone(EMPTY_PROGRESS, [])).toBe(false);
    const all = setAllDone(markOpened(EMPTY_PROGRESS, order[order.length - 1]), order);
    expect(allDone(all, order)).toBe(true);
    expect(allDone(setDone(all, "L057", false), order)).toBe(false);
    // the Friday sync adds a lecture: back to «تابع» with the new one
    const grown = [...order, "L999"];
    expect(allDone(all, grown)).toBe(false);
    expect(continueTarget(all, grown)).toBe("L999");
  });

  it("counts finished lectures on every page above them", () => {
    const topic = m.nodes.N5;
    const under = Object.values(m.nodes).filter((n) => n.type === "lecture" && n.ancestors.includes("N5"));
    expect(under.length).toBe(topic.lectureCount);
    const counts = doneCounts(m.nodes, [...under.map((n) => n.id), "L001", "N5", "nope"]);
    expect(counts.N5).toBe(topic.lectureCount);
    expect(counts[topic.section!]).toBe(topic.lectureCount + (m.nodes.L001.section === topic.section ? 1 : 0));
    expect(counts[m.rootId]).toBe(topic.lectureCount + 1);
    expect(counts.L001).toBe(1);
    expect(counts.nope).toBeUndefined();
  });
});
