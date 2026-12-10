import { describe, expect, it } from "vitest";
import { buildZip, crc32 } from "@/content/zip";
import { readZip } from "./readZip";

describe("ZIP writer", () => {
  it("computes the standard CRC-32", () => {
    expect(crc32(new TextEncoder().encode("123456789"))).toBe(0xcbf43926);
    expect(crc32(new Uint8Array())).toBe(0);
  });

  it("keeps Arabic names and the files' bytes, deflating only what shrinks", () => {
    const text = new TextEncoder().encode("نص يتكرر ".repeat(400));
    const noise = new Uint8Array(2000).map((_, i) => (i * 7919 + ((i * i) % 251)) % 256);
    const zip = buildZip(
      [
        { name: "فقه النفس - التفريغ/فقه النفس 047 - المسخّرات والنعم 03.pdf", bytes: text },
        { name: "فقه النفس - التفريغ/b.pdf", bytes: noise },
        { name: "empty.pdf", bytes: new Uint8Array() },
      ],
      new Date(2026, 10, 29, 12, 30, 10),
    );
    const files = readZip(zip);
    expect(files.map((f) => f.name)).toEqual(["فقه النفس - التفريغ/فقه النفس 047 - المسخّرات والنعم 03.pdf", "فقه النفس - التفريغ/b.pdf", "empty.pdf"]);
    expect(files.every((f) => f.utf8)).toBe(true);
    expect(Buffer.compare(files[0].bytes, Buffer.from(text))).toBe(0);
    expect(Buffer.compare(files[1].bytes, Buffer.from(noise))).toBe(0);
    expect(files.map((f) => f.method)).toEqual([8, 0, 0]);
    expect(zip.length).toBeLessThan(text.length);
  });

  it("refuses a name used twice and a name that leaves the folder", () => {
    const b = new Uint8Array([1]);
    expect(() => buildZip([{ name: "a.pdf", bytes: b }, { name: "a.pdf", bytes: b }])).toThrow(/twice/);
    expect(() => buildZip([{ name: "../a.pdf", bytes: b }])).toThrow(/bad file name/);
    expect(() => buildZip([{ name: "/a.pdf", bytes: b }])).toThrow(/bad file name/);
  });

  it("writes an empty archive", () => {
    expect(readZip(buildZip([]))).toEqual([]);
  });
});
