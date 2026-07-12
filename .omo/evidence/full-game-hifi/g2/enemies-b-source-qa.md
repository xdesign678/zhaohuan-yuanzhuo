# enemies-b-actions-4x4 源表 QA

- SHA256：`bc61e234d633e2e77acc855491e33dd5b76d7c02bd165da7ddab534db06fb4b4`
- 原始尺寸：1254×1254，sRGB；源图保留。
- 四边 12px alpha mean：top=0、bottom=0、left=0、right=0。
- 主要连通域：16；预期：16；逐格运行时提取：16/16。
- 小型非主体连通域：3，烘焙时丢弃，避免装饰碎屑污染战斗辨识。
- 角色：蛮兽、恶魔、财宝哥布林、暗影弓手四列身份和四行动作均可辨，武器与服装跨行一致。
- 结论：`PASS_SOURCE_AND_EXTRACTION`。
