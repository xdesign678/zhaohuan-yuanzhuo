# P0 绘本模式转正 · 阶段证据

基线为 `ead43df3aad011d95a9e7bcf08e8d5a07cf0b103`，截图使用同一正式游戏、同一视口和真实 Canvas 运行时采集。P0 后无参数进入即加载墓园绘本资源，20 秒战斗从旧像素地面和角色切换为正式绘本图集，角色轮廓、地标与 HUD 在 390×844 和 1280×900 均清晰。升级弹窗布局与基线一致，没有新增横向溢出；390 宽菜单新增 48px 高、计算字号 14px 的画风按钮，加载时显示“画卷加载中…”，ready 后隐藏。`?art=pixel` 的 60 秒回归保持旧像素观感且绘本请求为 0；第二关熔岩运行 30 秒时强制发布 pixel/pixel，启动前后绘本请求数保持 37→37。最终菜单截图已在独立审查修复后重新采集。

## 截图矩阵

- `baseline/`：P0 前的主菜单、20 秒战斗、升级弹窗，各含 390×844 与 1280×900。
- `after/`：P0 后同矩阵；另含加载提示、默认绘本 60 秒、强制像素 60 秒、第二关熔岩 30 秒。
- 20 秒战斗通过正式 `startRun` 后推进 1200 个 60Hz update，并在最终真实 Canvas 帧冻结截图；60/30 秒回归为避免随机升级浮层遮挡，QA 运行中禁止经验升级，不修改生产代码。

## 自动检查

- `node --check js/art-renderer.js js/save.js js/ui.js js/game.js`：通过。
- 全部 23 个 `*.test.mjs` 文件分五批运行，共 192/192 通过：画风/渲染 21，配置/rebaseline 13，协调器/像素负例 19，38-sheet fresh/incremental 1，其余产品与管线测试 138。
- 38-sheet 构建门证明 fresh、无变更缓存、单 sheet 失效、恢复与逆序调度确定性；生产黄金门另行锁定 492 个正式 pack 帧、501 个运行帧、32 个 atlas、整树/pack/report/manifest/config 哈希与完整 RGBA 哈希。
- `node scripts/validate-illustrated-manifest.mjs`：所有 schema/index/reference/shared/graveyard/catalog 检查通过。
- 三条浏览器回归的 page error 均为 0，390 宽 `scrollWidth === innerWidth`。

## 第 6 节命令偏离与基线修复

本机 Node 22.22.1 执行计划书原文 `node --test tests/` 会把目录当模块并报 `Cannot find module '/root/zhaohuan/tests'`，因此使用显式文件清单分批执行，23 个测试文件无遗漏。旧 G2 配置仍停留在 96 帧/7 atlas，已用最终 pack 与 pipeline report 确定性重建为 492 帧/32 atlas；rebaseline 会拒绝凭空注入的 report cell，只允许精确黄金哈希下 9 个已知历史运行帧。像素 gutter 使用生产处理器同一 `ALIGNMENT_SAFE_BORDER = 4` 合同，未修改素材像素或玩法数据。独立只读审查发现的“非墓园预选仍可启动绘本请求”和按钮字号失效均已修复并加入回归测试。
