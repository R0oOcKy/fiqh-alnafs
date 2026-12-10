/** The only place that knows where PDFs live (SPEC §9). */
export type PdfKind = "notes" | "slides";

/**
 * URL of a page's PDF. `file` is what the page frontmatter records
 * (`pdfs.notes` / `pdfs.slides`): a full URL for files kept in the R2 bucket
 * (used as is), otherwise a file name in content/maps/<map>/pdfs/; when it is
 * empty the conventional name `<id>.<kind>.pdf` is used.
 */
export function pdfUrl(map: string, id: string, kind: PdfKind, file?: string | null): string {
  const name = file && file.trim() ? file.trim() : `${id}.${kind}.pdf`;
  if (/^https?:\/\//.test(name)) return name;
  return `/content/maps/${encodeURIComponent(map)}/pdfs/${encodeURIComponent(name)}`;
}
