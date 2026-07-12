# G2 精确命令登记

## 源表与烘焙

```sh
identify -format '%w %h %[channels] %b\n' assets/illustrated-outline/source-sheets/graveyard/*.png
sha256sum assets/illustrated-outline/source-sheets/graveyard/*.png
node scripts/process-graveyard-assets.mjs
node scripts/build-graveyard-pack.mjs
node --test tests/graveyard-asset-pipeline.test.mjs
```

ImageGen 原图均原样保存在 `assets/illustrated-outline/source-sheets/graveyard/`，生成器原始副本保留在 Goal 对应的 `/root/.codex/generated_images/019f5322-3bd9-7ed2-ba58-6aa433d7b056/`。源表用途与固定格位记录在 `source-manifest.json`；逐表 SHA 与验收结论记录在本目录的 `*-source-qa.md`。

## Manifest 与代码

```sh
node --check scripts/process-graveyard-assets.mjs
node --check scripts/build-graveyard-pack.mjs
node --check scripts/validate-illustrated-manifest.mjs
for f in js/*.js; do node --check "$f" || exit 1; done
node --test tests/browser-qa-evidence.test.mjs tests/art-frame-cache.test.mjs tests/art-renderer.test.mjs tests/illustrated-manifest.test.mjs
node scripts/validate-illustrated-manifest.mjs
```

## 浏览器与性能

```sh
node .omo/evidence/full-game-hifi/g2/browser-qa.cjs
node .omo/evidence/full-game-hifi/g2/browser-qa.cjs --performance-only
```

浏览器脚本启动真实无头 Chromium 与本地 HTTP 服务，覆盖三档视口、双入口、键盘、真实 touch、暂停/继续、重启、Boss 预警、图集阻断回退、700ms 延迟热加载、固定种子 600 步一致性、PWA 离线恢复和 180 敌人 15 秒性能基线。性能夹具用大负值 XP 隔离升级弹窗；失败回退只豁免按 URL 精确识别的主动 atlas 阻断。

## 服务 smoke

```sh
python3 -m http.server 5177 --directory /root/zhaohuan >/tmp/zhaohuan-smoke.log 2>&1 & pid=$!; sleep 1; curl -fsS 'http://127.0.0.1:5177/?art=pixel' >/dev/null; curl -fsS 'http://127.0.0.1:5177/?art=illustrated' >/dev/null; kill $pid 2>/dev/null || true; wait $pid 2>/dev/null || true
```

## 确定性与回滚

```sh
sha256sum assets/illustrated-outline/packs/graveyard.v2.json assets/illustrated-outline/runtime/graveyard/atlases/*.webp > /tmp/g2-hashes-before.txt
node scripts/build-graveyard-pack.mjs
sha256sum assets/illustrated-outline/packs/graveyard.v2.json assets/illustrated-outline/runtime/graveyard/atlases/*.webp > /tmp/g2-hashes-after.txt
diff -u /tmp/g2-hashes-before.txt /tmp/g2-hashes-after.txt
```

即时运行回滚为 `?art=pixel`。提交后代码回滚使用 `git revert <G2提交>`；永久像素基线使用 `git switch --detach pixel-v1-baseline-20260712^{}`。未经授权不 merge master、不 push、不删除标签。
