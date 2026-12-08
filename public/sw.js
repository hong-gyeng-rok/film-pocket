/* Film Pocket service worker.
   Routes are discovered from the home document. Chunk URLs are parsed from
   each response so the cache never hardcodes a build-specific file list. */
const VERSION = "film-pocket-v22";

const ROUTES = ["/games/survivor", "/games/twinstick", "/games/quest", "/games/scoundrel", "/games/word", "/games/sudoku", "/games/nonogram", "/games/d20-dungeon"];

const EXTRA = [
  "/favicon.ico",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  "/fonts/Galmuri11.woff2",
  "/fonts/Galmuri11-Bold.woff2",
];

const NAV_REVALIDATE_MS = 60_000;
const lastRevalidated = new Map();

function isStaticAsset(pathname) {
  return (
    pathname.startsWith("/_next/static/") ||
    pathname.startsWith("/fonts/") ||
    pathname.startsWith("/icons/") ||
    pathname === "/favicon.ico"
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  const data = event.data;
  if (!data || data.type !== "CACHE_URLS" || !Array.isArray(data.urls)) return;
  event.waitUntil(cacheUrlList(data.urls));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === "/sw.js") return;

  if (request.mode === "navigate") {
    event.respondWith(cacheFirstNavigation(event, request, url));
    return;
  }

  if (isStaticAsset(url.pathname)) {
    event.respondWith(cacheFirst(event, request));
    return;
  }

  event.respondWith(staleWhileRevalidate(event, request));
});

async function runBatch(items, concurrency, worker) {
  let index = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (index < items.length) {
      const current = items[index++];
      if (current !== undefined) await worker(current);
    }
  });
  await Promise.all(runners);
}

async function precache() {
  const cache = await caches.open(VERSION);
  const routes = new Set(["/", ...ROUTES]);
  const assets = new Set(EXTRA);

  const home = await putUrl(cache, "/", true);
  harvest(home, routes, assets);

  const seen = new Set(["/"]);
  while (true) {
    const batch = [...routes].filter((route) => !seen.has(route));
    if (!batch.length) break;
    for (const route of batch) seen.add(route);
    await runBatch(batch, 6, async (route) => {
      try {
        const html = await putUrl(cache, route, true);
        harvest(html, routes, assets);
      } catch {
        /* keep installing the routes that did respond */
      }
    });
  }

  await cacheMissingAssets(cache, [...assets]);
}

function harvest(html, routes, assets) {
  if (!html) return;
  const attr = /\b(?:src|href)\s*=\s*["']([^"']+)["']/gi;
  const cssUrl = /url\(\s*['"]?([^'")]+)['"]?\s*\)/gi;
  const staticPath = /\/_next\/static\/[A-Za-z0-9._~/-]+/g;
  for (const re of [attr, cssUrl, staticPath]) {
    let match = re.exec(html);
    while (match) {
      remember(match[1] || match[0], routes, assets);
      match = re.exec(html);
    }
  }
}

function remember(raw, routes, assets) {
  if (!raw || raw.startsWith("data:") || raw.startsWith("blob:") || raw.startsWith("#")) return;
  let abs;
  try {
    abs = new URL(raw, self.location.origin);
  } catch {
    return;
  }
  if (abs.origin !== self.location.origin) return;
  if (abs.pathname === "/sw.js") return;
  const path = abs.pathname + abs.search;
  if (abs.pathname.startsWith("/games/")) routes.add(abs.pathname);
  else if (path !== "/") assets.add(path);
}

async function putUrl(cache, url, forceReload = false) {
  const response = await fetch(url, {
    cache: forceReload ? "reload" : "default",
    redirect: "follow",
    headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
  });
  if (!response.ok) return "";
  return storeResponse(cache, url, response, true);
}

async function storeResponse(cache, key, response, returnText = false) {
  if (!response || !response.ok) return "";
  const buffer = await response.arrayBuffer();
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("vary");
  await cache.put(key, new Response(buffer, { status: response.status, statusText: response.statusText, headers }));
  if (!returnText) return "";
  const type = headers.get("content-type") || "";
  if (type.includes("text/html") || type.includes("javascript") || type.includes("css")) {
    return new TextDecoder().decode(buffer);
  }
  return "";
}

async function storeNavigationAndAssets(cache, pathname, response) {
  const html = await storeResponse(cache, pathname, response, true);
  if (!html) return;
  const routes = new Set();
  const assets = new Set();
  harvest(html, routes, assets);
  await cacheMissingAssets(cache, [...assets]);
}

async function revalidateNavigation(cache, pathname, prevEtag) {
  try {
    const headers = new Headers({
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    });
    if (prevEtag) headers.set("If-None-Match", prevEtag);

    const response = await fetch(pathname, { headers, redirect: "follow" });
    if (response.status === 304 || !response.ok) return;

    const nextEtag = response.headers.get("etag");
    if (prevEtag && nextEtag && prevEtag === nextEtag) return;

    await storeNavigationAndAssets(cache, pathname, response);
  } catch {
    /* offline or transient error — keep serving the cached page */
  }
}

async function cacheFirstNavigation(event, request, url) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(url.pathname);
  if (hit) {
    const now = Date.now();
    const prev = lastRevalidated.get(url.pathname) || 0;
    if (now - prev >= NAV_REVALIDATE_MS) {
      lastRevalidated.set(url.pathname, now);
      const prevEtag = hit.headers.get("etag");
      event.waitUntil(revalidateNavigation(cache, url.pathname, prevEtag));
    }
    return hit;
  }

  try {
    const response = await fetch(request);
    if (response.ok) event.waitUntil(storeNavigationAndAssets(cache, url.pathname, response.clone()));
    return response;
  } catch {
    return (await cache.match("/")) || offlinePage();
  }
}

async function cacheFirst(event, request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) event.waitUntil(storeResponse(cache, request, response.clone()));
  return response;
}

async function staleWhileRevalidate(event, request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  const prevEtag = hit?.headers.get("etag") ?? null;
  const update = fetch(request)
    .then(async (response) => {
      if (!response.ok) return response;
      const nextEtag = response.headers.get("etag");
      if (!prevEtag || !nextEtag || prevEtag !== nextEtag) {
        await storeResponse(cache, request, response.clone());
      }
      return response;
    })
    .catch(() => offlinePage());
  if (hit) {
    event.waitUntil(update);
    return hit;
  }
  return update;
}

async function cacheMissingAssets(cache, urls) {
  const unique = [...new Set(urls)];
  await runBatch(unique, 6, async (raw) => {
    try {
      const abs = new URL(raw, self.location.origin);
      if (abs.origin !== self.location.origin || abs.pathname === "/sw.js") return;
      const key = abs.pathname + abs.search;
      if (await cache.match(key)) return;
      const response = await fetch(abs.href, { redirect: "follow" });
      if (response.ok) await storeResponse(cache, key, response);
    } catch {
      /* ignore a single asset */
    }
  });
}

async function cacheUrlList(urls) {
  const cache = await caches.open(VERSION);
  await cacheMissingAssets(cache, urls);
}

function offlinePage() {
  return new Response("오프라인입니다. 한 번 온라인으로 연 뒤 다시 시도해 주세요.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
