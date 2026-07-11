# 绘本粗描边高保真切片 QA

## 结论

PASS。页面使用 ImageGen 真实角色、敌人、Boss、道具和地面图集完成实时 Canvas 战斗，不是整张截图或程序几何角色替身。390、768、1280 三档浏览器验证通过。

## 素材证据

- 4 张项目内 ImageGen 源素材表：角色 4、普通敌人/精英/Boss 8、场景道具 8、地面瓦片 4。
- 确定性处理脚本：`process-assets.mjs`。
- 运行时只加载 `units-atlas.webp`、`props-atlas.webp`、`floors-atlas.webp` 和 `manifest.json`，三张 WebP 合计约 406 KiB。
- 24 个 manifest 帧均位于图集边界内，角色与道具保留透明通道。

## 浏览器实测

运行环境：本机 Chromium，经 Playwright 驱动；页面资源刻意延迟 300ms，以验证加载状态不会被误判为完成。

- 390×844：页面宽度 390/390，无横向溢出；Canvas CSS 360×223；稳定 58–60 FPS，绘制约 0.35–0.78ms；全部资源 200，无 page error 或 failed request。
- 768×900：无横向溢出；完整战场、四列指标、双列控制区正常。
- 1280×900：无横向溢出；图集角色、敌群、Boss、地面和道具细节完整。
- 暂停/继续：遮罩、按钮、状态和灵潮计时同步。
- 暂停中重启：敌人数恢复 44，并明确显示“保持暂停”。
- 触控方向键：真实 `pointerdown/up` 激活态与释放态通过。
- 比较台：默认 iframe 与独立链接均已切换到 `illustrated-outline-hifi`。

## 战斗合同

- 480×300 逻辑世界、固定 1/60 更新、种子 `0x51a7cafe`。
- 严格执行原始 44 次 `spawnEnemy(true)`，未增加独立 Boss 实体；Boss 只作为现有敌人的视觉皮肤，不改变 HP、速度、伤害、AI 或 RNG。
- 刷怪 bonus roll 保持原消费顺序，同时在第二次生成前检查 96 硬上限。
- 移动端 DPR 默认上限 1.5；连续低于 50 FPS 时按 0.25 自动降档，最低 1。

## 调试审计

针对首次命令行截图出现空场，验证了三个假设：

1. 截图早于异步图集解码：确认。立即断言得到 `FPS="--"`；等待显式 loaded 状态后同一延迟场景达到 60 FPS。
2. 移动端图集请求失败：排除。manifest 与三图集全部 200。
3. 移动 CSS/DPR 产生零尺寸 Canvas：排除。CSS 与 backing canvas 均为非零，PNG 数据长度大于 260k。

根因是旧截图命令没有等待应用就绪，而不是移动运行时故障。之后所有截图均由 Playwright 等待图集 loaded 与暖机 FPS 后生成。

## 独立终审

- 目标与视觉完整性：PASS。
- 实机浏览器 QA：PASS。
- 代码质量、参考图还原与 CJK：PASS。
- 安全：PASS，LOW 非阻断项仅为源图 C2PA 元数据与本机构建工具信任边界。
- 上下文与共享合同：PASS。

## 证据文件

- `qa/mobile-390x844.png`
- `qa/tablet-768x900.png`
- `qa/desktop-1280x900.png`

说明：这些是本机 Chromium 的移动视口验证，不是物理手机热机与功耗测试；正式量产前仍应在目标 Android/iPhone 上持续跑峰值波次。
