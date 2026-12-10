import type { MetadataRoute } from "next";
import { tokens } from "@/design/tokens";
import { ar } from "@/i18n/ar";

export const dynamic = "force-static";

/** /manifest.webmanifest: what makes the public site installable (SPEC §14). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: ar.appName,
    short_name: ar.appShortName,
    description: ar.siteDescription,
    lang: "ar",
    dir: "rtl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    theme_color: tokens.color.board.edge,
    background_color: tokens.color.board.edge,
    categories: ["education"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
