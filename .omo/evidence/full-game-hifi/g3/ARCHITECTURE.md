# G3 量产线决策

## 发布模型

```text
source sheets + source registry
  -> semantic shard candidates
  -> Commander deterministic merge
  -> candidate frames/atlases/pack/reports
  -> schema + image + budget + golden validation
  -> immutable revision directory
  -> atomic index pointer replacement
```

- 分片是语义所有权边界，不是最终图集边界。
- Worker 只能写自己的候选分片；不能写正式 `runtime/`、`packs/` 或中央 Manifest。
- Commander 必须恰好收到项目声明的全部 required shards；缺失、重复、未知分片都失败。
- 动画唯一键：`entity|skin|action|direction|qualityTier`。
- source cell、atlas ID、输出路径和归一化 semantic key 全局唯一；禁止 last-write-wins。
- atlas rect 来自 packer 的实际结果，不能按输入 row/column 重新推算。
- G3 只建立能力并无差异复构 G2，不把多关切换提前接入正式 renderer。

## 事务边界

- 构建锁使用独占创建。
- 全部候选在同文件系统 sibling staging 中完成。
- revision 目录不可变；pack、atlas 与报告验证全部通过后才能发布。
- 最后只原子替换小型 index/pointer JSON。
- 任一 failpoint、强制终止或并发冲突后，正式树必须是完整旧版或完整新版，不能混合。

## 确定性

- 规范化 JSON 使用 ASCII 码点排序、固定缩进和单个末尾换行。
- 缓存键只含工具 ABI、规范化配置、源 SHA、上游 key、处理器/编码器指纹；禁止 mtime、绝对路径、worker ID 和 shard 数量。
- 环境固定：`LC_ALL=C`、`TZ=UTC`、`SOURCE_DATE_EPOCH=0`、图像线程数 1。
- fresh 与 incremental 比较完整输出树：相对路径、字节数、SHA256；多余旧文件同样失败。

## 语义边界

- `visualBounds` 可由 alpha 推导。
- hurtbox/collision/attack box 仍由玩法层或显式 profile 拥有，不能由图片自动改变。
- event metadata 必须绑定动作策略；G3 需验证结构与唯一性，但正式伤害时点仍以现有玩法逻辑为真值。
- G2 已批准产物作为固定 golden，从 Git object 提取；测试不得运行时刷新 golden。
