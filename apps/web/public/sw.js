/* global self, caches, fetch, URL */
/* Lock-in service worker (step 7).
 *
 * What it does:
 * - On install, saves the website's own files (the page, scripts, styles, icons) in a cache.
 *   The build replaces self.__PRECACHE__ below with the exact list of built files and a version.
 * - Page loads ("navigations") try the network first and fall back to the saved page when offline,
 *   so the app opens with no connection.
 * - Built files under /assets/ have a content hash in their name, so they never change: served from
 *   the cache first.
 * - API calls (/api/...) are never touched here. Offline data comes from the app's own saved copy.
 * - When a new version is installed, old caches are deleted.
 */
const PRECACHE = self.__PRECACHE__ || { version: 'dev', files: [] };
const CACHE = `lockin-${PRECACHE.version}`;
const SHELL = '/index.html';

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([SHELL, ...PRECACHE.files]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith('lockin-') && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (req.mode === 'navigate') {
    event.respondWith(fetch(req).catch(() => caches.match(SHELL)));
    return;
  }
  if (url.pathname.startsWith('/assets/') || PRECACHE.files.includes(url.pathname)) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
