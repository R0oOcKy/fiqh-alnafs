/**
 * Frontmatter writer that keeps the owner's file style (SPEC §4.1, CLAUDE.md:
 * "preserve the original frontmatter keys, unknown keys included"):
 * keys in their original order, `tags: [a, b]` flow lists, empty values as
 * `key: ` and nested objects (pdfs) as indented blocks. Re-emitting every file
 * of the real content gives the same bytes (tested).
 */

const NEEDS_QUOTES = /^[\s#"'\[\]{}*&!|>%@`,?-]|[\s]$|: |\s#|^$|^(true|false|null|yes|no|on|off|~)$|^[+-]?(\d[\d_]*\.?\d*([eE][+-]?\d+)?|\.\d+)$|^0x|[\n\r\t]/i;

function scalar(v: unknown, inFlow = false): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (v instanceof Date) return v.toISOString();
  const s = String(v);
  if (NEEDS_QUOTES.test(s) || (inFlow && /[,\[\]{}]/.test(s))) return JSON.stringify(s);
  return s;
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v) && !(v instanceof Date);
}

function emitValue(key: string, v: unknown, indent: string, out: string[]) {
  if (Array.isArray(v)) {
    if (v.every((x) => !isPlainObject(x) && !Array.isArray(x))) {
      out.push(`${indent}${key}: [${v.map((x) => scalar(x, true)).join(", ")}]`);
    } else {
      out.push(`${indent}${key}:`);
      for (const x of v) {
        if (isPlainObject(x)) {
          const keys = Object.keys(x);
          keys.forEach((k, i) => emitValue(k, x[k], indent + (i === 0 ? "  - " : "    "), out));
          if (!keys.length) out.push(`${indent}  - {}`);
        } else out.push(`${indent}  - ${scalar(x)}`);
      }
    }
  } else if (isPlainObject(v)) {
    out.push(`${indent}${key}:`);
    for (const [k, x] of Object.entries(v)) emitValue(k, x, indent + "  ", out);
  } else {
    out.push(`${indent}${key}: ${scalar(v)}`);
  }
}

export function emitFrontmatter(data: Record<string, unknown>): string {
  const out: string[] = [];
  for (const [k, v] of Object.entries(data)) emitValue(k, v, "", out);
  return `---\n${out.join("\n")}\n---\n`;
}

/** Splits a file into its frontmatter text, parsed data and body (gray-matter is used for parsing elsewhere). */
export function splitFrontmatter(raw: string): { head: string | null; body: string } {
  const m = raw.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  if (!m) return { head: null, body: raw };
  return { head: m[0], body: raw.slice(m[0].length) };
}
