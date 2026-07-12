# G3 完整回滚演练

演练在 `/tmp` 的本地 clone 中执行，不触碰主工作区：

```bash
git revert --no-commit 69a1ec5..HEAD
git diff --exit-code 69a1ec5 --
```

结果：PASS。测试时逆序撤销 16 个 G3 提交后，索引/工作树内容与 `69a1ec5` 完全一致，且没有新增未跟踪文件。最终证据提交后，范围命令仍按 `69a1ec5..HEAD` 自动包含新增 G3 提交；第二轮 Reviewer 需再次独立演练。

紧急运行时切换：`?art=pixel`。它只负责立即降级，不作为源码回滚的替代品。
