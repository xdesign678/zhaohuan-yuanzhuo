# G3 首轮独立 xhigh 审查

- Reviewer：`e57488ff-f779-4860-824d-72836152791b`
- 路由：`codex / gpt-5.6-sol / xhigh`
- 目录：`/root/zhaohuan`
- 最终裁决：`REJECT`

## 独立复现的阻断

1. 发布会改变已验证候选。候选 root hash 为 `d8c982be...8571d`，发布后为 `52e84837...b49f7`，`hashesEqual=false`，发布树不能再次通过候选验证，G2 精确预算例外失效。
2. 在 revision rename 后、pointer 切换前真实 `SIGKILL`，旧 pointer 保持 `old`，但 revisions 变为 `[new, old]` 且 `.publish.lock` 残留，后续发布永久冲突。
3. 尚无项目级 required shards、跨分片全局唯一合并、真实内容寻址 incremental build、构建环境/编码器指纹固定；旧 golden 的“incremental”仍重建 96/96 PNG。
4. pipeline 配置不能声明 anchor、events、合法 satellite components、gameplay profile/action strategy；coordinator 自行伪造单 primary。
5. 回滚命令只撤销最后一个提交，不能还原 G3 全范围；整个 G3 证据目录未跟踪，clone 不能取得。

## 其余结论

- Git 分支、master、annotated pixel tag peel：PASS。
- Strict JSON、基础路径/symlink 防护：PASS。
- 快速门禁：Reviewer 独立实测 59 pass / 0 fail / 0 skip/todo。
- G2 固定快速验证、预算边界、真实像素负例：PASS。
- Chromium 原始 JSON 与 13 张截图内部一致并可解码，但 Reviewer 未独立重跑浏览器。
- G4–G8 边界和中文证据：PASS。

通过项不能抵消发布一致性、强杀原子性、量产能力、回滚和证据持久性的硬失败。修复要求以 Reviewer 原始 Paseo 会话为准；下一轮必须使用新的独立 xhigh Reviewer。
