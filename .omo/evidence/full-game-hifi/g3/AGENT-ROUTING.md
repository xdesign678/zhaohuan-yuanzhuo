# G3 Agent 路由证据

派发前已执行 `paseo provider models codex --thinking --json`，确认精确 model ID `gpt-5.6-sol`，允许 thinking ID `high` 与 `xhigh`。

| Agent | 任务 | Model | Thinking | Cwd | Worktree | Parent |
|---|---|---|---|---|---|---|
| `98fd0512-9b63-4431-98a3-e8e99445405d` | 量产线架构审计 | `gpt-5.6-sol` | `xhigh` | `/root/zhaohuan` | `null` | `null` |
| `93e10a99-a935-4eec-84dd-1acf02dbe51f` | 全游戏资产清单 | `gpt-5.6-sol` | `high` | `/root/zhaohuan` | `null` | `null` |
| `121493ea-4248-4118-a47b-da7d650ce91b` | 确定性工具审计 | `gpt-5.6-sol` | `high` | `/root/zhaohuan` | `null` | `null` |
| `11f911d5-55ae-4cce-bf70-4e73898f58ff` | 手机图集预算审计 | `gpt-5.6-sol` | `high` | `/root/zhaohuan` | `null` | `null` |
| `2c637a1d-591f-480f-b6c5-c4c3fffece75` | 量产线测试合同 | `gpt-5.6-sol` | `xhigh` | `/root/zhaohuan` | `null` | `null` |

五个会话均为只读平铺 Agent，无 worktree、无父 Agent，不允许派生孙代理；未使用 `max` 或 `ultra`。

## 第二批：互斥文件实现 Worker

派发前再次查询模型 ID。五个 Worker 均为 `gpt-5.6-sol / high`，从 G2 提交 `69a1ec5` 创建命名 worktree：

| Agent | 独占模块 | Cwd / Git branch | inspect Worktree |
|---|---|---|---|
| `4a4835b8-0c89-4107-9765-eb71214faf48` | canonical/tree hash | `/root/.paseo/worktrees/128gxq8l/g3-canonical` / `g3-canonical` | `null` |
| `08e7652e-4b36-426f-b790-188ccb768d37` | budget | `/root/.paseo/worktrees/128gxq8l/g3-budget` / `g3-budget` | `null` |
| `8a92f99d-07ad-4ae3-850e-5cff496506b9` | config/schema | `/root/.paseo/worktrees/128gxq8l/g3-config` / `g3-config` | `null` |
| `08742560-fba9-48c9-a7c8-fca4e97cc44f` | transaction | `/root/.paseo/worktrees/128gxq8l/g3-transaction` / `g3-transaction` | `null` |
| `d9dfdb4d-fecc-44fa-9f1f-6c07c2d6ef2b` | image contract | `/root/.paseo/worktrees/128gxq8l/g3-image-contract` / `g3-image-contract` | `null` |

Paseo 的 `Worktree` 元数据字段为 `null`，但 `Cwd` 指向命名 worktree，且 `git worktree list --porcelain` 逐项确认实际 worktree、分支和共同基线。五个 Worker 文件所有权互不重叠，禁止修改中央 CLI 或彼此模块。

## 第三批：中央协调器

- Agent：`e80bf9c1-68d4-4ebc-8c02-406fb33eeba1`
- Provider/Model/Thinking：`codex / gpt-5.6-sol / xhigh`
- Cwd：`/root/.paseo/worktrees/128gxq8l/g3-coordinator`
- Git branch：`g3-coordinator`，基线 `4d4664c`
- inspect Worktree：`null`；真实 worktree 由 Cwd 与 `git worktree list` 双重确认。
- ParentAgentId：`null`
- 独占范围：中央 coordinator/CLI、其黑盒与 G2 golden 测试、project registry；禁止修改五个共享基础模块和正式运行时。

## 第四批：真实像素门禁

- Agent：`5b679968-8201-4022-a6fa-98eec0d80402`
- Provider/Model/Thinking：`codex / gpt-5.6-sol / high`
- Cwd：`/root/.paseo/worktrees/128gxq8l/g3-pixel-validator`
- Git branch：`g3-pixel-validator`，基线 `42a38ad`
- inspect Worktree：`null`；Cwd 与 `git worktree list` 确认真实命名 worktree。
- ParentAgentId：`null`
- 独占范围：真实 PNG/WebP 像素解码、gutter/halo/连通域和 atlas rect 身份模块及其 fixtures 测试；禁止修改 coordinator。

## 首轮独立阶段 Reviewer

- Agent：`e57488ff-f779-4860-824d-72836152791b`
- Provider/Model/Thinking：`codex / gpt-5.6-sol / xhigh`
- Cwd：`/root/zhaohuan`
- ParentAgentId：`null`
- inspect Worktree：`null`；本轮为共享目录只读审计。
- 裁决：`REJECT`。独立复现发布树字节变化、SIGKILL 孤儿 revision/死锁，并指出多分片增量、元数据合同、完整回滚和证据持久性缺口。
- 完整摘要：`REVIEW-ROUND-1.md`。

## 第五批：首轮 REJECT 修复 Worker

派发前再次执行模型查询；三个命名 worktree 均从 `3ce94a0` 创建：

| Agent | 独占模块 | Model / Thinking | Cwd |
|---|---|---|---|
| `008266ff-3390-40ba-aeaf-c7bc5715ca37` | journal、stale lock、SIGKILL 恢复 | `gpt-5.6-sol / xhigh` | `/root/.paseo/worktrees/128gxq8l/g3-repair-transaction` |
| `18178346-7712-474a-8efe-cb8c1543b888` | project registry、跨分片合并、增量引擎 | `gpt-5.6-sol / xhigh` | `/root/.paseo/worktrees/128gxq8l/g3-repair-project` |
| `13735ef2-8d5a-485f-8dcc-4e8b49ba8d20` | pipeline 元数据 schema/config | `gpt-5.6-sol / high` | `/root/.paseo/worktrees/128gxq8l/g3-repair-metadata` |

三者 ParentAgentId 均为 `null`，未使用 max/ultra；中央 coordinator/CLI 仍由 Commander 单独集成。

## 真实墓园 build 会话异常

派发前再次查询模型并创建 `g3-repair-graveyard-build` 命名 worktree。Agent `219db2f4-c657-43aa-b61a-c8ee1973e77d` 与重试 Agent `cc442e35-955c-4980-b029-2aec60dbd9ec` 均显示正确 `gpt-5.6-sol / xhigh / Cwd`，但在任何活动日志或文件修改前进入基础设施 `error`。未进行第三次相同重试；Commander 在共享功能分支按同一文件边界实现并验证真实 build，避免触发三次同阻塞。

## 第二轮独立 Reviewer 启动阻塞

- `53757c78-a42c-47d5-814a-c027258af2fd`：`gpt-5.6-sol / xhigh / /root/zhaohuan`，LastUsage `null`，0 活动日志，启动即 `error`。
- 软归档本任务 3 个已完成 Worker 与 3 个零活动 error 会话后，重新查询精确模型路由。
- `cadc22e7-a8ae-4793-bd5c-ee8e2eee4b6a`：相同正确路由，LastUsage `null`，0 活动日志，启动即 `error`。
- Paseo daemon `0.1.105` reachable，Codex provider 显示 available；错误发生在模型执行前，不是代码审查裁决。

同类零活动启动错误已累计四次，触发 Stop 条件。未伪造 `APPROVE`，未将 G3 标为完成。完整记录见 `REVIEW-ROUND-2-BLOCKED.md`。
