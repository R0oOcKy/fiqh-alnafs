import { remark } from "remark";
import remarkGfm from "remark-gfm";
import remarkRehype from "remark-rehype";
import rehypeStringify from "rehype-stringify";
import type { BodySection } from "./types";

/** link and image addresses that may stay: web, mail, phone, in-page and relative ones */
const SAFE_URL = /^(?:https?:|mailto:|tel:|#|\/|\.{0,2}\/|[^:/?#]*(?:[/?#]|$))/i;

export function isSafeUrl(url: string): boolean {
  // browsers ignore control characters and spaces inside a scheme ("java\tscript:")
  const clean = url.replace(/[\u0000-\u0020\u007f-\u009f]/g, "");
  return SAFE_URL.test(clean);
}

type HastNode = { type: string; tagName?: string; properties?: Record<string, unknown>; children?: HastNode[] };
const URL_PROPS = ["href", "src", "action", "formAction", "poster", "cite", "srcSet"];

/**
 * Removes addresses that would run code in a visitor's browser, such as
 * `javascript:` or `data:` links, from the HTML made out of page text. Raw HTML
 * is already dropped by remark-rehype; this closes the remaining gap, links
 * written in Markdown (review after the owner asked whether the site is safe).
 */
export function rehypeSafeLinks() {
  return (tree: HastNode) => {
    const walk = (node: HastNode) => {
      if (node.type === "element" && node.properties) {
        for (const prop of URL_PROPS) {
          const v = node.properties[prop];
          if (typeof v === "string" && !isSafeUrl(v)) delete node.properties[prop];
        }
      }
      node.children?.forEach(walk);
    };
    walk(tree);
  };
}

const processor = remark().use(remarkGfm).use(remarkRehype).use(rehypeSafeLinks).use(rehypeStringify);

export async function markdownToHtml(md: string): Promise<string> {
  const file = await processor.process(md);
  return String(file).trim();
}

/**
 * Splits a page body into sections on `## ` headings. A leading `# Title`
 * line is dropped (the card shows the title itself). Text before the first
 * H2 becomes a section with heading null.
 */
export function splitSections(body: string): { heading: string | null; markdown: string }[] {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const out: { heading: string | null; markdown: string }[] = [];
  let current: { heading: string | null; lines: string[] } = { heading: null, lines: [] };
  let seenH1 = false;
  for (const line of lines) {
    if (!seenH1 && /^#\s+/.test(line) && current.lines.every((l) => !l.trim())) {
      seenH1 = true;
      continue;
    }
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) {
      out.push({ heading: current.heading, markdown: current.lines.join("\n") });
      current = { heading: m[1], lines: [] };
    } else {
      current.lines.push(line);
    }
  }
  out.push({ heading: current.heading, markdown: current.lines.join("\n") });
  return out.filter((s) => s.heading !== null || s.markdown.trim() !== "");
}

/** The one heading (exact, trimmed) that makes a section a collapsible references panel (owner's convention). */
export const REFERENCES_HEADING = "المراجع المذكورة في المجلس";

/**
 * Splits a body around its references section: the `## المراجع المذكورة في المجلس`
 * heading and everything under it up to the next `##` heading or the end.
 * `references` is that section's Markdown without the heading line, null when
 * the body has no such section; `before` and `after` are the rest, untouched.
 */
export function splitReferences(body: string): { before: string; references: string | null; after: string } {
  const lines = body.replace(/\r\n/g, "\n").split("\n");
  const isH2 = (line: string) => /^##\s+/.test(line);
  const start = lines.findIndex((line) => isH2(line) && line.replace(/^##\s+/, "").trim() === REFERENCES_HEADING);
  if (start < 0) return { before: body, references: null, after: "" };
  let end = start + 1;
  while (end < lines.length && !isH2(lines[end])) end++;
  return { before: lines.slice(0, start).join("\n"), references: lines.slice(start + 1, end).join("\n"), after: lines.slice(end).join("\n") };
}

/** How many entries a references section lists: the top-level bullets under its `###` groups (none before the first group; the indented «ص ١٠ — …» lines under an entry are not entries). */
export function countReferenceEntries(references: string): number {
  let inGroup = false;
  let count = 0;
  for (const line of references.split("\n")) {
    if (/^###\s+/.test(line)) inGroup = true;
    else if (inGroup && /^[-*+]\s+\S/.test(line)) count++;
  }
  return count;
}

export async function renderSections(body: string): Promise<BodySection[]> {
  const parts = splitSections(body);
  const refs = splitReferences(body).references;
  return Promise.all(
    parts.map(async (p) => {
      const section: BodySection = { heading: p.heading, html: await markdownToHtml(p.markdown) };
      if (p.heading === REFERENCES_HEADING && refs !== null) section.references = countReferenceEntries(refs);
      return section;
    }),
  );
}
