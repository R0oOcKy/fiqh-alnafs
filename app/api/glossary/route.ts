import { handle, json } from "@/content/api";
import { saveGlossaryTerm, type TermPatch } from "@/glossary/write";

/** PUT /api/glossary — { id, term, variants, def, diff, examples } saves one term into public/glossary.json → { term } */
export async function PUT(req: Request) {
  return handle(async () => {
    const { id, ...patch } = await json<{ id: string } & Partial<TermPatch>>(req);
    return { term: await saveGlossaryTerm(id, patch) };
  });
}
