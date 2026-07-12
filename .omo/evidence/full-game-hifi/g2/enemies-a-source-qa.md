# enemies-a-actions-4x4 源表 QA

- 输入：`assets/illustrated-outline/source-sheets/graveyard/enemies-a-actions-4x4.png`
- SHA256：`4ac9542573136850b4182f3d865ee6e7ff99149b07f7a97b7716ee1ecc216f3e`
- 原始尺寸：1254×1254，sRGB；源图原样保留。
- 身份：蝙蝠、僵尸、史莱姆、幽灵四列轮廓独立；idle/move/attack/hit 四行动作可辨。
- 外沿：18% 洋红容差后，上/下/左/右各 12px alpha mean 均为 0。
- 连通域：1024×1024 归一后恰好 16 个面积不小于 1000px 的主要主体；测试证明每格可独立提取并重排到 256×256 安全画布。
- 边界：个别攻击姿势越过理论等分线，因此禁止直接固定裁切；以主要连通域为准提取，忽略源图中的小型装饰碎屑。
- 结论：`PASS_SOURCE`。

## 自动化证据

```text
node --test tests/graveyard-asset-pipeline.test.mjs
pass 1 / fail 0 / duration 44.975s
```
