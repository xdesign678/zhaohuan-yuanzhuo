# 荒庭召唤录 · 绘本粗描边高保真生产设计系统

Scope：正式游戏的 `illustrated-outline` 画风。原像素版永久保留；`docs/DESIGN.md` 只服务于旧的美术方向选择页，不适用于本生产系统。

## 1. Atmosphere & Identity

一座被暖黑墨线压住的暗色荒庭：石地、枯木、墓碑和骨面敌群像绘本版画，青绿色召唤师与橙色火系召唤物成为移动焦点。签名画面是“清晰轮廓穿过密集敌潮”：Boss 最先被看见，玩家与敌方危险预警永远不被友方特效吞没。

唯一参考：`docs/assets/art-direction-selection/01-illustrated-outline.webp` 与已通过 QA 的 `docs/combat-art-demos/illustrated-outline-hifi/`。不再探索其他风格，不复制整张概念图充当游戏画面。

## 2. Color & Material

| Role | Token | Value | Usage |
|---|---|---:|---|
| Warm outline | `--art-ink` | `#151611` | 角色、敌人、Boss、道具粗轮廓 |
| Deep field | `--art-deep` | `#11140f` | 场景最暗层与遮罩 |
| Ground dark | `--art-ground-1` | `#2b2d20` | 地面主色 |
| Ground mid | `--art-ground-2` | `#3b3b29` | 石缝、瓦片变化 |
| Ground light | `--art-ground-3` | `#53503a` | 左上亮面与磨损 |
| Bone mid | `--art-bone-1` | `#cbb990` | 骨面敌群 |
| Bone light | `--art-bone-2` | `#e4d5ab` | 高光和 HUD 文字 |
| Summoner dark | `--art-summoner-1` | `#163f40` | 召唤师暗面 |
| Summoner mid | `--art-summoner-2` | `#2d7770` | 召唤师主体 |
| Summoner light | `--art-summoner-3` | `#74dcc4` | 召唤师轮廓高光 |
| Fire dark | `--art-fire-1` | `#e65b20` | 火系暗部 |
| Fire mid | `--art-fire-2` | `#ff9a2f` | 火系主体 |
| Fire light | `--art-fire-3` | `#ffd06a` | 火系高光 |
| Spirit | `--art-spirit` | `#64d7bd` | 薄荷幽灵与法术 |
| Spirit light | `--art-spirit-light` | `#baf5df` | 幽灵边光、确认状态 |
| Danger | `--art-danger` | `#b43b2d` | 敌方危险圈和 Boss 技能 |
| Crystal | `--art-crystal` | `#eaa42b` | 奖励、晶体与少量强调 |

规则：位图保留手绘纹理、暖黑粗轮廓和左上光源。正式攻击主体（投射物、命中爆点、元素爆发、持续地面效果）使用位图序列；程序 Canvas 只画贴地阴影、危险预警、攻击范围细边界、轨迹、轻量粒子与 HUD。不得程序绘制正式角色、敌人、Boss、关键场景道具或以旧像素圆点代替正式攻击主体。

## 3. Typography

- 中文标题：`Georgia, "Songti SC", "Noto Serif SC", serif`，只用于菜单大标题、关卡名和结算标题。
- UI 与正文：`ui-sans-serif, system-ui, -apple-system, "Noto Sans SC", sans-serif`。
- 数值：`ui-monospace, "SFMono-Regular", Consolas, monospace`。
- 字号层级：Display 40/44、H1 28/34、H2 22/28、Body 16/24、UI 15/20、Caption 12/16；正式手机 UI 正文不得小于 14px。
- 中文不得出现单字孤行、截断或依赖网络字体。

## 4. Spacing, Camera & Layout

- 间距基数 4px；允许 4、8、12、16、20、24、32、40、48、64。
- 正式战斗沿用现有全屏 Canvas、固定 60Hz、相机、世界坐标、Y 排序、DPR 上限与 safe-area 处理，不因换皮改变逻辑尺寸。
- 验证视口固定为 390×844、768×900、1280×900；手机为第一优先级。
- 图集帧使用稳定画布和归一化底部中心锚点；锚点只影响绘制，不改变碰撞圆或玩法位置。
- 分关包仅加载 `shared + 当前关`；不得把七关图集全部放进 PWA 安装缓存。

## 5. Reusable Visual Primitives

### AtlasActor

- Structure：正式实体 descriptor → Manifest sequence → atlas frame → 像素 fallback。
- Variants：player、summon、enemy、elite、boss；base/evolved-a/evolved-b。
- States：idle、move、attack、cast、hit、death、spawn、loading、missing、error。
- Accessibility：角色辨识不依赖微小文字；玩家、Boss、危险预警有独立轮廓。
- Motion：烘焙逐帧动画；水平镜像必须由 Manifest 明示。

### GroundTile

- Structure：分关大瓦片、边缘变化、轻量程序阴影。
- States：loaded、pixel fallback、low quality。
- Rule：不得复制整张概念图；瓦片必须可平铺、可拆包、可复用。

### WorldProp

- Structure：透明位图、底部锚点、Y 排序、原像素/Canvas 环境 fallback。
- Variants：装饰、阻挡、交互、危险。
- States：default、active、hit、disabled、missing。

### DangerTelegraph

- Structure：Canvas 危险圈/扇形/轨迹，永远位于友方装饰特效之上、角色轮廓之下的约定层级。
- States：windup、active、cooldown。
- Accessibility：危险不只依赖颜色；使用轮廓、节奏和形状区分。

### CombatFx

- Structure：`fx:*` Manifest sequence → atlas frame → 原 Canvas/像素 fallback。
- Variants：projectile、impact、burst、wall、pool、death、pickup。
- Rule：位图负责攻击视觉主体；Canvas 仅保留危险预警、实际作用范围细边界、轨迹和轻粒子，且不得改变伤害、碰撞、冷却、RNG 或存档。
- Anchor：投射物和爆发使用中心锚点并允许按速度方向旋转；地面池使用中心锚点压扁贴地；角色仍使用底部脚点锚点。

### InkPanel / InkButton / HUDPlaque

- Structure：暖黑粗边、骨色文字、低饱和石色表面。
- States：default、hover、active、focus-visible、disabled、loading、error。
- Touch：最小 48×48；键盘焦点始终可见。

### AssetStatus

- Structure：当前画风、pack 状态、fallback 原因；只用于调试/QA，不进入常规战斗信息层。
- States：pixel、loading、illustrated、partial-fallback、circuit-broken。

Primitive Showcase Gate：G2 在接入正式第一关前，必须用独立 harness 展示 actor、prop、danger、button/HUD 的关键状态，并完成三档视觉 QA。

## 6. Motion & Interaction

- 普通角色最终动作：idle、move、attack、hit、death；Boss 增加 telegraph、cast、phase。
- 动画 `duration` 只决定画面播放；真实攻击、伤害、碰撞、冷却和 RNG 仍由 `game.js` 决定。
- `eventFrame` 只对齐声音、拖尾、闪光等表现，不得触发伤害或生成玩法实体。
- 运行时不使用重型骨骼蒙皮；只消费烘焙逐帧图集。
- DOM 过渡只使用 transform/opacity，并尊重 `prefers-reduced-motion`；必要战斗反馈不能被关闭。

## 7. Depth, Layering & Readability

策略：手绘位图深度 + 暖墨轮廓 + 轻量程序阴影。

层级从低到高：地面瓦片 → 地面装饰/持续地面特效 → 危险预警底色 → 世界道具/实体 Y 排序 → 角色轮廓与位图受击反馈 → 敌方攻击边界 → HUD。友方粒子不得盖住敌方危险预警、玩家轮廓或 Boss 攻击。

贴地阴影以角色 Manifest 逻辑尺寸计算接触椭圆；地面单位采用较宽的柔边接触影，飞行单位采用更小更淡的接触影。阴影中心必须落在角色脚点，不得沿用固定半径造成悬浮感，也不得反向修改实体碰撞半径。

普通敌人、精英和 Boss 必须使用独立清晰轮廓；精英和 Boss 不能是普通敌人简单放大。性能降级依次减少装饰粒子、透明叠层、动画采样率、DPR、非关键光照，绝不削弱危险预警。

## 8. Accessibility Constraints & Accepted Debt

### Constraints

- WCAG 2.2 AA：正文 4.5:1、大字和 UI 边界 3:1；所有按钮支持键盘和触控。
- 390×844 无横向溢出；触控 p95 最终物理机目标 ≤100ms。
- 色弱用户仍能通过形状、轮廓与节奏辨认玩家、Boss 和危险区域。
- 低性能设备降级不移除危险预警；资源失败必须安全回到像素版，不黑屏。
- 中文菜单、图鉴、成就、结算不得裁切或出现不可读的描边叠字。

### Accepted Debt

无。G1 的 `reference-prototype` 单姿势帧是明确的阶段输入，不是已接受的成品缺陷，也不得计入正式动作覆盖率；G2–G8 的未完成项不能静默转为债务。

## 9. Graveyard Demo-Fidelity Repair Contract

### Reference boundary

- `docs/combat-art-demos/illustrated-outline-hifi/` 只是视觉质量参考：对齐其清晰度、手绘材质、焦点层级、地标密度和战斗可读性。它不是正式游戏的模拟、玩法、镜头或页面布局来源，不得复制其 simulation 或 embedded-page layout。
- 本次视觉修复只覆盖战斗 HUD。菜单、商店、图鉴、结算和其他非战斗页面不在范围内。

### Final physical-footprint frame cache

- 每帧的逻辑绘制尺寸为 `logicalWidth` 与 `logicalHeight`。在局部绘制变换前读取 `ctx.getTransform()`，以 `scaleX = hypot(a, b)`、`scaleY = hypot(c, d)` 得到 Canvas 的当前物理缩放。最终物理足迹为 `ceil(logicalWidth * scaleX)` × `ceil(logicalHeight * scaleY)`。
- 宽高分别向上量化到 8px 桶：`ceil(physical / 8) * 8`；每个维度最少 1px，并分别以该帧 source rect 的 `width` / `height` 为上限。
- cache key 必须包含帧身份和量化后的宽高；宽与高是两个独立的 key 维度，即使其中一边相同，另一边不同也必须生成不同条目。同帧同尺寸桶复用，不同物理尺寸不得共用低分辨率结果。
- cache 是最多 256 项的真 LRU；每次命中都会把该 key 刷新为最近使用，插入第 257 个唯一 key 时只淘汰未被再次命中的最久未使用项。`stats()` 每次返回与内部计数器分离的只读冻结快照（entries/hits/misses/evictions）；外部对旧快照的赋值尝试不得改变内部计数。`clear()` 清空条目并重置诊断。
- 在 resize、DPR 变化、performance-stage 缩放变化、素材包重载或素材失败时必须失效并清空绘本 cache。缺少 `getTransform`、无法创建 cache canvas 或 cache 失败时，必须安全直接绘制 atlas source rect，不得异常或空帧。

### Illustrated-ready isolation and graveyard scene role

- 根 DOM 节点公布 `data-art-mode` 和 `data-art-state`。illustrated 加载开始必须先发布 `loading`，成功后发布 `ready`，任一加载错误后发布 `failed`；pixel 模式发布 `pixel`。只有 `data-art-mode="illustrated"` 且 `data-art-state="ready"` 使用平滑采样（`image-rendering: auto`）。pixel、loading 与 failed/fallback 保留像素清晰采样。
- 正式墓园环境库分为三组：贴花包括骨堆×2、颅骨、碎裂石板×2、苔藓斑×2、坟头土×2、枯草丛×2、碎石、树根、水洼、断枝、灰烬圈；大型地标包括 dead tree、stone arch、断裂雕像、荒井（或绞架树）；中型道具包括墓碑×4、铁栅栏×2、棺木、颅骨堆、灯柱、树桩、石堆×2、琥珀晶簇×2、骨灰瓮、路牌。现有语义键 `prop:dead_tree`、`prop:amber_crystal`、`prop:ruined_pillar`、`prop:thorn_bush`、`prop:stone_arch` 必须保持兼容，可映射到对应新资源或最接近的同语义变体，不得使既有调用失效。
- 大型和中型环境道具只在 illustrated-ready 时作为纯渲染、无碰撞地标出现；使用稳定 hash 确定身份、位置与缩放，不进入玩法状态、碰撞、RNG 或存档。它们位于地面/地形相邻层，以底部中心锚点排序；规范视图可见约 10–16 个，大型地标保持每 3–4 屏约 1 个。
- illustrated-ready graveyard 增加贴花层：以 96 世界单位网格稳定 hash 确定贴花身份与位置，绘制在地面之上、危险预警之下；贴花无碰撞且不进入玩法状态、RNG 或存档。性能降级 `stage >= 2` 时贴花数量减半，`stage 3` 时关闭。
- 只在 illustrated-ready graveyard 使用 grade alpha `0.12`、darkness multiplier `0.72`、vignette edge alpha `0.20`。pixel、loading、failed 和非墓园场景保持现有值。

### Visual QA contract

- natural 场景是固定种子后运行 60 秒的真实战斗；showcase 是只在加载后注入的确定性 QA 场景，包含玩家、三种召唤物、32 个普通/精英敌人、一个 Boss、全部五种地标、掉落物和危险预警，不持久化任何玩法状态。
- natural 与 showcase 均覆盖 390×844、768×900、1280×900，以 device scale factor 1/2/3 各采集一次，共 18 张主证据；device scale factor 3 必须断言运行时 DPR 被夹到 2。
- 机器门槛：390 宽全帧 edge density `>= 0.075`；1280 宽全帧 edge density `>= 0.045`；1280 宽灰度标准差 `>= 0.075`；illustrated decor `> 0`、legacy pixel decor `= 0`、cache entries `<= 256`。任一指标失败都必须翻转统一 verdict 为 FAIL。
- 机器指标不替代视觉判断。natural 与 showcase 的同一最终修订必须由独立视觉 QA 检查清晰度、焦点层级、五种地标、Boss/危险可读性和中文裁切；机器门槛与独立 QA 均通过才能批准。
