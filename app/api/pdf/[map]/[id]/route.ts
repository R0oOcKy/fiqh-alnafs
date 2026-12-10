import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import { handle, type Params } from "@/content/api";
import { WriteError, removePdf, savePdf } from "@/content/write";
import type { PdfKind } from "@/lib/pdfUrl";

type P = Params<{ map: string; id: string }>;
const run = promisify(execFile);

/** Copies content PDFs to public/ so the dev server serves the new file at once. */
async function syncPublic() {
  await run(process.execPath, [path.join(process.cwd(), "scripts", "sync-pdfs.mjs")], { cwd: process.cwd() });
}

function kindOf(v: string | null): PdfKind {
  if (v === "notes" || v === "slides") return v;
  throw new WriteError("kind must be notes or slides");
}

/** POST /api/pdf/:map/:id — multipart: file (PDF), kind (notes|slides) → { file } */
export async function POST(req: Request, { params }: P) {
  return handle(async () => {
    const { map, id } = await params;
    const form = await req.formData();
    const kind = kindOf(String(form.get("kind") ?? ""));
    const file = form.get("file");
    if (!(file instanceof File)) throw new WriteError("no file");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const name = await savePdf(map, id, kind, bytes);
    await syncPublic();
    return { file: name };
  });
}

/** DELETE /api/pdf/:map/:id?kind=notes */
export async function DELETE(req: Request, { params }: P) {
  return handle(async () => {
    const { map, id } = await params;
    const kind = kindOf(new URL(req.url).searchParams.get("kind"));
    await removePdf(map, id, kind);
    await syncPublic();
  });
}
