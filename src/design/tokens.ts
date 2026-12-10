import tokensJson from "@design/tokens.json";

/** The design tokens, typed from design/tokens.json (single source of truth). */
export const tokens = tokensJson;
export type Tokens = typeof tokens;

const PX_GROUPS = new Set(["size", "radius", "node", "layout"]);

function kebab(s: string): string {
  return s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/**
 * Flattens the tokens into CSS custom properties, e.g.
 * color.gold -> --color-gold, node.topicDiameter -> --node-topic-diameter: 40px.
 * Numbers inside size/radius/node/layout groups get a px unit; others stay raw.
 */
export function tokensToCssVars(t: Record<string, unknown> = tokens as never): string {
  const lines: string[] = [];
  const walk = (obj: Record<string, unknown>, path: string[], px: boolean) => {
    for (const [key, value] of Object.entries(obj)) {
      if (key.startsWith("$")) continue;
      const next = [...path, kebab(key)];
      if (value && typeof value === "object") {
        walk(value as Record<string, unknown>, next, px || PX_GROUPS.has(key));
      } else if (typeof value === "number") {
        lines.push(`--${next.join("-")}: ${px ? `${value}px` : value};`);
      } else if (typeof value === "string" || typeof value === "boolean") {
        lines.push(`--${next.join("-")}: ${value};`);
      }
    }
  };
  walk(t, [], false);
  return `:root{${lines.join("")}}`;
}
