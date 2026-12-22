// Service worker of the viewer: lets it open without a connection and be installed as an app.
//
// On the published site (GitHub Pages), tools/build-site.mjs fills PRECACHE with the bundled files of app/:
// their names carry a hash of the content, so a copy can never be stale. They are stored when this
// worker installs (the whole viewer works offline after the first visit, also the parts not used yet)
// and answered from the copy, without asking the network; copies of older builds are dropped (except the one
// before, for tabs still open on it). WARM
// lists the other files (page, styles, the Isométrico page, three.js), stored at install when missing.
// Every other file (index.html, start.js, style.css, the Isométrico page…) is asked from the network
// first, always revalidating with the server (a cheap "not modified" answer when unchanged), and a copy is
// kept; without a connection — or when the network takes too long — the copy is used.
// Run from the repository without the build, PRECACHE is empty and every file goes the second way.
// Model files (data/, model/) are never stored: they are large and are read from the device.
const CACHE = "pvs-viewer";
const SLOW = 4000; // ms to wait for the network when a copy exists
const PRECACHE = []; // filled by tools/build-site.mjs (paths relative to this file)
const WARM = []; // the other files of the viewer, also filled by the build: stored at install when missing

const scopeURL = () => new URL(self.registration.scope);
const keyOf = (url) => url.origin + url.pathname; // "?v=..." only breaks the browser's own cache
const hashed = (rel) => rel.startsWith("app/");

self.addEventListener("install", (e) => {
  self.skipWaiting();
  if (!PRECACHE.length && !WARM.length) return;
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    const base = scopeURL();
    await Promise.all([...PRECACHE, ...WARM].map(async (rel) => {
      const url = new URL(rel, base);
      if (await cache.match(keyOf(url))) return;
      const r = await fetch(url.href);
      if (r.ok) await cache.put(keyOf(url), r);
    }));
  })().catch(() => {})); // offline at install: the files are stored as they are used
});

// The bundled files of older builds are dropped, except those of the build before this one: a tab opened
// on it keeps running under this worker (clients.claim) and still asks for its own files when it opens a
// part for the first time (2D view, exports…). They are not on the site any more, only in the copy.
const BUILDS = "__builds__"; // a list in the cache: the PRECACHE of this build and of the one before
self.addEventListener("activate", (e) => e.waitUntil((async () => {
  if (PRECACHE.length) {
    const cache = await caches.open(CACHE);
    const base = scopeURL(), key = new URL(BUILDS, base).href;
    const saved = await cache.match(key).then((r) => (r ? r.json() : null)).catch(() => null);
    const current = JSON.stringify(PRECACHE);
    const builds = saved && Array.isArray(saved.current) ? (JSON.stringify(saved.current) === current ? saved : { current: PRECACHE, previous: saved.current }) : { current: PRECACHE, previous: [] };
    const keep = new Set([...builds.current, ...(builds.previous || [])].map((rel) => keyOf(new URL(rel, base))));
    for (const req of await cache.keys()) {
      const u = new URL(req.url);
      if (u.pathname.startsWith(base.pathname + "app/") && !keep.has(keyOf(u))) await cache.delete(req);
    }
    await cache.put(key, new Response(JSON.stringify(builds), { headers: { "content-type": "application/json" } }));
  }
  await self.clients.claim();
})()));

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const scope = scopeURL();
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
  const rel = url.pathname.slice(scope.pathname.length);
  if (/^(data|model)\//.test(rel) || req.headers.has("range")) return;
  e.respondWith(hashed(rel) ? fromCopy(url) : answer(url));
});

// A content-hashed file: the copy when there is one, else the network (and keep a copy).
async function fromCopy(url) {
  const cache = await caches.open(CACHE);
  const saved = await cache.match(keyOf(url));
  if (saved) return saved;
  const r = await fetch(url.href);
  if (r.ok) cache.put(keyOf(url), r.clone()).catch(() => {});
  return r;
}

async function answer(url) {
  const cache = await caches.open(CACHE);
  const key = keyOf(url);
  const saved = await cache.match(key);
  const fresh = fetch(url.href, { cache: "no-cache" }).then((r) => {
    if (r.ok) cache.put(key, r.clone()).catch(() => {});
    return r;
  });
  if (!saved) return fresh;
  fresh.catch(() => {}); // handled below; avoids an unhandled rejection when the copy wins
  const timeout = new Promise((ok) => setTimeout(() => ok(null), SLOW));
  try {
    const r = await Promise.race([fresh, timeout]);
    return r && r.ok ? r : saved;
  } catch { return saved; }
}
