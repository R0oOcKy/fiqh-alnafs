import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache } from "react";
import { ar } from "@/i18n/ar";
import { listMapIds, loadAllMaps, summarize } from "@/content/load";
import { MapApp } from "@/components/MapApp";

export const dynamic = "force-static";
export const dynamicParams = false;

/** every map, loaded once per request: the tab title and the page share it (before, each loaded all the maps again) */
const loadMaps = cache(() => loadAllMaps());

export async function generateStaticParams() {
  const ids = await listMapIds();
  return ids.map((map) => ({ map }));
}

/** each map's tab names the map (the root layout's title is فقه النفس's) */
export async function generateMetadata({ params }: { params: Promise<{ map: string }> }): Promise<Metadata> {
  const { map: id } = await params;
  const map = (await loadMaps()).find((m) => m.id === id);
  return map ? { title: `${map.title} · ${ar.appTitle}`, description: map.subtitle ?? undefined } : {};
}

export default async function MapPage({ params }: { params: Promise<{ map: string }> }) {
  const { map: id } = await params;
  const maps = await loadMaps();
  const map = maps.find((m) => m.id === id);
  if (!map) notFound();
  return <MapApp map={map} maps={summarize(maps)} />;
}
