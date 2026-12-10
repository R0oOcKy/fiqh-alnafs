import { handleFeedback } from "@/feedback/core";
import { notionDeps } from "@/feedback/notion";

/**
 * POST /api/feedback under `npm run dev` (the token comes from .env.local).
 * Like every app/api route it is set aside during the static build; on Vercel
 * the root api/feedback.ts answers instead, with the same handler.
 */
export function POST(req: Request) {
  return handleFeedback(req, notionDeps(process.env));
}

export function OPTIONS(req: Request) {
  return handleFeedback(req, notionDeps(process.env));
}
