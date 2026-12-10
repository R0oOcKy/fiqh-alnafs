import { handle, json } from "@/content/api";
import { createMap } from "@/content/write";

/** POST /api/map — { id, title } creates content/maps/<id> */
export async function POST(req: Request) {
  return handle(async () => {
    const b = await json<{ id: string; title: string }>(req);
    await createMap(b);
  });
}
