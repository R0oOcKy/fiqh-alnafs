/**
 * A small ZIP writer for «تحميل كل التفريغات» (owner, 2026-11-29). Server only.
 * No ZIP64: the archive must stay under 4 GB and 65,535 files, which it checks.
 * File names are stored as UTF-8 (flag bit 11), so Arabic names open correctly.
 */
import { deflateRawSync } from "node:zlib";

export interface ZipEntry {
  name: string;
  bytes: Uint8Array;
}

const TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

export function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const UTF8 = 0x0800;
const MAX = 0xffffffff;

/** Builds the archive in memory. A file is deflated only when that saves at least 3% (PDFs rarely do). */
export function buildZip(entries: ZipEntry[], date = new Date()): Buffer {
  if (entries.length > 0xffff) throw new Error("too many files for one ZIP");
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const seen = new Set<string>();
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;

  for (const e of entries) {
    if (!e.name || /^\/|\\|(^|\/)\.\.(\/|$)/.test(e.name)) throw new Error(`bad file name in ZIP: ${e.name}`);
    if (seen.has(e.name)) throw new Error(`the same file name twice in ZIP: ${e.name}`);
    seen.add(e.name);
    const name = Buffer.from(e.name, "utf8");
    const raw = Buffer.from(e.bytes.buffer, e.bytes.byteOffset, e.bytes.byteLength);
    const packed = deflateRawSync(raw, { level: 6 });
    const deflate = packed.length < raw.length * 0.97;
    const data = deflate ? packed : raw;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(UTF8, 6);
    local.writeUInt16LE(deflate ? 8 : 0, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(20, 4);
    dir.writeUInt16LE(20, 6);
    dir.writeUInt16LE(UTF8, 8);
    dir.writeUInt16LE(deflate ? 8 : 0, 10);
    dir.writeUInt16LE(time, 12);
    dir.writeUInt16LE(day, 14);
    dir.writeUInt32LE(crc, 16);
    dir.writeUInt32LE(data.length, 20);
    dir.writeUInt32LE(raw.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);

    parts.push(local, name, data);
    central.push(dir, name);
    offset += 30 + name.length + data.length;
    if (offset > MAX) throw new Error("the ZIP would be larger than 4 GB");
  }

  const dirSize = central.reduce((s, b) => s + b.length, 0);
  if (offset + dirSize > MAX) throw new Error("the ZIP would be larger than 4 GB");
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(dirSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}
