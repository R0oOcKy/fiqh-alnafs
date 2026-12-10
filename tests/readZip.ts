import { inflateRawSync } from "node:zlib";
import { expect } from "vitest";
import { crc32 } from "@/content/zip";

/** reads an archive back through its central directory, the way an unzip tool does */
export function readZip(zip: Buffer): { name: string; bytes: Buffer; method: number; utf8: boolean }[] {
  const end = zip.length - 22;
  expect(zip.readUInt32LE(end)).toBe(0x06054b50);
  const count = zip.readUInt16LE(end + 10);
  let p = zip.readUInt32LE(end + 16);
  expect(p + zip.readUInt32LE(end + 12)).toBe(end);
  const out = [];
  for (let i = 0; i < count; i++) {
    expect(zip.readUInt32LE(p)).toBe(0x02014b50);
    const flags = zip.readUInt16LE(p + 8);
    const method = zip.readUInt16LE(p + 10);
    const crc = zip.readUInt32LE(p + 16);
    const packed = zip.readUInt32LE(p + 20);
    const size = zip.readUInt32LE(p + 24);
    const nameLen = zip.readUInt16LE(p + 28);
    const local = zip.readUInt32LE(p + 42);
    const name = zip.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    expect(zip.readUInt32LE(local)).toBe(0x04034b50);
    expect(zip.subarray(local + 30, local + 30 + nameLen).toString("utf8")).toBe(name);
    const start = local + 30 + nameLen + zip.readUInt16LE(local + 28);
    const data = zip.subarray(start, start + packed);
    const bytes = method === 8 ? inflateRawSync(data) : Buffer.from(data);
    expect(bytes.length).toBe(size);
    expect(crc32(bytes)).toBe(crc);
    out.push({ name, bytes, method, utf8: (flags & 0x0800) !== 0 });
    p += 46 + nameLen;
  }
  return out;
}
