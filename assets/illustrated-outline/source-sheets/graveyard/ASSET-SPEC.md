# 墓园纵向切片资产规范

## 实体

- 玩家：`player:default`。
- fresh-save 初始召唤物：`skeleton`、`firesprite`、`wolf`。
- 墓园可出现敌人：`bat`、`zombie`、`slime`、`ghost`、`brute`、`demon`、`goblin`、`archer`、`bomber`、`splitter`、`splitling`、`boss`。

## 动作

- 玩家：idle、move、hit、death；attack 行仅作为 cast/移动过渡候选，不计正式攻击覆盖。
- 普通召唤物/敌人：idle、move、attack、hit、death。
- Boss：再增加 telegraph、cast、phase，并保留独立死亡变化。
- 核心掉落：gem、coin、chest、chicken、union_token、soulmark、bomb、magnet 各一枚独立静态位图。

## 画面合同

- 4×4 或 4×2 规则网格；每格角色完全隔离，洋红 `#ff00ff` 纯色背景。ImageGen 原始方图按实际尺寸无损保留，不伪造为 1024；处理时先整表确定性归一到 1024×1024，再按 256×256 网格裁切。
- 暖黑粗轮廓、手绘版画纹理、左上亮面、底部中心脚点、3/4 俯视。
- 禁止文字、标签、边框、UI、投影、地面、反射、水印、格间重叠。
- 青绿召唤师、骨面骷髅、橙色火灵、暗紫影狼；敌人保持骨面族群但有不同轮廓；Boss 绝不由普通敌人放大。

## 处理与 QA

- 先校验原图为不小于 1024×1024 的方图且边缘背景可连通，再使用 Lanczos 整表归一到 1024×1024；按固定网格裁切；只移除与边界连通的洋红；保留抗锯齿并去色边。
- 统一 256×256 透明画布与底部中心锚点，源图和处理脚本均保留。
- 逐格检查透明角、主体覆盖率、轮廓断裂、串格、错误身份、锚点漂移。
- 任何不合格格子必须重新生成对应 sheet，不得用程序几何角色或整图缩放替代。
