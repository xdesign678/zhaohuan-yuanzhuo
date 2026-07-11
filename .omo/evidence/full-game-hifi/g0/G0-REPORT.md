# G0 基线保护报告

## 结论

`PASS`。像素版基线被固定在 `pixel-v1-baseline-20260712 -> 5429f1808afd545d6c2a70c58ee28edd8d8925b5`，当前开发分支为 `feat/illustrated-outline-hifi`，原有未跟踪文件缺失数为 0。

## 已闭环证据

- 像素源码与高保真 Demo 源图、图集、源码均有 SHA256 登记。
- 像素版与高保真 Demo 均完成 390×844、768×900、1280×900 真实 Chromium 捕获与目视检查。
- 浏览器 console、exception、network failure、HTTP error 均为 0。
- 11 个 `js/*.js` 文件通过 `node --check`；canonical 服务与隔离 smoke 均返回 HTTP 200。
- 400 敌人性能基线完成 60 秒原始采样。无头 rAF 约 30 FPS，仅作为本机可比基线；最终 Snapdragon 778G 与 iPhone 12 门槛仍必须以物理设备原始证据判定。

## 基线中发现并在功能分支修复的问题

首次真实浏览器捕获发现 `/favicon.ico` 404。修复只复用既有 `icon-192.png`：增加标准图标声明并确定性生成多尺寸 `favicon.ico`；没有修改玩法、渲染、数值、AI、RNG、存档或 PWA 入口。红绿与全量复跑证据见 `favicon-regression.txt`。

## 回滚

```bash
git switch master
# 或仅验证固定基线
git switch --detach pixel-v1-baseline-20260712
```

不得删除标签、不得合并到 master、不得 push。
