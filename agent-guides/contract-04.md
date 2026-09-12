# 路径说明

命令和代码路径相对项目根目录；按所改模块读取。

## 架构约定
- 目录见 plan.md 第 2 节：`scenes/ core/ systems/ data/ entities/ ui/ storage/ utils/` + `assets/` + `tools/art/`。
- **配置驱动**：宠物/敌人/卡/连携/数值全部在 `src/data/*Defs.ts`；新增内容只改配置 + 可选一个行为函数，**不动主循环**。
- **美术与逻辑解耦**：sprite 一律经 `utils/AssetKeys` 用 key 索引；先几何占位跑通，后换图集，零逻辑改动。
- 主循环顺序：输入→刷怪→宠物索敌/攻击→敌人移动→碰撞(SpatialGrid)→伤害结算→元素反应→经验/升级→波次→UI。

