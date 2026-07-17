# Research Run — 移动 Web 幸存者游戏美术方向

## Objective

筛选不局限于《吸血鬼幸存者》像素风、能在手机网页上保持流畅与清晰、又可由 Codex 独立实现或驱动图像模型完成素材链的视觉方向，并生成可供用户选择的网页。

## Scope

- 目标设备：390px 宽手机为硬边界，同时兼顾平板与桌面。
- 游戏结构：俯视角幸存者 / 弹幕 / 召唤物，多单位与多技能同屏。
- 生产约束：不依赖人工外包、Figma、外部 3D 建模团队或受版权素材包。
- 交付约束：官方参考只用于观察；网页展示图由内置图像模型原创生成。

## Method

1. 用真实浏览器重新截图当前 Canvas / Pixi A/B 样板，先验证“差异小”的视觉根因。
2. 搜索并打开七个官方 Steam 商店页；通过 Steam 官方 appdetails API 保存元数据与截图清单。
3. 直接查看每个候选的一张官方战斗截图，仅记录可观察视觉语言，不把桌面游戏截图误写成移动性能证据。
4. 用 MDN、PixiJS 与 web.dev 的一手技术文档约束显存、DPR、图集、批处理、动态文本、滤镜与 Canvas 状态切换判断。
5. 按移动性能 25%、战斗可读性 20%、质感上限 20%、资产一致性 15%、独立完成度 15%、集成成本 5% 形成推荐排序。

## Coverage Accounting

| 范围 | 状态 | 数量 | 说明 |
|---|---|---:|---|
| 当前项目真实渲染样板 | 已搜 / 已截图 | 1 | `sources/current-battle-comparison.png` |
| 官方游戏商店页 | 已搜 | 7 | Brotato、Nordic Ashes、20 Minutes Till Dawn、Halls of Torment、Death Must Die、Geometry Arena 2、Soulstone Survivors |
| Steam 官方 appdetails 快照 | 已搜 / 已保存 | 7 | `sources/steam-*.json`，校验见 `source-integrity.sha256` |
| 浏览器 / 渲染官方技术文档 | 已搜 | 4 | MDN WebGL、MDN DPR、PixiJS performance、web.dev Canvas performance |
| 社交媒体 / 玩家评论 | 未采用 | 0 | 本轮问题是视觉生产与性能可行性；不需要用评论替代一手视觉和技术证据 |
| 移动真机性能 | 尚未实测 | 0 | 本轮只做方向选择；选择后必须做 1+2+4+2+1 单位/技能/地块战斗样板再实测 |

## Evidence Boundary

- **观察**：能从本地截图、官方页面文字或官方截图直接看到的事实。
- **推断**：由观察与官方性能文档共同推出的移动 Web / 制作可行性判断。
- Steam 商店的用户标签只用于辅助描述，不作为运行性能证明。
- 生成概念图只是视觉方向验证，不是最终量产素材，也不能证明动画一致性。
- 实时低多边形 3D 被保留为反例与可借用语法，不承诺可由图像模型直接完成模型、骨骼、动画和 LOD 全链。

## Outputs

- `source-register.jsonl`：13 条来源记录，逐条含 source URL、观察、推断与置信度。
- `decision-matrix.md`：七方向排序、四个优先候选的完整生产字段、性能规则和反转条件。
- `source-integrity.sha256`：本地官方 API 快照与基线截图哈希。
- `prompts.md`：后续同构 ImageGen 方向验证提示词与输出映射。
- `qa/`：RED/GREEN、浏览器、移动交互、视觉 QA、回归、预览和清理证据。

## Decision Snapshot

首选是“绘本粗描边 2D”：它能让用户明显感到角色和环境被重新设计，同时仍沿用移动 Web 最稳的图集精灵路径。第二是“限色暗黑线稿”，适合性能优先；第三是“预渲染哥特 2.5D”，适合质感优先；第四是“东方剪纸水墨平涂”，适合做原创差异化验证。
