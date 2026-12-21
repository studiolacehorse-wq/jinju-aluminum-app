// 서비스 워커: 앱 파일을 저장해 두고 인터넷이 없어도 열리게 한다.
// 앱 파일을 고치면 VERSION 숫자를 올려야 폰에서 새 버전을 받는다.
const VERSION = 'v3';
const CACHE = `jinju-${VERSION}`;
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './css/app.css',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './js/app.js',
  './js/ui.js',
  './js/lib/format.js',
  './js/lib/job.js',
  './js/lib/parse-biz-text.js',
  './js/lib/quote.js',
  './js/lib/tax.js',
  './js/lib/window-calc.js',
  './js/lib/window-svg.js',
  './js/lib/notice.js',
  './js/store/adapters.js',
  './js/store/repo.js',
  './js/views/clients.js',
  './js/views/home.js',
  './js/views/print.js',
  './js/views/quotes.js',
  './js/views/settings.js',
  './js/views/tax.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('jinju-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // 같은 사이트 파일: 인터넷이 되면 새로 받고(저장해 둠), 안 되면 저장본
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((r) => r || caches.match('./index.html'))),
    );
    return;
  }

  // 글꼴(Pretendard) 같은 바깥 파일: 저장본 먼저, 없으면 받아서 저장
  if (/cdn\.jsdelivr\.net/.test(url.host)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
  }
});
