# drops-4x2 源表 QA

- SHA256：`2f35bc84641b5c5831a635f7248ecbdb7f0f05fc57cc144770ad8a27249213e7`
- 原始尺寸：1254×1254，sRGB；源图保留。
- 4×2 主要连通域：8；逐格运行时提取：8/8；小型碎屑域：0。
- 对象：经验晶体、金币、宝箱、治疗物、合体符、魂印、炸弹、磁铁；均为真实位图且移动端轮廓可辨。
- 自动边界取色、soft matte、despill、edge-contract=1 后进入 256×256 安全画布。
- 结论：`PASS_SOURCE_AND_EXTRACTION`。
