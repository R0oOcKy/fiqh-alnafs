import { handle, json, type Params } from "@/content/api";
import { loadMap } from "@/content/load";
import { clearOverrides, renameMap, setOverride, updateMapJson, updateSection } from "@/content/write";

/** GET /api/map/:map — the freshly loaded MapData (the Editor re-reads it after every write) */
export async function GET(_req: Request, { params }: Params<{ map: string }>) {
  return handle(async () => loadMap((await params).map));
}

type Body = {
  title?: string;
  settings?: Record<string, unknown>;
  override?: { id: string; xy: { x: number; y: number } | null };
  clearOverrides?: boolean;
  section?: { id: string; title?: string; color?: string };
};

/** PUT /api/map/:map — rename, settings, one layout override, clear overrides, section title/colour */
export async function PUT(req: Request, { params }: Params<{ map: string }>) {
  return handle(async () => {
    const { map } = await params;
    const b = await json<Body>(req);
    if (b.title) await renameMap(map, b.title);
    if (b.settings) await updateMapJson(map, { settings: b.settings });
    if (b.override) await setOverride(map, b.override.id, b.override.xy);
    if (b.clearOverrides) await clearOverrides(map);
    if (b.section) await updateSection(map, b.section.id, { title: b.section.title, color: b.section.color });
  });
}
