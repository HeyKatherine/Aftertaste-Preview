// Injected at build time. Only serve files from one complete, verified build.
const files = {"dev/ui/app.mjs": "sha256-/+wqmUK+MlEbOQO9/DgVBtGw/aVr/8ji1uuze9/Yv+c=", "dev/ui/art.mjs": "sha256-UssdEvnR7F4Fq9VwtAsXA2QARsm4jKIYkuhwg4CkAJ8=", "dev/ui/backup.mjs": "sha256-/A7g/s7bvjuGDQU8QbUFb7Bnaba0r15CmpJhTICj5hw=", "dev/ui/batch.mjs": "sha256-90AC2hjdlhYrgZJ9qbUZ1/OVQLAVbcLxysITIva7BY0=", "dev/ui/collect.mjs": "sha256-RzxLtyBO4l7YShLFPDtz8kSyHBiv3rTZwUfT82urhLc=", "dev/ui/collection.mjs": "sha256-mY8XADSXOMmuYPxlWhuzDqgp9DrHMaqX4IkYY/Fhxbg=", "dev/ui/discovery.mjs": "sha256-sZiUbJ2ajmCNLtG/quAmrw4cpTkKhK7soRZK9qHA9rM=", "dev/ui/dot-actions.mjs": "sha256-ps/SxsSzz8P/jXS7SvoT5vZdxBjf38qXIynq7VJ4dIM=", "dev/ui/dot-catalog.mjs": "sha256-cVl2cuJxfu9/1xe9XpBoa9zxdWQsnZBYl6sq0xZJXPM=", "dev/ui/dot-fields.mjs": "sha256-kDr13pYH7hI8qjJXtwx4Xbb99hzND8at0C77VgO4YsE=", "dev/ui/dot.mjs": "sha256-ZpRvGMEyKFTGYPEX+F9eHiiD0WWDD113SR1SaoEn0Ss=", "dev/ui/leaflet/leaflet.css": "sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=", "dev/ui/leaflet/leaflet.js": "sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=", "dev/ui/map.mjs": "sha256-cYPQAjeZVUqEfrFuhr5AHDffLvKJu0X9TQixkZ5ZCWM=", "dev/ui/supplement.mjs": "sha256-qvdpGafRetxAK7pQ0TnX8jyuUcndbIK7CO841WY7i+8=", "dev/ui/ui.css": "sha256-6n472sPtjPxpf55MdcghfwjTIHsPPn2Y1leq7H0QAUw=", "dev/ui/upgrade.mjs": "sha256-o4Yp0AJEYyvoXlUvJ2/iLxPZlASSo00GIg+/PLi1Sw0=", "icons/d2-c-180.png": "sha256-Zsnj42hSNIIPa66wjPjw/e1cTx9KBGR2/r+mZXJwG4k=", "icons/d2-c-192.png": "sha256-r6w9L/JZYS9j4Jn5RaW97oEWMzxkP65O0IePpMwoZEo=", "icons/d2-c-32.png": "sha256-Duy75v5glzAMvHbSFLTmQSGop5DVOvAHbaXXmTGJPLo=", "icons/d2-c-512.png": "sha256-4rIzHcCqxzhNvMbOMzFDTKZSCvosiYiSSnRr5MA5C/I=", "index.html": "sha256-a9KZMiBT8Ael8rhYYiXSX6omCW8AX8F2mojnuKdLOcw=", "js/constants.js": "sha256-N5B4PYdIUyh2ocQ8T4nv39hVltBlwj9Aclno/2nhDOU=", "js/data/backup.mjs": "sha256-RdvuHCRKgWm5isQnpWGc2rfFH0ksoBiP7gGbLkdoa8k=", "js/data/db.mjs": "sha256-rSEHrD1zGfOLWwYC6s0JWI90cnM/k0xOHxYHExVr8jM=", "js/data/migration.mjs": "sha256-NAXTlsb126sZW3UD78ie2qp8FSBKpCf/mgALSE1EBfU=", "js/data/review.mjs": "sha256-NX/dEXtbKFMqLR/xUPyTpCYAtfKh2yQjGPIcMgpEynM=", "js/data/trial.mjs": "sha256-gkt6VamfsnksgGAQ8BW6xawGOMuboES8Gbb3kPRLoFQ=", "js/services/branches.mjs": "sha256-rRjbFmpMmWYhdhlh1Axp+5jez/cmIgi85FbWd6NhRpc=", "js/services/dianping-cities.mjs": "sha256-QvOK+gtRiXJ4pHJZ7aEJvmfFISgLv8q0geLK27uCRAQ=", "js/services/dianping.mjs": "sha256-p/XU2tzt+yxheyElIxPd6vcx3EYlB+YEz1LlK9tKfYQ=", "js/services/discovery.mjs": "sha256-1foS6Pp8D2RfnFuX4MYAV8VjmRbOA6C3uQ0G2i8fZTs=", "js/services/find.mjs": "sha256-EUW5PHaMtcmPtHFN2Ds8SzfOm7D94rgf4UJazdi5udo=", "js/services/locate.mjs": "sha256-0Cvv2myayQGw1VYBCU1CeloO7Z70FsZ09Mj4pqI2C7I=", "js/services/places.mjs": "sha256-1xOF+Pb55sYDyVwFJ7tSPxqnaOUlrgNUOjK9ZyLJax0=", "js/utils.js": "sha256-H+6MjCxOw2YNL+QFxcLQr+9mR3LB0AgfN1tUtizjPnU=", "manifest.json": "sha256-gJx7RDre2x3LEvM8y1Pb4/vzHNMnvqHPptHmOFjIgmc=", "update.html": "sha256-9rcxLi28mRZ5TNlVkjrPUJ+Qzeb7C6CHUlBHK0iSMII="};
const scope = self.registration.scope;
const prefix = 'aftertaste-rc-' + new URL(scope).pathname + ':';
const cacheName = prefix + 'eff4ed4680fcbce9';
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
