// 缓存优先、后台静默更新：弱网也能秒开。
// 新版本下载完成后不立即接管，由页面提示用户刷新；用户确认后页面发来
// skipWaiting 消息才激活，避免旧页面内存与新版本资源混用。
// 发布前运行 node scripts/bump-sw-version.mjs 递增版本号，否则旧缓存不会失效。
const CACHE = 'ss-v18';
const ASSETS = [
  './', './index.html', './style.css', './manifest.json',
  './icon-192.png', './icon-512.png',
  './js/sprites.js', './js/art-frame-cache.js', './js/art-renderer.js', './js/audio.js', './js/data.js', './js/save.js',
  './js/unlocks.js', './js/input.js', './js/game.js', './js/game-summons.js', './js/game-director.js', './js/game-render.js', './js/ui.js', './js/main.js',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
});

// 页面确认更新后才跳过等待（配合 main.js 的更新提示与 controllerchange 刷新）
self.addEventListener('message', e => {
  if (e.data === 'skipWaiting') self.skipWaiting();
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(cached => {
      const fetched = fetch(req).then(res => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || fetched;
    })
  );
});
