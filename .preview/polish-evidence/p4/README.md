# P4 仪式感与转场 · 阶段证据

基线为 `76c37f4`（P3 阶段提交）。开局现在按“面板淡出 → 300ms 墨色覆场 → 关卡题字 1.2s → 渐亮入战”的节奏翻开章节，并在玩家脚下接入正式 `fx:spawn_smoke`；`prefers-reduced-motion` 下跳过装饰性时间线并立即开局。死亡与胜利都先进入 1.2s 表现态，分别使用去饱和暗化和骨金径向脉冲，再显示结算面板；死亡的 0.4s 慢动作只推进渲染时间，不缩放 update dt，避免改变碰撞、冷却或结算。Boss 登场增加 1.2s 纯渲染镜头推进、短震、暗角和专属三连鼓，主动 radial 危险圈在 390×844 截图中仍清楚可见。进化、合体、觉醒分别采用琥珀、薄荷、骨金配色与独立花饰/音色；菜单 BGM 在首次交互后启动，开局 0.8s 淡入，暂停 duck 到 30%，结束平滑淡出。

## 截图矩阵

- `baseline/`：P3 完成态的主菜单、战斗 20 秒、升级弹窗，视口 390×844 与 1280×900。
- `after/`：P4 当前态同矩阵；另含开局时间线、暂停、Boss 登场、死亡/胜利、三种仪式和 reduced-motion 快速路径截图。
- `boss-entrance-390x844.png` 的 Boss 主动 radial 危险圈、Boss 本体、玩家轮廓与登场标题同时可读；暗角未覆盖危险预警。
- 人工检查全部矩阵与专项截图：无黑屏、无横向溢出、无关键遮挡，移动端与桌面端面板均完整。

## 浏览器运行与性能

- `p4-browser-smoke.json`：开局、暂停/恢复、Boss 1.2s 入场、失败/胜利延迟结算、三种仪式及 reduced-motion 全部通过，浏览器错误为 0。
- 绘本模式 `?bench=400` 真实壁钟 62 秒，`illustrated/ready`，avg 8.15ms、p95 15.0ms、p99 23.7ms，峰值 593 实体/400 敌人，无 PerfScaler 降级、无非预期错误。
- 相对 P3 最终基线 avg 8.13ms，平均帧耗时回退约 0.25%；p95 从 14.0ms 到 15.0ms，p99 从 24.0ms 改善到 23.7ms。
- 强制 `?art=pixel` 真实壁钟 60.1 秒、模拟推进 60.05 秒，绘本资源请求为 0，无错误、无黑屏。
- 16 个 `runtime/shared/ui/icons/*.webp` 404 是 P1 已定义的可选图标 fallback，原始请求保留在 JSON 证据中；字符/DOM fallback 正常。

## 自动检查与独立审查

- `node --check js/audio.js js/game.js js/ui.js`、`git diff --check`：通过。
- `node scripts/validate-illustrated-manifest.mjs`：schema/index/reference/shared/graveyard/production/catalog 全部通过。
- 最终 32 个测试文件、238 项全部通过：主测试链 209/209；legacy 图集 17/17；协调器 11/11；38 张源表 fresh/incremental 构建 1/1。
- 38-sheet 构建耗时 743.57 秒并以状态 0 结束；资源敏感测试按顶层用例串行隔离，避免本机 2 核环境产生 ImageMagick 内存峰值。
- 独立只读审查先发现 Boss 新音效额外消耗共享 RNG；修复后复核为 PASS。最终测试同时验证新 Boss 音效与旧 `slam()` 的同步 RNG 消耗均为 220 次，且 BGM 淡出在胜负音效 duck 之后接管包络。

## 偏离与边界

计划表写有死亡时 `update dt×0.3`，但这会直接改变玩法仿真，和第 1 节“视觉改动不得影响玩法”冲突；本实现改为冻结玩法、仅在 render 的 `try/finally` 内临时推进表现时间，异常时也恢复真实 `G.time`。Boss 三连鼓首击保持与旧 `Sfx.slam()` 相同的同步噪声缓冲初始化时机，后两击只复用缓存，不改变共享 RNG 顺序。P4 没有新增素材、第三方运行时依赖或网络依赖，也没有触碰用户已有 `.factory/`、`.omo/`、研究文档等无关未跟踪内容。
