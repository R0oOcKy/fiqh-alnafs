import { handle, json } from "@/content/api";
import { readReview, saveReview, type ReviewPatch } from "@/glossary/review";

/** GET /api/glossary/review — the owner's keep/drop marks and notes → { review } */
export async function GET() {
  return handle(async () => ({ review: await readReview() }));
}

/** PUT /api/glossary/review — { id, verdict?, comment? } sets one term's mark and note → { entry } */
export async function PUT(req: Request) {
  return handle(async () => {
    const { id, ...patch } = await json<{ id: string } & ReviewPatch>(req);
    return { entry: await saveReview(id, patch) };
  });
}
