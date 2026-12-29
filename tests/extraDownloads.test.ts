import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXTRA_DOWNLOADS } from "@/content/extraDownloads";
import { ar } from "@/i18n/ar";

describe("extra downloads", () => {
  for (const [map, list] of Object.entries(EXTRA_DOWNLOADS)) {
    for (const x of list) {
      it(`${map}/${x.key}: the file ships with the site and its recorded size matches`, () => {
        const file = path.join(process.cwd(), "public", x.href);
        expect(fs.statSync(file).size).toBe(x.bytes);
        const head = fs.readFileSync(file).subarray(0, 5).toString("latin1");
        expect(head).toBe("%PDF-");
        expect(ar.downloads.extra[x.key]?.label).toBeTruthy();
        expect(x.saveAs.endsWith(".pdf")).toBe(true);
      });
    }
  }
});
