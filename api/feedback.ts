/**
 * POST /api/feedback on Vercel: a Vercel Function beside the static export
 * (vercel.json has "framework": null, so Vercel deploys the root api/ folder).
 * The same handler answers under `npm run dev` through app/api/feedback/route.ts.
 */
import { handleFeedback } from "../src/feedback/core";
import { notionDeps } from "../src/feedback/notion";

export default {
  fetch(request: Request) {
    return handleFeedback(request, notionDeps(process.env));
  },
};
