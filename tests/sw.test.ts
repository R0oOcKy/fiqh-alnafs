import { beforeEach, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { renderSw } from "../scripts/precache.mjs";

/** A Cache that keeps insertion order, as browsers do (keys() oldest first, put() moves a key to the end). */
class FakeCache {
  private entries = new Map<string, Response>();
  async keys() {
    return [...this.entries.keys()].map((u) => new Request(u));
  }
  async match(req: Request | string, opts?: { ignoreSearch?: boolean }) {
    const url = typeof req === "string" ? new URL(req, "https://site.test").href : req.url;
    if (this.entries.has(url)) return this.entries.get(url)!.clone();
    if (opts?.ignoreSearch) {
      const bare = url.split("?")[0];
      for (const [k, v] of this.entries) if (k.split("?")[0] === bare) return v.clone();
    }
    return undefined;
  }
  async put(req: Request | string, res: Response) {
    const url = typeof req === "string" ? new URL(req, "https://site.test").href : req.url;
    this.entries.delete(url);
    this.entries.set(url, res);
  }
  async delete(req: Request | string) {
    const url = typeof req === "string" ? new URL(req, "https://site.test").href : req.url;
    return this.entries.delete(url);
  }
  async add(url: string) {
    await this.put(url, new Response("cached " + new URL(url, "https://site.test").href));
  }
  get size() {
    return this.entries.size;
  }
}

type Sw = {
  trimPdfCache: (cache: FakeCache, max: number) => Promise<number>;
  passes: (u: URL) => boolean;
  isPdf: (u: URL) => boolean;
  isShell: (u: URL) => boolean;
  navigate: (req: Request) => Promise<Response>;
  cacheFirst: (req: Request) => Promise<Response>;
  pdf: (req: Request) => Promise<Response>;
  SHELL: string;
};

const template = fs.readFileSync(path.join(__dirname, "..", "public", "sw.js"), "utf8");
const source = renderSw(template, { version: "test-1", paths: ["/", "/maps/fiqh-nafs/", "/_next/static/chunks/app.js"], config: { navTimeoutMs: 50, pdfCacheMax: 3 } });

let stores: Map<string, FakeCache>;
let fetchImpl: (req: Request) => Promise<Response>;

/** Runs public/sw.js itself against a fake worker scope and returns its helpers. */
function load(): Sw {
  stores = new Map();
  const self: Record<string, unknown> = {
    location: new URL("https://site.test/sw.js"),
    addEventListener: () => {},
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
  };
  const caches = {
    open: async (name: string) => {
      if (!stores.has(name)) stores.set(name, new FakeCache());
      return stores.get(name)!;
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const fn = new Function("self", "caches", "fetch", "console", source + "\nreturn self.__sw;");
  return fn(self, caches, (req: Request) => fetchImpl(req), { warn: () => {} }) as Sw;
}

describe("the service worker", () => {
  let sw: Sw;
  beforeEach(() => {
    sw = load();
    fetchImpl = async () => new Response("from the network", { status: 200 });
  });

  it("keeps 30 PDFs at most and forgets the oldest first", async () => {
    const cache = new FakeCache();
    for (let i = 1; i <= 35; i++) await cache.add(`/pdfs/L${String(i).padStart(3, "0")}.notes.pdf`);
    expect(await sw.trimPdfCache(cache, 30)).toBe(5);
    expect(cache.size).toBe(30);
    expect(await cache.match("/pdfs/L005.notes.pdf")).toBeUndefined();
    expect(await cache.match("/pdfs/L006.notes.pdf")).toBeDefined();
    expect(await cache.match("/pdfs/L035.notes.pdf")).toBeDefined();
    expect(await sw.trimPdfCache(cache, 30)).toBe(0);
  });

  it("re-reading a PDF makes it the newest", async () => {
    // cap of 3 (see config above): A, B, C cached; A read again; D arrives → B goes, not A
    const urls = ["https://pdfs.test/A.pdf", "https://pdfs.test/B.pdf", "https://pdfs.test/C.pdf"];
    for (const u of urls) await sw.pdf(new Request(u));
    await sw.pdf(new Request(urls[0]));
    await sw.pdf(new Request("https://pdfs.test/D.pdf"));
    const cache = stores.get("pdfs")!;
    expect((await cache.keys()).map((r) => r.url)).toEqual(["https://pdfs.test/C.pdf", "https://pdfs.test/A.pdf", "https://pdfs.test/D.pdf"]);
  });

  it("answers a PDF from the cache when the network fails, and nothing when it never had it", async () => {
    await sw.pdf(new Request("https://pdfs.test/A.pdf"));
    fetchImpl = async () => {
      throw new TypeError("offline");
    };
    expect(await (await sw.pdf(new Request("https://pdfs.test/A.pdf"))).text()).toBe("from the network");
    expect((await sw.pdf(new Request("https://pdfs.test/B.pdf"))).type).toBe("error");
  });

  it("leaves the video and Google alone, and knows the shell and PDFs", () => {
    expect(sw.passes(new URL("https://www.youtube-nocookie.com/embed/x"))).toBe(true);
    expect(sw.passes(new URL("https://i.ytimg.com/vi/x/0.jpg"))).toBe(true);
    expect(sw.passes(new URL("https://fonts.gstatic.com/a.woff2"))).toBe(true);
    expect(sw.passes(new URL("https://pub-123.r2.dev/L001.notes.pdf"))).toBe(false);
    expect(sw.isPdf(new URL("https://pub-123.r2.dev/L001.notes.PDF"))).toBe(true);
    expect(sw.isShell(new URL("https://site.test/_next/static/chunks/app.js"))).toBe(true);
    expect(sw.isShell(new URL("https://site.test/opengraph-image.png"))).toBe(false);
    expect(sw.isShell(new URL("https://other.test/_next/static/chunks/app.js"))).toBe(false);
  });

  it("serves a page from the network, and the precached page when offline or slow", async () => {
    const cache = new FakeCache();
    stores.set(sw.SHELL, cache);
    await cache.add("/");
    await cache.add("/maps/fiqh-nafs/");
    expect(await (await sw.navigate(new Request("https://site.test/"))).text()).toBe("from the network");
    fetchImpl = () => new Promise(() => {});
    expect(await (await sw.navigate(new Request("https://site.test/?r=1"))).text()).toBe("cached https://site.test/");
    fetchImpl = async () => {
      throw new TypeError("offline");
    };
    expect(await (await sw.navigate(new Request("https://site.test/maps/fiqh-nafs/"))).text()).toBe("cached https://site.test/maps/fiqh-nafs/");
    // an address that was never exported still opens the app
    expect(await (await sw.navigate(new Request("https://site.test/anything/"))).text()).toBe("cached https://site.test/");
  });

  it("serves the shell from the cache first", async () => {
    const cache = new FakeCache();
    stores.set(sw.SHELL, cache);
    await cache.add("/_next/static/chunks/app.js");
    let fetched = 0;
    fetchImpl = async () => {
      fetched++;
      return new Response("fresh", { status: 200 });
    };
    expect(await (await sw.cacheFirst(new Request("https://site.test/_next/static/chunks/app.js"))).text()).toBe("cached https://site.test/_next/static/chunks/app.js");
    expect(fetched).toBe(0);
    expect(await (await sw.cacheFirst(new Request("https://site.test/_next/static/chunks/other.js"))).text()).toBe("fresh");
    expect(fetched).toBe(1);
  });
});
