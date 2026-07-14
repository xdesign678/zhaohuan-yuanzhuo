# 墓园关"成熟游戏"升级计划书（绘本粗描边 · 第二阶段）

> 执行者：具备图像生成能力的模型。本文档自包含，默认执行者没有历史对话上下文。
> 仓库：`/root/zhaohuan`，分支 `feat/illustrated-outline-hifi`。
> 总纲与红线：仓库根目录 `DESIGN.md`（本计划的任何条目与其冲突时，先修订 DESIGN.md 再动代码）。

## 0. 决策记录（用户已拍板）

| 决策 | 结论 |
|---|---|
| 范围 | 只做墓园关，做到"成熟游戏"水平并通过验收后，再复制流程到其余 6 关 |
| 动画帧数 | 混合档：玩家 / 3 召唤物 / Boss 用 6 帧核心动作；11 种普通敌人用 4 帧 |
| 特效 | 招牌特效及全部攻击主体（投射物、命中、元素爆发、火墙、地面池）换位图翻页；危险预警、范围细边界、阴影、轨迹等仍程序绘制 |
| 入口 | 保持 `?art=illustrated` 参数切换，本期不改默认画风 |
| 共享召唤物扩展 | 用户于 2026-07-14 明确要求补齐三波共 27 个非初始召唤物的双 4×4 动作表，并完成正式接入；生产目标采用独立 `shared` pack，与当前关卡 pack 共同按需加载，不复制进各关卡包 |
| Stage 7 攻击反馈 | 用户于 2026-07-14 明确要求重生死亡魂火和现有 FX，并为火墙等所有仍使用旧像素/Canvas 主体的攻击补齐正式素材；同时按素材脚点修正悬浮阴影。继续沿用 Luna 高思考子代理逐张整表生成。 |

## 1. 背景诊断（为什么现在像半成品）

1. `assets/illustrated-outline/packs/graveyard.v2.json` 里 127 条动画有 121 条只有 1 帧：每个动作只是一张静态姿势图。
2. `js/art-renderer.js` 的 `singleFrameMotion()` 只对 `summon:*` 生效：玩家和敌人连程序化晃动都没有，纯静止贴图滑行。
3. `pickFrame()` 用全局 `performance.now()` 取模选帧：没有每实体独立时钟，攻击不会从第 0 帧播，同类怪动作完全同步。
4. 场景密度远低于 demo（`docs/combat-art-demos/illustrated-outline-hifi/`）：地标稀疏、无地面贴花层，大面积平铺重复。
5. 分级参数比 DESIGN 合同亮：代码里 grade `0.16`、darkness `*0.86`、vignette 复合超 `0.20`，合同是 `0.12 / 0.72 / 0.20`。
6. 法术、火焰、命中仍是程序圆圈 + 径向光晕，和高质量位图角色不匹配。

已知代码评审遗留（必须先修，见阶段 0）：
- P2-1：`js/game.js:7251/7298/7312/7384` 附近的氛围参数与 DESIGN §9 合同值不一致。
- P2-2：`js/ui.js:13-15` 的 `spriteURL()` 只判断 `artMode==='illustrated'`，未要求 `artState==='ready'`，loading/failed 时 HUD 图标不回退像素。

## 2. 不可破坏的红线（摘自 DESIGN.md，执行前重读原文）

- 位图只承载角色/敌人/Boss/道具/地面；程序 Canvas 只画阴影、危险圈、轨迹、轻量粒子、命中反馈与 HUD。危险预警（DangerTelegraph）永远保持程序绘制，且层级永远在友方特效之上、角色轮廓之下。
- 动画 `duration` 只决定画面；伤害、碰撞、冷却、RNG 仍由 `game.js` 决定；`eventFrame` 只对齐表现。
- 帧缓存合同（物理足迹、8px 桶、256 项真 LRU、失效时机）不得改动语义；如需扩容必须先改 DESIGN.md 并补测试。
- 素材失败必须安全回像素版，不黑屏；`data-art-mode` / `data-art-state` 发布规则不变。
- 分关包只加载 `shared + 当前关`；新增图集一律不进 `sw.js` 的 PWA 安装预缓存列表。
- 本期涉及两处合同修订（先改 DESIGN.md §9 再实现）：
  1. 道具库从固定 5 种扩为本计划 §4.3 的清单；
  2. 规范视图地标可见数从"约 5–8 个"上调为"约 10–16 个"，并新增贴花层描述。

## 3. 素材生成总规范（所有 sheet 通用）

沿用 `assets/illustrated-outline/source-sheets/graveyard/ASSET-SPEC.md`，要点：

- 洋红 `#ff00ff` 纯背景、严格网格、格间零重叠零文字零投影；3/4 俯视、底部中心脚点、暖黑粗轮廓 `#151611`、手绘版画纹理、左上光源；调色板严格用 DESIGN §2 token。
- 原图为不小于 1024×1024 的方图；处理管线 Lanczos 归一 1024×1024 后按网格裁切（4x4=256px 格、3x3=341px 格、2x2=512px 格均已支持或按 §6.1 扩展）。
- **动画帧表新增三条硬规则**：
  1. 同一张表内所有格必须是同一角色，装备、配色、体型、朝向（统一朝右）逐格一致，只允许姿势变化；
  2. 相邻帧姿势差异必须是连续动作的自然过渡（生成提示词中逐格描述"第 N 帧：……"）；
  3. 同一动作各帧脚底接地点在格内漂移不得超过 ±4px（管线断言，超限重生成该表）。
- 每张源图必须附带 layout manifest（cell → entity/action/frame 映射），登记进 `source-manifest.json`，处理脚本按 manifest 裁切，不再依赖固定行语义。
- 帧时长建议：move 6f@100ms 循环、idle 4f@200ms 循环、attack 6f 共 420ms（`eventFrame.impact` 放第 4 帧）、hit 2f@120ms、death 6f 共 650ms 单次、telegraph/cast 4f@140ms。

## 4. 素材生产清单（轨道 A，共约 25 张源图 + 30% 返工余量）

### 4.1 高档角色（玩家 + 3 召唤物，每角色 2 张 4x4 表，共 8 张）

角色：`player:default`、`summon:skeleton`、`summon:firesprite`、`summon:wolf`。

召唤物布局（玩家见下）：

| 表 | r1 | r2 | r3 | r4 |
|---|---|---|---|---|
| Sheet A | move f1–f4 | move f5–f6, idle f1–f2 | attack f1–f4 | attack f5–f6, hit f1–f2 |
| Sheet B | death f1–f4 | death f5–f6, idle f3–f4 | spawn f1–f4 | 备用姿势（进化亮点/待机变体） |

玩家无 attack（cast 代替）：Sheet A 的 r3–r4 改为 cast f1–f6 + hit f1–f2；Sheet B 的 r3 改为 cast 收势/胜利姿势。

### 4.2 普通敌人（11 种，每种 1 张 4x4 表，共 11 张）

`bat、zombie、slime、ghost、brute、demon、goblin、archer、bomber、splitter、splitling`

| r1 | r2 | r3 | r4 |
|---|---|---|---|
| idle f1–f2, hit f1, 备用 | move f1–f4 | attack f1–f4 | death f1–f4 |

现有单帧姿势图可作为"第 1 帧参考图"喂给生成提示词，保证新表和旧形象一致。

### 4.3 Boss（2 张 4x4 表）

| 表 | r1 | r2 | r3 | r4 |
|---|---|---|---|---|
| Sheet A | idle f1–f4 | move f1–f4 | attack f1–f4 | attack f5–f6, hit f1–f2 |
| Sheet B | telegraph f1–f4 | cast f1–f4 | death f1–f4 | death f5–f6, phase f1–f2 |

Boss 轮廓必须区别于普通敌人放大版（鹿角首领形象延续现有 boss 单帧）。

### 4.4 环境包（3–4 张）

1. **贴花表**（4x4，256px，1 张）：骨堆×2、颅骨、碎裂石板×2、苔藓斑×2、坟头土×2、枯草丛×2、碎石、树根、水洼、断枝、灰烬圈。纯地面装饰，无碰撞。
2. **大型地标表**（2x2，512px，1 张）：dead_tree 高清版、stone_arch 高清版、断裂雕像、荒井（或绞架树）。
3. **中型道具表**（4x4，256px，1 张）：墓碑×4 变体、铁栅栏×2、棺木、颅骨堆、灯柱、树桩、石堆×2、琥珀晶簇×2、骨灰瓮、路牌。
4. **地砖变体表**（2x2，512px 格，可选 1 张）：4 张新地面变体，与现有 `atlases/reference/floors-atlas.webp` 同色域同笔触，把变体池从 4 扩到 8。

### 4.5 招牌特效翻页表（2 张 4x4，256px）

| 表 | r1 | r2 | r3 | r4 |
|---|---|---|---|---|
| FX-A | 死亡魂火 f1–f4 | 魂火 f5–f6, 出生烟尘 f1–f2 | 命中爆点 f1–f4 | 挥砍弧光 f1–f4 |
| FX-B | 火焰循环 f1–f4 | 火焰 f5–f6, 出生烟尘 f3–f4 | 法术弹（薄荷幽光）f1–f4 | 拾取闪光 f1–f4 |

特效用色限 `--art-fire-*`、`--art-spirit*`、`--art-bone-2`，不得使用危险色 `--art-danger`（危险色专属程序危险预警）。

### 4.6 Stage 7 全攻击特效补齐（新增 5 张 4x4，并重生 4.5 的 2 张）

| 表 | r1 | r2 | r3 | r4 |
|---|---|---|---|---|
| Contact | 重挥砍 f1–f4 | 重命中 f1–f4 | 玩家受击 f1–f4 | 死亡爆散 f1–f4 |
| Projectiles A | 敌方弹 f1–f4 | 蜂针 f1–f4 | 毒液弹 f1–f4 | 岩石弹 f1–f4 |
| Projectiles B | 冰锥 f1–f4 | 刀波 f1–f4 | 圣光弹 f1–f4 | 骨箭 f1–f4 |
| Zones A | 火墙段 f1–f4 | 火池 f1–f4 | 爆炸 f1–f4 | 雷击落点 f1–f4 |
| Zones B | 毒池 f1–f4 | 冰爆 f1–f4 | 圣光爆发 f1–f4 | 毒爆 f1–f4 |

危险预警继续程序绘制；火墙和地面池只保留一圈/一线轻量范围边界。任何一格未通过机器检或目检都整表重生，不做单格拼补。

## 5. 每张表的生成-质检循环（逐表执行，不合格重生成）

1. 生成 → 保存到 `assets/illustrated-outline/source-sheets/graveyard/`，写 layout manifest。
2. 机器检：洋红背景连通可去底、格间无串扰、透明角、主体覆盖率、锚点漂移 ≤±4px。
3. 目检（逐格）：身份一致性、轮廓断裂、相邻帧动作连续性（做"洋葱皮"叠图对比）、与旧形象一致。
4. 任一格不合格 → 整表重生成（允许微调提示词），不得用程序几何或缩放旧图顶替。
5. 通过后跑处理管线入图集，进游戏实测一次再进入下一张表。

## 6. 引擎与集成改造（轨道 B）

### 6.1 管线与 Manifest（先行，阶段 1）

- `scripts/process-graveyard-assets.mjs`：支持按 layout manifest 裁切（cell → entity/action/frame），支持 2x2/512 格；新增锚点漂移断言。
- `assets/illustrated-outline/manifest.v2.schema.json` 已支持多帧 frames + duration + eventFrame，确认 schema 无需破坏性变更；`scripts/build-graveyard-pack.mjs` 生成多帧序列；`validate-illustrated-manifest.mjs` 保持通过。
- 新增 `fx:*` 实体命名空间（如 `fx:soulfire`、`fx:impact`），进 graveyard 包，不进 shared。

### 6.2 动画运行时（核心，阶段 1）

`js/art-renderer.js`：

- **每实体动画时钟**：`draw()` 增加可选 `animKey`（实体唯一 id）与 `actionStart`（动作开始的游戏时间）。循环动作（idle/move）用 `animKey` 哈希做相位偏移，消灭全场同步；单次动作（attack/hit/death/spawn/telegraph/cast）从 f0 播放，播完停在末帧或按调用方要求回 idle。
- `game.js` 侧为玩家、召唤物、敌人补 `actionStart` 记录（状态切换时间戳已有雏形：召唤物 `u.cd` 窗口、`u.state`；统一为 `_actionName/_actionStart` 两个字段，纯表现层，不进存档）。
- **程序化兜底扩展**：`singleFrameMotion()` 去掉 `summon:` 限制，对所有仍是单帧的实体生效（幅度对敌群调低约 60%，避免密集敌潮抖成一片）；多帧序列自动关闭兜底晃动。
- 死亡：`spawnDeath` 改为播放多帧 death 序列 + 叠加 `fx:soulfire` 翻页，结束后短淡出。
- 帧缓存压力验证：多帧后唯一 key 上升，QA 时断言 `stats()` 的 entries ≤256 且命中率 ≥85%；不达标优化"每实体同尺寸桶复用"，不得私改 LRU 容量。

### 6.3 场景质感（阶段 5）

`js/game.js`：

- 氛围参数严格回合同值：grade `0.12`、darkness `*0.72`、vignette 边缘 `0.20`（同时修 P2-1，复合叠加不得超标）。
- 新增贴花层：地面之上、危险预警之下，按 96px 网格哈希撒贴花（确定性、无碰撞、不进存档），性能降级 stage≥2 时减半、stage3 关闭。
- `art-renderer.js` `drawDecor`：道具库扩到 §4.4 清单，密度调至规范视图 10–16 个可见（先改 DESIGN §9）；大型地标保持稀有（每 3–4 屏 1 个）。
- 地砖变体池 4→8（若生成了 4.4-4）。

### 6.4 招牌特效接入（阶段 4）

- 仿 `deathEffects` 增加一个上限 96 的 FX 翻页队列（spawn/draw/回收），消费 `fx:*` 序列。
- 替换点：敌人死亡魂火、召唤物出生烟尘、火灵攻击火焰、近战命中爆点、骷髅挥砍弧光、法术弹贴图、宝箱/圣坛拾取闪光。
- 保留程序绘制：危险圈/扇形、阴影、拖尾轨迹、屏幕震动、hit-stop、HUD。

### 6.5 立即修复项（阶段 0）

- P2-1 氛围参数对齐合同（见 6.3 第一条，可提前单独修）。
- P2-2 `js/ui.js` `spriteURL()` 增加 `artState==='ready'` 判断，否则回像素图标。
- 各补一条回归测试：氛围常量断言、loading/failed 态图标回退断言。

### 6.6 Stage 7 全攻击接入与贴地阴影

- `game.js` 为所有友方/敌方投射物建立 `fx:*` 映射；速度方向只控制素材旋转，不改变轨迹或碰撞。
- 旧 `G.effects` 只保留程序化危险预警、作用范围细边界和辅助轨迹；爆炸、冰爆、圣光、毒爆、重击、死亡魂火等主体消费位图序列。
- 火墙按原线段重复铺设位图段，火池/毒池按原半径缩放并压扁贴地；原伤害半径、tick 和持续时间不变。
- `art-renderer.js` 消费 Manifest anchor，并按角色逻辑尺寸提供接触阴影半径；飞行单位使用更小接触影，玩法碰撞半径不变。

## 7. 执行顺序与阶段验收

| 阶段 | 内容 | 验收门 |
|---|---|---|
| 0 | 修 P2-1、P2-2 + 回归测试；修订 DESIGN.md §9（道具库、密度、贴花层） | `node --test tests/*.mjs` 全绿 |
| 1 | 管线扩展 + 动画时钟 + 程序化兜底扩展（此时无新素材，旧单帧立即受益） | 新增单测：单次播放从 f0、循环相位去同步、兜底覆盖玩家/敌人 |
| 2 | 生成并接入 4 张高档角色（8 表），逐表走 §5 循环 | 游戏内玩家+3 召唤物走/攻/死全部逐帧动画 |
| 3 | 生成并接入 11 张敌人表（按 a/b/c 组分批） | 敌潮无静止滑行个体；帧缓存合同断言通过 |
| 4 | Boss 2 表 + FX 2 表 + 特效接入 | Boss 8 动作齐全；招牌特效全部位图化 |
| 5 | 环境 3–4 表 + 密度/分级/贴花 | 390 宽 edge density ≥0.075、1280 宽 ≥0.045、灰度 SD ≥0.075 |
| 6 | 全量 QA：natural+showcase × 3 视口 × DPR 1/2/3 共 18 张主证据 + 独立视觉 QA + 手机实测 | DESIGN §9 机器门槛全过 + 独立 QA 通过；60Hz 无回退（perf stage 保持 0） |
| 7 | 重生现有 2 张 FX，新增 5 张全攻击 FX；接入投射物/爆发/火墙/地面池；修复接触阴影 | 7 张表逐张机器+目检通过；真实运行截图无旧像素攻击主体、无悬浮感；测试全绿且 perf stage 保持 0 |

每阶段结束：跑 `node --test tests/art-frame-cache.test.mjs tests/art-renderer.test.mjs tests/illustrated-manifest.test.mjs` + `node scripts/validate-illustrated-manifest.mjs`，证据存 `.omo/evidence/full-game-hifi/g2-maturity/`，并按仓库惯例用中文提交信息分阶段 commit。

### 7.1 验收流程约束（防止流程膨胀）

- **验收以用户确认为准**：每阶段结束向用户汇报（做了什么、测试结果、截图路径），用户是唯一审批人。
- **明确不做上一轮的重审计机制**：不搞多轮独立 AI 终审、不引入外部 Reviewer 子代理的 APPROVE 门、不产出 review matrix / RED-GREEN 证据文书之类的审计产物。验证只有三种：跑现有测试、素材表 §5 质检循环、阶段末截图给用户确认。
- 证据只保留最小集：测试输出、pipeline 报告、阶段截图；不为流程本身写额外文档。

## 8. 明确不做（本期范围外）

- 其余 6 关素材、illustrated 设为默认画风、菜单/商店/图鉴/结算换肤、多方向（上下）动作帧、骨骼动画、危险预警位图化、PWA 预缓存策略调整。
- 多轮独立 AI 终审与审计文书（见 §7.1）。
