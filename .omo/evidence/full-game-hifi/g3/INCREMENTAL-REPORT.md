# G3 多分片与增量构建报告

## Project registry

- `requiredShards` 与 `shards` 配置集合必须精确相等。
- 当前 G3 正式 required shard 为 `graveyard`；后续 G4–G6 通过 registry 增加，不允许未知/缺失/额外分片。
- 合并前跨分片检查 semanticKey、sourceCell、atlasId、outputPath 的 NFKC/case canonical 和 safeName 两类冲突。
- 原始 JSON 重复属性继续在解析前失败，禁止 last-write-wins。

## 内容寻址引擎

- key：工具 ABI、规范化配置、源 SHA、上游 keys、processor/encoder 指纹、声明输出、环境指纹。
- 排除：mtime、绝对 sourceRoot、workerId、shard 数量。
- 固定环境：`LC_ALL=C`、`TZ=UTC`、`SOURCE_DATE_EPOCH=0`、`MAGICK_THREAD_LIMIT=1`。
- 支持 private dependency outputs；最终发布树只含 public outputs。
- fresh、零变化、改单帧与依赖、删除/重命名、修改后还原、反序、失败原子、共享空 cache 并发汇合均有测试。

通用快速测试：incremental 8/8、registry 13/13 PASS。

## 真实墓园构建

- jobs：7 个 source sheet jobs + `assemble-graveyard`。
- 处理器指纹包括处理脚本、remove_chroma_key、Python、ImageMagick；编码器指纹包括 pack 脚本、reference pack、montage/WebP 版本。
- 最终 bundle 只包含 `runtime/graveyard` 和 `packs/graveyard.v2.json`，无 `.pipeline` fragment。
- 真实测试 1/1 PASS，137.8 秒；normalized runtime、pack 和 RGBA 均与 G2 golden 一致。
