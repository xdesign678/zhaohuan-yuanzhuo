# G4–G6 资产量产清单基线

## 角色

- 24 个普通召唤物 × base/evolved-a/evolved-b = 72 个形态。
- 6 个 Union = 6 个形态。
- 总计 78 个形态 × idle/move/attack/hit/death = 390 个必需序列。
- G2 仅有 skeleton、firesprite、wolf 三个 base，原始形态覆盖 3/78；按 shared 七关部署口径仍为 0/78。
- 分片：shared-player、summons-undead/infernal/storm/frost/holy/venom。

## 敌人与关卡

- 36 个普通敌人 × 5 动作 + 7 个 Boss × 8 动作 = 236 个必需序列。
- G2 墓园已覆盖 12/43 敌人实体、63/236 序列；缺 31 个实体、173 个序列。
- 其余关卡：lava、ice、swamp、desert、void 各 5 普通敌人 + 1 Boss；abyss 另有独立 boss_abyss。
- 纯调色、像素别名、简单放大、精英彩圈均不能计作独立绘本实体。
- 每关必须有 4 个 floor variants、独立 terrain 和至少 5 个身份场景件。

## 共享世界实体与 UI

- 仍需独立位图：cursed shrine、golden egg、ancient chest、merchant、death reaper。
- 程序 Canvas 只保留阴影、危险圈、轨迹、pool、轻粒子、命中/状态/屏幕反馈和 HUD 数据绘制。
- 实际 UI 验收面为 28 个，不只 Catalog 的 8 个；角色肖像从 78 个正式形态确定性导出。
- UI 状态应使用独立 `ui-assets.v1.json`，不能硬塞进角色动画 schema。

## 覆盖率

以下每项必须分别达到 100%，禁止平均：entity、sequence、frameDepth、runtime Canvas、pack、UI surface。reference prototype、pixel fallback、别名/调色冒充、404、不可达素材、未声明方向镜像均计 0。
