/*
 * Service worker of the public site (SPEC §14.3). scripts/build.mjs copies
 * this file to out/sw.js with the three placeholders filled in; it is never
 * registered under `next dev`. The map is one page with hash routing, so
 * offline the precached HTML answers every address.
 */
const VERSION = "__VERSION__";
const PRECACHE = __PRECACHE__;
const CONFIG = __CONFIG__;
const SHELL = `shell-${VERSION}`;
const PDFS = "pdfs";
/* never touched: the videos need a connection, and so do Google's fonts and scripts */
const PASS = ["youtube.com", "youtube-nocookie.com", "ytimg.com", "googlevideo.com", "google.com", "googleapis.com", "gstatic.com", "doubleclick.net"];

const precached = new Set(PRECACHE);

function passes(url) {
  return PASS.some((h) => url.hostname === h || url.hostname.endsWith("." + h));
}
function isPdf(url) {
  return url.pathname.toLowerCase().endsWith(".pdf");
}
function isShell(url) {
  return url.origin === self.location.origin && precached.has(url.pathname);
}

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL).then((cache) =>
      // one missing file must not keep the whole shell from installing
      Promise.all(PRECACHE.map((p) => cache.add(p).catch(() => console.warn("[sw] could not precache", p)))),
    ),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("shell-") && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (e) => {
  if (e.data && e.data.type === "SKIP_WAITING") self.skipWaiting();
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (passes(url)) return;
  if (isPdf(url)) e.respondWith(pdf(req));
  else if (req.mode === "navigate" && url.origin === self.location.origin) e.respondWith(navigate(req));
  else if (isShell(url)) e.respondWith(cacheFirst(req));
});

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (err) => {
        clearTimeout(t);
        reject(err);
      },
    );
  });
}

/* pages: the network first, the precached page after 3 s or offline, and / for any address */
async function navigate(req) {
  try {
    const res = await withTimeout(fetch(req), CONFIG.navTimeoutMs);
    if (res.status < 500) return res;
  } catch {
    /* offline or slow */
  }
  const cache = await caches.open(SHELL);
  return (await cache.match(req, { ignoreSearch: true })) || (await cache.match("/")) || Response.error();
}

/* the app shell: what was cached at install, the network only for a file that is missing */
async function cacheFirst(req) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req, { ignoreSearch: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

/* PDFs, from wherever they live: the network first, kept for offline reading, the oldest forgotten past the cap */
async function pdf(req) {
  const cache = await caches.open(PDFS);
  try {
    const res = await fetch(req);
    if (res.ok || res.type === "opaque") {
      await cache.put(req, res.clone()).catch(() => {});
      await trimPdfCache(cache, CONFIG.pdfCacheMax);
    }
    return res;
  } catch {
    const hit = await cache.match(req);
    if (!hit) return Response.error();
    // reading it again makes it the newest
    await cache.put(req, hit.clone()).catch(() => {});
    return hit;
  }
}

/* Cache keys come back oldest first; `put` moves a key to the end, so this is least-recently-used */
async function trimPdfCache(cache, max) {
  const keys = await cache.keys();
  const extra = keys.length - max;
  for (let i = 0; i < extra; i++) await cache.delete(keys[i]);
  return Math.max(extra, 0);
}

/* for tests/sw.test.ts */
self.__sw = { trimPdfCache, passes, isPdf, isShell, navigate, cacheFirst, pdf, VERSION, SHELL };
