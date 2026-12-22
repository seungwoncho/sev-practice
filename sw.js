/* 홈 화면 앱의 '기기에 담아 두기'.
 *
 * · 화면(index.html 등)은 담아 둔 걸 바로 보여 주고, 뒤에서 새 버전을 받아 둡니다.
 *   그래서 앱이 즉시 열리고, 고친 내용은 그다음에 열 때 반영됩니다.
 * · 영상 처리 도구(mediabunny, 약 700KB)도 처음 한 번만 받고 담아 둡니다.
 * · 서버(구글 Apps Script)로 가는 요청은 절대 건드리지 않습니다 — 기록은 늘 최신이어야 하니까요.
 *
 * VERSION 은 앱_만들기.py 가 파일 내용으로 매번 새로 적습니다. 손으로 고치지 마세요.
 */
const VERSION = '420d5a4da5';
const CACHE = 'sev-app-' + VERSION;
const SHELL = ['./', './index.html', './config.js', './manifest.webmanifest',
               './icon-192.png', './icon-512.png', './apple-touch-icon.png', './icon.svg'];
const TOOL = 'https://cdn.jsdelivr.net/npm/mediabunny@1.62.1/dist/bundles/mediabunny.min.mjs';

self.addEventListener('install', function (e) {
  e.waitUntil((async function () {
    const c = await caches.open(CACHE);
    await c.addAll(SHELL);
    /* 도구는 못 받아도 설치는 끝냅니다 — 처음 영상을 올릴 때 다시 받습니다 */
    try {
      const r = await fetch(TOOL, { mode: 'cors' });
      if (r.ok) await c.put(TOOL, r);
    } catch (err) {}
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', function (e) {
  e.waitUntil((async function () {
    const keys = await caches.keys();
    await Promise.all(keys.map(function (k) {
      return (k.indexOf('sev-app-') === 0 && k !== CACHE) ? caches.delete(k) : null;
    }));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', function (e) {
  const req = e.request;
  if (req.method !== 'GET') return;                       // 서버로 보내는 기록은 그대로
  const url = new URL(req.url);

  /* 영상 처리 도구 — 주소가 버전으로 고정돼 있어 담아 둔 걸 그대로 씁니다 */
  if (url.href.indexOf('https://cdn.jsdelivr.net/npm/mediabunny@') === 0) {
    e.respondWith((async function () {
      const hit = await caches.match(TOOL);
      if (hit) return hit;
      const r = await fetch(req);
      if (r.ok) {
        const c = await caches.open(CACHE);
        c.put(TOOL, r.clone());
      }
      return r;
    })());
    return;
  }

  if (url.origin !== self.location.origin) return;        // 구글 서버 등은 건드리지 않음

  /* 앱 화면 — 담아 둔 걸 바로 주고, 뒤에서 새로 받아 둡니다 */
  const key = req.mode === 'navigate' ? './index.html' : req;
  e.respondWith((async function () {
    const c = await caches.open(CACHE);
    const hit = await c.match(key, { ignoreSearch: true });
    const fresh = fetch(req.mode === 'navigate' ? './index.html' : req).then(function (r) {
      if (r && r.ok) c.put(key, r.clone());
      return r;
    }).catch(function () { return null; });
    if (hit) {
      e.waitUntil(fresh);
      return hit;
    }
    const r = await fresh;
    return r || new Response('오프라인입니다. 인터넷에 연결한 뒤 다시 열어 주세요.',
                             { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
  })());
});
