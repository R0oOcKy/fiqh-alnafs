import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";

const create = vi.fn();
vi.mock("@notionhq/client", () => ({
  Client: class {
    pages = { create };
  },
}));

import { FEEDBACK_TYPES, LIMITS, NOTION_DATA_SOURCE_ID, allowedOrigin, chunks, errorCode, feedbackTypesFor, handleFeedback, notionProperties, titleOf, validate, type Deps } from "@/feedback/core";
import { notionDeps } from "@/feedback/notion";

const NOW = 1_800_000_000_000;
const ok = { type: "اقتراح", message: "رسالة قصيرة واضحة", pageId: "L057", pageTitle: "سؤال الشر ومشكلته ومعضلته 01", name: "عبد الله", email: "a@b.co", website: "", openedAt: NOW - 5000 };
const PROPS = ["Message", "Full message", "Type", "Page id", "Page title", "Page link", "Name", "Email"];

describe("validate", () => {
  it("accepts a valid submission and strips control characters", () => {
    const v = validate({ ...ok, message: "  سطر\u0007 أول\nسطر ثانٍ  ", name: "اسم\u0000\nآخر" }, NOW);
    expect(v).toEqual({ ok: true, data: { type: "اقتراح", message: "سطر أول\nسطر ثانٍ", pageId: "L057", pageTitle: ok.pageTitle, name: "اسم آخر", email: "a@b.co" } });
  });

  it("accepts the optional fields left out", () => {
    const v = validate({ type: "مشكلة تقنية", message: "خمسة", website: "", openedAt: NOW - 3000 }, NOW);
    expect(v.ok).toBe(false); // «خمسة» is 4 letters
    const w = validate({ type: "مشكلة تقنية", message: "خمسةٌ", website: "", openedAt: NOW - 3000 }, NOW);
    expect(w).toEqual({ ok: true, data: { type: "مشكلة تقنية", message: "خمسةٌ", pageId: "", pageTitle: "", name: "", email: "" } });
  });

  const reject: [string, unknown, string][] = [
    ["not an object", "hello", "body"],
    ["an array", [ok], "body"],
    ["the honeypot filled", { ...ok, website: "https://spam" }, "website"],
    ["sent within 3 s", { ...ok, openedAt: NOW - 2999 }, "too_fast"],
    ["no openedAt", { ...ok, openedAt: undefined }, "too_fast"],
    ["openedAt as text", { ...ok, openedAt: String(NOW - 5000) }, "too_fast"],
    ["an unknown type", { ...ok, type: "شكوى" }, "type"],
    ["no message", { ...ok, message: undefined }, "message"],
    ["a message under 5 after trimming", { ...ok, message: "   أربع   " }, "message"],
    ["a message over 2000", { ...ok, message: "ا".repeat(2001) }, "message"],
    ["a name over 80", { ...ok, name: "ن".repeat(81) }, "name"],
    ["a name that is not text", { ...ok, name: 5 }, "name"],
    ["an implausible email", { ...ok, email: "not-an-email" }, "email"],
    ["an email over 120", { ...ok, email: `${"a".repeat(115)}@b.com` }, "email"],
    ["a page id that is not an id", { ...ok, pageId: "../etc" }, "page_id"],
    ["a page id with spaces", { ...ok, pageId: "L0 57" }, "page_id"],
    ["a page title over 300", { ...ok, pageTitle: "ع".repeat(301) }, "page_title"],
  ];
  for (const [what, body, code] of reject) {
    it(`rejects ${what}`, () => {
      expect(validate(body, NOW)).toEqual({ ok: false, code });
    });
  }

  it("takes a message of exactly 5 and of exactly 2000", () => {
    expect(validate({ ...ok, message: "خمسةٌ" }, NOW).ok).toBe(true);
    expect(validate({ ...ok, message: "ا".repeat(2000) }, NOW).ok).toBe(true);
  });
});

describe("feedbackTypesFor", () => {
  it("offers «مرجع ناقص» only from a lecture", () => {
    expect(feedbackTypesFor(true)).toEqual([...FEEDBACK_TYPES]);
    expect(feedbackTypesFor(false)).toEqual(["تصحيح خطأ", "اقتراح", "مشكلة تقنية"]);
  });
});

describe("titleOf", () => {
  it("keeps a short message whole, on one line", () => {
    expect(titleOf("سطر أول\n\nسطر ثانٍ")).toBe("سطر أول سطر ثانٍ");
  });

  it("cuts a long message on a word boundary and adds «…»", () => {
    const words = Array.from({ length: 30 }, (_, i) => `كلمة${i}`).join(" ");
    const t = titleOf(words);
    expect(t.endsWith("…")).toBe(true);
    const kept = t.slice(0, -1);
    expect(kept.length).toBeLessThanOrEqual(LIMITS.titleMax);
    expect(words.startsWith(kept)).toBe(true);
    expect(words[kept.length]).toBe(" "); // the cut falls between two words
  });

  it("cuts a single 100-letter word at 80", () => {
    expect(titleOf("ب".repeat(100))).toBe(`${"ب".repeat(80)}…`);
  });

  it("does not cut exactly 80", () => {
    expect(titleOf("ب".repeat(80))).toBe("ب".repeat(80));
  });
});

describe("chunks", () => {
  it("splits into 2000-character pieces", () => {
    expect(chunks("x".repeat(4500)).map((c) => c.length)).toEqual([2000, 2000, 500]);
    expect(chunks("x".repeat(2000))).toHaveLength(1);
    expect(chunks("")).toEqual([]);
  });

  it("chunks a long Full message into several rich-text pieces", () => {
    const p = notionProperties({ type: "اقتراح", message: "x".repeat(4100), pageId: "", pageTitle: "", name: "", email: "" }, "https://fiqhnafs.com");
    expect(p["Full message"].rich_text.map((r) => r.text.content.length)).toEqual([2000, 2000, 100]);
  });
});

describe("notionProperties", () => {
  const data = { type: "تصحيح خطأ" as const, message: "نص الرسالة", pageId: "L057", pageTitle: "عنوان", name: "اسم", email: "a@b.co" };

  it("writes exactly the form's properties", () => {
    const p = notionProperties(data, "https://fiqhnafs.com");
    expect(Object.keys(p).sort()).toEqual([...PROPS].sort());
    expect(p).toEqual({
      Message: { title: [{ type: "text", text: { content: "نص الرسالة" } }] },
      "Full message": { rich_text: [{ type: "text", text: { content: "نص الرسالة" } }] },
      Type: { select: { name: "تصحيح خطأ" } },
      "Page id": { rich_text: [{ type: "text", text: { content: "L057" } }] },
      "Page title": { rich_text: [{ type: "text", text: { content: "عنوان" } }] },
      "Page link": { url: "https://fiqhnafs.com/#L057" },
      Name: { rich_text: [{ type: "text", text: { content: "اسم" } }] },
      Email: { email: "a@b.co" },
    });
  });

  it("leaves Email out when empty; the bare map links to the site", () => {
    const p = notionProperties({ ...data, email: "", pageId: "", pageTitle: "" }, "https://fiqhnafs.com");
    expect("Email" in p).toBe(false);
    expect(p["Page link"]).toEqual({ url: "https://fiqhnafs.com/" });
    expect(p["Page id"]).toEqual({ rich_text: [] });
  });
});

describe("allowedOrigin", () => {
  it("takes the production domains and this project's Vercel URLs", () => {
    for (const o of ["https://fiqhnafs.com", "https://www.fiqhnafs.com", "https://fiqhnafs.vercel.app", "https://fiqhnafs-xxrecks-projects.vercel.app", "https://fiqhnafs-git-dev-xxrecks-projects.vercel.app", "https://fiqhnafs-abc123-xxrecks-projects.vercel.app"])
      expect(allowedOrigin(o, true), o).toBe(true);
  });

  it("refuses other sites, plain http, and no origin", () => {
    for (const o of ["https://evil.com", "https://fiqhnafs.com.evil.com", "https://notfiqhnafs.vercel.app", "http://fiqhnafs.com", "null", null])
      expect(allowedOrigin(o, true), String(o)).toBe(false);
  });

  it("takes localhost only off Vercel", () => {
    expect(allowedOrigin("http://localhost:3000", false)).toBe(true);
    expect(allowedOrigin("http://localhost:3000", true)).toBe(false);
  });
});

describe("handleFeedback", () => {
  const post = (body: unknown, origin: string | null = "https://fiqhnafs.com", method = "POST") =>
    new Request("https://fiqhnafs.com/api/feedback", { method, headers: { "Content-Type": "application/json", ...(origin ? { Origin: origin } : {}) }, body: method === "POST" ? (typeof body === "string" ? body : JSON.stringify(body)) : undefined });
  let deps: Deps & { createPage: Mock<Deps["createPage"]>; log: Mock<Deps["log"]> };
  beforeEach(() => {
    deps = { createPage: vi.fn<Deps["createPage"]>(async () => {}), now: () => NOW, onVercel: true, log: vi.fn<Deps["log"]>() };
  });

  it("creates the row and answers { ok: true }", async () => {
    const res = await handleFeedback(post(ok), deps);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(res.headers.get("access-control-allow-origin")).toBe("https://fiqhnafs.com");
    expect(deps.createPage).toHaveBeenCalledTimes(1);
    expect(Object.keys(deps.createPage.mock.calls[0][0]).sort()).toEqual([...PROPS].sort());
  });

  it("answers 400 with a code and never the input", async () => {
    const res = await handleFeedback(post({ ...ok, email: "secret-but-bad" }), deps);
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ ok: false, error: "email" });
    expect(text).not.toContain("secret");
    expect(deps.createPage).not.toHaveBeenCalled();
  });

  it("refuses bodies over 8 KB and broken JSON", async () => {
    expect((await handleFeedback(post({ ...ok, pageTitle: "x".repeat(9000) }), deps)).status).toBe(400);
    const big = await handleFeedback(post({ ...ok, pageTitle: "x".repeat(9000) }), deps);
    expect(await big.json()).toEqual({ ok: false, error: "too_large" });
    expect(await (await handleFeedback(post("{not json"), deps)).json()).toEqual({ ok: false, error: "json" });
  });

  it("refuses other origins and a missing origin with 403", async () => {
    expect((await handleFeedback(post(ok, "https://evil.com"), deps)).status).toBe(403);
    const none = await handleFeedback(post(ok, null), deps);
    expect(none.status).toBe(403);
    expect(none.headers.get("access-control-allow-origin")).toBeNull();
    expect(deps.createPage).not.toHaveBeenCalled();
  });

  it("answers the CORS preflight only for allowed origins; other methods get 405", async () => {
    const pre = await handleFeedback(post(null, "https://fiqhnafs-git-dev-xxrecks-projects.vercel.app", "OPTIONS"), deps);
    expect(pre.status).toBe(204);
    expect(pre.headers.get("access-control-allow-methods")).toContain("POST");
    expect((await handleFeedback(post(null, "https://evil.com", "OPTIONS"), deps)).status).toBe(403);
    expect((await handleFeedback(post(null, "https://fiqhnafs.com", "GET"), deps)).status).toBe(405);
  });

  it("turns a Notion failure into 502 and logs its code only", async () => {
    deps.createPage.mockRejectedValueOnce(Object.assign(new Error(`Invalid email: ${ok.email}`), { code: "validation_error" }));
    const res = await handleFeedback(post(ok), deps);
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ ok: false });
    expect(deps.log).toHaveBeenCalledWith("validation_error");
    expect(JSON.stringify(deps.log.mock.calls)).not.toContain(ok.email);
  });

  it("errorCode keeps only a well-formed code", () => {
    expect(errorCode({ code: "object_not_found" })).toBe("object_not_found");
    expect(errorCode({ code: "<script>" })).toBe("unknown");
    expect(errorCode("boom")).toBe("unknown");
  });
});

describe("the Notion request (client mocked)", () => {
  beforeEach(() => create.mockReset());

  it("posts to the data source with exactly the form's properties", async () => {
    create.mockResolvedValueOnce({});
    const res = await handleFeedback(
      new Request("https://fiqhnafs.com/api/feedback", { method: "POST", headers: { Origin: "https://fiqhnafs.com" }, body: JSON.stringify({ ...ok, email: "" }) }),
      { ...notionDeps({ NOTION_TOKEN: "secret_test", VERCEL: "1" }), now: () => NOW, log: () => {} },
    );
    expect(res.status).toBe(200);
    expect(create).toHaveBeenCalledTimes(1);
    const [arg] = create.mock.calls[0];
    expect(Object.keys(arg).sort()).toEqual(["parent", "properties"]);
    expect(arg.parent).toEqual({ type: "data_source_id", data_source_id: NOTION_DATA_SOURCE_ID });
    expect(Object.keys(arg.properties).sort()).toEqual(PROPS.filter((p) => p !== "Email").sort());
    expect(arg.properties.Type).toEqual({ select: { name: "اقتراح" } });
    expect(arg.properties["Page link"]).toEqual({ url: "https://fiqhnafs.com/#L057" });
  });

  it("without NOTION_TOKEN: 502, logged as not_configured, Notion never called", async () => {
    const log = vi.fn<Deps["log"]>();
    const res = await handleFeedback(new Request("https://fiqhnafs.com/api/feedback", { method: "POST", headers: { Origin: "https://fiqhnafs.com" }, body: JSON.stringify(ok) }), {
      ...notionDeps({ VERCEL: "1" }),
      now: () => NOW,
      log,
    });
    expect(res.status).toBe(502);
    expect(log).toHaveBeenCalledWith("not_configured");
    expect(create).not.toHaveBeenCalled();
  });
});
