import { handle, json, type Params } from "@/content/api";
import { writeConnection } from "@/content/write";

/** PUT /api/connection/:map/:id — { a, b, tag, title?, body? } creates or updates the file → { id } */
export async function PUT(req: Request, { params }: Params<{ map: string; id: string }>) {
  return handle(async () => {
    const { map } = await params;
    const b = await json<{ a: string; b: string; tag: string; title?: string; body?: string }>(req);
    return { id: await writeConnection(map, b) };
  });
}
