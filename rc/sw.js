// Injected at build time. Only serve files from one complete, verified build.
const files = {"dev/ui/app.mjs": "sha256-NpBc5YrhtwmovOCdEOn98AyjKbayqbdkzfn0ENQjlVo=", "dev/ui/art.mjs": "sha256-UssdEvnR7F4Fq9VwtAsXA2QARsm4jKIYkuhwg4CkAJ8=", "dev/ui/backup.mjs": "sha256-pf2rqk9VPnHbsh1O/1anE9929YZE7S3HSzcG9jz7dpc=", "dev/ui/batch.mjs": "sha256-YllZCYOL/cPUDrMnvH51RKJ6OMj+wHZbtkTGjwacahA=", "dev/ui/collect.mjs": "sha256-WNF0YaURerZGKDO9dAojt+bfaTxi8sBuKcdFo8nawg4=", "dev/ui/collection.mjs": "sha256-mY8XADSXOMmuYPxlWhuzDqgp9DrHMaqX4IkYY/Fhxbg=", "dev/ui/leaflet/leaflet.css": "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=", "dev/ui/leaflet/leaflet.js": "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=", "dev/ui/map.mjs": "sha256-cYPQAjeZVUqEfrFuhr5AHDffLvKJu0X9TQixkZ5ZCWM=", "dev/ui/supplement.mjs": "sha256-Ha5lLKYEQkyqWqx1ylgynxF/zsd+Kd5zG+59+Rc0BD0=", "dev/ui/ui.css": "sha256-WwRDNAhIlv+tnjo45pl9DZYlZ7bptINdTT/PRTq+m+0=", "dev/ui/upgrade.mjs": "sha256-o4Yp0AJEYyvoXlUvJ2/iLxPZlASSo00GIg+/PLi1Sw0=", "icons/d2-c-180.png": "sha256-Zsnj42hSNIIPa66wjPjw/e1cTx9KBGR2/r+mZXJwG4k=", "icons/d2-c-192.png": "sha256-r6w9L/JZYS9j4Jn5RaW97oEWMzxkP65O0IePpMwoZEo=", "icons/d2-c-32.png": "sha256-Duy75v5glzAMvHbSFLTmQSGop5DVOvAHbaXXmTGJPLo=", "icons/d2-c-512.png": "sha256-4rIzHcCqxzhNvMbOMzFDTKZSCvosiYiSSnRr5MA5C/I=", "index.html": "sha256-a9KZMiBT8Ael8rhYYiXSX6omCW8AX8F2mojnuKdLOcw=", "js/constants.js": "sha256-N5B4PYdIUyh2ocQ8T4nv39hVltBlwj9Aclno/2nhDOU=", "js/data/backup.mjs": "sha256-bj4lTsLH+xG85z6b/pYqf9CkqPTvidS5ZlRK0TLRtJE=", "js/data/db.mjs": "sha256-rSEHrD1zGfOLWwYC6s0JWI90cnM/k0xOHxYHExVr8jM=", "js/data/migration.mjs": "sha256-NAXTlsb126sZW3UD78ie2qp8FSBKpCf/mgALSE1EBfU=", "js/data/review.mjs": "sha256-NX/dEXtbKFMqLR/xUPyTpCYAtfKh2yQjGPIcMgpEynM=", "js/data/trial.mjs": "sha256-gkt6VamfsnksgGAQ8BW6xawGOMuboES8Gbb3kPRLoFQ=", "js/services/branches.mjs": "sha256-MfM7jVszAUO90Y0KIqhGQRbaqPqRSiHj3SM3UEU6Z7U=", "js/services/dianping-cities.mjs": "sha256-QvOK+gtRiXJ4pHJZ7aEJvmfFISgLv8q0geLK27uCRAQ=", "js/services/dianping.mjs": "sha256-dmKRYJC8bwshjkV4ZuB0zzPbovGeb+DAifLJTRsEVxM=", "js/services/find.mjs": "sha256-hvAekJulJJKvO8NYU387KugKdJY4mu+ybkIRPOw40y0=", "js/services/locate.mjs": "sha256-zguoZQrLBbrxRkwZShG6ZQtWRpq+9+oZ6r6yCv09NSs=", "js/services/places.mjs": "sha256-+HAxkjJcsRCD1xIyYsxqfjnw7VjBty2cQJx2wtLkKWM=", "js/utils.js": "sha256-H+6MjCxOw2YNL+QFxcLQr+9mR3LB0AgfN1tUtizjPnU=", "manifest.json": "sha256-gJx7RDre2x3LEvM8y1Pb4/vzHNMnvqHPptHmOFjIgmc=", "update.html": "sha256-QeqipIuIgMtKshlBIkDkdzuW4xus6eVnNuVxGXDEYa8="};
const scope = self.registration.scope;
const prefix = 'aftertaste-rc-' + new URL(scope).pathname + ':';
const cacheName = prefix + '958632981bfdb779';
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

self.addEventListener('message', e=>{if(e.data==='activate-rc')e.waitUntil(self.skipWaiting())});
