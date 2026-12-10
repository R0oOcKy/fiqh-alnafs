/** A tag's arc colour (SPEC §5.5 v1.2): the palette entry at the tag's place in tags.md, round the palette. */
export function tagColor(tag: string, order: string[], palette: readonly string[]): string {
  const i = order.indexOf(tag);
  return palette[(i < 0 ? 0 : i) % palette.length];
}
