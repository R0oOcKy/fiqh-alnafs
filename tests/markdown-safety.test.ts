import { describe, expect, it } from "vitest";
import { isSafeUrl, markdownToHtml } from "@/content/markdown";

describe("page text cannot run code in a visitor's browser", () => {
  it("drops raw HTML and scripts", async () => {
    const html = await markdownToHtml("<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>\n\nنص عادي");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("onerror");
    expect(html).toContain("نص عادي");
  });

  it("removes javascript: and data: addresses from links and images, keeping the text", async () => {
    const html = await markdownToHtml("[اضغط](javascript:alert(1)) [ب](JavaScript:alert(1)) [ج](java\tscript:alert(1)) ![صورة](data:text/html,<b>x</b>) [د](vbscript:msgbox)");
    expect(html).not.toMatch(/javascript:|data:|vbscript:/i);
    expect(html).toContain("اضغط");
    expect(html).toContain("<a>اضغط</a>");
  });

  it("keeps ordinary links: web, mail, in-page and relative", async () => {
    const html = await markdownToHtml("[يوتيوب](https://www.youtube.com/watch?v=x) [بريد](mailto:a@b.c) [صفحة](#L057) [ملف](./L057.notes.pdf) [آخر](/maps/fiqh-nafs/)");
    for (const href of ["https://www.youtube.com/watch?v=x", "mailto:a@b.c", "#L057", "./L057.notes.pdf", "/maps/fiqh-nafs/"]) expect(html).toContain(`href="${href}"`);
  });

  it("decides addresses the same way browsers read them", () => {
    expect(isSafeUrl("https://x.y")).toBe(true);
    expect(isSafeUrl("http://x.y")).toBe(true);
    expect(isSafeUrl("tel:+123")).toBe(true);
    expect(isSafeUrl("L057")).toBe(true);
    expect(isSafeUrl("folder/file.pdf")).toBe(true);
    expect(isSafeUrl(" javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("\u0000javascript:alert(1)")).toBe(false);
    expect(isSafeUrl("data:image/png;base64,AAAA")).toBe(false);
    expect(isSafeUrl("file:///etc/passwd")).toBe(false);
  });
});
