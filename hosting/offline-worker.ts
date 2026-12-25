/// <reference lib="webworker" />
import { savedFilm } from "./film";

// The build supplies a closed list of local, public files and a release key.
// User data, proof endpoints and the Convex API are never cached here.
declare const BLACKOUT_BUILD: string;
declare const BLACKOUT_FILES: string[];
const worker = self as unknown as ServiceWorkerGlobalScope;
const root = worker.registration.scope;
const prefix = "blackout:solo:" + root + ":";
const cacheKey = prefix + BLACKOUT_BUILD;
const files = new Set(BLACKOUT_FILES.map((file) => new URL(file, root).href));
const index = new URL("index.html", root).href;
const guide = new URL("guide.html", root).href;
const intro = new URL("film/pay.mp4", root).href;

worker.addEventListener("install", (event) => {
  // No skipWaiting. An existing game can still need the previous release's
  // lazy modules. Keep its worker until the last controlled page closes.
  event.waitUntil(
    (async () => {
      const cache = await caches.open(cacheKey);
      try {
        await cache.addAll(
          [...files].map((url) => new Request(url, { cache: "reload" })),
        );
      } catch (error) {
        await caches.delete(cacheKey);
        throw error;
      }
    })(),
  );
});

worker.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const old = (await caches.keys()).filter(
        (key) => key.startsWith(prefix) && key !== cacheKey,
      );
      await Promise.all(old.map((key) => caches.delete(key)));
      await worker.clients.claim();
    })(),
  );
});
async function saved(url: string) {
  // Match only this known version. Never re-create a cache after opt-out.
  return caches.match(url, { cacheName: cacheKey, ignoreVary: true });
}
async function entry(request: Request, fallback: string) {
  try {
    const result = await fetch(request);
    if (result.ok) return result;
    return (await saved(fallback)) ?? result;
  } catch {
    return (await saved(fallback)) ?? Response.error();
  }
}
worker.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!url.href.startsWith(root)) return;
  if (request.mode === "navigate") {
    url.search = "";
    url.hash = "";
    if (url.href === root || url.href === index)
      event.respondWith(entry(request, index));
    else if (url.href === guide) event.respondWith(entry(request, guide));
    return;
  }
  if (!files.has(url.href) || url.href === index) return;
  event.respondWith(
    saved(url.href).then((cached) => {
      if (!cached) return fetch(request);
      return url.href === intro ? savedFilm(request, cached) : cached;
    }),
  );
});
