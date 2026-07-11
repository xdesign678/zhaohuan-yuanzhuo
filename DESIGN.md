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

规则：位图保留手绘纹理、暖黑粗轮廓和左上光源。程序 Canvas 只画阴影、危险圈、轨迹、轻量粒子、命中反馈与 HUD；不得程序绘制正式角色、敌人、Boss 或关键场景道具。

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

层级从低到高：地面瓦片 → 地面装饰 → 危险预警底色 → 世界道具/实体 Y 排序 → 角色轮廓与受击反馈 → 敌方攻击边界 → HUD。友方粒子不得盖住敌方危险预警、玩家轮廓或 Boss 攻击。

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
