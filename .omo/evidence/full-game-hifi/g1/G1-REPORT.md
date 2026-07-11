# G1 Manifest v2 阶段报告

## 结论

`PASS`。生产设计合同、Manifest v2 schema、分关 pack index、运行时覆盖目录、确定性 Demo 导入器、语义校验器与 8 个二元测试均已建立；最终独立 `gpt-5.6-sol / xhigh` Reviewer 给出无条件 `APPROVE`。

## 关键边界

- `entity` 使用正式运行时命名空间，不把 Demo 帧名提升为玩法主键。
- `duration/eventFrame/hitbox/anchor` 只服务于画面和 QA，不触发伤害、碰撞、冷却或 RNG。
- 所有序列 fallback 最终落到现有 pixel 或 Canvas 路径；像素版默认模式不变。
- 当前 24 帧只是 `reference-prototype`，全部 `productionReady=false`，不计入第一关动作覆盖。
- `game.js/data.js/sprites.js/ui.js/main.js/index.html/sw.js` 在 G1 零改动；正式适配器接线留到 G2。

## 验证摘要

- `node scripts/validate-illustrated-manifest.mjs`：schema/index/pack/catalog 全部 PASS。
- `node --test tests/illustrated-manifest.test.mjs`：8/8 PASS。
- Draft 2020-12 JSON Schema 独立验证 index 与 pack：PASS。
- 导入器重复运行哈希一致；3 个图集 HTTP 200。
- xhigh Reviewer 独立复算 24/24 序列、frame、atlas、fallback 与 30/43/7 catalog：APPROVE。

## G2 放行条件

仅允许制作和接入墓园纵向切片：先建 adapter 与 primitive harness，再验证 `?art=pixel`、`?art=illustrated`、延迟/失败 fallback、固定种子玩法一致性和三档真实浏览器视觉 QA。G2 未通过前仍不得批量制作其余六关。

## 回滚

`git revert <G1-commit>` 可移除 G1 合同与工具；中央玩法文件未改，像素版仍可直接运行。
