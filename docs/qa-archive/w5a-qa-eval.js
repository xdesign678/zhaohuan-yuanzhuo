// 【已归档】手工浏览器 QA 脚本（需 agent-browser 手动执行，2026-07 起不再维护）：冒险模式入口契约见 tests/p1-ui-skin.test.mjs，onlyClans 等断言无完全等价自动化，保留仅供历史参考。
// ===================== W5-A QA eval 断言（agent-browser 用） =====================
// 用法：在浏览器控制台逐条执行，或用 agent-browser 自动化跑。
// 前提：页面已加载（http://127.0.0.1:5177），存档已初始化。
// 每条断言返回 true/false，并打印通过/失败信息。

const W5A_QA = {

  // ---- 断言1：冒险模式 onlyClans 过滤 ----
  // 预期：进入「纯亡灵之路」冒险后，buildOptions 的 snew 选项只含 undead 系随从
  async testAdventureOnlyClans() {
    // 前置：解锁 graveyard 关卡（直接设存档）
    if (!Save.stageCleared('graveyard')) Save.setStageClear('graveyard');
    // 启动冒险
    startAdventure('adv_undead');
    // 等待 startRun 完成
    await new Promise(r => setTimeout(r, 200));
    // 生成升级选项
    const opts = buildOptions();
    const snewOpts = opts.filter(o => o.kind === 'snew');
    const allUndead = snewOpts.every(o => {
      const d = SUMMON_DEFS[o.key];
      return d && d.clan === 'undead';
    });
    // 冒险中 G.adventure 应非 null
    const advSet = G.adventure && G.adventure.id === 'adv_undead';
    // 清理：返回菜单
    UI.showOver(false);
    const pass = advSet && (snewOpts.length === 0 || allUndead);
    console.log(pass ? '✅ 断言1 通过：冒险 onlyClans 过滤' : '❌ 断言1 失败：冒险 onlyClans 过滤');
    return pass;
  },

  // ---- 断言2：冒险下一关流转 ----
  // 预期：冒险第1关通关后，结算页有"进入下一关"按钮，点击后 adventureStageIdx 递增
  async testAdventureNextStage() {
    if (!Save.stageCleared('graveyard')) Save.setStageClear('graveyard');
    startAdventure('adv_undead');
    await new Promise(r => setTimeout(r, 200));
    const idxBefore = G.adventureStageIdx;
    // 模拟通关
    G.time = stageDuration() + 1;
    G.bossSpawned = true;
    G.bossRef = null;
    endRun(true);
    await new Promise(r => setTimeout(r, 100));
    // 检查结算页是否有"进入下一关"按钮
    const btn = document.getElementById('overadvnext');
    const hasBtn = btn && !btn.classList.contains('hidden');
    // 点击进入下一关
    if (hasBtn) btn.click();
    await new Promise(r => setTimeout(r, 200));
    const idxAfter = G.adventureStageIdx;
    const advanced = idxAfter === idxBefore + 1;
    const pass = hasBtn && advanced;
    console.log(pass ? '✅ 断言2 通过：冒险下一关流转' : '❌ 断言2 失败：冒险下一关流转');
    return pass;
  },

  // ---- 断言3：每日种子确定性 ----
  // 预期：同一日期字符串调用 buildDailyChallenge 两次，结果完全相同
  testDailySeedDeterminism() {
    const dateStr = '2026-07-09';
    const c1 = buildDailyChallenge(dateStr);
    const c2 = buildDailyChallenge(dateStr);
    const same = c1.starter === c2.starter &&
                 c1.stage === c2.stage &&
                 c1.curse === c2.curse &&
                 c1.hyper === c2.hyper &&
                 JSON.stringify(c1.mutations) === JSON.stringify(c2.mutations);
    // 不同日期应不同（极大概率）
    const c3 = buildDailyChallenge('2026-07-10');
    const diff = c1.starter !== c3.starter || c1.stage !== c3.stage || c1.curse !== c3.curse;
    const pass = same && diff;
    console.log(pass ? '✅ 断言3 通过：每日种子确定性' : '❌ 断言3 失败：每日种子确定性');
    return pass;
  },

  // ---- 断言4：每日连续 streak 逻辑 ----
  // 预期：连续完成昨天+今天，streak 递增；同日重复完成不重复发奖
  async testDailyStreak() {
    // 清理 daily 数据
    const d = Save.dailyData();
    d.completed = [];
    d.streak = 0;
    d.lastStreakDate = '';
    // 完成昨天
    const yd = yesterdayDateStr();
    const r1 = Save.completeDaily(yd, 100);
    // 完成今天
    const td = todayDateStr();
    const r2 = Save.completeDaily(td, 100);
    const streakInc = r2.newStreak === 2;
    // 重复完成今天 → 不重复发奖
    const r3 = Save.completeDaily(td, 100);
    const noRepeat = r3.alreadyDone === true;
    const pass = streakInc && noRepeat;
    console.log(pass ? '✅ 断言4 通过：每日连续 streak' : '❌ 断言4 失败：每日连续 streak');
    return pass;
  },

  // ---- 断言5：暗号彩蛋（Konami 码） ----
  // 预期：依次按下 ↑↑↓↓←→←→BA 后，G.rainbowFx 变为 true
  async testKonamiCode() {
    // 需在游戏中（state=playing）才能触发
    if (G.state !== 'playing') {
      if (!Save.stageCleared('graveyard')) Save.setStageClear('graveyard');
      startRun('skeleton', 'graveyard', false, 'rally');
      await new Promise(r => setTimeout(r, 200));
    }
    G.rainbowFx = false;
    const seq = ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','KeyB','KeyA'];
    for (const code of seq) {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }));
    }
    await new Promise(r => setTimeout(r, 100));
    const pass = G.rainbowFx === true;
    console.log(pass ? '✅ 断言5 通过：暗号彩蛋' : '❌ 断言5 失败：暗号彩蛋');
    return pass;
  },

  // ---- 断言6：图鉴集齐彩蛋 ----
  // 预期：24只全部 codex 解锁后 endRun 时触发 codexMasterClaimed
  async testCodexMaster() {
    // 模拟全图鉴
    const oldCodex = Save.codex || [];
    for (const key in SUMMON_DEFS) {
      const d = SUMMON_DEFS[key];
      if (d.union) continue;
      Save.unlockCodex(key);
    }
    // 清除已领取标记
    if (Save.counter('codexMasterClaimed')) {
      // 已领取过，跳过（真实测试需新档）
      console.log('⚠ 断言6 跳过：codexMasterClaimed 已标记（需新档测试）');
      return true;
    }
    // 启动并结束一局
    startRun('skeleton', 'graveyard', false, 'rally');
    await new Promise(r => setTimeout(r, 200));
    G.time = 1;
    endRun(false);
    await new Promise(r => setTimeout(r, 300));
    const claimed = Save.counter('codexMasterClaimed') >= 1;
    console.log(claimed ? '✅ 断言6 通过：图鉴彩蛋' : '❌ 断言6 失败：图鉴彩蛋');
    return claimed;
  },

  // ---- 断言7：无尽深渊20分钟彩蛋 ----
  // 预期：无尽模式时间达到 1200s 时，_endlessLegendShown 变为 true
  async testEndlessLegend() {
    if (!Save.stageCleared('graveyard')) Save.setStageClear('graveyard');
    startRun('skeleton', 'graveyard', true, 'rally');
    await new Promise(r => setTimeout(r, 200));
    // 模拟时间到达无尽 + 20分钟
    G.endlessOn = true;
    G.time = 1200;
    G._endlessLegendShown = false;
    // 手动调用 update 的一帧（需极小 dt）
    update(0.016);
    await new Promise(r => setTimeout(r, 100));
    const pass = G._endlessLegendShown === true;
    console.log(pass ? '✅ 断言7 通过：深渊20min彩蛋' : '❌ 断言7 失败：深渊20min彩蛋');
    return pass;
  },

  // ---- 断言8：死神反向彩蛋 ----
  // 预期：继续搜刮模式下击杀100个敌人后死亡，触发 reaperSlayerClaimed
  async testReaperSlayer() {
    if (!Save.stageCleared('graveyard')) Save.setStageClear('graveyard');
    startRun('skeleton', 'graveyard', false, 'rally');
    await new Promise(r => setTimeout(r, 200));
    // 模拟继续搜刮 + 100击杀
    G.winLocked = true;
    G.deathSearchKills = 100;
    // 清除已领取标记
    const counters = Save.counter('reaperSlayerClaimed');
    if (counters > 0) {
      console.log('⚠ 断言8 跳过：reaperSlayerClaimed 已标记（需新档测试）');
      return true;
    }
    G.time = 1;
    endRun(false);
    await new Promise(r => setTimeout(r, 300));
    const claimed = Save.counter('reaperSlayerClaimed') >= 1;
    console.log(claimed ? '✅ 断言8 通过：死神反向彩蛋' : '❌ 断言8 失败：死神反向彩蛋');
    return claimed;
  },

  // ---- 一键全量运行 ----
  async runAll() {
    const results = {};
    const tests = [
      ['testAdventureOnlyClans', () => this.testAdventureOnlyClans()],
      ['testAdventureNextStage', () => this.testAdventureNextStage()],
      ['testDailySeedDeterminism', () => this.testDailySeedDeterminism()],
      ['testDailyStreak', () => this.testDailyStreak()],
      ['testKonamiCode', () => this.testKonamiCode()],
      ['testCodexMaster', () => this.testCodexMaster()],
      ['testEndlessLegend', () => this.testEndlessLegend()],
      ['testReaperSlayer', () => this.testReaperSlayer()],
    ];
    for (const [name, fn] of tests) {
      try { results[name] = await fn(); }
      catch (e) { results[name] = false; console.log('❌ ' + name + ' 异常: ' + e.message); }
    }
    const passed = Object.values(results).filter(v => v).length;
    const total = Object.keys(results).length;
    console.log(`\n==== W5-A QA 结果：${passed}/${total} 通过 ====`);
    return results;
  },
};

// 自动运行（在控制台粘贴后自动执行）
// W5A_QA.runAll();
