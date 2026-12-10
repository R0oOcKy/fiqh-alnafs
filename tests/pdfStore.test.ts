import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DeleteObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { loadMap } from "@/content/load";
import { removePdf, savePdf } from "@/content/write";
import { pdfKey, r2Config, r2Store, type PdfStore } from "@/content/pdfStore";
import { pdfUrl } from "@/lib/pdfUrl";

const BASE = "https://pub-test.r2.dev";
const env = { R2_ACCOUNT_ID: "acc", R2_ACCESS_KEY_ID: "key", R2_SECRET_ACCESS_KEY: "secret", R2_BUCKET: "fiqhnafs-pdfs", R2_PUBLIC_URL: BASE + "/" };

/** an S3 client stand-in that records what was sent */
function fakeClient() {
  const sent: unknown[] = [];
  return { sent, send: async (cmd: unknown) => (sent.push(cmd), {}) } as unknown as { sent: unknown[]; send: (c: unknown) => Promise<object> };
}

/** a bucket kept in memory */
function memoryStore(): PdfStore & { files: Map<string, Uint8Array> } {
  const files = new Map<string, Uint8Array>();
  return {
    files,
    owns: (u) => u.startsWith(BASE + "/"),
    put: async (key, bytes) => (files.set(key, bytes), `${BASE}/${key}`),
    remove: async (u) => void files.delete(u.slice(BASE.length + 1)),
  };
}

let root = "";
beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), "cmm-"));
  await fs.cp(path.join(process.cwd(), "tests", "fixtures", "pdf"), path.join(root, "pdfdemo"), { recursive: true });
});
afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});
const pdf = (s = "x") => new TextEncoder().encode(`%PDF-1.4 ${s}`);

describe("R2 settings", () => {
  it("are off with no variables, complete with all five, an error when half set", () => {
    expect(r2Config({})).toBeNull();
    expect(r2Config(env)).toEqual({ accountId: "acc", accessKeyId: "key", secretAccessKey: "secret", bucket: "fiqhnafs-pdfs", publicUrl: BASE });
    expect(() => r2Config({ R2_BUCKET: "b" })).toThrow(/missing R2_ACCOUNT_ID/);
    expect(() => r2Config({ ...env, R2_PUBLIC_URL: "http://x" })).toThrow(/https/);
  });
});

describe("R2 store", () => {
  it("uploads a PDF with a fresh key and returns its public URL; deletes only its own URLs", async () => {
    const client = fakeClient();
    const store = r2Store(r2Config(env)!, client);
    const key = pdfKey("fiqh-nafs", "L057", "notes", 1_000_000);
    expect(key).toBe("fiqh-nafs/L057.notes.lfls.pdf");
    const url = await store.put(key, pdf(), "L057.notes.pdf");
    expect(url).toBe(`${BASE}/fiqh-nafs/L057.notes.lfls.pdf`);
    const put = client.sent[0] as PutObjectCommand;
    expect(put).toBeInstanceOf(PutObjectCommand);
    expect(put.input).toMatchObject({ Bucket: "fiqhnafs-pdfs", Key: key, ContentType: "application/pdf", ContentDisposition: 'inline; filename="L057.notes.pdf"' });
    expect(store.owns(url)).toBe(true);
    await store.remove("https://elsewhere.example/x.pdf");
    expect(client.sent).toHaveLength(1);
    await store.remove(url);
    expect(client.sent[1]).toBeInstanceOf(DeleteObjectCommand);
    expect((client.sent[1] as DeleteObjectCommand).input).toEqual({ Bucket: "fiqhnafs-pdfs", Key: key });
  });
});

describe("PDFs in the bucket", () => {
  it("records the URL in the page, replaces and removes the bucket file, keeps the other kind", async () => {
    const store = memoryStore();
    const first = await savePdf("pdfdemo", "L003", "notes", pdf("1"), root, store);
    expect(first.startsWith(`${BASE}/pdfdemo/L003.notes.`)).toBe(true);
    let m = await loadMap("pdfdemo", root);
    expect(m.nodes.L003.pdfs).toEqual({ notes: first, slides: null });
    expect(store.files.size).toBe(1);
    // nothing written into the repository folder
    await expect(fs.access(path.join(root, "pdfdemo", "pdfs", "L003.notes.pdf"))).rejects.toThrow();

    await new Promise((r) => setTimeout(r, 2));
    const second = await savePdf("pdfdemo", "L003", "notes", pdf("2"), root, store);
    expect(second).not.toBe(first);
    expect(store.files.size).toBe(1); // the replaced file is gone from the bucket

    await removePdf("pdfdemo", "L003", "notes", root, store);
    m = await loadMap("pdfdemo", root);
    expect(m.nodes.L003.pdfs?.notes).toBeNull();
    expect(store.files.size).toBe(0);
  });

  it("moves a page's old repository file to the bucket on replace", async () => {
    const store = memoryStore();
    // L001 has notes in the fixture's pdfs/ folder
    await fs.access(path.join(root, "pdfdemo", "pdfs", "L001.notes.pdf"));
    const url = await savePdf("pdfdemo", "L001", "notes", pdf(), root, store);
    const m = await loadMap("pdfdemo", root);
    expect(m.nodes.L001.pdfs).toEqual({ notes: url, slides: "L001.slides.pdf" });
    await expect(fs.access(path.join(root, "pdfdemo", "pdfs", "L001.notes.pdf"))).rejects.toThrow();
  });

  it("refuses to remove a bucket file when R2 is not configured", async () => {
    const store = memoryStore();
    await savePdf("pdfdemo", "L003", "slides", pdf(), root, store);
    await expect(removePdf("pdfdemo", "L003", "slides", root, null)).rejects.toThrow(/R2/);
  });

  it("serves bucket URLs as they are and repository files from the site", () => {
    expect(pdfUrl("fiqh-nafs", "L057", "notes", `${BASE}/fiqh-nafs/L057.notes.abc.pdf`)).toBe(`${BASE}/fiqh-nafs/L057.notes.abc.pdf`);
    expect(pdfUrl("fiqh-nafs", "L057", "notes", "L057.notes.pdf")).toBe("/content/maps/fiqh-nafs/pdfs/L057.notes.pdf");
    expect(pdfUrl("fiqh-nafs", "L057", "slides", null)).toBe("/content/maps/fiqh-nafs/pdfs/L057.slides.pdf");
  });
});
