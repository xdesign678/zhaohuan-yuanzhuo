import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

// PWA 更新流契约：新 SW 下载完成后不立即接管，页面提示用户刷新，
// 用户确认 → postMessage skipWaiting → controllerchange → 刷新一次。
// 防止旧页面内存与新版本资源混用。

const SW = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const MAIN = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const STYLE = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing ${start}`);
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

test('service worker activates a new version only when the page accepts it', () => {
  const install = between(SW, "self.addEventListener('install'", "self.addEventListener('message'");
  assert.doesNotMatch(install, /skipWaiting/, 'install must not skip waiting on its own');
  assert.match(SW, /e\.data === 'skipWaiting'\) self\.skipWaiting\(\)/);
  assert.match(SW, /caches\.delete/, 'stale caches are still cleaned on activate');
});

test('page prompts for updates and reloads only after user acceptance', () => {
  assert.match(MAIN, /reg\.waiting && navigator\.serviceWorker\.controller/);
  assert.match(MAIN, /worker\.state === 'installed' && navigator\.serviceWorker\.controller/);
  assert.match(MAIN, /swUpdateAccepted = true;\s*\n?\s*worker\.postMessage\('skipWaiting'\)/);
  // 首次安装接管（无用户确认）不得触发刷新
  assert.match(MAIN, /!\s*swUpdateAccepted \|\| swReloaded/);
  assert.match(MAIN, /location\.reload\(\)/);
});

test('update toast has an accessible, tappable presentation', () => {
  assert.match(MAIN, /sw-update-toast/);
  assert.match(MAIN, /btn\.type = 'button'/);
  assert.match(STYLE, /\.sw-update-toast button \{[^}]*min-width:48px/);
  assert.match(STYLE, /\.sw-update-toast button:focus-visible/);
});
