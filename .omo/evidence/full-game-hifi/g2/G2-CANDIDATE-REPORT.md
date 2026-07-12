# G2 墓园高保真纵向切片候选报告

状态：`APPROVED`。前三轮 xhigh Reviewer 的拒绝原因与修复均已保留；第四名独立 xhigh Reviewer 已给出无条件 APPROVE。这里只代表 G2 墓园纵向切片通过，不代表 G3–G8 或全目标完成。

## 交付范围

- 永久保留像素渲染器；`?art=pixel` 为默认和即时回退入口。
- `?art=illustrated` 异步加载墓园 production pack；失败时同帧继续像素绘制。
- 7 张 ImageGen 源表、96 个透明运行时帧、7 张新 WebP 图集，加 2 张复用环境图集，共 9 张图集引用。
- 100 个 productionReady 序列、33 个实体：玩家、3 个 fresh-save 召唤物、12 个墓园敌人/Boss、9 个掉落/祭坛、地面与墓园场景物。
- 普通战斗实体覆盖 idle/move/attack/hit/death；Boss 额外覆盖 telegraph/cast/phase，attack/death 各两帧。
- 绘本死亡余像由适配层私有队列管理，不写玩法状态；危险预警在其后绘制。
- 运行时小尺寸帧缓存避免每帧重复把 256px 图集格降采样。

## 自动验证

- Manifest/schema/catalog/正式 pack：PASS，9/9。
- 适配层与帧缓存：PASS，4/4。
- 全量资产复构：PASS；7 源表、96 帧、9 图集、100 序列。
- 全部 `js/*.js`：`node --check` PASS。
- `services.yaml` smoke 与双入口 HTTP：PASS。
- 确定性重构：PASS，见 `DETERMINISM.txt`。

## 真实浏览器

- 390×844、768×900、1280×900 的 pixel/illustrated 截图均已保存。
- pixel 入口绘本素材请求数：0。
- illustrated：100 序列、9 图集，控制台异常/HTTP 4xx/5xx：0。
- W 键、真实 touch 拖动、暂停/继续、Boss 预警、返回基地：PASS。
- 运行时覆盖：3/3 个 fresh-save 召唤物与 12/12 类墓园敌人/Boss 均通过真实游戏 Canvas 路径绘制；截图见 `illustrated/runtime-coverage-768x900.png`。
- Boss cast 不再依赖不可达状态；使用现有 `skCd.summon` 释放窗口选择 telegraph/cast 帧，不改变技能冷却或伤害时序。
- 阻断 heroes atlas：适配层 failed，游戏仍为 playing，像素回退截图已保存。
- 700ms 延迟且绕过 SW/cache：游戏已 playing 时 art=loading，随后 ready。
- 固定种子推进 600×1/60s：pixel 与 illustrated 状态 JSON 完全一致。
- PWA 离线恢复：Service Worker controlled，100 序列/9 图集离线 ready。
- 统一浏览器门禁会汇总基础双入口、交互、失败回退、延迟加载、固定种子、离线、运行时覆盖和性能场景的 console/exception/network/HTTP 错误；失败回退只豁免按 URL 精确识别的 `heroes-actions.webp` 主动阻断，额外网络失败或 HTTP 错误会推翻总门禁。最新 `browser-qa.json` verdict 为 `PASS`。

## 本机峰值基线

环境：390×844 无头 Chromium，不是物理手机证据；锁定玩家存活，以大负值 XP 隔离升级弹窗，初始放置 180 个非自爆高血量敌人，并以真实游戏模拟时间连续运行至少 15 秒。门禁硬性要求结束状态仍为 `playing`、敌人数不少于 180、模拟时间不少于 14.5 秒。

- pixel：结束时 189 敌人，模拟 15.03 秒；median 59.88 FPS，p95 16.7ms，performanceStage=0。
- illustrated：结束时 196 敌人，模拟 15.05 秒；median 59.88 FPS，p95 16.7ms，performanceStage=0。

原始 rAF 间隔见 `performance-qa.json`。最终 Snapdragon 778G Android 与 iPhone 12 各 15 分钟证据仍属于 G8，当前不得替代。

## 保留边界与后续

- lava/ice/swamp/desert/void/abyss 继续为 planned；未批量生产。
- 菜单、HUD、图鉴、商店和结算的统一绘本 UI 属于 G6，当前仍保留原 UI。
- G3 才把本阶段的源表/连通域/图集流程扩展为命名 worktree 量产线。
- 当前未 merge master、未 push、未删除基线标签、未清理既有未跟踪文件。

## 首轮 Reviewer 拒绝项闭环

首轮 Reviewer `064fd3f7-4f3d-4938-a2dd-f25b8c9a0fe5` 使用 `gpt-5.6-sol / xhigh`，在正确 cwd 且无 worktree 的只读审查中给出 REJECT。四项问题均已按原始拒绝条件修复：

1. 性能场景会死亡、敌人数跌破 180：现已锁定玩家存活，并对状态、敌人数和模拟时长做硬断言。
2. 统一 verdict 未汇总所有子场景错误：现已覆盖全部浏览器子场景的 console、exception、network 和 HTTP 错误。
3. 正式运行路径覆盖不足：现已保存 3 个召唤物与 12 类敌人/Boss 的运行时覆盖 JSON 和截图。
4. Boss cast 帧不可达：现已通过既有 `skCd.summon` 释放窗口驱动 cast，未新增玩法状态或修改数值。

完整拒绝记录见 `FINAL-REVIEW-REJECTED-1.md`、`FINAL-REVIEW-REJECTED-2.md` 与 `FINAL-REVIEW-REJECTED-3.md`；模型路由证据见 `AGENT-ROUTING.md`。

## 第二轮 Reviewer 拒绝项闭环

1. 升级弹窗随机暂停性能模拟：性能夹具现在在计时前设置 `G.xp=-1e9`、清空 `pendingLv`，只隔离 QA 场景，不改游戏源码；修复后独立双模式性能重跑和完整浏览器门禁均完成 15 秒且结束为 `playing`。
2. 失败回退漏聚合错误：CDP 现在按 requestId 保存失败 URL，只把 `heroes-actions.webp` 主动阻断列为 expected；其他 failed、HTTP、console 和 exception 全部进入统一错误数组。
3. 新增 `tests/browser-qa-evidence.test.mjs`，用额外网络失败与 404 反例验证只豁免指定 atlas，并验证四类错误都会被展开。

## 第三轮 Reviewer 拒绝项闭环

第三轮证明 `url.includes('heroes-actions.webp')` 会误豁免后缀伪装、查询参数夹带与子路径夹带。分类器现使用 URL 解析后的 pathname 与正式 atlas 路径全等比较；三类伪装 URL 已加入反例测试，必须全部保留为非预期失败。
