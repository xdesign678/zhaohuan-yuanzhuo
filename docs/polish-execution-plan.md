# 《召唤幸存者》成熟度打磨 · 执行计划书 v1

> 交付对象：Codex（GPT-5.6 Sol）执行代理。
> 规划与终审：Factory Droid（Fable）。终审不通过的阶段必须返工。
> 日期：2026-07-15。仓库：`/root/zhaohuan`，工作分支：`feat/illustrated-outline-hifi`。

---

## 0. 背景与目标

本游戏是 HTML5 幸存者类（Canvas 战斗 + DOM 菜单/HUD）PWA。绘本手绘素材（`assets/illustrated-outline/`）已大量就位，战斗画面在绘本模式下已接近成熟水准，但整体观感仍"粗糙"。经调研（标杆游戏研究 + 代码扫描 + 实机截图），根因是：

1. **绘本模式默认关闭**：必须 URL 带 `?art=illustrated` 才启用，玩家默认永远看到旧像素版。
2. **两套视觉语言并存**：战斗是手绘绘本；主菜单、全部 DOM 弹窗、HUD 仍是"深紫网页风 + 旧像素图标 + 12 处 emoji"。
3. **动态精致度缺失**：打击反馈、镜头、转场、仪式感、音频层次仍是原型水平。

目标：把"暗夜墓园"关（第一关）整体打磨到成熟产品水准，作为后续 6 关的标杆。

**已拍板决策（不得擅自更改）：**

- **1A**：绘本模式默认开启，菜单提供"复古像素"开关。
- **2B**：UI 图标走既有素材管线出手绘位图（素材由用户侧生成，代码侧先预留接线；素材未就绪前保持现状 emoji，不做中间态矢量图标）。
- **3A**：音频继续纯程序合成（Web Audio 振荡器/噪声），不引入采样资产。
- **4A**：本轮只打磨墓园关。其余 6 关保持像素模式，不做绘本素材，不得因本轮改动而变差。

三份调研报告（供参考，不是任务书）：
- `.swarm/runs/20260715T-survivor-polish-research/agents/swarm-researcher-report.md`（标杆游戏研究）
- `.swarm/runs/20260715T-survivor-polish-research/agents/polish-tech-methods-research-report.md`（打磨技术手法，含数值参数）
- `.swarm/runs/20260715T-survivor-polish-explore/agents/maturity-gaps-explorer-report.md`（本仓库短板扫描，含文件行号）

---

## 1. 不可协商约束（违反即终审 FAIL）

来自 `DESIGN.md`（必须先通读），摘要：

1. **视觉改动不得影响玩法**：伤害、碰撞、冷却、RNG、存档、实体逻辑尺寸一律不变。动画 `duration`/`eventFrame` 只影响表现。
2. **危险预警永远可读**：友方特效不得盖住敌方危险圈、玩家轮廓、Boss 攻击。性能降级依次减少装饰粒子/透明叠层/动画采样率/DPR，**绝不削弱危险预警**。
3. **安全回退**：素材加载失败必须安全回到像素版，不黑屏、不异常。`data-art-mode`/`data-art-state` 状态机（pixel/loading/ready/failed）语义不得破坏。
4. **DOM 过渡只用 transform/opacity**，尊重 `prefers-reduced-motion`；必要战斗反馈不能被关闭。
5. **移动端第一**：验证视口 390×844 / 768×900 / 1280×900；正文字号 ≥14px；触控目标 ≥48×48；390 宽无横向溢出。
6. **色彩用既有 token**（`--art-ink`、`--art-bone-2`、`--art-danger` 等，见 DESIGN.md 第 2 节）；中文不依赖网络字体。
7. **PWA 安装缓存只含 shared + 当前关**，不得把七关素材全塞进 `sw.js` 预缓存。
8. 工程规则：改动前先读周边代码、匹配现有风格；提交信息用中文、按阶段/任务粒度提交；**不 push**；不删用户未跟踪文件；每阶段结束跑 `node --test tests/` 必须全绿。

---

## 2. 现状关键事实（省去重复探索）

- 文件地图：`index.html`（DOM 骨架，全部弹窗）、`style.css`（全部 UI 样式）、`js/game.js`（~380KB，战斗循环+Canvas 渲染，`renderFrame` 约 7954-8557 行）、`js/ui.js`（~107KB，DOM UI 逻辑）、`js/art-renderer.js`（绘本图集适配层）、`js/art-frame-cache.js`（256 项 LRU）、`js/audio.js`（程序合成音频，4 层混音 hit/pickup/ui/music）、`js/main.js`（主循环+PerfScaler 性能降级）、`js/save.js`、`js/data.js`、`js/sprites.js`（旧像素绘制）。
- 画风开关：`js/art-renderer.js` 顶部 `requestedMode = new URLSearchParams(location.search).get('art')`，`mode = requestedMode === 'illustrated' ? 'illustrated' : 'pixel'`。
- 绘本判定：`game.js` 约 506 行 `root.dataset.artMode === 'illustrated' && root.dataset.artState === 'ready'`。
- 图集已有但**尚未接线**的 fx 序列（`assets/illustrated-outline/packs/graveyard.v2.json`，28 个 `fx:*`）：`fx:slash`、`fx:heavy_slash`、`fx:impact`、`fx:heavy_impact`、`fx:explosion`、`fx:lightning_hit`、`fx:frost_burst`、`fx:poison_burst`、`fx:holy_burst`、`fx:bee_projectile`、`fx:bone_projectile`、`fx:poison_glob`、`fx:rock_shard`、`fx:frost_shard`、`fx:holy_projectile`、`fx:spell_projectile`、`fx:enemy_projectile`、`fx:fire_pool`、`fx:poison_pool`、`fx:firewall_segment`、`fx:flame`、`fx:pickup_flash`、`fx:player_hit`、`fx:death_burst`、`fx:soulfire`、`fx:spawn_smoke`、`fx:blade_wave`、`fx:frost_shard` 等。
- 素材管线：源图为洋红底网格 sheet（`assets/illustrated-outline/source-sheets/`，规范见其中 `ASSET-SPEC.md`）→ `scripts/process-graveyard-assets.mjs` 等处理 → packs JSON + atlases → `scripts/validate-illustrated-manifest.mjs` 校验。HUD 召唤物图标已有先例：`scripts/build-illustrated-hud-icons.mjs`（从图集裁切导出 128×128 webp 到 `runtime/graveyard/ui/summons/`）。
- 性能：`PerfScaler` 4 档（DPR 1/0.75/0.5/0.5 + reduceParticles + frameSkip）。新增视觉效果必须挂到现有降级开关下。
- 测试：`node --test tests/`（11 个测试文件，含图集完整性/manifest/运行时动画）。

---

## 3. 阶段计划

阶段按 P0→P5 串行推进，每阶段结束过一次门（第 6 节验收协议）。**同一时刻只允许一个子代理修改 `game.js`**（见第 7 节）。

### P0 绘本模式转正（半天）

| # | 任务 | 涉及文件 | 验收标准 |
|---|---|---|---|
| P0-1 | 默认画风改为 illustrated：无 URL 参数时读存档设置，存档无设置时默认 illustrated；`?art=pixel` 仍可强制像素（QA 用） | `js/art-renderer.js`、`js/save.js` | 无参数打开即 `data-art-mode="illustrated"`，加载期间 `loading` 状态下像素渲染正常、无黑屏 |
| P0-2 | 主菜单加"画风：绘本手绘 / 复古像素"开关，写入存档，切换后无需刷新即生效（或明示刷新） | `index.html`、`js/ui.js`、`js/save.js` | 开关可用、状态持久、触控 ≥48px |
| P0-3 | 非墓园关（第 2-7 关）强制走像素路径，不请求墓园图集之外的任何包；确认 `sw.js` 预缓存不含七关图集 | `js/game.js` 或 `js/art-renderer.js`、`sw.js` | 选第 2 关开局无绘本网络请求、渲染正常 |
| P0-4 | 首帧体验：illustrated 加载中在主菜单显示轻量"画卷加载中"提示（现有 `#artmodebadge` 可复用），ready 后消失 | `js/ui.js`、`style.css` | 慢网络下玩家能感知加载而非"坏了" |

### P1 第一印象：菜单与 DOM UI 统一换肤（2-3 天）

目标：所有 DOM 界面从"深紫网页风"迁移到 DESIGN.md 第 5 节 InkPanel/InkButton/HUDPlaque 语言：暖墨粗边（`--art-ink`）、低饱和石色面板底、骨色文字（`--art-bone-2`）、衬线大标题（Georgia/Songti 栈）、琥珀强调色（`--art-crystal`）。

| # | 任务 | 涉及文件 | 验收标准 |
|---|---|---|---|
| P1-1 | 建立 `.panel`/`.bigbtn`/`.menubtn`/`.card` 的 InkPanel 皮肤（保留像素模式旧皮肤：以 `html[data-art-mode="illustrated"]` 作用域覆盖） | `style.css` | 绘本模式下所有弹窗共享同一套面板语言；像素模式不变 |
| P1-2 | 升级/进化/合体/宝箱/奥义等全部弹窗标题去掉 `★✦☠` 字符装饰，改用 CSS 花饰线（border/伪元素），衬线标题 | `index.html`、`style.css` | 标题层级清晰、无系统字符装饰 |
| P1-3 | 面板入场动画：所有 overlay 增加 160-220ms 的 fade+scale(0.96→1) 入场，卡片保留既有 stagger；尊重 reduced-motion | `style.css`、`js/ui.js` | 每个弹窗打开有过渡，无布局抖动 |
| P1-4 | 主菜单动态背景：`state==='menu'` 时 Canvas 绘制墓园氛围景（现有 GroundTile+decor+vignette 复用，加缓慢镜头漂移与 2-3 个飘尘粒子层），DOM 面板背景改半透明让底景透出 | `js/game.js`（menu 分支约 7995 行）、`style.css` | 主菜单有活的背景，390 宽 60fps |
| P1-5 | HUD 换肤：经验条/计时器/击杀/金币徽章统一骨色描边徽章化；血条、召唤物栏对齐绘本 token | `style.css`、`index.html` | HUD 与战斗画面视觉同源 |
| P1-6 | 图标接线预留（2B）：为 7 个菜单按钮 + 9 个 HUD 标记定义 `<img class="ui-icon" data-icon="shop">` 结构与加载器，图标文件存在则显示 webp，不存在回退现有 emoji 文本 | `index.html`、`js/ui.js`、`style.css` | 无图标资产时界面与改造前等价；放入 webp 后自动生效 |
| P1-7 | 图标资产子流程文档化：在 `assets/illustrated-outline/source-sheets/shared-ui/README.md` 写清 sheet 规格与处理命令（见第 4 节），新增处理脚本 `scripts/build-ui-icons.mjs`（洋红底 4×4 sheet → 128×128 webp 到 `runtime/shared/ui/icons/`） | `scripts/`、`assets/.../source-sheets/shared-ui/` | 脚本对样例 sheet 可跑通（可用现有图集裁一张临时 sheet 自测，测完删除） |

### P2 战斗手感 juice（2-3 天，全部参数集中到 BALANCE/feel 配置，只改表现不改数值逻辑）

| # | 任务 | 涉及文件 | 验收标准 |
|---|---|---|---|
| P2-1 | 伤害数字分档：普通=骨白小字、暴击=琥珀大字(×1.5)+弹出 overshoot、DoT=淡紫小字、治疗=薄荷绿；上飘曲线改 ease-out；沿用现有合并窗口逻辑不变 | `js/game.js`（`bakeDamageTextAtlas`/飘字绘制约 7355、8572-8582） | 三档肉眼可分；密集战斗不刷屏（合并逻辑回归测试通过） |
| P2-2 | 命中三件套标准化：受击白闪延长到 ~80ms 并加 1 帧压缩形变（绘制层 scale 0.92 回弹，不改碰撞）；hit-stop 建三档表（普通击杀 0ms/精英暴击 30-50ms/Boss 击杀 100-120ms，读现有 `hitStop()`）；击退仅作用于绘制偏移或沿用现有位移逻辑不加码 | `js/game.js` | 命中"有重量"；玩法数值零变化 |
| P2-3 | 震屏改 trauma 模型：`G.shake` 改为 trauma∈[0,1]，幅度 = trauma²×maxAmp(≈14px)，指数衰减；小击不震、暴击小震、Boss 死大震 | `js/game.js`（约 7319、7962-7967） | 震感有梯度、无晕眩；reduced-motion 下减半 |
| P2-4 | 拾取吸附曲线：宝石/金币吸附从恒速 340px/s 改为 ease-in 加速（`v = 120 + 720·t²` 封顶），命中玩家瞬间加 `fx:pickup_flash` | `js/game.js`（约 8020-8047） | 吸附有"甩入"感；性能无回退 |
| P2-5 | 升级仪式帧：触发升级弹窗当帧 freeze 80ms + 全屏暖色径向闪光（alpha≤0.18，illustrated 下）+ `Sfx.levelup` 提前到冻结帧 | `js/game.js`、`js/ui.js` | 升级瞬间有"标记感"；连续升级不叠加眩光 |
| P2-6 | 相机微功能：新增 `G.camImpulse`（受击方向 2-4px 位移回弹）与 `setCamZoom(target, duration)` 接口（本阶段只实现接口+Boss 出场用 0.92→1.0 的 1.2s 推近，供 P4 复用） | `js/game.js`（相机约 7323） | 逻辑尺寸/碰撞不变，仅绘制变换 |

### P3 战斗视觉接线：用起已画好的图集（3-4 天，game.js 单人串行）

原则：把程序绘制降级为 fallback（illustrated 未 ready 时仍用），主路径走 `IllustratedArt` 的 fx 序列。逐项对照探索报告 §8.2 的行号表。

| # | 任务 | 现状位置（约） | 目标 |
|---|---|---|---|
| P3-1 | 挥砍弧光走 `fx:slash`/`fx:heavy_slash`（战斗中频率最高的视觉信号） | `game.js:8506-8511` | 程序 arc 只作 fallback |
| P3-2 | 五类投射物走图集：bee→`fx:bee_projectile`、glob→`fx:poison_glob`、rock→`fx:rock_shard`、frost→`fx:frost_shard`、默认→`fx:spell_projectile`；敌弹→`fx:enemy_projectile`；按速度方向旋转（中心锚点，DESIGN.md CombatFx 规范） | `game.js:8423-8467` | 色块 blob 只作 fallback |
| P3-3 | 爆点/元素爆发走图集：boom→`fx:explosion`、freeze→`fx:frost_burst`、lightning/bolt 命中→`fx:lightning_hit`、poof→`fx:spawn_smoke`、圣光→`fx:holy_burst` | `game.js:8487-8570` | 程序折线/圆环只作 fallback；危险预警细边界仍由 Canvas 画（规范要求） |
| P3-4 | 火焰与地面池走图集：flames→`fx:flame`、火/毒池→`fx:fire_pool`/`fx:poison_pool`（中心锚点压扁贴地） | `game.js:8003-8019、8471-8485` | 同上 |
| P3-5 | 玩家/Boss/精英血条 HUDPlaque 化：暖墨描边圆角条+骨色底+分段刻度（Canvas 程序绘制即可，但要用 token 配色与 2px 描边，不再是裸 fillRect） | `game.js:8278-8284、8373-8387` | 与整体画风同源；性能可忽略 |
| P3-6 | 敌人死亡余韵：死亡序列结束后留 1.5-3s 渐隐灰烬/骨屑贴花（复用 `prop:decal_ash_ring`/`fx:soulfire` 尾帧，走贴花层，数量上限 24，stage≥2 减半，stage3 关闭） | `game.js` killEnemy 路径 | 战场有"战斗痕迹"；不进玩法状态 |
| P3-7 | 死神（reaper 追猎）立绘：若无图集序列，将程序剪影升级为多层墨色+描边+雾化边缘的高质量程序绘制（本轮不出新图，2B 清单里列为候补素材） | `game.js:7763-7788` | 观感不再是"色块幽灵" |
| P3-8 | 墓园地形残留项核查：lava/ice 等异关地形在墓园关是否出现；墓园会出现的地形（tombstone、毒沼等）确认走图集，不出现的不管（4A 范围） | `game.js:7810-7930` | 墓园关内无程序色块地形 |

### P4 仪式感与转场（2-3 天）

| # | 任务 | 涉及文件 | 验收标准 |
|---|---|---|---|
| P4-1 | 开局转场：点开始 → 主菜单面板淡出 → 300ms 墨色渐暗 → 关卡名题字（衬线大字 1.2s）→ 渐亮入战场，玩家脚下 `fx:spawn_smoke` | `js/ui.js`、`js/game.js`、`style.css` | 开局像"翻开一章"而非切页面 |
| P4-2 | 死亡/胜利转场：死亡=0.4s 慢动作(update dt×0.3)+去饱和暗化+BGM 淡出，1.2s 后结算面板入场；胜利=金光径向脉冲+`Sfx.win` 分层，结算面板延迟入场 | `js/game.js` endRun、`js/ui.js` showOver | 结束"有韵律"，不是瞬间弹窗 |
| P4-3 | Boss 登场演出：banner 之外加 1.2s 相机推近（P2-6 接口）+ 短震 + 全屏暗角加深 + Boss 专属登场音 | `js/game.js` | 压迫感明显；危险预警不被遮挡 |
| P4-4 | 进化/合体/觉醒三种仪式差异化：入场动画节奏相同但配色/音效/标题花饰各自独立（进化=琥珀、合体=薄荷、觉醒=骨金） | `style.css`、`js/ui.js`、`js/audio.js` | 三种仪式一眼可分 |
| P4-5 | BGM 时机修正：主菜单播放低强度 idle 变奏（首次用户交互后启动，处理 autoplay 限制）；startRun 立即起 BGM 并 0.8s 淡入；暂停时音量降至 30% 而非停止 | `js/audio.js`、`js/ui.js`、`js/main.js` | 全程无"突然静音/突然全响" |

### P5 氛围与音频深化（2-3 天）

| # | 任务 | 涉及文件 | 验收标准 |
|---|---|---|---|
| P5-1 | 氛围层增强（仅 illustrated-ready 墓园）：soft-light 主题层 alpha 0.12→0.18-0.22 之间调优；vignette 半径与 alpha 加强但不超过 DESIGN.md 墓园合同值域；光洞上限 stage<2 时 40→48、stage≥2 保持 12 | `js/game.js:7677-7762` | 视觉 QA 门槛（DESIGN.md：edge density/灰度标准差）仍全过 |
| P5-2 | 低频雾层：1-2 层超低频飘动的半透明墨色雾（离屏低分辨率渐变，soft-light/multiply），stage≥2 关闭 | `js/game.js` renderAtmosphere | 60fps 不回退（用 bench 验证） |
| P5-3 | 命中音效族：hit 拆 3 档×各 2-3 随机变体（pitch ±10%、滤波抖动）；slash/pierce/blunt/magic 四族配方区分；暴击音明显重于普攻 | `js/audio.js` | 密集战斗听感有层次，不刺耳（voice cap 沿用） |
| P5-4 | 环境音层：程序合成风声 loop（filtered noise，音量极低）+ 偶发乌鸦/低语点缀（30-90s 随机间隔），新增 ambient 混音层并入 mute/duck 体系 | `js/audio.js` | 静置 60s 听感不"死"；mute 一键全静 |
| P5-5 | UI 音效补全：hover/confirm/back/翻页四种，音量低于战斗层 | `js/audio.js`、`js/ui.js` | 所有可点元素有反馈、不聒噪 |
| P5-6 | 性能回归：跑 `js/bench.js`（`?bench` 模式）对比改造前后 stage0 帧耗时，回退 >10% 的效果必须挂降级开关或调优 | `js/bench.js` | avgMs 回退 ≤10%，stage 触发阈值行为不变 |

---

## 4. 图标素材子流程（决策 2B，与代码并行）

**图标由用户侧走 ImageGen 出图**，Codex 只负责脚本与接线（P1-6/P1-7）。

- Sheet 规格（对齐 `source-sheets/graveyard/ASSET-SPEC.md`）：洋红 `#ff00ff` 底、4×4 网格、每格主体居中占 70-80%、暖黑粗轮廓 + 骨色主体 + 单点琥珀/薄荷强调、左上光、无文字无边框无投影。
- 建议两张 sheet（`ui-icons-a-4x4.png`、`ui-icons-b-4x4.png`），放 `assets/illustrated-outline/source-sheets/shared-ui/`。
- **图标清单（16 枚）**：
  1. 商店（铁砧与锤）2. 图鉴（摊开的书）3. 任务（卷轴）4. 成就（桂冠奖章）5. 冒险（交叉双剑）6. 每日挑战（月相日历）7. 统计（刻痕石碑）8. 击杀数（侧面骷髅）9. 金币（琥珀晶体）10. 随从指令（战旗号角）11. 音乐开（小竖琴）12. 音乐关（划线竖琴）13. 暂停（双墨条）14. 无尽模式（衔尾蛇环）15. Hyper（裂纹闪电）16. 候补：死神侧影（P3-7 备用）
- 处理：`node scripts/build-ui-icons.mjs` → `runtime/shared/ui/icons/<name>.webp`（128×128，透明底）。
- 接线后逐枚人工核对：轮廓完整、无洋红残边、30×30 显示尺寸下可辨识。

---

## 5. 音效设计基准（决策 3A，P5-3/P5-4 的细则）

- 保持现有 4 层混音 + duck + voice cap + 节流架构，只扩表不重构。
- 命中三档参考：轻 90-160Hz tri + bandpass noise 0.05s；中 加 sub 层 70-90Hz 0.08s；重 三层 + lowpass noise 0.12s + duck。每次播放 pitch ×(0.9-1.1) 随机。
- 事件音区分：进化(上行四音)、合体(双声部叠加)、觉醒(钟声型 sine 长衰减)；Boss 登场(不谐和低音 + 鼓点三连)。
- 环境层新增 `ambient` GainNode，master mute 与 duck 均须覆盖。

---

## 6. 验收协议（每阶段过门）

每阶段完成后，执行代理必须自查并出示证据，全部通过才进入下一阶段：

1. `node --test tests/` 全绿。
2. `node scripts/validate-illustrated-manifest.mjs` 通过（若动过素材/manifest）。
3. 浏览器截图对比：`python3 -m http.server` + agent-browser（或等价 CDP 工具），390×844 与 1280×900 各截"主菜单 / 战斗 20s / 升级弹窗"三张，与改造前基线对比，写 3-5 句变化说明。截图存 `.preview/polish-evidence/p<N>/`。
4. 双模式回归：默认（绘本）与 `?art=pixel` 各开一局 60s，无报错、无黑屏、像素模式观感与改造前一致。
5. 第 2-7 关抽 1 关开局 30s 无异常（P0/P3 阶段必做）。
6. 性能：P5-6 的 bench 对比（P2/P3/P5 阶段必做，其余阶段可免）。
7. 中文提交：每任务或每阶段一个 commit，格式沿用现有 git log 风格（如"体验: 升级弹窗入场动画与冻结帧"）。**不得 push**。

**最终终审（Fable 执行，不由 Codex 自评）**：全阶段完成后，Fable 重放上述矩阵 + DESIGN.md 视觉 QA 合同的机器门槛 + 代码 review（重点：玩法零改动、危险预警层级、降级路径、reduced-motion）。不过门项开返工单。

---

## 7. 执行组织建议（Codex 内部）

- **文件所有权分域，避免冲突**：
  - UI 域：`index.html`、`style.css`、`js/ui.js` —— 可与其他域并行。
  - game.js 域：`js/game.js`、`js/art-renderer.js` —— **任何时刻只允许一个子代理持有**，P2→P3 串行。
  - 音频域：`js/audio.js` —— 可并行。
  - 工具域：`scripts/`、`assets/` —— 可并行。
- 建议派工：P0（单人）→ P1（UI 域 + 工具域两个子代理并行）→ P2（game.js 单人）→ P3（game.js 单人，可与 P4 的 UI 域部分并行）→ P4 收口 → P5（音频域 + game.js 氛围两线，先后合并）。
- 每个子代理开工前必须读：本计划书对应章节 + `DESIGN.md` + 探索报告相应小节；完工输出：改动文件清单 + 自测证据路径。
- 遇到与本计划冲突的代码现实（行号漂移、结构不符），以仓库现实为准、以 DESIGN.md 约束为纲，在 commit message 中注明偏离原因；重大偏离（要改玩法逻辑才能实现的）停下来上报，不得自作主张。

---

## 8. 交接物清单（全部完成时）

1. P0-P5 全部代码改动（中文 commit，未 push）。
2. `.preview/polish-evidence/` 下各阶段前后对比截图与说明。
3. `scripts/build-ui-icons.mjs` + `source-sheets/shared-ui/README.md`（图标管线就绪，等素材）。
4. 一份 ≤40 行的执行总结（做了什么、偏离了什么、遗留什么），存 `.preview/polish-evidence/SUMMARY.md`。
