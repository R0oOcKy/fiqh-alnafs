import type { Metadata, Viewport } from "next";
import { Analytics } from "@vercel/analytics/next";
import { tokens, tokensToCssVars } from "@/design/tokens";
import { ar } from "@/i18n/ar";
import { Pwa } from "@/components/pwa/Pwa";
// the fonts ship with the site so the installed app reads the same offline (SPEC §14.2);
// tokens.font.googleFontsUrl stays as the reference of what is loaded
import "@fontsource/tajawal/400.css";
import "@fontsource/tajawal/500.css";
import "@fontsource/tajawal/700.css";
import "@fontsource/tajawal/800.css";
import "@fontsource/reem-kufi/700.css";
import "./globals.css";

/** the public address, for absolute links in previews: Vercel's production domain when built there */
const SITE_URL = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.CMM_SITE_URL || "https://fiqhnafs-xxrecks-projects.vercel.app";

// the icon (app/icon.svg) and the link-preview picture (app/opengraph-image.png) are picked up by Next.js
export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: `${ar.siteTitle} · ${ar.appTitle}`,
  description: ar.siteDescription,
  openGraph: {
    title: ar.siteTitle,
    description: ar.siteDescription,
    siteName: ar.appTitle,
    locale: "ar",
    type: "website",
  },
  twitter: { card: "summary_large_image", title: ar.siteTitle, description: ar.siteDescription },
  // the installable app (SPEC §14)
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: ar.appShortName, statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: tokens.color.board.edge,
  // the board fills behind the iPhone notch; the bars keep clear of it with env(safe-area-inset-*)
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ar" dir="rtl">
      <head>
        {/* design/tokens.json → CSS variables. Components never hardcode colours. */}
        <style dangerouslySetInnerHTML={{ __html: tokensToCssVars() }} />
      </head>
      <body>
        {children}
        {/* Vercel Web Analytics: page views only, no cookies; it sends nothing from localhost (npm run dev) */}
        <Analytics />
        <Pwa />
      </body>
    </html>
  );
}
