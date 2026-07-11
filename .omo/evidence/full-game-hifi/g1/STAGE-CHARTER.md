# G1 阶段合同

- Owner：Commander（Manifest、schema、validator 与生产 DESIGN 唯一集成负责人）。
- 输入：G0 固定的像素源码、`docs/combat-art-demos/illustrated-outline-hifi/`、正式 `js/data.js` / `js/game.js` / `js/sprites.js`、用户视觉合同。
- 输出：生产级 `DESIGN.md`、`assets/illustrated-outline/manifest.v2.json`、JSON schema、全游戏覆盖目录、确定性校验器与二元测试。
- 精确命令：见 `COMMANDS.md`。
- 二元通过标准：Manifest v2 每帧具备全部必填字段；唯一索引无冲突；图集存在、哈希匹配且 frame 不越界；fallback 对应当前像素 sprite/ground/terrain；全游戏目录与当前 30 个召唤物、43 个敌人、7 个关卡来源一致；负向夹具被拒绝；JS syntax 与 smoke 继续通过。
- 回滚方法：`git revert` G1 提交；像素渲染器与中央玩法文件在 G1 不修改，因此回滚不影响玩法或存档。
- 证据路径：`/root/zhaohuan/.omo/evidence/full-game-hifi/g1/`

## 边界

- G1 不修改 `js/game.js`、`js/data.js`、`js/sprites.js`、`js/ui.js`。
- 现有 Demo 素材只作为 `reference-prototype` 导入，不宣称第一关动作覆盖完成。
- 不批量生成其余六关，不创建 worktree，不允许两个写入者并发。
- Manifest 缺失或载入失败时，正式集成必须回到像素渲染器；G1 只建立合同和校验，不复制玩法循环。

## 阶段结果

- Manifest v2 schema/index/reference pack/catalog：PASS。
- 24 个 Demo 单姿势帧：全部 `productionReady=false`，不计 G2 覆盖。
- 3 个 WebP 图集：哈希、字节数、实际尺寸与 frame 边界全部通过。
- 运行时目录：30 个召唤物、43 个敌人、7 个关卡、8 种地形精确同步。
- 负向测试：必填字段、重复序列、断帧、未知/越界 atlas、错误 eventFrame、fallback 无终点/终点不在末尾/自环/未知像素 key 均被拒绝。
- 中央文件：G1 零修改。
- 最终独立 Reviewer：`VERDICT: APPROVE`。
- G1 最终判定：`PASS`。
