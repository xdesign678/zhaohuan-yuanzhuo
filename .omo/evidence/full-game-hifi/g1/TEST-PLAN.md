# G1 测试计划

先写 `tests/illustrated-manifest.test.mjs`，再实现 schema、index、pack、catalog 与 validator。

二元闸门：

1. schema 必须声明用户要求的 12 个字段。
2. 正式 index 与参考 pack 必须通过。
3. 删除任何必填字段必须失败。
4. 重复序列、断帧、未知 atlas、图集越界、错误 eventFrame 必须失败。
5. fallback 无像素/Canvas 终点或像素 key 不存在必须失败。
6. catalog 必须与运行时 30 召唤物、43 敌人、7 关卡精确一致。
7. G1 参考帧必须显式标为 `productionReady=false`，不得冒充 G2 完成度。
