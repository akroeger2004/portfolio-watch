/* Portfolio Watch service worker: makes the site installable and usable offline.
   Pages, styles and scripts: network first, cache as fallback. Data files: network first; when
   offline the last copy is served from the cache with an X-Served-From: cache header so the page
   can say so. Third-party content (TradingView, claude.ai) is never cached. */
const CACHE = 'portfolio-watch-v30';
const SHELL = ['./', 'index.html', 'portfolio.html', 'brief.html', 'screener.html', 'map.html', 'market.html', 'calendar.html', 'insiders.html',
  'compare.html', 'stock.html', 'manifest.webmanifest', 'assets/style.css', 'assets/app.js', 'assets/pf.js', 'assets/home.js',
  'assets/screener.js', 'assets/map.js', 'assets/market.js', 'assets/calendar.js', 'assets/insiders.js',
  'assets/compare.js', 'assets/stock.js', 'about.html', 'assets/about.js', 'assets/ux.js', 'assets/intro.js', 'assets/intro.css', 'desk.html', 'assets/desk.css', 'assets/desk.js', 'assets/desk-panels.js', 'assets/desk-views.js', 'assets/desk-overview.js', 'assets/desk-full.js', 'assets/pro.js', 'assets/pro-ui.js', 'assets/live.js', 'assets/hub.js', 'fonts/space-grotesk-400-700.woff2', 'fonts/archivo-black.woff2', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => Promise.all(SHELL.map((url) => cache.add(url).catch(() => {})))));
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});

function fromCache(request) {
  return caches.match(request, { ignoreSearch: true }).then((hit) => {
    if (!hit) return Response.error();
    const headers = new Headers(hit.headers);
    headers.set('X-Served-From', 'cache');
    return hit.blob().then((body) => new Response(body, { status: hit.status, statusText: hit.statusText, headers }));
  });
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  event.respondWith(fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((cache) => cache.put(req, copy)).catch(() => {});
    }
    return res;
  }).catch(() => fromCache(req)));
});
