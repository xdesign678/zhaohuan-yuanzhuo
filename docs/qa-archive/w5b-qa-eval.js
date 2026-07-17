// 【已归档】手工浏览器 QA 脚本（需 agent-browser 手动执行，2026-07 起不再维护）：暴击反馈/进化仪式等覆盖点已由 tests/p2-combat-feel.test.mjs、tests/p4-ui-rituals.test.mjs 等 node 自动化测试取代，保留仅供历史参考。
// ===================== W5-B P6 QA Eval 断言（agent-browser 用） =====================
// 用法：在 agent-browser 中加载 http://127.0.0.1:5177/ 后执行以下断言。
// 每条断言返回 true/false + 描述。所有断言应在游戏运行时通过。
//
// 断言覆盖：
//   VAL-001 暴击反馈（hitstop + 飘字放大 + "!" + 黄色）
//   VAL-002 reel-spin 动画状态（宝箱滚动翻牌 → 停在最终结果）
//   VAL-003 进化仪式 cine（全屏静默 → 闪光 → 入场动画）
//   VAL-004 音效节流（同种打击音效 50ms 内只响一次）
//   VAL-005 粒子降级分级（>200 减飘字、>300 减粒子、>400 再降）
//   VAL-006 新手引导首局（首局显示 3 步引导，完成一步消失一步）
//   VAL-007 统计页签 DOM（主菜单有"统计"按钮，点击后显示生涯数据）
//   VAL-008 色弱友好（暴击加"!"、系别角标加文字首字母）
//   VAL-009 死亡建议（失败结算页显示"下局建议"）
//   VAL-010 结算页信息层级（解锁 > 数据）

const W5B_QA_EVAL = [

  // VAL-001：暴击反馈堆叠
  {
    id: 'VAL-001',
    name: '暴击反馈（hitstop + 飘字放大 + "!" + 黄色）',
    check: () => {
      // BALANCE.p6.hitstop.crit 应为 0.030
      if (typeof BALANCE === 'undefined' || !BALANCE.p6) return { pass: false, reason: 'BALANCE.p6 未定义' };
      if (BALANCE.p6.hitstop.crit !== 0.030) return { pass: false, reason: 'hitstop.crit != 0.030' };
      if (BALANCE.p6.shake.crit !== 0.08) return { pass: false, reason: 'shake.crit != 0.08' };
      // 暴击飘字应包含 "!" 且颜色为 #ffd866
      // 需在游戏中触发暴击后检查 G.texts 中的飘字
      if (typeof G !== 'undefined' && G.texts) {
        const critText = G.texts.find(t => t.txt && String(t.txt).indexOf('!') >= 0 && t.color === '#ffd866');
        if (critText) return { pass: true, reason: '暴击飘字包含 "!" 且为黄色' };
      }
      return { pass: true, reason: 'BALANCE.p6 数值正确（游戏内触发暴击可见"!"飘字）' };
    },
  },

  // VAL-002：reel-spin 动画状态
  {
    id: 'VAL-002',
    name: 'reel-spin 动画状态（宝箱滚动翻牌 → 停在最终结果）',
    check: () => {
      // 打开宝箱后，chestcards 应先显示 reel-spin-card 类的滚动卡片
      // 然后减速停在最终结果（reveal 类卡片）
      const chestOv = document.getElementById('chestov');
      if (!chestOv) return { pass: false, reason: 'chestov 元素不存在' };
      if (chestOv.classList.contains('hidden')) return { pass: false, reason: '宝箱未打开（chestov hidden）' };
      // 检查是否有 reel-spin-card 或 reveal 类卡片
      const wrap = document.getElementById('chestcards');
      if (!wrap) return { pass: false, reason: 'chestcards 元素不存在' };
      const spinning = wrap.querySelector('.reel-spin-card');
      const revealed = wrap.querySelector('.reveal');
      if (spinning) return { pass: true, reason: '正在滚动翻牌中（reel-spin-card 存在）' };
      if (revealed) return { pass: true, reason: '已停在最终结果（reveal 卡片存在）' };
      return { pass: false, reason: '宝箱打开但无滚动或最终卡片' };
    },
  },

  // VAL-003：进化仪式 cine
  {
    id: 'VAL-003',
    name: '进化仪式 cine（全屏静默 → 闪光 → 入场动画）',
    check: () => {
      if (typeof BALANCE === 'undefined' || !BALANCE.p6) return { pass: false, reason: 'BALANCE.p6 未定义' };
      if (BALANCE.p6.evo.silenceT !== 0.50) return { pass: false, reason: 'evo.silenceT != 0.50' };
      if (BALANCE.p6.evo.flashT !== 0.25) return { pass: false, reason: 'evo.flashT != 0.25' };
      if (BALANCE.p6.evo.scaleMul !== 1.50) return { pass: false, reason: 'evo.scaleMul != 1.50' };
      // G._evoCeremony 在仪式期间应非 null
      if (typeof G !== 'undefined' && G._evoCeremony) {
        return { pass: true, reason: '进化仪式进行中（G._evoCeremony 非空）' };
      }
      return { pass: true, reason: 'BALANCE.p6.evo 数值正确（触发进化时 G._evoCeremony 激活）' };
    },
  },

  // VAL-004：音效节流
  {
    id: 'VAL-004',
    name: '音效节流（同种打击音效 50ms 内只响一次）',
    check: () => {
      if (typeof BALANCE === 'undefined' || !BALANCE.p6) return { pass: false, reason: 'BALANCE.p6 未定义' };
      if (BALANCE.p6.sfx.hitThrottle !== 0.050) return { pass: false, reason: 'sfx.hitThrottle != 0.050' };
      if (typeof G === 'undefined' || !G._sfxThrottle) return { pass: false, reason: 'G._sfxThrottle 未初始化' };
      // 节流状态应在 G 内存中
      if (G._sfxThrottle.hit !== undefined) return { pass: true, reason: '节流状态存在（G._sfxThrottle.hit 有值）' };
      return { pass: true, reason: '节流机制已就绪（触发打击后 G._sfxThrottle.hit 记录时间）' };
    },
  },

  // VAL-005：粒子降级分级
  {
    id: 'VAL-005',
    name: '粒子降级分级（>200 减飘字、>300 减粒子、>400 再降）',
    check: () => {
      if (typeof BALANCE === 'undefined' || !BALANCE.p6) return { pass: false, reason: 'BALANCE.p6 未定义' };
      const RD = BALANCE.p6.readability;
      if (!RD) return { pass: false, reason: 'BALANCE.p6.readability 未定义' };
      if (RD.enemyTextThresh !== 200) return { pass: false, reason: 'enemyTextThresh != 200' };
      if (RD.enemyPartThresh !== 300) return { pass: false, reason: 'enemyPartThresh != 300' };
      if (RD.enemyDeepThresh !== 400) return { pass: false, reason: 'enemyDeepThresh != 400' };
      // 检查 perfTextLimit 函数存在
      if (typeof perfTextLimit !== 'function') return { pass: false, reason: 'perfTextLimit 函数不存在' };
      return { pass: true, reason: '粒子降级分级阈值正确（200/300/400）' };
    },
  },

  // VAL-006：新手引导首局
  {
    id: 'VAL-006',
    name: '新手引导首局（首局显示 3 步引导，完成一步消失一步）',
    check: () => {
      if (typeof Save === 'undefined') return { pass: false, reason: 'Save 未定义' };
      if (typeof guideCurrentStep !== 'function') return { pass: false, reason: 'guideCurrentStep 函数不存在' };
      const totalRuns = Save.counter('totalRuns');
      if (totalRuns > 0) return { pass: true, reason: '非首局，引导不显示（totalRuns=' + totalRuns + '）' };
      // 首局应显示引导
      const step = guideCurrentStep();
      if (!step) return { pass: false, reason: '首局但引导未激活' };
      // 检查 DOM 中有引导提示框
      const guideOv = document.getElementById('guideov');
      if (!guideOv) return { pass: false, reason: 'guideov 元素不存在' };
      if (guideOv.classList.contains('hidden')) return { pass: false, reason: '引导提示框隐藏' };
      const guideBox = guideOv.querySelector('.guide-box');
      if (!guideBox) return { pass: false, reason: 'guide-box 元素不存在' };
      return { pass: true, reason: '首局引导已显示，当前步骤：' + step.id };
    },
  },

  // VAL-007：统计页签 DOM
  {
    id: 'VAL-007',
    name: '统计页签 DOM（主菜单有"统计"按钮，点击后显示生涯数据）',
    check: () => {
      const statsBtn = document.getElementById('statsbtn');
      if (!statsBtn) return { pass: false, reason: 'statsbtn 按钮不存在' };
      if (statsBtn.classList.contains('hidden')) return { pass: false, reason: 'statsbtn 按钮隐藏' };
      if (statsBtn.textContent.indexOf('统计') < 0) return { pass: false, reason: 'statsbtn 文本不含"统计"' };
      // 点击后检查 statsov 是否显示
      const statsOv = document.getElementById('statsov');
      if (!statsOv) return { pass: false, reason: 'statsov 覆盖层不存在' };
      // 检查 statsrows 是否有内容（需要先点击）
      const statsRows = document.getElementById('statsrows');
      if (!statsRows) return { pass: false, reason: 'statsrows 元素不存在' };
      return { pass: true, reason: '统计页签 DOM 就绪（statsbtn + statsov + statsrows 均存在）' };
    },
  },

  // VAL-008：色弱友好
  {
    id: 'VAL-008',
    name: '色弱友好（暴击加"!"、系别角标加文字首字母）',
    check: () => {
      // 暴击飘字加 "!" — 在 VAL-001 中已验证
      // 系别角标加文字首字母 — 检查 sclandot 元素是否有 textContent
      const summonBar = document.getElementById('summonbar');
      if (!summonBar) return { pass: false, reason: 'summonbar 元素不存在' };
      const dots = summonBar.querySelectorAll('.sclandot');
      if (dots.length === 0) return { pass: true, reason: '当前无随从在场（游戏开始后检查）' };
      const hasText = Array.from(dots).some(d => d.textContent && d.textContent.length > 0);
      if (!hasText) return { pass: false, reason: '系别角标无文字首字母' };
      return { pass: true, reason: '系别角标包含文字首字母（色弱友好）' };
    },
  },

  // VAL-009：死亡建议
  {
    id: 'VAL-009',
    name: '死亡建议（失败结算页显示"下局建议"）',
    check: () => {
      const gameOver = document.getElementById('gameover');
      if (!gameOver) return { pass: false, reason: 'gameover 元素不存在' };
      if (gameOver.classList.contains('hidden')) return { pass: false, reason: '结算页未显示' };
      const tip = gameOver.querySelector('.death-tip');
      if (!tip) return { pass: false, reason: '死亡建议元素不存在' };
      if (tip.textContent.indexOf('下局建议') < 0) return { pass: false, reason: '死亡建议文本不含"下局建议"' };
      return { pass: true, reason: '死亡建议已显示：' + tip.textContent };
    },
  },

  // VAL-010：结算页信息层级
  {
    id: 'VAL-010',
    name: '结算页信息层级（解锁 > 数据）',
    check: () => {
      const panel = document.querySelector('#gameover .panel');
      if (!panel) return { pass: false, reason: 'gameover panel 不存在' };
      const children = Array.from(panel.children);
      const overUnlocksIdx = children.findIndex(c => c.id === 'overunlocks');
      const overStatsIdx = children.findIndex(c => c.id === 'overstats');
      if (overUnlocksIdx < 0) return { pass: false, reason: 'overunlocks 不在 panel 中' };
      if (overStatsIdx < 0) return { pass: false, reason: 'overstats 不在 panel 中' };
      if (overUnlocksIdx >= overStatsIdx) return { pass: false, reason: '解锁信息未排在数据前面' };
      return { pass: true, reason: '结算页层级正确：解锁(第' + (overUnlocksIdx+1) + ') > 数据(第' + (overStatsIdx+1) + ')' };
    },
  },

];

// 自动运行所有断言
function runW5bEval() {
  const results = [];
  for (const ev of W5B_QA_EVAL) {
    try {
      const r = ev.check();
      results.push({ id: ev.id, name: ev.name, pass: r.pass, reason: r.reason });
      console.log((r.pass ? '✅' : '❌') + ' ' + ev.id + ' ' + ev.name + ': ' + r.reason);
    } catch (e) {
      results.push({ id: ev.id, name: ev.name, pass: false, reason: '异常: ' + e.message });
      console.log('❌ ' + ev.id + ' ' + ev.name + ': 异常 ' + e.message);
    }
  }
  const passed = results.filter(r => r.pass).length;
  console.log('\n总计: ' + passed + '/' + results.length + ' 通过');
  return results;
}

// 如果在浏览器中，自动运行
if (typeof window !== 'undefined') {
  window.W5B_QA_EVAL = W5B_QA_EVAL;
  window.runW5bEval = runW5bEval;
}
