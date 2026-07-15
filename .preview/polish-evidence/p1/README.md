# P1 菜单与 DOM UI 统一换肤 · 阶段证据

基线为 `38f8a46c`（P0 阶段提交），截图使用同一正式游戏、同一视口与真实 Canvas 运行时采集。绘本模式的主菜单现在透出持续缓慢漂移的墓园场景，面板、按钮、卡片、HUD 与弹窗统一为暖墨、骨色和琥珀 token；标题不再依赖 `★✦☠` 系统字符，而由 CSS 花饰线承担层级。390×844 下菜单无横向溢出，菜单按钮与 HUD 控件最小 48px，正文计算字号不低于 14px；1280×900 下菜单仍保持窄幅阅读列并能清楚看到底景。像素模式保留原皮肤、标题装饰、emoji 间距和零绘本图标请求；16 个 WebP 图标钩子在资产缺失时安全回退现有文本/emoji。

## 截图矩阵

- `baseline/`：P1 前的主菜单、战斗、升级弹窗，各含 390×844 与 1280×900。
- `after/`：P1 后同矩阵；另含奥义弹窗、像素菜单、默认绘本 60 秒与强制像素 60 秒回归。
- 主菜单截图验证动态墓园底景与半透明 DOM 层；战斗截图验证 HUD 徽章、48px 控件和 Canvas 血条 token；升级/奥义截图验证统一 InkPanel、CSS 花饰与移动端排版。

## 浏览器回归

- 默认绘本与 `?art=pixel` 均推进至少 60 秒模拟，无 page error、无黑屏、`scrollWidth === innerWidth`。
- 像素模式 16 个 `.ui-icon` 均无 `src`、无已加载图标，菜单 emoji 回退间距计算为 3.75px；绘本模式无生产图标时 16 个钩子均走现有回退。
- `--force-prefers-reduced-motion` 下媒体查询为 true，overlay/panel 动画均为 `none`，动态菜单循环停止。
- 菜单静态墓园层缓存后，390×844 在 headless SwiftShader 下 3 秒空闲 rAF 为 58.6-59.0fps（60Hz 目标），无缓存前为 31.7fps；动态镜头与三层飘尘仍逐帧更新。

## 自动检查

- `node --check js/ui.js js/game.js js/main.js scripts/build-ui-icons.mjs`：通过。
- P1 最终聚焦测试 15/15 通过：菜单背景 2、环境合同 3、UI 皮肤/兼容 6、图标流水线 4。
- `node scripts/validate-illustrated-manifest.mjs`：schema/index/reference/shared/graveyard/catalog 全部通过。
- 完整 26 文件、204 项测试最终全部通过：普通 24 文件链先得 190/192，两处失败分别为本阶段需同步的环境源码匹配和高负载 `/tmp` 中间文件竞态；环境合同修正后 3/3、legacy 图集隔离复跑 1/1。随后协调器 11/11、38-sheet fresh/incremental 确定性门 1/1；最终聚焦 15/15 再次通过。

## 命令偏离与素材边界

本机 Node 22.22.1 无法直接执行计划书原文 `node --test tests/`（目录被当作模块），因此沿用 P0 的显式 `*.test.mjs` 文件清单，确保没有遗漏。重型协调器、38-sheet 构建与黄金素材校验并发时会竞争共享机器资源，阶段门改为普通链与两条重型链串行执行，不把资源竞争退出误报为代码失败。P1 不生成或提交正式图标资产；只交付接线、4×4 洋红底处理脚本和 source-sheet 合同，生产 `runtime/shared/ui/icons/` 目录保持不存在。
