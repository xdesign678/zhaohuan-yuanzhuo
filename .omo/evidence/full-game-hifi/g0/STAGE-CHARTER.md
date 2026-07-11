# G0 阶段合同

- Owner：Commander（当前 Paseo Goal 主会话）
- 输入：`master@5429f1808afd545d6c2a70c58ee28edd8d8925b5`、现有像素版、未跟踪高保真 Demo 与研究资产。
- 输出：受保护的像素基线标签、独立功能分支、源码与素材哈希、三档浏览器截图、性能基线及回滚验证证据。
- 精确命令：见 `COMMANDS.md`；所有浏览器捕获和验证命令也写入对应原始日志。
- 二元通过标准：标签 `pixel-v1-baseline-20260712` 精确指向 `5429f18`；当前分支为 `feat/illustrated-outline-hifi`；未跟踪文件无删除或覆盖；关键源码与 Demo 已哈希；像素版和 Demo 均完成 390×844、768×900、1280×900 捕获；语法与 smoke 通过；性能基线可复核。
- 回滚方法：`git switch master` 或 `git switch --detach pixel-v1-baseline-20260712`；不得删除标签，不得合并或推送。
- 证据路径：`/root/zhaohuan/.omo/evidence/full-game-hifi/g0/`

## 停止条件闸门

- 当前分支：`master`
- 当前 HEAD：`5429f1808afd545d6c2a70c58ee28edd8d8925b5`
- 预期基线：`5429f18`
- 标签初始状态：不存在
- 已跟踪改动：无
- 未跟踪文件：存在，完整清单见 `git-status-before.txt` 和 `untracked-before.txt`
- 结论：PASS，可继续 G0；不得清理未跟踪文件。

## 基线保护结果

- 当前分支：`feat/illustrated-outline-hifi`
- 当前 HEAD：`5429f1808afd545d6c2a70c58ee28edd8d8925b5`
- 固定标签：`pixel-v1-baseline-20260712`
- 标签目标：`5429f1808afd545d6c2a70c58ee28edd8d8925b5`
- 原有未跟踪文件缺失数：`0`
- 结论：PASS；后续新画风工作仅发生在功能分支。

## 阶段结果

- 像素版截图：390×844、768×900、1280×900，均为真实战斗态，目视通过。
- 高保真 Demo 截图：390×844、768×900、1280×900，均显示本地图集加载并运行，目视通过。
- 浏览器错误：console `0`、exception `0`、network failure `0`、HTTP 4xx/5xx `0`。
- JS syntax：11/11 文件通过。
- smoke：既有 5177 服务与隔离 5178 服务均返回 HTTP 200、10165 bytes。
- 本机性能基线：400 敌人，内部绘制 p95 `9.70ms`、p99 `16.50ms`、无降级；无头 Chromium rAF 中位约 `29.94 FPS`，不得当作物理手机达标证据。
- G0 最终判定：`PASS`。
