# G3 G2 Golden 报告

- 固定来源提交：`69a1ec5a47f141d83972945130444d2a55ac3996`。
- runtime 完整树 SHA256：`d8c982be3f5858d7204054b12b2ec7fc0c8c4e2c7e7a5fd65a0929aa83b8571d`。
- pack SHA256：`60ff301918fcd178136a527b46ffd7857789e49a4474142e112c6dd4c0d7bb7e`。
- pipeline report SHA256：`4abbb98e86adbfa8f131dacc6d175b3b3f983e73e2684e089b9e36ca09905634`。
- Manifest SHA256：`0907cdd5452db13153988ddd2e7c499fb09ef5efc7a243fac51252c5770a0f46`。
- 96 帧 RGBA8 聚合：25,165,824 B，SHA256 `cb2a7dfa212069e780aa2031c4fa0d3f6441c3291c2ad6ffa0690b8627911ba8`。
- inventory：96 帧、7 张正式图集、100 个序列；完整 runtime digest 131 entries / 104 files。

二元结果：

- fresh 完整树 = 固定 golden：PASS。
- incremental 完整树 = fresh 完整树：PASS。
- 多余旧文件会被识别：PASS。
- 一字节漂移失去 golden 身份并被拒绝：PASS。
- G2 预算例外只匹配上述精确哈希和四个既知错误码：PASS。
- 7 源表内容寻址 fresh build 的 normalized runtime 完整树等于 golden：PASS。
- 分表 build 的 pack 字节与 96 帧 RGBA 聚合等于 golden：PASS。
- 无变化 8/8 cache hit，单源表变化只重建自身与 assemble，恢复命中旧 cache：PASS。

唯一兼容例外为 `g2-approved-budget-v1`，错误码固定为 `FRAME_CACHE_BYTES_EXCEEDED`、`SHARD_BYTES_EXCEEDED`、`SHARD_DECODED_BYTES_EXCEEDED`、`SHARD_FRAMES_EXCEEDED`。任何字节、清单、报告或哈希变化都会使例外失效。

最终 config SHA256 为 `f374219778a87ce3ee4ec7fba3aaf898aa990f21a20286cf989ca19fc8b4ba15`；它包含 96 帧正式 anchor/events/components/gameplayProfile/actionStrategy，但不改变 G2 runtime、pack 或 Manifest 字节。
