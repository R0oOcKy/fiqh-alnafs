import { handle } from "@/content/api";
import { refreshAllDownloads } from "@/content/downloads";

/** POST /api/downloads — rebuilds the «تحميل الكل» ZIPs that are out of date, without publishing → { downloads } */
export async function POST() {
  return handle(async () => ({ downloads: await refreshAllDownloads() }));
}
