// The Rust build assigns a new cache name when the web bundle changes.
const CACHE = "plix-__BUNDLE__";
const SHELL = ["/", "/index.html", "/boot.js", "/plix.js", "/plix_bg.wasm",
  "/style.css", "/hls.min.js", "/manifest.webmanifest", "/plix.svg",
  "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) =>
    Promise.all(keys.filter((key) => key.startsWith("plix-") && key !== CACHE)
      .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin || e.request.method !== "GET" ||
      url.pathname.startsWith("/api") || url.pathname === "/health") return;
  const path = e.request.mode === "navigate" ? "/index.html" : url.pathname;
  if (!SHELL.includes(path)) return;
  e.respondWith(caches.open(CACHE).then(async (cache) =>
    (await cache.match(path)) || fetch(e.request)));
});
