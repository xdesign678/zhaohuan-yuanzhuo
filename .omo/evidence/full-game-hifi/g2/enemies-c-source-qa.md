# enemies-c-actions-4x4 源表 QA

- SHA256：`f58b83beee35ccb90c2d1686f4b397a467f23613881fb5f855e023b5315eb767`
- 原始尺寸：1254×1254，sRGB；源图保留。
- 四边 12px alpha mean：top=0、bottom=0、left=0、right=0。
- 主要连通域：16；逐格运行时提取：16/16；小型装饰域 18 个均不进入正式帧。
- 身份：自爆魔、分裂史莱姆、小史莱姆、鹿角死亡骑士 Boss 轮廓独立；Boss 不是普通敌人放大。
- Boss 提取后四帧都在 224×224 安全区内，鹿角与巨剑无裁切。
- 结论：`PASS_SOURCE_AND_EXTRACTION`。
