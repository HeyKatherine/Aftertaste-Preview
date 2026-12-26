// Injected at build time. Only serve files from one complete, verified build.
const files = {"dev/ui/app.mjs": "sha256-WXOlAYBIWemQOVJouSkiApsDHiTDI9W4vZ6WWXrfEOs=", "dev/ui/art.mjs": "sha256-8ovvbefQ97M4J+i8lM4QeMwTLpeVKssjjJcavcIR1mQ=", "dev/ui/backup.mjs": "sha256-3MB9d/GVLMemgHDxDbiEx3Oxvto75tC014ItuFpS/Mw=", "dev/ui/collect.mjs": "sha256-ctqss/8ZcPLfL0muqXAK6xg7jjwH/qbTE18a3/NS7Hs=", "dev/ui/collection.mjs": "sha256-iUQPcNBHJWYP30GJ+YzAdpBYuPLAof3ro9kk6/nttOE=", "dev/ui/leaflet/leaflet.css": "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=", "dev/ui/leaflet/leaflet.js": "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=", "dev/ui/map.mjs": "sha256-E+oI9wV6WKPDBh9IVuj8yu2vUzKAjqzpvZXBhicmNP4=", "dev/ui/supplement.mjs": "sha256-MdlgadYiuiUWB3sQ4ttsiRVgLn0w4O8DyZh7iiYDirc=", "dev/ui/ui.css": "sha256-11LwVpQZYRyBCaS+svwvX9lOjchACdhn+WKIFbxt2ao=", "dev/ui/upgrade.mjs": "sha256-Rt36l9d+iM3kyDhmCThWFcwnlJ+RXtpZVH97RCmvtpM=", "icons/d2-c-180.png": "sha256-Zsnj42hSNIIPa66wjPjw/e1cTx9KBGR2/r+mZXJwG4k=", "icons/d2-c-192.png": "sha256-r6w9L/JZYS9j4Jn5RaW97oEWMzxkP65O0IePpMwoZEo=", "icons/d2-c-32.png": "sha256-Duy75v5glzAMvHbSFLTmQSGop5DVOvAHbaXXmTGJPLo=", "icons/d2-c-512.png": "sha256-4rIzHcCqxzhNvMbOMzFDTKZSCvosiYiSSnRr5MA5C/I=", "index.html": "sha256-a9KZMiBT8Ael8rhYYiXSX6omCW8AX8F2mojnuKdLOcw=", "js/constants.js": "sha256-N5B4PYdIUyh2ocQ8T4nv39hVltBlwj9Aclno/2nhDOU=", "js/data/backup.mjs": "sha256-NJH6oidrLz39VhXYlMl/JOWnX6PAP0GbSlP3kXmlFF0=", "js/data/db.mjs": "sha256-rSEHrD1zGfOLWwYC6s0JWI90cnM/k0xOHxYHExVr8jM=", "js/data/migration.mjs": "sha256-Ib3DoNs9j3SF602TRRTTN0Qd1g92am/uWsKJvTMsOvY=", "js/data/review.mjs": "sha256-NX/dEXtbKFMqLR/xUPyTpCYAtfKh2yQjGPIcMgpEynM=", "js/data/trial.mjs": "sha256-outuuyyW4XC6gf+zdkcE+vHb52OWRh4OlziRXM6hUbU=", "js/services/branches.mjs": "sha256-+C3UWaGq4Ys1EWY32qKZznoVpJlKm+RZ5rtP87nzs94=", "js/services/dianping.mjs": "sha256-QaASMhKWyuUTuelRbOYav9PqUL2IAkRxUagQrZMSDUQ=", "js/services/find.mjs": "sha256-hvAekJulJJKvO8NYU387KugKdJY4mu+ybkIRPOw40y0=", "js/services/places.mjs": "sha256-vkyJc1gpw0gkYRLOcALkhnncQH0OcEdoRRh6cQhe21g=", "js/utils.js": "sha256-H+6MjCxOw2YNL+QFxcLQr+9mR3LB0AgfN1tUtizjPnU=", "manifest.json": "sha256-gJx7RDre2x3LEvM8y1Pb4/vzHNMnvqHPptHmOFjIgmc="};
const scope = self.registration.scope;
const prefix = 'aftertaste-rc-' + new URL(scope).pathname + ':';
const cacheName = prefix + '8ff42ed81ced5104';
self.addEventListener('install', event => event.waitUntil((async () => {
  const cache = await caches.open(cacheName);
  await Promise.all(Object.entries(files).map(async ([path, integrity]) => {
    const url = new URL(path, scope);
    const response = await fetch(url, {cache:'no-store', integrity});
    if (!response.ok || response.redirected) throw Error(path);
    await cache.put(url, response);
  }));
  // Let existing windows finish on the old version.
})()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys())
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || !url.href.startsWith(scope)) return;
  url.search = '';
  const path = url.href.slice(scope.length) + (url.pathname.endsWith('/') ? 'index.html' : '');
  if (!Object.hasOwn(files, path)) return;
  event.respondWith(caches.open(cacheName).then(cache =>
    cache.match(new URL(path,scope))).then(hit => hit || fetch(event.request)));
});
