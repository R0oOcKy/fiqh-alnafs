import path from "node:path";
import { describe, expect, it } from "vitest";
import { listPdfFiles, loadMap } from "@/content/load";
import { pdfUrl } from "@/lib/pdfUrl";

const root = path.join(process.cwd(), "tests", "fixtures");

describe("PDF pages", () => {
  it("keeps the pdf file names from the frontmatter", async () => {
    const m = await loadMap("pdf", root);
    expect(m.nodes.L001.pdfs).toEqual({ notes: "L001.notes.pdf", slides: "L001.slides.pdf" });
    expect(m.nodes.L002.pdfs).toEqual({ notes: "L002.notes.pdf", slides: null });
    expect(m.nodes.L003.pdfs).toEqual({ notes: null, slides: null });
    expect(m.connections.map((c) => c.id)).toEqual(["conn-A1-A2"]);
    expect(m.connections[0].hasFile).toBe(false);
  });

  it("lists the pdf folder and builds urls through pdfUrl only", async () => {
    expect(await listPdfFiles("pdf", root)).toEqual(["L001.notes.pdf", "L001.slides.pdf", "L002.notes.pdf"]);
    expect(await listPdfFiles("ok", root)).toEqual([]);
    expect(pdfUrl("fiqh-nafs", "L057", "notes")).toBe("/content/maps/fiqh-nafs/pdfs/L057.notes.pdf");
    expect(pdfUrl("fiqh-nafs", "L057", "slides", "custom.pdf")).toBe("/content/maps/fiqh-nafs/pdfs/custom.pdf");
    expect(pdfUrl("fiqh-nafs", "L057", "notes", "  ")).toBe("/content/maps/fiqh-nafs/pdfs/L057.notes.pdf");
  });
});
