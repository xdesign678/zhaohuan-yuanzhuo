# G2 阶段合同

- Owner：Commander（唯一写入者、中央文件唯一集成人）。
- 输入：G1 Manifest v2 合同、固定高保真 Demo、墓园正式实体与既有像素渲染器。
- 输出：墓园生产 pack、独立 `js/art-renderer.js`、primitive harness、正式游戏最小接线、双画风/失败回退/固定种子/三档浏览器 QA 证据。
- 精确命令：记录到 `COMMANDS.md`。
- 二元通过标准：fresh-save 墓园的玩家、3 个初始召唤物、12 个墓园可出现敌人、Boss、地面/墓碑/核心掉落均有真实位图；必要动作达到 G2 资产规范；`?art=pixel` 不请求绘本资源；`?art=illustrated` 可热加载；任一 manifest/atlas 失败仍继续像素战斗；玩法状态与固定种子结果一致；三档视觉 QA 与独立 xhigh Reviewer APPROVE。
- 回滚方法：`?art=pixel` 立即绕过；或 `git revert` G2 提交。`js/sprites.js` 像素实现永久保留。
- 证据路径：`/root/zhaohuan/.omo/evidence/full-game-hifi/g2/`

## 生产边界

- 只做 `shared + graveyard`；lava/ice/swamp/desert/void/abyss 继续为 planned。
- 不创建 worktree；同一时间只有 Commander 修改文件。
- 不复制 Demo 的 state/spawn/update/RNG；adapter 不读写 `G`。
- G2 不宣称 G4 的全部召唤物/进化/合体完成；未纳入首切片的实体必须逐实体回像素。
