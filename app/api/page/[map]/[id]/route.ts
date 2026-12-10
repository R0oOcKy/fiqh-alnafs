import { handle, json, type Params } from "@/content/api";
import { deletePage, movePage, updatePage } from "@/content/write";

type P = Params<{ map: string; id: string }>;

/** PUT /api/page/:map/:id — { frontmatter?, body?, unset?, moveTo? } */
export async function PUT(req: Request, { params }: P) {
  return handle(async () => {
    const { map, id } = await params;
    const b = await json<{ frontmatter?: Record<string, unknown>; body?: string; unset?: string[]; moveTo?: string }>(req);
    const unset = Array.isArray(b.unset) ? b.unset.filter((k): k is string => typeof k === "string") : undefined;
    if (b.frontmatter || b.body !== undefined || unset?.length) await updatePage(map, id, { frontmatter: b.frontmatter, body: b.body, unset });
    if (b.moveTo) await movePage(map, id, b.moveTo);
  });
}

/** DELETE /api/page/:map/:id?cascade=1 → { deleted: string[] } */
export async function DELETE(req: Request, { params }: P) {
  return handle(async () => {
    const { map, id } = await params;
    const cascade = new URL(req.url).searchParams.get("cascade") === "1";
    return { deleted: await deletePage(map, id, cascade) };
  });
}
