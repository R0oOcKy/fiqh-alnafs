import fs from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { loadMap } from "@/content/load";
import { nextChildId, nextCourseNumber } from "@/content/ids";
import { frozenMapRoot } from "./frozenMap";

describe("id generation on the real tree", () => {
  it("follows the owner's scheme", async () => {
    // the map as it stood at L184, so lectures the Friday sync adds do not move "the next lecture"
    const root = await frozenMapRoot();
    const m = await loadMap("fiqh-nafs", root).finally(() => fs.rm(root, { recursive: true, force: true }));
    expect(nextChildId(m.nodes, "N", "topic")).toBe("N13");
    expect(nextChildId(m.nodes, "Q", "topic")).toBe("Q9");
    expect(nextChildId(m.nodes, "N5", "subtopic")).toBe("N5f");
    expect(nextChildId(m.nodes, "T1b", "subtopic")).toBe("T1b4");
    expect(nextChildId(m.nodes, "N4", "subtopic")).toBe("N4b");
    expect(nextChildId(m.nodes, "T4", "subtopic")).toBe("T4a");
    expect(nextChildId(m.nodes, "N5b", "lecture")).toBe("L185");
    expect(nextCourseNumber(m.nodes)).toBe(185);
    expect(() => nextChildId(m.nodes, "root", "section")).toThrow();
  });
});
