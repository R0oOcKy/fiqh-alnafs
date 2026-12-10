import { describe, expect, it } from "vitest";
import { connectionsOf, relatedByTag, resolveEndpoint, visibleConnections, visibleTagCounts } from "@/connections/visible";
import type { Connection, PageNode } from "@/content/types";

const node = (id: string, tags: string[], ancestors: string[], type: PageNode["type"] = "topic", section = "S"): PageNode => ({
  id,
  title: id,
  label: id,
  type,
  parent: ancestors[ancestors.length - 1] ?? null,
  order: 0,
  tags,
  section,
  sections: [],
  body: "",
  frontmatter: {},
  children: [],
  depth: ancestors.length,
  number: "",
  lectureCount: 0,
  ancestors,
});
const conn = (a: string, b: string, tags: string[]): Connection => ({ id: `conn-${a}-${b}`, a, b, tags, hasFile: false, sections: [], title: null, body: "" });

describe("visibleConnections", () => {
  const nodes: Record<string, PageNode> = {
    A: node("A", ["x"], ["root"]),
    B: node("B", ["x", "y"], ["root"]),
    C: node("C", ["y"], ["root"], "topic", "T"),
    L1: node("L1", ["y"], ["root", "C"], "lecture", "T"),
  };
  const placed = new Set(["A", "B", "C"]);
  const isPlaced = (id: string) => placed.has(id);
  const connections = [conn("A", "B", ["x"]), conn("B", "C", ["y"]), conn("B", "L1", ["y"])];

  it("draws only chosen tags", () => {
    const out = visibleConnections({ connections, nodes, isPlaced, chosenTags: new Set(["x"]) });
    expect(out.map((o) => o.id)).toEqual(["conn-A-B"]);
    expect(visibleConnections({ connections, nodes, isPlaced, chosenTags: new Set() })).toEqual([]);
  });

  it("routes a folded lecture to its visible ancestor and drops self-loops", () => {
    const out = visibleConnections({ connections, nodes, isPlaced, chosenTags: new Set(["y"]) });
    // B–C is drawn once; B–L1 resolves to B–C again (same endpoints) but keeps its own id
    expect(out.map((o) => `${o.from}-${o.to}`)).toEqual(["B-C", "B-C"]);
    const fromL1 = visibleConnections({ connections: [conn("C", "L1", ["y"])], nodes, isPlaced, chosenTags: new Set(["y"]) });
    expect(fromL1).toEqual([]);
  });

  it("hides lines into hidden sections", () => {
    const out = visibleConnections({ connections, nodes, isPlaced, chosenTags: new Set(["x", "y"]), hiddenSections: new Set(["T"]) });
    expect(out.map((o) => o.id)).toEqual(["conn-A-B"]);
  });

  it("applies the overcrowding rule unless the tag is highlighted", () => {
    const many: Record<string, PageNode> = {};
    const conns: Connection[] = [];
    for (let i = 0; i < 10; i++) many[`N${i}`] = node(`N${i}`, ["big"], ["root"]);
    for (let i = 1; i < 10; i++) conns.push(conn("N0", `N${i}`, ["big"]));
    const all = () => true;
    expect(visibleConnections({ connections: conns, nodes: many, isPlaced: all, chosenTags: new Set(["big"]) })).toEqual([]);
    const hi = visibleConnections({ connections: conns, nodes: many, isPlaced: all, chosenTags: new Set(), highlightTag: "big" });
    expect(hi).toHaveLength(9);
    expect(hi.every((h) => h.highlighted && !h.dimmed)).toBe(true);
    expect(visibleTagCounts(many, all).get("big")).toBe(10);
  });

  it("dims lines of other tags while one is highlighted", () => {
    const out = visibleConnections({ connections, nodes, isPlaced, chosenTags: new Set(["x", "y"]), highlightTag: "y" });
    const ab = out.find((o) => o.id === "conn-A-B")!;
    const bc = out.find((o) => o.id === "conn-B-C")!;
    expect(ab.dimmed).toBe(true);
    expect(bc.highlighted).toBe(true);
  });

  it("resolves endpoints and lists a page's connections", () => {
    expect(resolveEndpoint("L1", nodes, isPlaced)).toBe("C");
    expect(resolveEndpoint("L1", nodes, isPlaced, new Set(["T"]))).toBeNull();
    expect(resolveEndpoint("nope", nodes, isPlaced)).toBeNull();
    expect(connectionsOf(connections, "C").map((c) => c.id)).toEqual(["conn-B-C"]);
  });

  it("lists pages related to a lecture by tag, excluding ancestors", () => {
    expect(relatedByTag(nodes, "L1", ["A", "B", "C", "L1"])).toEqual([{ tag: "y", id: "B" }]);
    expect(relatedByTag(nodes, "A", [])).toEqual([]);
  });
});
