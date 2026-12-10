import { handle } from "@/content/api";
import { refreshAllDownloads, type DownloadResult } from "@/content/downloads";
import { gitPublish, gitStatus } from "@/lib/git";

/** GET /api/publish — { changed: string[], branch, ahead } (the orange dot) */
export async function GET() {
  return handle(() => gitStatus(process.cwd()));
}

/**
 * POST /api/publish — brings the «تحميل الكل» ZIPs up to date (only those whose list of PDFs changed),
 * then git add content design public/glossary.json, commit "نشر: <date>", push. Never forces.
 * A ZIP that cannot be rebuilt never stops the publish: it is reported in `downloads` and the old ZIP stays.
 */
export async function POST() {
  return handle(async () => {
    let downloads: DownloadResult[];
    try {
      downloads = await refreshAllDownloads();
    } catch (e) {
      downloads = [{ map: "", kind: "notes", status: "failed", error: e instanceof Error ? e.message : String(e) }];
    }
    const result = await gitPublish(process.cwd());
    return { ...result, downloads: downloads.filter((d) => d.status !== "same"), siteUrl: process.env.CMM_SITE_URL ?? null };
  });
}
