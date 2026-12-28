// 인터넷 없이 열기와 업데이트. 새 버전은 사용자가 업데이트를 누를 때까지 기다린다.
const VERSION = '1.1.0';
const CACHE = `workout-${VERSION}`;
const FILES = [
  'index.html', 'style.css', 'app.js', 'store.js', 'device.js', 'version.js', 'manifest.webmanifest',
  'core/defaults.js', 'core/progression.js', 'core/report.js', 'core/schedule.js', 'core/session.js', 'core/state.js', 'core/summary.js',
  'ui/calendar.js', 'ui/dom.js', 'ui/records.js', 'ui/routine.js', 'ui/settings.js', 'ui/today.js', 'ui/workout.js',
  'icons/icon-180.png', 'icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name !== CACHE && /^(workout|probe)-/.test(name)) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => { if (event.data === 'update') self.skipWaiting(); });

// 모든 파일을 이 버전의 저장본에서만 꺼내 새 파일과 옛 파일이 섞이지 않게 한다.
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith(self.registration.scope)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = event.request.mode === 'navigate' ? 'index.html' : event.request;
    return (await cache.match(key, { ignoreSearch: true })) || fetch(event.request);
  })());
});
