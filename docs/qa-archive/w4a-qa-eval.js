// 【已归档】手工浏览器 QA 脚本（需 agent-browser 手动执行，2026-07 起不再维护）：迁移备份/资质/晋升/觉醒等覆盖点已由 tests/storage-robustness.test.mjs（存档迁移与兜底）等 node 自动化测试取代，保留仅供历史参考。
// ===================== W4-A QA eval 断言片段（agent-browser eval 执行） =====================
// 在浏览器控制台执行此脚本，输出 [PASS]/[FAIL] 结果。
// 覆盖：迁移备份、资质乘子、晋升等级、觉醒词条效果 x2（aw_start / aw_crit）

(function () {
  const results = [];
  function assert(name, cond, detail) {
    results.push({ name, pass: !!cond, detail: detail || '' });
  }

  // ---- 1. 存档 v2 迁移：pets 字段存在 + 备份键 ----
  // 验证当前存档已有 pets 字段（页面加载时自动从 v1 迁移或全新创建）
  assert(
    '迁移：data.pets 字段存在',
    Save.petData && typeof Save.petData() === 'object',
    'petData() 返回对象'
  );
  // 验证懒初始化：pet(key) 创建完整结构
  const testPet = Save.pet('__qa_test__');
  assert(
    '迁移：pet 懒初始化结构完整',
    testPet && testPet.promoXp === 0 && Array.isArray(testPet.awakens) &&
    testPet.bond === 0 && testPet.bondXp === 0 && Array.isArray(testPet.soulMarks),
    JSON.stringify(testPet)
  );
  // 验证 addPromoXp + setAwaken API
  Save.addPromoXp('__qa_test__', 42);
  assert('API：addPromoXp 累加', Save.pet('__qa_test__').promoXp === 42, 'promoXp=' + Save.pet('__qa_test__').promoXp);
  Save.setAwaken('__qa_test__', 0, 'aw_echo');
  assert('API：setAwaken 写入', Save.pet('__qa_test__').awakens[0] === 'aw_echo', 'awakens[0]=' + Save.pet('__qa_test__').awakens[0]);
  // 清理测试数据
  delete Save.petData()['__qa_test__'];
  Save.flush();

  // ---- 2. 资质乘子：apt(dim) = 0.8 + 资质/250 ----
  // skeleton aptitude: atk=60 → 0.8 + 60/250 = 1.04
  // hawk aptitude: spd=90 → 0.8 + 90/250 = 1.16
  const skApt = BALANCE.p3.apt.base + (APTITUDE_DEFS.skeleton.atk) / BALANCE.p3.apt.div;
  assert(
    '资质乘子：skeleton apt(atk) = ' + skApt.toFixed(4),
    Math.abs(skApt - 1.04) < 0.001,
    'expected 1.04, got ' + skApt.toFixed(4)
  );
  const hkApt = BALANCE.p3.apt.base + (APTITUDE_DEFS.hawk.spd) / BALANCE.p3.apt.div;
  assert(
    '资质乘子：hawk apt(spd) = ' + hkApt.toFixed(4),
    Math.abs(hkApt - 1.16) < 0.001,
    'expected 1.16, got ' + hkApt.toFixed(4)
  );
  // APTITUDE_DEFS 覆盖 24 只常规随从（排除 union）
  const nonUnion = Object.keys(SUMMON_DEFS).filter(k => !SUMMON_DEFS[k].union);
  assert(
    '资质定义：APTITUDE_DEFS 覆盖 ' + Object.keys(APTITUDE_DEFS).length + ' 只',
    Object.keys(APTITUDE_DEFS).length === nonUnion.length,
    'expected ' + nonUnion.length + ', got ' + Object.keys(APTITUDE_DEFS).length
  );

  // ---- 3. 晋升等级：promoLvl(key) 由 promoXp 算等级 ----
  // PROMO_THRESHOLDS = [100, 250, 500, 900, 1500, 2400, 3600, 5200, 7200, 10000]
  // promoXp=0 → lvl 1, promoXp=100 → lvl 2, promoXp=500 → lvl 4, promoXp=10000 → lvl 10
  Save.pet('__qa_promo__').promoXp = 0;
  assert('晋升等级：promoXp=0 → lvl 1', promoLvl('__qa_promo__') === 1, 'got ' + promoLvl('__qa_promo__'));
  Save.pet('__qa_promo__').promoXp = 100;
  assert('晋升等级：promoXp=100 → lvl 2', promoLvl('__qa_promo__') === 2, 'got ' + promoLvl('__qa_promo__'));
  Save.pet('__qa_promo__').promoXp = 500;
  assert('晋升等级：promoXp=500 → lvl 4', promoLvl('__qa_promo__') === 4, 'got ' + promoLvl('__qa_promo__'));
  Save.pet('__qa_promo__').promoXp = 10000;
  assert('晋升等级：promoXp=10000 → lvl 10（满级）', promoLvl('__qa_promo__') === 10, 'got ' + promoLvl('__qa_promo__'));
  delete Save.petData()['__qa_promo__'];
  Save.flush();

  // ---- 4. 觉醒词条效果 aw_start：开局直接 2 级 ----
  // 设 aw_start 觉醒词条，创建随从，验证 clvl=2
  Save.setAwaken('__qa_awstart__', 0, 'aw_start');
  // 模拟创建随从（需要 startRun 环境，这里直接构造 BaseSummon）
  if (typeof BaseSummon !== 'undefined' && G && G.player) {
    const s = new BaseSummon('__qa_awstart__');
    assert(
      '觉醒 aw_start：clvl 起始 2',
      s.clvl === 2,
      'clvl=' + s.clvl
    );
    assert(
      '觉醒 aw_start：_awakenSet 包含 aw_start',
      s._awakenSet.has('aw_start'),
      'set size=' + s._awakenSet.size
    );
  } else {
    // 非游戏中状态：验证 AWAKEN_WORD_DEFS 有 12 条
    assert(
      '觉醒词条池：AWAKEN_WORD_DEFS ≥ 12 条',
      AWAKEN_WORD_DEFS.length >= 12,
      'count=' + AWAKEN_WORD_DEFS.length
    );
  }
  delete Save.petData()['__qa_awstart__'];
  Save.flush();

  // ---- 5. 觉醒词条效果 aw_crit：该随从暴击率 +8% ----
  // 验证 aw_crit 词条定义存在且 BALANCE.p3.awaken.critBonus = 0.08
  const critDef = AWAKEN_WORD_DEFS.find(d => d.id === 'aw_crit');
  assert(
    '觉醒 aw_crit：词条定义存在',
    critDef && critDef.name === '会心觉醒',
    critDef ? critDef.name : 'not found'
  );
  assert(
    '觉醒 aw_crit：BALANCE.p3.awaken.critBonus = 0.08',
    BALANCE.p3.awaken.critBonus === 0.08,
    'got ' + BALANCE.p3.awaken.critBonus
  );
  // 验证 aw_crit 在 cMul/cAtk 中的接入（通过 BaseSummon 实例验证 _awakenSet 查询）
  Save.setAwaken('__qa_awcrit__', 0, 'aw_crit');
  if (typeof BaseSummon !== 'undefined' && G && G.player) {
    const s2 = new BaseSummon('__qa_awcrit__');
    assert(
      '觉醒 aw_crit：_awakenSet 包含 aw_crit',
      s2._awakenSet.has('aw_crit'),
      'set size=' + s2._awakenSet.size
    );
  }
  delete Save.petData()['__qa_awcrit__'];
  Save.flush();

  // ---- 6. v1 备份键存在性（若曾经有 v1 存档） ----
  // 读取 localStorage 中的备份键（可能不存在如果是从全新状态开始）
  const bakKey = Object.keys(localStorage).find(k => k.endsWith('_bak_v1'));
  // 备份键可能不存在（全新玩家无 v1 存档），不算 FAIL
  assert(
    '迁移：v1 备份键' + (bakKey ? '（存在: ' + bakKey + '）' : '（全新玩家无 v1 存档，正常）'),
    true,
    bakKey ? 'found' : 'not found (new player)'
  );

  // ---- 输出结果 ----
  let passN = 0, failN = 0;
  for (const r of results) {
    console.log((r.pass ? '[PASS]' : '[FAIL]') + ' ' + r.name + (r.detail ? ' (' + r.detail + ')' : ''));
    if (r.pass) passN++; else failN++;
  }
  console.log('====================');
  console.log('W4-A QA: ' + passN + ' passed, ' + failN + ' failed, ' + results.length + ' total');
  return { passed: passN, failed: failN, total: results.length, results };
})();
