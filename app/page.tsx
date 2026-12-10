import { loadAllMaps, summarize } from "@/content/load";
import { MapApp } from "@/components/MapApp";

export const dynamic = "force-static";

export default async function Home() {
  const maps = await loadAllMaps();
  if (!maps.length) throw new Error("No maps found under content/maps");
  return <MapApp map={maps[0]} maps={summarize(maps)} />;
}
