# 召唤师幸存者 H5

手机竖屏 Phaser 3 + TypeScript + Vite 游戏。保留现有技术栈、配置驱动内容和资产 key；Phaser 从 `public/vendor/phaser.min.js` 全局加载，业务仅导入类型，避免重复打包。

涉及战斗性能时遵守 SpatialGrid、对象池、伤害 tick 与索敌节流；涉及元素反应时验证冷却与连锁上限；涉及存档时保留临时键校验、主键和坏档回退。详细数值和验收入口按所改部分查阅：

- [技术栈（固定，不要替换）](agent-guides/contract-03.md)
- [架构约定](agent-guides/contract-04.md)
- [性能红线（违反必掉帧）](agent-guides/contract-06.md)
- [连携防雪崩（必须）](agent-guides/contract-07.md)
- [美术规范（摘要，详见 plan.md 第 8 节）](agent-guides/contract-08.md)
- [移动端](agent-guides/contract-09.md)
- [验收命令](agent-guides/contract-10.md)
- [里程碑闸门（done-when）](agent-guides/contract-11.md)

继续原建设计划时按 M0→M5 的现有验收推进；普通局部修改仅验证相关行为。完成独立阶段后中文精确提交，不因旧的四周计划或模型名称改变当前任务范围。
