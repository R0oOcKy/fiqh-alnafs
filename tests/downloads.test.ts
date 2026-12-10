import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { membersPrint, refreshAllDownloads, refreshDownloads, zipEntryName, zipKey, zipMembers } from "@/content/downloads";
import { loadMap } from "@/content/load";
import { attachmentHeader, r2Config, r2Store, type PdfStore, type PutAs } from "@/content/pdfStore";
import { ContentError } from "@/content/tree";
import { savePdf, removePdf } from "@/content/write";
import { ar } from "@/i18n/ar";
import { readZip } from "./readZip";

const BASE = "https://pub-test.r2.dev";

/** a bucket kept in memory, remembering how each file was stored */
function memoryStore() {
  const files = new Map<string, Uint8Array>();
  const how = new Map<string, PutAs | undefined>();
  let puts = 0;
  const store: PdfStore = {
    owns: (u) => u.startsWith(BASE + "/"),
    put: async (key, bytes, _name, as) => (files.set(key, bytes), how.set(key, as), puts++, `${BASE}/${key}`),
    remove: async (u) => void files.delete(u.slice(BASE.length + 1).split("?")[0]),
  };
  return Object.assign(store, { files, how, puts: () => puts });
}

let root = "";
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "cmm-dl-"));
  await fs.cp(path.join(process.cwd(), "tests", "fixtures", "pdf"), path.join(root, "pdfdemo"), { recursive: true });
});
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});
const pdf = (s = "x") => new TextEncoder().encode(`%PDF-1.4 ${s}`);
const node = (over: Record<string, unknown>) => ({ title: "عنوان", courseNumber: 47, badge: null, aside: false, frontmatter: {}, ...over });

describe("names inside the ZIP", () => {
  it("carry the course's name and the number the site shows, padded so they sort", () => {
    expect(zipEntryName(node({ title: "المسخّرات والنعم 03" }), "فقه النفس")).toBe("فقه النفس 047 - المسخّرات والنعم 03.pdf");
    expect(zipEntryName(node({ courseNumber: 22, badge: "٢١", title: "خطة اليوم والليلة 02" }), "ألف باء التربية")).toBe("ألف باء التربية 021 - خطة اليوم والليلة 02.pdf");
    expect(zipEntryName(node({ badge: "١٢-١٣" }), "ألف باء الزواج")).toBe("ألف باء الزواج 012-13 - عنوان.pdf");
    expect(zipEntryName(node({ badge: "٠٣", frontmatter: { labelPrefix: "كيف أفهم؟ كيف أعقل؟" } }), "ألف باء التربية")).toBe("كيف أفهم؟ كيف أعقل؟ 003 - عنوان.pdf");
  });
  it("leave the number out for an aside and drop characters a file name cannot hold", () => {
    expect(zipEntryName(node({ aside: true, title: "لقاء مفتوح" }), "فقه النفس")).toBe("لقاء مفتوح.pdf");
    expect(zipEntryName(node({ title: 'كيف أعقل 05 | من "الوحي" إلى الإسلام / ج1' }), "فقه النفس")).toBe("فقه النفس 047 - كيف أعقل 05 من الوحي إلى الإسلام ج1.pdf");
    expect(zipEntryName(node({ title: "ط".repeat(300) }), "فقه النفس").length).toBeLessThanOrEqual(114);
    expect(zipEntryName(node({ title: "الحقوق والواجبات." }), "فقه النفس")).toBe("فقه النفس 047 - الحقوق والواجبات.pdf");
  });
  it("list a map's lectures that have the file, in course order, each name once", async () => {
    const map = await loadMap("pdfdemo", root);
    expect(zipMembers(map, "notes").map((m) => [m.id, m.file])).toEqual([
      ["L001", "L001.notes.pdf"],
      ["L002", "L002.notes.pdf"],
    ]);
    expect(zipMembers(map, "slides").map((m) => m.id)).toEqual(["L001"]);
    map.nodes.L002.title = map.nodes.L001.title;
    map.nodes.L002.courseNumber = 1;
    const names = zipMembers(map, "notes").map((m) => m.name);
    expect(new Set(names).size).toBe(2);
    expect(names[1]).toMatch(/ \(L002\)\.pdf$/);
  });
});

describe("«تحميل الكل»", () => {
  it("builds one ZIP per kind, records it, and leaves it alone while nothing changed", async () => {
    const store = memoryStore();
    const first = await refreshDownloads("pdfdemo", { root, store });
    expect(first.map((r) => [r.kind, r.status, r.files])).toEqual([
      ["notes", "built", 2],
      ["slides", "built", 1],
    ]);
    const map = await loadMap("pdfdemo", root);
    const notes = map.downloads!.notes!;
    expect(notes.url).toBe(`${BASE}/pdfdemo/all.notes.zip?v=${notes.print.slice(0, 8)}`);
    expect(notes.files).toBe(2);
    expect(notes.bytes).toBe(store.files.get(zipKey("pdfdemo", "notes"))!.length);
    expect(notes.print).toBe(membersPrint(ar.downloads.folder(map.title, "notes"), zipMembers(map, "notes")));
    expect(store.how.get("pdfdemo/all.notes.zip")).toEqual({ contentType: "application/zip", saveAs: "خريطة تجريبية للملفات - التفريغ.zip", cacheControl: "no-cache" });

    const inside = readZip(Buffer.from(store.files.get("pdfdemo/all.notes.zip")!));
    expect(inside.map((f) => f.name)).toEqual([
      "خريطة تجريبية للملفات - التفريغ/خريطة تجريبية للملفات 001 - مجلس فيه ملاحظات وشرائح.pdf",
      "خريطة تجريبية للملفات - التفريغ/خريطة تجريبية للملفات 002 - مجلس فيه ملاحظات فقط.pdf",
    ]);
    expect(Buffer.compare(inside[0].bytes, await fs.readFile(path.join(root, "pdfdemo", "pdfs", "L001.notes.pdf")))).toBe(0);

    const again = await refreshDownloads("pdfdemo", { root, store });
    expect(again.map((r) => r.status)).toEqual(["same", "same"]);
    expect(store.puts()).toBe(2);
  });

  it("rebuilds only the kind whose list changed, reading the store's PDFs from their address", async () => {
    const store = memoryStore();
    await refreshDownloads("pdfdemo", { root, store });
    const url = await savePdf("pdfdemo", "L003", "notes", pdf("three"), root, store);
    const asked: string[] = [];
    const fetchBytes = async (u: string) => (asked.push(u), store.files.get(u.slice(BASE.length + 1))!);
    const r = await refreshDownloads("pdfdemo", { root, store, fetchBytes });
    expect(r.map((x) => [x.kind, x.status, x.files])).toEqual([
      ["notes", "built", 3],
      ["slides", "same", 1],
    ]);
    expect(asked).toEqual([url]);
    const inside = readZip(Buffer.from(store.files.get("pdfdemo/all.notes.zip")!));
    expect(inside).toHaveLength(3);
    expect(inside[2].bytes.toString()).toBe("%PDF-1.4 three");
  });

  it("removes a ZIP when its last file goes", async () => {
    const store = memoryStore();
    await refreshDownloads("pdfdemo", { root, store });
    await removePdf("pdfdemo", "L001", "slides", root, store);
    const r = await refreshDownloads("pdfdemo", { root, store });
    expect(r.map((x) => [x.kind, x.status])).toEqual([
      ["notes", "same"],
      ["slides", "removed"],
    ]);
    expect(store.files.has("pdfdemo/all.slides.zip")).toBe(false);
    expect(Object.keys((await loadMap("pdfdemo", root)).downloads!)).toEqual(["notes"]);
  });

  it("keeps the previous ZIP and record when a file cannot be read, and still does the other kind", async () => {
    const store = memoryStore();
    await refreshDownloads("pdfdemo", { root, store });
    const before = (await loadMap("pdfdemo", root)).downloads!;
    const kept = store.files.get("pdfdemo/all.notes.zip");
    await savePdf("pdfdemo", "L003", "notes", pdf(), root, store);
    await savePdf("pdfdemo", "L003", "slides", pdf(), root, store);
    const fetchBytes = async (u: string) => {
      if (u.includes(".notes.")) throw new Error("offline");
      return store.files.get(u.slice(BASE.length + 1))!;
    };
    const r = await refreshDownloads("pdfdemo", { root, store, fetchBytes });
    expect(r.map((x) => [x.kind, x.status])).toEqual([
      ["notes", "failed"],
      ["slides", "built"],
    ]);
    expect(r[0].error).toMatch(/offline/);
    const after = (await loadMap("pdfdemo", root)).downloads!;
    expect(after.notes).toEqual(before.notes);
    expect(after.slides!.files).toBe(2);
    expect(store.files.get("pdfdemo/all.notes.zip")).toBe(kept);
  });

  it("refuses a file that is not a PDF (an error page, say)", async () => {
    const store = memoryStore();
    await savePdf("pdfdemo", "L003", "notes", pdf(), root, store);
    const r = await refreshDownloads("pdfdemo", { root, store, fetchBytes: async () => new TextEncoder().encode("<html>404</html>") });
    expect(r[0]).toMatchObject({ kind: "notes", status: "failed" });
    expect(r[0].error).toMatch(/not a PDF/);
  });

  it("does nothing without a store, and covers every map when asked for all", async () => {
    expect(await refreshDownloads("pdfdemo", { root, store: null })).toEqual([]);
    await expect(fs.access(path.join(root, "pdfdemo", "downloads.json"))).rejects.toThrow();
    const store = memoryStore();
    const all = await refreshAllDownloads({ root, store });
    expect(all.map((r) => `${r.map}/${r.kind}/${r.status}`)).toEqual(["pdfdemo/notes/built", "pdfdemo/slides/built"]);
  });

  it("fails the load loudly when downloads.json is malformed", async () => {
    await fs.writeFile(path.join(root, "pdfdemo", "downloads.json"), JSON.stringify({ notes: { url: "http://x/a.zip", bytes: 1, files: 1, print: "p" } }));
    await expect(loadMap("pdfdemo", root)).rejects.toThrow(ContentError);
    await fs.writeFile(path.join(root, "pdfdemo", "downloads.json"), "{");
    await expect(loadMap("pdfdemo", root)).rejects.toThrow(/not valid JSON/);
  });
});

describe("the store, for a ZIP", () => {
  it("uploads it as a download with its Arabic name and no long caching", async () => {
    const sent: unknown[] = [];
    const client = { send: async (cmd: unknown) => (sent.push(cmd), {}) };
    const env = { R2_ACCOUNT_ID: "acc", R2_ACCESS_KEY_ID: "key", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "b", R2_PUBLIC_URL: BASE };
    const store = r2Store(r2Config(env)!, client as never);
    const url = await store.put("fiqh-nafs/all.notes.zip", new Uint8Array([1]), "fiqh-nafs-notes.zip", { contentType: "application/zip", saveAs: "فقه النفس - التفريغ.zip", cacheControl: "no-cache" });
    expect(url).toBe(`${BASE}/fiqh-nafs/all.notes.zip`);
    const input = (sent[0] as PutObjectCommand).input;
    expect(input).toMatchObject({ Key: "fiqh-nafs/all.notes.zip", ContentType: "application/zip", CacheControl: "no-cache" });
    expect(input.ContentDisposition).toBe(`attachment; filename="fiqh-nafs-notes.zip"; filename*=UTF-8''${encodeURIComponent("فقه النفس - التفريغ.zip")}`);
    expect(/^[\x20-\x7e]+$/.test(input.ContentDisposition!)).toBe(true);
    // the version tag on the recorded address is not part of the key
    await store.remove(`${url}?v=abcd1234`);
    expect((sent[1] as { input: { Key: string } }).input.Key).toBe("fiqh-nafs/all.notes.zip");
  });
  it("escapes what RFC 5987 does not allow bare", () => {
    expect(attachmentHeader('a"b.zip', "اسم (1)'*.zip")).toBe(`attachment; filename="a_b.zip"; filename*=UTF-8''${encodeURIComponent("اسم ")}%281%29%27%2A.zip`);
  });
});
