# G3 移动端预算合同

## G2 实测基线

- 9 张 atlas，100 个序列，108 个唯一 rect。
- atlas 文件：4,222,028 B；pack JSON：93,669 B；分关请求：4,315,697 B（4.116 MiB）。
- atlas 解码：32,636,928 B（31.125 MiB）。
- 两张复用环境 atlas 仅消费 12 个 rect，却占 7.125 MiB 解码，G3 不允许复制该低占用布局。

## 硬门槛

| Tier | 单格 | 单 atlas 最大尺寸 | 单 atlas 最大字节 | 单 atlas 最大解码 |
|---|---:|---:|---:|---:|
| high | 256 | 1024×1024 | 786,432 B | 4 MiB |
| balanced | 192 | 768×768 | 458,752 B | 2.25 MiB |
| low | 128 | 512×512 | 229,376 B | 1 MiB |

- atlas 占用率至少 75%。
- high 分关总请求不超过 5.5 MiB，活跃解码不超过 32 MiB，切关峰值不超过 40 MiB。
- balanced：18 MiB 常驻、20.25 MiB 峰值；low：8 MiB 常驻、9 MiB 峰值。
- 单物理 shard：不超过 32 个唯一帧；high 压缩不超过 1.5 MiB、解码不超过 8 MiB。
- 帧缓存：2 MiB 或 256 项，先到者淘汰；Service Worker 绘本缓存 G7 上限 24 MiB。
- 阈值等于 PASS，阈值加 1 必须 FAIL；压缩很小但解码超限仍 FAIL。

## 自动计算

```text
atlasDecoded = width * height * 4
atlasOccupancy = uniqueReferencedRectArea / atlasArea
packBytes = packJsonBytes + sum(uniqueAtlasFileBytes)
packDecoded = sum(atlas.width * atlas.height * 4)
transitionPeak = residentDecoded + maxConcurrentDecode * maxSingleAtlasDecoded
```

降级顺序固定：停止 deferred/prefetch → 清旧关/旧档/帧缓存 → high→balanced→low → 仅 critical shard、其余逐实体 pixel → 整局 pixel。危险预警不可降级删除。
