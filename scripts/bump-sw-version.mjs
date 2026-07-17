#!/usr/bin/env node
// 发布前运行：node scripts/bump-sw-version.mjs
// 递增 sw.js 的 CACHE 版本号（ss-vN → ss-vN+1）。
// 版本号不变则旧缓存不失效，客户端永远拿不到新资源；递增后客户端会收到更新提示。
import fs from 'node:fs';

const swPath = new URL('../sw.js', import.meta.url);
const source = fs.readFileSync(swPath, 'utf8');
const match = source.match(/const CACHE = 'ss-v(\d+)';/);
if (!match) {
  console.error("sw.js 中未找到 const CACHE = 'ss-vN'; 版本声明");
  process.exit(1);
}
const next = Number(match[1]) + 1;
fs.writeFileSync(swPath, source.replace(match[0], `const CACHE = 'ss-v${next}';`));
console.log(`sw.js 缓存版本：ss-v${match[1]} → ss-v${next}`);
