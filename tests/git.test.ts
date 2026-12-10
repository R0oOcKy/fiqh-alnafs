import { describe, expect, it } from "vitest";
import { gitStatus, publishMessage } from "@/lib/git";

describe("publish helpers", () => {
  it("names the commit with the date", () => {
    expect(publishMessage(new Date("2026-11-01T10:30:00Z"))).toBe("نشر: 2026-11-01 10:30");
  });
  it("reads the repository status for content, design and the glossary's data only", async () => {
    const s = await gitStatus(process.cwd());
    expect(Array.isArray(s.changed)).toBe(true);
    expect(s.changed.every((p) => /^"?(content\/|design\/|public\/glossary\.json)/.test(p))).toBe(true);
    expect(typeof s.branch).toBe("string");
  });
});
