import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The public site is a static export (SPEC §2, §8). Under `next dev` the
  // app runs as a normal server so the Editor's write endpoints (app/api/*)
  // can answer; they are never part of the export.
  output: process.env.NODE_ENV === "development" ? undefined : "export",
  trailingSlash: true,
  images: { unoptimized: true },
  // CLAUDE.md is the instruction file for this repo; no generated AGENTS.md.
  agentRules: false,
  devIndicators: false,
  // "1" only under `next dev`: the Editor UI is compiled out of the public build.
  env: { NEXT_PUBLIC_CMM_EDITOR: process.env.NODE_ENV === "development" ? "1" : "" },
};

export default nextConfig;
