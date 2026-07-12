# G3 发布事务恢复报告

首轮 Reviewer 复现：revision rename 后、pointer 切换前 SIGKILL 会留下孤儿 revision 和永久 `.publish.lock`。

修复后合同：

- 持久 journal 状态：prepared、staging、revision-moving、revision-moved、pointer-writing、pointer-committed。
- owner：operationId、PID、Linux process start token、boot ID，防 PID 复用。
- 下一次 publish 自动恢复；CLI 另有 `recover --store` 显式恢复。
- pointer 未提交：删除本事务 staging、pointer temp、孤儿 revision、journal、lock。
- pointer 已提交：保留新 revision，仅删除事务残留。
- 自定义 revisions/pointer/lock/journal 同时做 lexical 与 realpath containment，拒绝 symlink 逃逸。

真实子进程门禁 15/15 PASS，覆盖：build 中 SIGKILL、revision rename 后 SIGKILL、pointer temp 阶段 SIGKILL、pointer 已提交后 SIGKILL、继续发布、并发锁、PID 复用、路径逃逸及既有 failpoints。
