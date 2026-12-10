import { describe, expect, it } from "vitest";
import { derivePairs, mergeConnections } from "@/connections/derive";
import type { PageNode } from "@/content/types";

const node = (id: string, tags: string[], ancestors: string[], type: PageNode["type"] = "topic"): PageNode => ({
  id,
  title: id,
  label: id,
  type,
  parent: ancestors[ancestors.length - 1] ?? null,
  order: 0,
  tags,
  section: null,
  sections: [],
  body: "",
  frontmatter: {},
  children: [],
  depth: ancestors.length,
  number: "",
  lectureCount: 0,
  ancestors,
});

describe("derivePairs", () => {
  const nodes: Record<string, PageNode> = {
    A: node("A", ["x", "y"], ["root"]),
    Aa: node("Aa", ["x"], ["root", "A"], "subtopic"),
    B: node("B", ["x", "y"], ["root"]),
    L1: node("L1", ["x"], ["root", "B"], "lecture"),
  };
  const order = ["A", "Aa", "B", "L1"];

  it("pairs non-lecture pages that share a tag, excluding ancestor pairs, ordered by path", () => {
    const pairs = derivePairs(nodes, order);
    expect(pairs.map((p) => `${p.a}-${p.b}:${p.tags.join("+")}`).sort()).toEqual(["A-B:x+y", "Aa-B:x"]);
  });

  it("merges files and reports orphans", () => {
    const pairs = derivePairs(nodes, order);
    const { connections, orphans } = mergeConnections(pairs, [
      { id: "conn-B-A", between: ["B", "A"], tag: "x", title: null, sections: [] },
      { id: "conn-Z-Q", between: ["Z", "Q"], tag: "x", title: null, sections: [] },
    ]);
    expect(connections.find((c) => c.a === "A" && c.b === "B")?.hasFile).toBe(true);
    expect(connections.find((c) => c.a === "A" && c.b === "B")?.id).toBe("conn-B-A");
    expect(connections.find((c) => c.a === "Aa")?.id).toBe("conn-Aa-B");
    expect(orphans.map((o) => o.id)).toEqual(["conn-Z-Q"]);
  });
});
