/* Film Pocket service worker.
   Routes are discovered from the home document. Chunk URLs are parsed from
   each response so the cache never hardcodes a build-specific file list. */
const VERSION = "film-pocket-v14";

const ROUTES = ["/games/survivor", "/games/twinstick", "/games/quest", "/games/scoundrel", "/games/word", "/games/sudoku", "/games/nonogram"];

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
    event.respondWith(networkFirstNavigation(request, url));
    return;
  }

  if (url.pathname.startsWith("/_next/static")) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});

async function precache() {
  const cache = await caches.open(VERSION);
  const routes = new Set(["/", ...ROUTES]);
  const assets = new Set(EXTRA);

  const home = await putUrl(cache, "/");
  harvest(home, routes, assets);

  const seen = new Set(["/"]);
  const pending = [...routes].filter((route) => route !== "/");
  while (pending.length) {
    const route = pending.shift();
    if (!route || seen.has(route)) continue;
    seen.add(route);
    try {
      const html = await putUrl(cache, route);
      const size = routes.size;
      harvest(html, routes, assets);
      if (routes.size !== size) {
        for (const next of routes) {
          if (!seen.has(next)) pending.push(next);
        }
      }
    } catch {
      /* keep installing the routes that did respond */
    }
  }

  await Promise.all(
    [...assets].map(async (asset) => {
      try {
        await putUrl(cache, asset);
      } catch {
        /* optional icon or font */
      }
    }),
  );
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

async function putUrl(cache, url) {
  const response = await fetch(url, {
    cache: "reload",
    redirect: "follow",
    headers: { Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" },
  });
  if (!response.ok) return "";
  const buffer = await response.arrayBuffer();
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("vary");
  await cache.put(url, new Response(buffer, { status: response.status, statusText: response.statusText, headers }));
  const type = headers.get("content-type") || "";
  if (type.includes("text/html") || type.includes("javascript") || type.includes("css")) {
    return new TextDecoder().decode(buffer);
  }
  return "";
}

async function storeResponse(cache, key, response) {
  if (!response || !response.ok) return;
  const buffer = await response.clone().arrayBuffer();
  const headers = new Headers(response.headers);
  headers.delete("content-encoding");
  headers.delete("content-length");
  headers.delete("vary");
  await cache.put(key, new Response(buffer, { status: response.status, statusText: response.statusText, headers }));
}

async function networkFirstNavigation(request, url) {
  const cache = await caches.open(VERSION);
  try {
    const response = await fetch(request);
    if (response.ok) await storeResponse(cache, url.pathname, response.clone());
    return response;
  } catch {
    return (await cache.match(url.pathname)) || (await cache.match("/")) || offlinePage();
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  if (hit) return hit;
  const response = await fetch(request);
  if (response.ok) await storeResponse(cache, request, response.clone());
  return response;
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(VERSION);
  const hit = await cache.match(request);
  const network = fetch(request)
    .then(async (response) => {
      if (response.ok) await storeResponse(cache, request, response.clone());
      return response;
    })
    .catch(() => hit || offlinePage());
  if (hit) return hit;
  return network;
}

async function cacheUrlList(urls) {
  const cache = await caches.open(VERSION);
  await Promise.all(
    urls.map(async (raw) => {
      try {
        const abs = new URL(raw, self.location.origin);
        if (abs.origin !== self.location.origin || abs.pathname === "/sw.js") return;
        const response = await fetch(abs.href, { cache: "reload" });
        if (response.ok) await storeResponse(cache, abs.pathname + abs.search, response);
      } catch {
        /* ignore a single asset */
      }
    }),
  );
}

function offlinePage() {
  return new Response("오프라인입니다. 한 번 온라인으로 연 뒤 다시 시도해 주세요.", {
    status: 503,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
