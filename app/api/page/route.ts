import { handle, json } from "@/content/api";
import { createPage, type NewPageInput } from "@/content/write";

/** POST /api/page — create a page. Body: { map, ...NewPageInput } → { id } */
export async function POST(req: Request) {
  return handle(async () => {
    const { map, ...input } = await json<{ map: string } & NewPageInput>(req);
    const id = await createPage(map, input);
    return { id };
  });
}
