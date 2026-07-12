# G2 第二轮最终审查记录

- Agent：`ba0946b5-897b-499c-87af-5370e6b6c86c`
- Provider：`codex`
- Model：`gpt-5.6-sol`
- Thinking：`xhigh`
- Cwd：`/root/zhaohuan`
- Worktree：`null`
- 结论：`REJECT`

## 可复现阻塞项

1. 性能场景会被升级弹窗暂停。
   - 两次隔离重跑均在 `state=levelup`、`enemies=190`、`simulationSeconds=14.5` 停住。
   - 原因：`startBattle()` 把 XP 恢复为 0，性能场景只锁定生命，没有隔离升级弹窗。
   - 修复方向：性能夹具开始计时前把 XP 固定为大负值并清空 `pendingLv`；只隔离 QA 场景，不修改游戏玩法。
2. 失败回退场景的统一错误聚合不完整。
   - `failureFallback()` 丢弃 HTTP 错误，并把该场景全部 `Network.loadingFailed` 当作预期。
   - 额外 404 或非预期网络失败可能不进入统一 verdict。
   - 修复方向：按 requestId 记录失败 URL；只豁免故意阻断的 `heroes-actions.webp`，其余 network/HTTP/console/exception 全部进入总错误数组。

## 已独立确认通过的项目

- 3 个首发召唤物和 12 类敌人/Boss 进入正式 Canvas 路径且轮廓可辨。
- Boss `summon` 冷却实测从 `0.17` 重置为 `14`，姿态从 `cast 0` 到 `cast 1`，并生成 6 个援军；没有修改冷却、伤害或碰撞。
- 视觉层级、中文断行、像素永久回退、基线标签与“物理手机证据留到 G8”的边界无阻塞。
- Reviewer 全程只读，HEAD 未变化，未提交、未创建 worktree。

本记录保留第二轮 REJECT 事实。修复后必须重跑完整浏览器门禁，并由新的独立 xhigh Reviewer 复审。
