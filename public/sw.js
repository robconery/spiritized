/* global clients */
/**
 * The floor with no signal (P-030). Its scope is /app/floor, so no other page ever goes through
 * it. It keeps two things on the phone: the last floor page, and the public files that page
 * needs (scripts, styles, fonts, pictures). Everything else, every request that isn't a GET, and
 * every page while there is a connection, goes to the network untouched.
 * src/app/lib/device/pages.ts deletes both caches on sign-out and when the person or company changes.
 */
const PAGE = "proofline-floor-page";
const SHELL = "proofline-floor-shell";
const FLOOR = "/app/floor";
/** With a signal this weak, the kept page is more use than a blank screen. */
const PATIENCE = 10_000;

const HASHED = /^\/_next\/static\//;
const PICTURE = /^\/(illustrations|brand)\/|^\/(favicon|apple-touch-icon|icon-192|icon-512)\.png$/;
const isShell = (url) => url.origin === self.location.origin && (HASHED.test(url.pathname) || PICTURE.test(url.pathname));

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(clients.claim()));

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  const url = new URL(e.request.url);
  if (e.request.mode === "navigate" && url.origin === self.location.origin && (url.pathname === FLOOR || url.pathname.startsWith(`${FLOOR}/`))) e.respondWith(floor(e, url));
  else if (isShell(url)) e.respondWith(shell(e.request, url));
});

self.addEventListener("message", (e) => {
  if (e.data?.type === "keep") e.waitUntil(keep(e.data.stamp, e.data.assets ?? []));
});

/** Network first. The kept page only when the network can't answer. */
async function floor(e, url) {
  const kept = () => caches.match(FLOOR, { cacheName: PAGE });
  const net = fetch(e.request);
  if (url.pathname === FLOOR) e.waitUntil(net.then((res) => store(res.clone())).catch(() => {}));
  try {
    const res = await Promise.race([net, new Promise((_, no) => setTimeout(no, PATIENCE))]);
    return res;
  } catch {
    const page = await kept();
    if (!page) return net.catch(noPage);
    // A tank's own page isn't kept. Its label still leads somewhere useful.
    return url.pathname === FLOOR ? page : Response.redirect(FLOOR, 302);
  }
}

/** Keeps a fresh floor page. A redirect or a refusal means the person is signed out: forget it. */
async function store(res) {
  if (res.type === "opaqueredirect" || res.redirected || res.status === 401 || res.status === 403) return void (await caches.delete(PAGE));
  if (!res.ok || !(res.headers.get("content-type") ?? "").includes("text/html")) return;
  const html = await res.text();
  // A page without its scripts is worse than the older one that has them.
  if (!(await fetchAssets(assetsIn(html))).complete) return;
  await (await caches.open(PAGE)).put(FLOOR, new Response(html, { headers: { "Content-Type": "text/html; charset=utf-8" } }));
}

/** The floor asks for this once it is open: the page it shows, and every public file it loaded. */
async function keep(stamp, assets) {
  const had = await caches.match(FLOOR, { cacheName: PAGE });
  let html = had ? await had.text() : "";
  if (!stamp || !html.includes(stamp)) {
    await store(await fetch(FLOOR, { credentials: "same-origin", cache: "no-store" }));
    html = (await (await caches.match(FLOOR, { cacheName: PAGE }))?.text()) ?? "";
  }
  if (!html) return;
  const { paths: wanted, complete } = await fetchAssets([...assetsIn(html), ...assets, "/favicon.png"]);
  if (!complete) return;
  // Files from older versions of the app go.
  const cache = await caches.open(SHELL);
  for (const req of await cache.keys()) if (!wanted.has(new URL(req.url).pathname)) await cache.delete(req);
}

const assetsIn = (html) => html.match(/\/(?:_next\/static|illustrations|brand)\/[\w./~-]+\.\w+/g) ?? [];

/** Fetches public files not kept yet, and the scripts those scripts import. Returns every path, and whether all came. */
async function fetchAssets(paths) {
  const cache = await caches.open(SHELL);
  const seen = new Set();
  let complete = true;
  let next = paths;
  while (next.length) {
    const found = [];
    await Promise.all(
      next.map(async (p) => {
        const url = new URL(p, self.location.origin);
        if (!isShell(url) || seen.has(url.pathname)) return;
        seen.add(url.pathname);
        try {
          let res = await cache.match(url.pathname);
          if (!res) {
            res = await fetch(url.pathname);
            if (!res.ok) return;
            await cache.put(url.pathname, res.clone());
          }
          if (url.pathname.endsWith(".js")) for (const m of (await res.text()).matchAll(/(?:from|import)\s*["'`]([^"'`]+\.js)["'`]/g)) found.push(new URL(m[1], url).href);
        } catch {
          complete = false; // the next visit tries again
        }
      }),
    );
    next = found;
  }
  return { paths: seen, complete };
}

/** Hashed files never change, so the kept copy is right. Pictures come fresh when there is a connection. */
async function shell(req, url) {
  const cache = await caches.open(SHELL);
  const kept = await cache.match(url.pathname);
  if (kept && HASHED.test(url.pathname)) return kept;
  try {
    const res = await fetch(req);
    if (res.ok && res.status === 200) await cache.put(url.pathname, res.clone());
    return res;
  } catch (err) {
    if (kept) return kept;
    throw err;
  }
}

function noPage() {
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>No connection</title>
<body style="margin:0;min-height:100vh;display:grid;place-content:center;padding:24px;background:#1b1410;color:#f3f1ec;font:17px/1.5 system-ui,sans-serif">
<h1 style="margin:0;font-size:26px">No connection</h1><p style="max-width:32ch">Open the floor once with a signal. After that it opens without one.</p>
<p><a href="${FLOOR}" style="display:inline-block;padding:13px 24px;border-radius:99px;background:#b84d1c;color:#fff;text-decoration:none">Try again</a></p></body></html>`;
  return new Response(html, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
}
