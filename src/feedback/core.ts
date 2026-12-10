/**
 * The feedback form's server side, shared by the Vercel Function
 * (api/feedback.ts) and the dev route (app/api/feedback/route.ts) so both
 * run the same code. No Notion import here: the page is created through
 * the `createPage` passed in, which tests replace with a mock.
 * Relative imports only: the Vercel Function does not know the `@/` alias.
 */
import { ID_PATTERN } from "../content/ids";

/** the Notion select options, in the order the form shows them */
export const FEEDBACK_TYPES = ["تصحيح خطأ", "اقتراح", "مرجع ناقص", "مشكلة تقنية"] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];

/** the types the form shows: «مرجع ناقص» only when it is opened from a lecture (owner's request) */
export function feedbackTypesFor(lecture: boolean): FeedbackType[] {
  return FEEDBACK_TYPES.filter((t) => t !== "مرجع ناقص" || lecture);
}

export const LIMITS = {
  messageMin: 5,
  messageMax: 2000,
  nameMax: 80,
  emailMax: 120,
  pageTitleMax: 300,
  pageIdMax: 64,
  bodyMaxBytes: 8 * 1024,
  /** the dialog must have been open this long before a send */
  minOpenMs: 3000,
  titleMax: 80,
  chunk: 2000,
} as const;

export const NOTION_DATA_SOURCE_ID = "a9026136-66a5-4bd9-be4e-fdebec73ab14";

export interface Feedback {
  type: FeedbackType;
  message: string;
  pageId: string;
  pageTitle: string;
  name: string;
  email: string;
}

/** C0 controls and DEL; the message keeps its line breaks and tabs */
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** what the counter in the dialog and the validator both measure */
export function messageLength(text: string): number {
  return text.trim().length;
}

export function plausibleEmail(email: string): boolean {
  return email.length <= LIMITS.emailMax && EMAIL.test(email);
}

/** name, email, page id and title: no controls, one line, single spaces */
const oneLine = (v: unknown) => (typeof v === "string" ? v.replace(CONTROL, "").replace(/\s+/g, " ").trim() : "");

export type Validation = { ok: true; data: Feedback } | { ok: false; code: string };

/** Checks a parsed request body. Rejections carry a short code and never the input. */
export function validate(body: unknown, now: number): Validation {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { ok: false, code: "body" };
  const b = body as Record<string, unknown>;
  if (b.website !== undefined && b.website !== "") return { ok: false, code: "website" };
  if (typeof b.openedAt !== "number" || !Number.isFinite(b.openedAt) || now - b.openedAt < LIMITS.minOpenMs) return { ok: false, code: "too_fast" };
  if (typeof b.type !== "string" || !(FEEDBACK_TYPES as readonly string[]).includes(b.type)) return { ok: false, code: "type" };
  if (typeof b.message !== "string") return { ok: false, code: "message" };
  const message = b.message.replace(CONTROL, "").trim();
  if (message.length < LIMITS.messageMin || message.length > LIMITS.messageMax) return { ok: false, code: "message" };
  for (const k of ["name", "email", "pageId", "pageTitle"]) {
    if (b[k] !== undefined && b[k] !== null && typeof b[k] !== "string") return { ok: false, code: k };
  }
  const name = oneLine(b.name);
  if (name.length > LIMITS.nameMax) return { ok: false, code: "name" };
  const email = oneLine(b.email);
  if (email && !plausibleEmail(email)) return { ok: false, code: "email" };
  const pageId = oneLine(b.pageId);
  if (pageId && (pageId.length > LIMITS.pageIdMax || !ID_PATTERN.test(pageId))) return { ok: false, code: "page_id" };
  const pageTitle = oneLine(b.pageTitle);
  if (pageTitle.length > LIMITS.pageTitleMax) return { ok: false, code: "page_title" };
  return { ok: true, data: { type: b.type as FeedbackType, message, pageId, pageTitle, name, email } };
}

/** The row's title: the message on one line, cut to 80 characters on a word boundary, «…» when cut. */
export function titleOf(message: string): string {
  const flat = message.replace(/\s+/g, " ").trim();
  if (flat.length <= LIMITS.titleMax) return flat;
  const cut = flat.slice(0, LIMITS.titleMax);
  const space = cut.lastIndexOf(" ");
  return `${(space > 0 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

/** Notion rich text holds at most 2000 characters per piece. */
export function chunks(text: string, size: number = LIMITS.chunk): string[] {
  const out: string[] = [];
  for (let i = 0; i < text.length; i += size) out.push(text.slice(i, i + size));
  return out;
}

const richText = (text: string) => ({ rich_text: chunks(text).map((content) => ({ type: "text" as const, text: { content } })) });

/** Exactly the properties the form writes; Status, Owner notes, Received and ID are Notion's or the owner's. */
export function notionProperties(f: Feedback, site: string) {
  return {
    Message: { title: [{ type: "text" as const, text: { content: titleOf(f.message) } }] },
    "Full message": richText(f.message),
    Type: { select: { name: f.type } },
    "Page id": richText(f.pageId),
    "Page title": richText(f.pageTitle),
    "Page link": { url: f.pageId ? `${site}/#${f.pageId}` : `${site}/` },
    Name: richText(f.name),
    ...(f.email ? { Email: { email: f.email } } : {}),
  };
}

export type NotionProperties = ReturnType<typeof notionProperties>;

/** The production domains; Vercel previews of this project; localhost only off Vercel (npm run dev). */
export function allowedOrigin(origin: string | null, onVercel: boolean): boolean {
  if (!origin) return false;
  if (/^https:\/\/(www\.)?fiqhnafs\.com$/.test(origin)) return true;
  if (/^https:\/\/fiqhnafs(-[a-z0-9-]+)?\.vercel\.app$/.test(origin)) return true;
  if (!onVercel && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
  return false;
}

export interface Deps {
  createPage: (properties: NotionProperties) => Promise<void>;
  now: () => number;
  onVercel: boolean;
  /** receives a short code only, never what the visitor wrote */
  log: (code: string) => void;
}

/** POST /api/feedback → { ok: true } | 400 { ok: false, error } | 403 | 405 | 502 { ok: false } */
export async function handleFeedback(req: Request, deps: Deps): Promise<Response> {
  const origin = req.headers.get("origin");
  const allowed = allowedOrigin(origin, deps.onVercel);
  const cors: Record<string, string> = { Vary: "Origin" };
  if (allowed && origin) {
    cors["Access-Control-Allow-Origin"] = origin;
    cors["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    cors["Access-Control-Allow-Headers"] = "Content-Type";
  }
  const reply = (status: number, body: object) => Response.json(body, { status, headers: cors });

  if (req.method === "OPTIONS") return allowed ? new Response(null, { status: 204, headers: cors }) : reply(403, { ok: false, error: "origin" });
  if (req.method !== "POST") return reply(405, { ok: false, error: "method" });
  if (!allowed || !origin) return reply(403, { ok: false, error: "origin" });

  const declared = Number(req.headers.get("content-length") ?? 0);
  if (declared > LIMITS.bodyMaxBytes) return reply(400, { ok: false, error: "too_large" });
  const raw = await req.text();
  if (new TextEncoder().encode(raw).length > LIMITS.bodyMaxBytes) return reply(400, { ok: false, error: "too_large" });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return reply(400, { ok: false, error: "json" });
  }
  const v = validate(body, deps.now());
  if (!v.ok) return reply(400, { ok: false, error: v.code });

  try {
    await deps.createPage(notionProperties(v.data, origin));
  } catch (e) {
    deps.log(errorCode(e));
    return reply(502, { ok: false });
  }
  return reply(200, { ok: true });
}

/** The Notion client's error code ("unauthorized", "object_not_found", …); nothing else of the error. */
export function errorCode(e: unknown): string {
  const code = e && typeof e === "object" && "code" in e ? (e as { code: unknown }).code : undefined;
  return typeof code === "string" && /^[a-z_]{1,40}$/.test(code) ? code : "unknown";
}
