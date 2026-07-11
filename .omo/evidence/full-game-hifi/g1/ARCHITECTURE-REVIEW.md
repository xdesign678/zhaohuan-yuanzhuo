---

# 《荒庭召唤录》G1 架构审查

审查结论：**有条件通过 G1**。建议采用“Manifest v2 纯资源合同 + 单一独立适配器 + `game.js` 极薄接线 + `sprites.js` 永久兜底”。当前高保真 demo 只能作为美术与图集参考，不能复用其模拟循环：它自建了敌人、召唤物和战斗状态，并实现独立 `spawnEnemy/stepSimulation`，会形成第二套玩法逻辑。[demo.js:17-52](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:17) [demo.js:95-153](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:95) [demo.js:233-363](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:233)

## 1）实体类别与关键标识来源

### 1.1 标识原则

Manifest 的 `entity` 必须来自正式游戏运行时标识，不能直接使用 demo 的 `summoner`、`fire-fox`、`raider-spear` 等概念图帧名。后者只是当前 24 帧图集的局部素材名，与正式游戏的 30 个召唤物、43 个敌人定义不等价。[manifest.json:22-130](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/assets/runtime/manifest.json:22) [process-assets.mjs:19-21](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/process-assets.mjs:19)

| 类别 | Manifest `entity` 来源 | `skin/action/direction` 来源 |
|---|---|---|
| 玩家 | 固定 `player:default`；像素回退键为 `player` | `moving` 决定 `idle/move`，`face` 决定左右方向，`iframes` 只影响闪烁/受击表现。[game.js:4639-4642](/root/zhaohuan/js/game.js:4639) [game.js:7820-7825](/root/zhaohuan/js/game.js:7820) |
| 召唤物 | `summon:${s.key}`；`s.key` 来自 `SUMMON_DEFS` 和 `BaseSummon` | `skin=base/evolved-a/evolved-b` 来自 `evolved/evoForm`；像素回退键来自 `icon/evoIcon/evoBIcon`，不能把这些 sprite 名反过来当玩法实体名。[data.js:10-272](/root/zhaohuan/js/data.js:10) [game.js:1172-1185](/root/zhaohuan/js/game.js:1172) [game.js:1291-1293](/root/zhaohuan/js/game.js:1291) |
| 敌人 | `enemy:${e.type}`；`type` 必须保持 `ENEMY_DEFS` 原键 | 默认图形来自 `e.def.sprite`；`mini/elite/boss/enraged/hit` 是 `skin` 或表现叠层，不应生成新的玩法类型。[data.js:1715-1767](/root/zhaohuan/js/data.js:1715) [game.js:4922-4937](/root/zhaohuan/js/game.js:4922) [game.js:7700-7708](/root/zhaohuan/js/game.js:7700) |
| 关卡/地面 | `floor:${stageKey}`、`terrain:${type}` | 七关键为 `graveyard/lava/ice/swamp/desert/void/abyss`；八种地形为 `rock/lava/mud/portal/ice/quicksand/voidrift/tombstone`。[data.js:1980-2032](/root/zhaohuan/js/data.js:1980) [data.js:2074-2095](/root/zhaohuan/js/data.js:2074) |
| 掉落物/NPC/场景物 | `pickup:${it.type}`、`npc:merchant`、`prop:*` | 正式掉落键包括 `coin/chest/chicken/union_token/soulmark/goldeneggs/bomb/magnet/shrine/cursedshrine`；`merchant`、远古宝匣和墓碑等保持独立实体。[game.js:694-695](/root/zhaohuan/js/game.js:694) [game.js:788-827](/root/zhaohuan/js/game.js:788) [game.js:7596-7640](/root/zhaohuan/js/game.js:7596) |
| 投射物 | `projectile:${pr.kind}` | 已出现 `bee/glob/rock/frost/wave/holy/gold`，无 `kind` 时是默认火球；敌方弹丸单列 `projectile:enemy`。[game.js:1944-1946](/root/zhaohuan/js/game.js:1944) [game.js:2430-2433](/root/zhaohuan/js/game.js:2430) [game.js:7838-7866](/root/zhaohuan/js/game.js:7838) |
| 特效 | `effect:${fx.type}` | 当前包括 `lightning/bolt/slash/boom/freeze/poof/spark/clevel/enova/charm/reapslash/soul/holy/quake/shatter/pillar/flash`；G1 继续使用现有 Canvas 程序绘制，不要求全部图集化。[game.js:7873-8000](/root/zhaohuan/js/game.js:7873) [DESIGN.md:27-31](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/DESIGN.md:27) |

召唤物完整覆盖面为 30 个键：24 个常规召唤物加 6 个 Union；类注册表与数据表已一一对应。[data.js:10-272](/root/zhaohuan/js/data.js:10) [game.js:4048-4064](/root/zhaohuan/js/game.js:4048)

敌人覆盖面为 43 个定义：12 个共享类型、熔岩/冰/毒/沙/虚空各 6 个变体，以及 `boss_abyss`。正式映射必须保留这些原键，分关包只决定素材归属，不能重命名玩法类型。[data.js:1715-1778](/root/zhaohuan/js/data.js:1715)

`js/sprites.js` 当前提供 105 个基础像素定义，并动态加入关卡调色板变体；它已经承担正常、白闪、友方描边与尺寸缓存，应作为不可删除的最终回退层。[sprites.js:1-21](/root/zhaohuan/js/sprites.js:1) [sprites.js:1666-1715](/root/zhaohuan/js/sprites.js:1666) [sprites.js:1723-1763](/root/zhaohuan/js/sprites.js:1723)

## 2）Manifest v2 语义、约束、索引与 Schema

建议分成一个轻量 catalog 和若干 pack；二者由同一个 JSON Schema 的 `$defs` 校验：

```json
{
  "version": 2,
  "pack": {
    "id": "shared",
    "stage": "shared",
    "revision": "content-hash"
  },
  "atlases": {
    "shared-units-high": {
      "src": "shared-units.webp",
      "width": 1024,
      "height": 1024
    }
  },
  "animations": [{
    "entity": "summon:skeleton",
    "skin": "base",
    "action": "idle",
    "direction": "east",
    "qualityTier": "high",
    "eventFrame": { "attack": 1 },
    "fallback": [
      {
        "action": "idle",
        "direction": "east",
        "qualityTier": "low"
      },
      {
        "renderer": "pixel",
        "key": "skeleton"
      }
    ],
    "frames": [{
      "frame": 0,
      "duration": 120,
      "anchor": { "x": 0.5, "y": 1.0 },
      "hitbox": { "x": 0.25, "y": 0.18, "width": 0.5, "height": 0.78 },
      "atlas": "shared-units-high",
      "rect": { "x": 0, "y": 0, "width": 256, "height": 256 }
    }]
  }]
}
```

字段合同：

- `entity`：带命名空间的正式运行时标识，建议正则为 `^(player|summon|enemy|floor|terrain|pickup|npc|prop|projectile|effect):[a-z0-9_]+$`；冒号后保持 `data.js/game.js` 原键。[game.js:4922-4928](/root/zhaohuan/js/game.js:4922) [game.js:1172-1175](/root/zhaohuan/js/game.js:1172)
- `skin`：纯视觉形态，如 `base/evolved-a/evolved-b/elite/mini/enraged`；不得承载 HP、伤害、速度或 AI。正式战斗属性仍由 `ENEMY_DEFS`、`SUMMON_DEFS` 和运行时对象负责。[data.js:1715-1767](/root/zhaohuan/js/data.js:1715) [game.js:4907-4938](/root/zhaohuan/js/game.js:4907)
- `action`：限定 `idle/move/attack/cast/hit/death/spawn`；G1 可只交付 `idle/move/hit`，缺失动作必须显式走 `fallback`。当前正式游戏只有程序化呼吸、弹跳和受击压扁，不能假装已有完整逐帧状态机。[game.js:7704-7708](/root/zhaohuan/js/game.js:7704) [DESIGN.md:48-52](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/DESIGN.md:48)
- `direction`：枚举 `none/n/ne/e/se/s/sw/w/nw`；允许 fallback 指定 `mirrorX`，但镜像必须显式声明。当前运行时主要只有 `face < 0` 的水平翻转。[game.js:7708](/root/zhaohuan/js/game.js:7708) [game.js:7825](/root/zhaohuan/js/game.js:7825)
- `frame`：从 0 开始、连续、同一序列内唯一的整数。
- `duration`：单帧毫秒数，整数且 `> 0`；禁止由它推进战斗时间。
- `anchor`：源帧归一化坐标；底部中心默认 `{x:0.5,y:1}`，延续固定画布和底部中心锚点合同。[DESIGN.md:25-29](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/DESIGN.md:25) [manifest.json:23-39](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/assets/runtime/manifest.json:23)
- `eventFrame`：`事件名 → frame` 的声明式标记；只能对齐声音、拖尾、闪光等表现，**不得触发伤害、生成弹丸或改变状态**。
- `hitbox`：源帧内归一化的视觉占位/对齐框，仅供裁切、遮挡和 QA；正式碰撞继续使用 `ENEMY_DEFS.r`、地形 `r` 和投射物半径。[data.js:1715-1729](/root/zhaohuan/js/data.js:1715) [data.js:2074-2084](/root/zhaohuan/js/data.js:2074)
- `atlas`：引用当前 pack 的 atlas ID；`rect` 必须完整位于 atlas 尺寸内。现有 QA 已把“24 帧全部位于图集边界”作为硬验收项。[QA-REPORT.md:7-12](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/QA-REPORT.md:7)
- `fallback`：有序解析链；所有现有 sprite 实体必须最终落到 `{renderer:"pixel",key:<SPRITE_DEFS键>}`，现有程序化 VFX 可落到 `{renderer:"canvas",key:<现有分支>}`。
- `qualityTier`：枚举 `high/balanced/low`；与现有性能档位映射，但不得改变玩法。建议性能 stage 0→high、1→balanced、2/3→low，仍失败才回像素。[main.js:23-36](/root/zhaohuan/js/main.js:23)

索引必须使用无歧义元组序列化：

```text
sequenceKey = JSON.stringify([entity, skin, action, direction, qualityTier])
frameKey    = JSON.stringify([entity, skin, action, direction, qualityTier, frame])
```

Schema 必须拒绝重复键、帧号断裂、零/负 `duration`、越界 `rect`、不存在的 `eventFrame`、fallback 环、未知 atlas、未知关卡以及没有 `pixel/canvas` 终点的 fallback。

分关 catalog 应只包含：

```text
shared -> shared/pack.v2.json
graveyard -> stages/graveyard/pack.v2.json
lava -> stages/lava/pack.v2.json
...
abyss -> stages/abyss/pack.v2.json
```

运行时只加载 shared 与 `G.stageKey` 对应包；`startRun` 已在生成地面前确定并校验 `stageKey`，这是唯一正确的换包触发点。[game.js:4629-4636](/root/zhaohuan/js/game.js:4629)

## 3）G1 最小文件清单与唯一负责人边界

| 文件 | G1 职责 | 负责人边界 |
|---|---|---|
| `docs/art/manifest-v2.schema.json`（新） | catalog、pack、字段及 fallback 约束 | Manifest 合同负责人；其他人不得私自扩字段 |
| `assets/art/illustrated/manifest.v2.json`（新） | shared/七关 pack URL 索引 | 素材负责人只改资源映射 |
| `assets/art/illustrated/shared/pack.v2.json`（新） | 玩家、共享召唤物、共享物件 | 素材负责人 |
| `assets/art/illustrated/stages/graveyard/pack.v2.json`（新） | G1 首关验证包；其余关只保留 catalog 结构 | 素材负责人 |
| `js/art-renderer.js`（新） | `?art=`、异步加载、校验、索引、逐帧选择、atlas draw、fallback、分关卸载 | **渲染适配层唯一负责人**；禁止读写 `G`、禁止 spawn/update/damage |
| `js/game.js`（改） | 把现有对象翻译为只读 render descriptor，并提供 pixel/canvas fallback 回调 | **中央玩法文件唯一集成人**；不得放 fetch、manifest 解析或 atlas 缓存 |
| `js/main.js`（改） | 先构建像素资源并启动主循环，再后台 bootstrap illustrated | 与 `game.js/index.html/sw.js` 同一集成人 |
| `index.html`（改） | 在 `data.js` 后、`game.js` 前加载适配器 | 同一集成人；现有顺序不得被多人交叉修改。[index.html:277-285](/root/zhaohuan/index.html:277) |
| `sw.js`（改） | 缓存版本升级；adapter/catalog 可预缓存，分关 atlas 只按需缓存 | 同一集成人；禁止把七关 atlas 全塞进安装缓存。[sw.js:1-12](/root/zhaohuan/sw.js:1) [sw.js:23-35](/root/zhaohuan/sw.js:23) |
| `tests/art-manifest-v2.test.cjs`、`tests/art-renderer.test.cjs`、`tests/art-renderer-browser.test.cjs`（新） | 下述 G1 二元闸门 | 测试负责人先落测试，中央集成人只能使其通过 |

`js/sprites.js` 在 G1 应保持零修改；启动过程继续先执行 `buildSprites()`，因此 illustrated 异步加载期间也始终有可画内容。[main.js:163-176](/root/zhaohuan/js/main.js:163) [sprites.js:1770-1808](/root/zhaohuan/js/sprites.js:1770)

推荐适配器唯一入口：

```text
ArtRenderer.draw(descriptor, pixelOrCanvasFallback)
ArtRenderer.prepareStage(stageKey)
ArtRenderer.disposeStage(previousStageKey)
```

其中 descriptor 仅含视觉数据；适配器不得直接访问 `G`。正式玩法主循环仍由 `main.js` 的固定步进调用 `update()`，渲染只消费结果。[main.js:94-146](/root/zhaohuan/js/main.js:94)

## 4）必须先写的二元测试

1. **Schema PASS/FAIL**：完整样例通过；缺少任一强制字段、重复索引、断帧、越界 atlas、错误 eventFrame、fallback 环、无像素终点必须失败。现有 v1 只有 atlas 坐标和 anchor，不满足 v2 动画合同。[manifest.json:22-231](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/assets/runtime/manifest.json:22)

2. **模式矩阵**：

   - 无参数：G1 默认 pixel。
   - `?art=pixel`：不请求任何 illustrated manifest/atlas。
   - `?art=illustrated` 且资源完整：调用 atlas draw。
   - 未知 `?art=`：回 pixel。
   - manifest 404、JSON 错、atlas 404、decode 失败、缺帧、越界帧：全部继续运行并调用 pixel fallback。

   当前 demo 使用全量 `Promise.all`，且失败后不启动帧循环；正式实现必须用测试锁死“失败仍开始像素战斗”。[demo.js:83-93](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:83) [demo.js:664-673](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:664)

3. **永久像素兜底**：遍历 Manifest 中所有 `renderer:"pixel"`，断言 key 存在于 `SPRITE_DEFS`；随机删除 illustrated 单帧后仍能绘制对应像素对象。[sprites.js:2-21](/root/zhaohuan/js/sprites.js:2) [sprites.js:1708-1715](/root/zhaohuan/js/sprites.js:1708)

4. **零玩法写入**：冻结 descriptor 和关键玩法字段，调用 illustrated/pixel 两种 draw 后，断言 HP、伤害、速度、半径、位置、数组长度和事件计数不变。玩法实体的这些字段均在 `game.js` 创建与更新，不能由 adapter 接管。[game.js:4922-4938](/root/zhaohuan/js/game.js:4922)

5. **分关拆包**：进入 graveyard 只能请求 shared+graveyard；切 lava 后只增加 lava；旧请求迟到不能覆盖当前 stage；缺 lava 包时只回像素。关卡键必须与 `STAGE_ORDER` 完全相等。[data.js:1980-2032](/root/zhaohuan/js/data.js:1980)

6. **质量档回退**：high 缺失时按显式链到 balanced/low/pixel；性能档切换不得改变任何玩法数组和计时。现有性能缩放本身只调整 DPR、文字、粒子和跳帧。[main.js:23-36](/root/zhaohuan/js/main.js:23)

7. **延迟加载浏览器测试**：人为延迟 manifest/atlas 300ms，首帧必须已经显示像素玩家和敌人，资源 ready 后无刷新热切换绘本。现有 QA 已证明“等待异步解码”是截图空场的关键风险。[QA-REPORT.md:14-18](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/QA-REPORT.md:14) [QA-REPORT.md:33-41](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/QA-REPORT.md:33)

## 5）G2 前禁止事项

- 不得复制 demo 的 `ENEMY_TYPES`、`SUMMON_BLUEPRINTS`、`state`、`spawnEnemy`、`stepSimulation` 到正式游戏。[demo.js:17-52](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:17) [demo.js:118-153](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/demo.js:118)
- 不得删除、重写或“临时替换” `SPRITE_DEFS/Sprites/SpritesW/SpritesO`；像素回退必须永久可独立运行。[sprites.js:1713-1716](/root/zhaohuan/js/sprites.js:1713)
- 不得让 Manifest 的 `hitbox/eventFrame/duration`决定碰撞、伤害、攻击冷却、生成时机或 RNG。
- 不得把 `e.def.sprite` 或 demo 帧名提升为新的玩法主键；正式主键仍为 `e.type`、`s.key`、`G.stageKey`。[game.js:1173-1175](/root/zhaohuan/js/game.js:1173) [game.js:4922-4928](/root/zhaohuan/js/game.js:4922)
- 不得在 G1 量产七关、全部 30 个召唤物和所有进化动作；先用 shared+graveyard 证明架构、fallback 和拆包。当前参考素材只有单姿势，正式方向动作、受击和死亡帧尚未生产。[DESIGN.md:61-65](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/DESIGN.md:61)
- 不得改变相机、Y 排序、固定步进、地形碰撞或现有程序化 VFX；这些均不是绘本适配层职责。[game.js:7486-7515](/root/zhaohuan/js/game.js:7486) [game.js:7694-7708](/root/zhaohuan/js/game.js:7694)
- 不得在 Service Worker 安装阶段预取全部关卡 atlas，否则“分关拆包”只有目录形式、没有网络与内存收益。[sw.js:3-12](/root/zhaohuan/sw.js:3)

## 6）风险与回滚

| 风险 | 控制与回滚 |
|---|---|
| 异步资源失败导致空场 | 主循环绝不等待 illustrated；先 `buildSprites()`，每次 draw 逐实体 fallback。adapter 任一未捕获异常触发本会话 circuit breaker，之后全部 pixel。[main.js:163-176](/root/zhaohuan/js/main.js:163) |
| v1 概念帧名与正式实体错配 | Manifest v2 显式保存正式 `entity` 和独立 atlas frame，不修改 `data.js` 主键。[manifest.json:23-130](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/assets/runtime/manifest.json:23) |
| 局部 atlas 或单帧损坏 | 以“单序列/单帧”为失败粒度，不能整包熔断；fallback 链最终回像素。 |
| 切关竞态与内存增长 | `prepareStage` 使用 generation token；只保留 shared、当前关和正在切换的一关，旧关 atlas 可释放。切关入口限定在 `startRun`。[game.js:4629-4636](/root/zhaohuan/js/game.js:4629) |
| PWA 缓存新旧 Manifest 混用 | catalog、pack、atlas 使用 revision/hash URL；升级 `CACHE` 名称，但禁止全关预缓存。当前 Service Worker 会对按需 GET 做运行时缓存。[sw.js:1-8](/root/zhaohuan/sw.js:1) [sw.js:23-35](/root/zhaohuan/sw.js:23) |
| 绘本素材拖累低端机 | qualityTier 先降 high→balanced→low，再回 pixel；复用现有性能档，不新增第二套性能控制器。[main.js:12-76](/root/zhaohuan/js/main.js:12) |
| 锚点改变视觉位置甚至误改碰撞 | anchor/hitbox 只影响绘制；碰撞继续使用正式半径。参考素材已采用底部中心锚点，可直接作为 v2 默认值。[DESIGN.md:25-31](/root/zhaohuan/docs/combat-art-demos/illustrated-outline-hifi/DESIGN.md:25) |
| 紧急回滚 | G1 无参数默认 pixel；`?art=pixel` 强制绕过所有 illustrated 请求。移除 `art-renderer.js` 接线即可恢复原行为，因为 `data.js/game.js/sprites.js` 玩法和像素资产仍完整存在。[index.html:277-285](/root/zhaohuan/index.html:277) |

最终 G1 放行条件：上述七组测试全部二元 PASS；`?art=pixel` 与无参数行为和当前版本一致；`?art=illustrated` 只改变画面；断网、资源损坏和切关竞态下仍能完整使用像素版继续游戏。
