# G3 浏览器回归报告

- 驱动：真实 headless Chromium + CDP；不是源码阅读。
- 视口：390×844、768×900、1280×900。
- 入口：`?art=pixel`、`?art=illustrated`。
- 总 verdict：PASS。
- 像素入口绘本资源请求：0。
- 绘本入口：100 序列、9 张运行时图集可用。
- 键盘移动：坐标发生变化；真实 touch 输入：坐标发生变化。
- 暂停、继续、结算、重启回菜单：PASS。
- Boss 预警、死亡帧、掉落物、运行时 3 召唤物 + 12 敌人覆盖截图：已保存。
- 阻断 `heroes-actions.webp`：绘本状态进入 failed，但游戏保持 playing 并显示像素回退。
- 700 ms 延迟加载：游戏在 art=loading 时已经 playing，之后热切换 ready。
- 固定种子 pixel / illustrated 战斗快照：完全一致。
- PWA 离线恢复：service worker controlled，illustrated ready。
- 控制台错误、未捕获异常、非预期资源失败和 HTTP >=400：0。

15 秒、180 敌人的 headless 回归：pixel median 59.88 FPS / p95 16.8 ms；illustrated median 59.88 FPS / p95 33.3 ms。该结果只证明无回归崩溃和模拟持续运行，不作为 G8 物理机性能通过证据；指定 Android 与 iPhone 的 15 分钟原始记录仍是最终硬门槛。

原始证据：`browser-regression/browser-qa.json` 及同目录 PNG 截图。
