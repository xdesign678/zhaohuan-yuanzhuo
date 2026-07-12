# boss-specials-4x2 源表 QA

- SHA256：`0a0bff64e286d94d7a0a4d7c948624c14f68f0053e3ef22e024e23247ed03199`
- 原始尺寸：1254×1254，sRGB；源图保留。
- 4×2 主要连通域：8；逐格运行时提取：8/8。
- 映射：telegraph 0/1、cast 0/1、phase 0/1、attack 1、death 1。
- 四边 12px alpha mean：top=0、bottom=0、left=0、right=0。
- 八帧提取后均位于 224×224 安全内容区，鹿角、巨剑、披风没有裁切。
- phase 1 使用受控琥珀甲缝变化，不依赖光环；危险圈和攻击轨迹继续由 Canvas 层绘制。
- 结论：`PASS_SOURCE_AND_EXTRACTION`。
