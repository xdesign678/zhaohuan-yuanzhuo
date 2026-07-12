# heroes-actions-4x4 源表 QA

- 输入：`assets/illustrated-outline/source-sheets/graveyard/heroes-actions-4x4.png`
- SHA256：`ca566a5c7288142f4412c18b2aa83d57bb8af92316c4cd49e261c384badfb098`
- 原始尺寸：1254×1254，sRGB；源图原样保留。
- 网格：4×4；列身份和四行动作目视一致，没有串格。
- 外沿复核：以 `#ff00ff`、18% fuzz 建立 QA alpha 后，上/下/左/右各 12 px 边缘 alpha mean 均为 0；右下格暗影狼没有触边或截断。
- 色键观察：背景存在轻微洋红采样变化，因此运行时处理禁止依赖单一角点；使用边界连通去色与 despill。
- 结论：`PASS_SOURCE`。允许进入确定性归一、逐格透明化和运行时图集 QA。

## 精确命令

```sh
identify -format '%w %h %[channels]\n' assets/illustrated-outline/source-sheets/graveyard/heroes-actions-4x4.png
sha256sum assets/illustrated-outline/source-sheets/graveyard/heroes-actions-4x4.png
convert assets/illustrated-outline/source-sheets/graveyard/heroes-actions-4x4.png -alpha on -fuzz 18% -transparent '#ff00ff' -alpha extract /tmp/zhaohuan-g2-qa/heroes-alpha.png
convert /tmp/zhaohuan-g2-qa/heroes-alpha.png -crop 1254x12+0+0 +repage -format '%[fx:mean]' info:
convert /tmp/zhaohuan-g2-qa/heroes-alpha.png -crop 1254x12+0+1242 +repage -format '%[fx:mean]' info:
convert /tmp/zhaohuan-g2-qa/heroes-alpha.png -crop 12x1254+0+0 +repage -format '%[fx:mean]' info:
convert /tmp/zhaohuan-g2-qa/heroes-alpha.png -crop 12x1254+1242+0 +repage -format '%[fx:mean]' info:
```
