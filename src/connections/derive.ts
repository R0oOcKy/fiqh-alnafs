import type { Connection, PageNode } from "@/content/types";

export interface DerivedPair {
  a: string;
  b: string;
  tags: string[];
}

/**
 * Connections derived from shared tags (SPEC §4.2): for every tag, every pair
 * of non-lecture pages sharing it, except pairs where one is an ancestor of
 * the other. Pair order follows `dfsOrder` (path order) so ids are stable:
 * conn-<earlier>-<later>.
 */
export function derivePairs(nodes: Record<string, PageNode>, dfsOrder: string[]): DerivedPair[] {
  const index = new Map(dfsOrder.map((id, i) => [id, i]));
  const byTag = new Map<string, string[]>();
  for (const id of dfsOrder) {
    const n = nodes[id];
    if (!n || n.type === "lecture") continue;
    for (const tag of n.tags) {
      const list = byTag.get(tag) ?? [];
      list.push(id);
      byTag.set(tag, list);
    }
  }
  const pairs = new Map<string, DerivedPair>();
  for (const [tag, ids] of byTag) {
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        let a = ids[i];
        let b = ids[j];
        if ((index.get(a) ?? 0) > (index.get(b) ?? 0)) [a, b] = [b, a];
        if (nodes[a].ancestors.includes(b) || nodes[b].ancestors.includes(a)) continue;
        const key = `${a}|${b}`;
        const p = pairs.get(key) ?? { a, b, tags: [] };
        if (!p.tags.includes(tag)) p.tags.push(tag);
        pairs.set(key, p);
      }
    }
  }
  return [...pairs.values()];
}

export function connectionId(a: string, b: string): string {
  return `conn-${a}-${b}`;
}

/** Merges derived pairs with the optional connection files. */
export function mergeConnections(
  pairs: DerivedPair[],
  files: { id: string; between: [string, string]; tag: string; title: string | null; sections: Connection["sections"]; body?: string }[],
): { connections: Connection[]; orphans: Connection[] } {
  const fileByPair = new Map<string, (typeof files)[number]>();
  for (const f of files) {
    const [x, y] = f.between;
    fileByPair.set(`${x}|${y}`, f);
    fileByPair.set(`${y}|${x}`, f);
  }
  const used = new Set<string>();
  const connections: Connection[] = pairs.map((p) => {
    const f = fileByPair.get(`${p.a}|${p.b}`);
    if (f) used.add(f.id);
    return {
      id: f?.id ?? connectionId(p.a, p.b),
      a: p.a,
      b: p.b,
      tags: p.tags,
      hasFile: Boolean(f),
      sections: f?.sections ?? [],
      title: f?.title ?? null,
      body: f?.body ?? "",
    };
  });
  const orphans: Connection[] = files
    .filter((f) => !used.has(f.id))
    .map((f) => ({ id: f.id, a: f.between[0], b: f.between[1], tags: [f.tag], hasFile: true, sections: f.sections, title: f.title, body: f.body ?? "" }));
  return { connections, orphans };
}
