#!/usr/bin/env node
/**
 * Rasterises design/icon/icon.svg (the helix, from the planner) into the PNGs
 * the installable app needs (SPEC §14). Run once with `npm run icons` whenever
 * the artwork changes and commit the PNGs: Vercel builds never run this.
 * The SVG keeps the helix inside the central 80%, so the same picture serves
 * as the maskable icon; the touch icon is opaque and square (iOS rounds it).
 */
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = process.cwd();
const svg = fs.readFileSync(path.join(root, "design", "icon", "icon.svg"));
const dir = path.join(root, "public", "icons");
fs.mkdirSync(dir, { recursive: true });

const outputs = [
  ["icon-192.png", 192],
  ["icon-512.png", 512],
  ["icon-512-maskable.png", 512],
  ["apple-touch-icon.png", 180],
];
for (const [name, size] of outputs) {
  await sharp(svg, { density: 300 }).resize(size, size).flatten({ background: "#1C2227" }).png().toFile(path.join(dir, name));
  console.log(`[icons] ${name} ${size}×${size}`);
}
