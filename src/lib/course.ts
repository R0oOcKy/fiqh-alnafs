/**
 * A lecture's number as printed on chips, in the index and on its page:
 * its badge when it has one («١٢-١٣», SPEC §15.1), else the course number
 * padded to three digits ("051"). Western digits; callers convert for display.
 */
export function courseCode(n: { courseNumber?: number | null; badge?: string | null }): string {
  if (n.badge) return n.badge;
  const c = n.courseNumber ?? 0;
  return Number.isInteger(c) ? String(c).padStart(3, "0") : String(c);
}
