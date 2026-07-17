# Changelog

本仓库所有重要变更记录于此。格式参考 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/) 精简版。

## [Unreleased]

### 架构拆分

- `js/game.js`（约 9400 行）按天然边界机械拆分为四个 classic script：核心（G/freshRunState/伤害结算/开局引导/update 主循环）留在 `game.js`，召唤物体系（BaseSummon + 24 个子类 + 合体/献祭/取舍 + summonUlt）移至 `js/game-summons.js`，刷怪/事件/商人/变异/升级宝箱/地形移至 `js/game-director.js`，全部渲染代码移至 `js/game-render.js`。纯逐字移动，零行为变化；`index.html` 按 game.js → game-summons.js → game-director.js → game-render.js 顺序加载，`sw.js` ASSETS 同步收录（缓存版本 ss-v16 → ss-v17）。
- 新增 `tests/helpers/sources.mjs`：按拆分前原始文本顺序把四个文件拼回完整游戏源（`GAME_SOURCE`），基于 `between()`/`indexOf` 标记切片的 12 个测试文件改从拼接源读取，切片断言一字未改。

### 数据清理

- `ENEMY_NAMES` 独立表并入 `ENEMY_DEFS`（每个 def 增加 `name` 字段），`nameOf()` 改读 `ENEMY_DEFS[type].name`，全项目唯一的引用点同步更新。
- 删除死常量 `BOSS_TIME`/`FRENZY_TIME`：二者是假设 900 秒时长的绝对时间戳，与现网按 `stageDuration()-120/-180` 的关相对语义对不上（非 900 秒关卡接上会出错），且全项目零引用。
- `reducedMotionRequested` 去重：删除 `ui.js` IIFE 内的本地副本，统一使用 `game-render.js` 的全局定义（实现逐字相同，加载顺序安全）。
- 魔法数字收敛：`goldMul()` 的 4 个字面量因子提为 `GOLD_MUL_SHOP_PER_LVL`/`GOLD_MUL_PACT_GREED`/`GOLD_MUL_GREED_CURSE`/`GOLD_MUL_INFLATION`（game.js 倍率簇上方）；骷髅随从的 `[8, 8, 12, 16]` 伤害表与 sk_crit/sk_stun/sk_revive 触发概率提为 `SKELETON_DMG_BY_LVL`/`SKELETON_CRIT_CHANCE`/`SKELETON_STUN_CHANCE`/`SKELETON_REVIVE_CHANCE`（game-summons.js 类外）。值均逐字不变。

### 健壮性修复

- localStorage 读取/写入异常兜底：存储不可用时 Save 模块以默认值初始化，写失败静默且只告警一次，不影响局内流程。
- `freshRunState()` 集中管理局内运行态默认值，`startRun` 经它整体重置，消除 G 字面量与逐字段重置漂移导致的跨局状态泄漏。
- FloatingTextCache 增加 LRU 上限，防止长局飘字缓存无限增长。
- Service Worker 更新改为用户确认流：页面提示并经用户接受后才激活新版本并刷新。

### 工程基建

- 统一测试入口 `scripts/test.mjs`（`node --test` 递归跑 `tests/**/*.test.mjs`，退出码透传），本地与 CI 共用同一命令。
- 慢测 SLOW 分级：图集重建/字节校验类测试文件加 `SLOW` 环境变量门控，默认跳过，`SLOW=1` 全量运行（`services.yaml` 新增 `test-slow` 键）。
- 新增 GitHub Actions CI（`.github/workflows/ci.yml`）：语法检查 + 快速套件 + 5177 端口 smoke。
- 新增 `tests/game-core-logic.test.mjs`：vm 切片行为测试覆盖 `evoPairOk` / `arcanaLastStandMul` / `optSig` / `shuffle` / `terrainSlowAt`。
- `docs/w4*`、`docs/w5*` 手工浏览器 QA 脚本归档至 `docs/qa-archive/`（功能已被 node 自动化测试覆盖，保留供参考）。
