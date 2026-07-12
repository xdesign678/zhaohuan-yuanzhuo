# G3 真实像素合同报告

## 检查面

- 文件签名：只接受真实 PNG/WebP，拒绝扩展名伪装和 HTTP 200 HTML。
- 解码：ImageMagick 固定解码到 RGBA8，并核对尺寸和解码字节数。
- 单帧：拒绝全透明、12 px 外边距非透明、真实 alpha 内容框不一致、alpha 5–32 色键 halo、可见连通域未声明。
- 图集：rect 必须唯一、尺寸一致、不越界，并与对应源帧的 alpha 和可见 RGB 一致。
- 透明语义：alpha 必须逐字节一致；alpha 为 0 的 RGB 不参与比较，因为浏览器按预乘 alpha 显示且 lossless WebP 可合法重写不可见 RGB。

## 结果

- 像素定向与编排集成测试：16/16 PASS。
- 完整快速门禁中的像素相关测试：全部 PASS。
- 原 G2：96 帧、7 图集，`pixelContract.ok = true`。
- 将 `frames/player-default/idle-0.png` 替换为真实蝙蝠帧后：FAIL，稳定错误码 `ATLAS_RECT_PIXEL_MISMATCH`。
- alpha 24 的洋红/绿色键色残留：FAIL，`CHROMA_KEY_HALO`。
- 不透明未声明卫星：FAIL，`UNDECLARED_ALPHA_COMPONENT`。
- 透明边距、空帧、错误内容框、交换 rect、HTML 假图片：分别按独立错误码 FAIL。

历史 G2 中仅存在 alpha 1–4 的不可见抠图噪声；它不构成可见连通域，但 alpha/内容框/边距仍被严格核对。新素材同样使用该机器阈值，不允许通过 metadata 自述绕过实际文件检查。
