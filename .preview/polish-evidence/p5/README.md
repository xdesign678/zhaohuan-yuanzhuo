# P5 氛围与音频深化 · 阶段证据

基线为 `5c95a06`（P4 阶段提交）。墓园绘本战斗新增两层 1/8 分辨率的确定性墨雾，使用克制的 multiply/soft-light 混合并在性能 stage≥2 时完全关闭；雾位于 Boss/精英危险预警之前，玩家、敌人和预警不会被覆盖。光洞 stage<2 上限从 40 提到严格 48、stage≥2 保持 12；计划表的 grade 0.18–0.22 与 `DESIGN.md` 固定合同冲突，因此实现继续保持 grade 0.12、darkness 0.72、vignette 0.20。音频新增轻/中/重三档与 slash/pierce/blunt/magic 四族、独立变体和重击分层，同时增加极低音量风声与 30–90 秒乌鸦/低语；hover/confirm/back/page 四种 UI 音已接线。新增变体和 ambient 使用音频私有 PRNG，旧 hit 系列及 P4 Boss 音仍保留原共享 RNG 消耗预算。

## 截图矩阵

- `baseline/`：P4 完成态的主菜单、战斗 20 秒、升级弹窗，视口 390×844 与 1280×900；另保留 P4 运行基线 JSON。
- `after/`：P5 当前态同矩阵，以及确定性战斗夹具；夹具同时包含玩家、Boss、精英、火焰/火墙/池面和多类危险圈。
- 人工检查移动端与桌面端截图：雾层无突兀色块，Boss、玩家轮廓、文字和红/橙/绿色危险边界清楚，无黑屏或横向溢出。

## 浏览器运行、音频与性能

- `p5-browser-smoke.json`：真实 pointer 事件验证 mouse hover 只触发一次、touch hover 被过滤、confirm 无双响、back/page 分流正确；mute 往返与 ambient GainNode 均无异常，浏览器错误为 0。
- 最终无竞争 `?bench=400` 真实壁钟 61.7 秒：avg 8.27ms、p95 14.6ms、p99 25.3ms，峰值 601 实体/400 敌人，无 PerfScaler 降级、无非预期错误。
- 相对 P4 基线 avg 8.15ms，平均帧耗时回退约 1.47%，低于 P5-6 的 10%；p95 从 15.0ms 改善到 14.6ms，p99 从 23.7ms 到 25.3ms。
- `runtime-browser-contended.json` 保留一次被拒绝的诊断运行：独立审查 Agent 同时占用 2 核主机跑重型素材测试，导致 avg 17.75ms/stage3；停止竞争后的两次隔离复测分别为 8.46ms 和最终 8.27ms，证明不是代码持续回退。
- 强制 `?art=pixel` 真实壁钟 60.2 秒、模拟推进 60.07 秒，绘本请求为 0，无错误、无黑屏。
- 16 个 `runtime/shared/ui/icons/*.webp` 404 是既定可选 fallback，原始请求保留在 JSON；字符/DOM fallback 正常。

## 自动检查与边界

- `node --check`（audio/data/game/ui）、`git diff --check`、Manifest schema/index/reference/shared/graveyard/production/catalog：通过。
- 最终 34 个测试文件、247 项全部通过：主链 218/218、素材处理 17/17、协调器 11/11、38-sheet fresh/incremental 构建 1/1；最后一项耗时 715.55 秒并以状态 0 结束。
- 独立只读审查结论 PASS；其指出的运行中 art failed ambient 延迟停止已修为随 60ms 音乐调度周期自检，并加入 fake AudioContext 回归。
- 没有改 damage/collision/cooldown/entity/update/save；雾与音频私有状态不进入玩法或存档。没有新增素材、网络请求、第三方运行时依赖，也没有触碰用户无关未跟踪内容。
