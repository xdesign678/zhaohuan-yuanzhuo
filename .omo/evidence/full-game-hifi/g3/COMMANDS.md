# G3 精确命令与结果

## Git 与保护边界

```bash
git rev-parse HEAD
git branch --show-current
git rev-parse master
git rev-parse 'pixel-v1-baseline-20260712^{}'
```

结果：最终门禁前 HEAD 为 `f1d0cab8b1651ec8fa80f87fc8fb51eb625d5e8b`；分支为 `feat/illustrated-outline-hifi`；`master` 与基线标签均为 `5429f1808afd545d6c2a70c58ee28edd8d8925b5`。未执行 push、merge、远程修改或未跟踪文件清理。

## 语法、单元与集成门禁

```bash
for f in scripts/art-pipeline/*.mjs scripts/build-illustrated-assets.mjs; do node --check "$f"; done
node --test --test-concurrency=1 \
  tests/art-pipeline/budget.test.mjs \
  tests/art-pipeline/canonical.test.mjs \
  tests/art-pipeline/config.test.mjs \
  tests/art-pipeline/coordinator.test.mjs \
  tests/art-pipeline/image-contract.test.mjs \
  tests/art-pipeline/incremental-build.test.mjs \
  tests/art-pipeline/pixel-validator.test.mjs \
  tests/art-pipeline/project-registry.test.mjs \
  tests/art-pipeline/transaction.test.mjs \
  tests/illustrated-manifest.test.mjs
node scripts/build-illustrated-assets.mjs verify-g2
node scripts/validate-illustrated-manifest.mjs
git diff --check
```

结果：94/94 PASS，0 fail/skip/todo；Manifest schema/index/reference/graveyard/catalog 全部 PASS；G2 固定哈希和 RGBA 聚合哈希 PASS；无 diff whitespace 错误。

## 真实分表增量构建

```bash
node --test --test-concurrency=1 tests/art-pipeline/graveyard-build.test.mjs
```

结果：1/1 PASS，137.8 秒。7 个源表 job + 1 个 assemble job 的 fresh 输出与 normalized G2 runtime 完整树、pack 字节和 RGBA 聚合一致；无变化 8/8 cache hit；只改 heroes 源表仅重建 `sheet-heroes-actions` 与 `assemble-graveyard`；恢复和反序命中原 cache。

## 固定 G2 golden

```bash
node --test --test-concurrency=1 tests/art-pipeline/g2-golden.test.mjs
```

结果：3/3 PASS。fresh 与再次全量重建的规范化完整树等于提交 `69a1ec5` 的固定 golden；当前已提交 G2 文件清单、哈希与 Manifest 一致；一字节漂移被拒绝。总时长 237.2 秒。

## services.yaml

```bash
for f in js/*.js; do node --check "$f" || exit 1; done
python3 -m http.server 5177 --directory /root/zhaohuan >/tmp/zhaohuan-smoke.log 2>&1 & pid=$!; sleep 1; curl -fsS http://127.0.0.1:5177/ >/dev/null; status=$?; kill $pid 2>/dev/null || true; wait $pid 2>/dev/null || true; exit $status
```

结果：test PASS；smoke PASS。

## 浏览器回归

G2 QA 驱动复制到 `/tmp`，仅将仓库根目录、输出目录和端口改为 G3 专用值后执行：

```bash
node /tmp/zhaohuan-g3-browser-qa.cjs
```

结果：PASS。原始 JSON 与截图位于 `browser-regression/`。临时脚本不属于交付物，没有覆盖 G2 证据。

## 回滚

```bash
git revert --no-commit 69a1ec5..HEAD
git commit -m "回滚: 撤销G3动画与图集量产线"
```

已在 `/tmp` 本地 clone 实际执行范围回滚，`git diff --exit-code 69a1ec5 --` PASS，工作树没有新增未跟踪文件。运行时紧急降级仍可直接使用 `?art=pixel`，但它不替代上述源码回滚。
