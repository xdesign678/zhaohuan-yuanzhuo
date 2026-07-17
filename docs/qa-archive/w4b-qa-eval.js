// 【已归档】手工浏览器 QA 脚本（需 agent-browser 手动执行，2026-07 起不再维护）：魂印/亲密度/旧档兼容等覆盖点已由 tests/storage-robustness.test.mjs 等 node 自动化测试取代，保留仅供历史参考。
// ===================== W4-B QA eval 断言片段（agent-browser eval 执行） =====================
// 在浏览器控制台执行此脚本，输出 [PASS]/[FAIL] 结果。
// 覆盖：魂印掉落/镶嵌生效、亲密度积累、档案馆 DOM 存在、旧档兼容

(function () {
  const results = [];
  function assert(name, cond, detail) {
    results.push({ name, pass: !!cond, detail: detail || '' });
  }

  // ---- 1. 魂印定义：SOUL_MARK_DEFS ≥ 10 种 ----
  assert(
    '魂印定义：SOUL_MARK_DEFS ≥ 10 种',
    typeof SOUL_MARK_DEFS !== 'undefined' && SOUL_MARK_DEFS.length >= 10,
    'count=' + (SOUL_MARK_DEFS ? SOUL_MARK_DEFS.length : 0)
  );
  // 每条都有 id/name/icon/desc
  const allValid = SOUL_MARK_DEFS.every(d => d.id && d.name && d.icon && d.desc);
  assert(
    '魂印定义：每条结构完整（id/name/icon/desc）',
    allValid,
    'all valid=' + allValid
  );
  // SOUL_MARK_IDS 与 DEFS 一致
  assert(
    '魂印定义：SOUL_MARK_IDS 长度一致',
    SOUL_MARK_IDS.length === SOUL_MARK_DEFS.length,
    'ids=' + SOUL_MARK_IDS.length + ' defs=' + SOUL_MARK_DEFS.length
  );

  // ---- 2. 魂印背包 API：soulInv / addSoul / consumeSoul ----
  // 懒初始化：旧档无 souls 字段也不崩
  const inv = Save.soulInv();
  assert(
    '魂印背包：soulInv() 懒初始化返回对象',
    typeof inv === 'object',
    'type=' + typeof inv
  );
  // addSoul + consumeSoul 往返
  Save.addSoul('sm_splash');
  assert(
    '魂印背包：addSoul 增加计数',
    Save.soulInv()['sm_splash'] >= 1,
    'count=' + Save.soulInv()['sm_splash']
  );
  const consumed = Save.consumeSoul('sm_splash');
  assert(
    '魂印背包：consumeSoul 消耗成功',
    consumed === true,
    'returned=' + consumed
  );
  // 消耗不存在的魂印返回 false
  const consumedEmpty = Save.consumeSoul('sm_nonexistent');
  assert(
    '魂印背包：consumeSoul 空时返回 false',
    consumedEmpty === false,
    'returned=' + consumedEmpty
  );
  Save.flush();

  // ---- 3. 魂印镶嵌：setSoulMark / removeSoulMark（替换退回背包）----
  Save.addSoul('sm_gold');
  Save.addSoul('sm_elite');
  Save.setSoulMark('__qa_soul__', 0, 'sm_gold');
  assert(
    '魂印镶嵌：setSoulMark 写入 slot 0',
    (Save.pet('__qa_soul__').soulMarks || [])[0] === 'sm_gold',
    'slot0=' + (Save.pet('__qa_soul__').soulMarks || [])[0]
  );
  // 替换：旧魂印退回背包
  const goldBefore = Save.soulInv()['sm_gold'] || 0;
  Save.setSoulMark('__qa_soul__', 0, 'sm_elite');
  const goldAfter = Save.soulInv()['sm_gold'] || 0;
  assert(
    '魂印镶嵌：替换退回旧魂印到背包',
    goldAfter === goldBefore + 1,
    'goldBefore=' + goldBefore + ' goldAfter=' + goldAfter
  );
  assert(
    '魂印镶嵌：替换后 slot 0 为新魂印',
    (Save.pet('__qa_soul__').soulMarks || [])[0] === 'sm_elite',
    'slot0=' + (Save.pet('__qa_soul__').soulMarks || [])[0]
  );
  // 卸下：退回背包
  const eliteBefore = Save.soulInv()['sm_elite'] || 0;
  Save.removeSoulMark('__qa_soul__', 0);
  const eliteAfter = Save.soulInv()['sm_elite'] || 0;
  assert(
    '魂印镶嵌：removeSoulMark 退回背包',
    eliteAfter === eliteBefore + 1,
    'eliteBefore=' + eliteBefore + ' eliteAfter=' + eliteAfter
  );
  assert(
    '魂印镶嵌：卸下后 slot 0 为 null',
    (Save.pet('__qa_soul__').soulMarks || [])[0] === null,
    'slot0=' + (Save.pet('__qa_soul__').soulMarks || [])[0]
  );
  delete Save.petData()['__qa_soul__'];
  Save.flush();

  // ---- 4. 亲密度 API：addBondXp 自动升级 bond 等级 ----
  // BOND_THRESHOLDS = [30, 90, 200, 400, 700] → bond 0-5
  Save.pet('__qa_bond__').bondXp = 0;
  Save.addBondXp('__qa_bond__', 29);
  assert(
    '亲密度：29 xp → bond 0',
    Save.pet('__qa_bond__').bond === 0,
    'bond=' + Save.pet('__qa_bond__').bond
  );
  Save.addBondXp('__qa_bond__', 1); // total 30
  assert(
    '亲密度：30 xp → bond 1',
    Save.pet('__qa_bond__').bond === 1,
    'bond=' + Save.pet('__qa_bond__').bond
  );
  Save.addBondXp('__qa_bond__', 670); // total 700
  assert(
    '亲密度：700 xp → bond 5（满级）',
    Save.pet('__qa_bond__').bond === 5,
    'bond=' + Save.pet('__qa_bond__').bond
  );
  delete Save.petData()['__qa_bond__'];
  Save.flush();

  // ---- 5. 亲密度数值：BALANCE.p3.bond 配置正确 ----
  assert(
    '亲密度数值：BALANCE.p3.bond 存在',
    BALANCE.p3.bond && typeof BALANCE.p3.bond === 'object',
    'defined=' + !!BALANCE.p3.bond
  );
  assert(
    '亲密度数值：阈值 [30,90,200,400,700]',
    JSON.stringify(BALANCE.p3.bond.thresholds) === '[30,90,200,400,700]',
    'got ' + JSON.stringify(BALANCE.p3.bond.thresholds)
  );
  assert(
    '亲密度数值：满级 +2% 全属性',
    BALANCE.p3.bond.maxStatBonus === 0.02,
    'got ' + BALANCE.p3.bond.maxStatBonus
  );

  // ---- 6. 亲密度台词与小传：BOND_QUOTES 24 条 + LORE_MORE 24 条 ----
  const nonUnionKeys = Object.keys(SUMMON_DEFS).filter(k => !SUMMON_DEFS[k].union);
  assert(
    '亲密度台词：BOND_QUOTES 覆盖全部非 Union 随从',
    typeof BOND_QUOTES !== 'undefined' && nonUnionKeys.every(k => BOND_QUOTES[k]),
    'count=' + (BOND_QUOTES ? Object.keys(BOND_QUOTES).length : 0) + ' expected=' + nonUnionKeys.length
  );
  assert(
    '亲密度小传：LORE_MORE 覆盖全部非 Union 随从',
    typeof LORE_MORE !== 'undefined' && nonUnionKeys.every(k => LORE_MORE[k]),
    'count=' + (LORE_MORE ? Object.keys(LORE_MORE).length : 0) + ' expected=' + nonUnionKeys.length
  );

  // ---- 7. 魂印数值：BALANCE.p3.souls 配置正确 ----
  assert(
    '魂印数值：BALANCE.p3.souls 存在',
    BALANCE.p3.souls && typeof BALANCE.p3.souls === 'object',
    'defined=' + !!BALANCE.p3.souls
  );
  assert(
    '魂印数值：Boss 100% 掉落',
    BALANCE.p3.souls.bossDropChance === 1.0,
    'got ' + BALANCE.p3.souls.bossDropChance
  );
  assert(
    '魂印数值：精英 5% 掉落',
    BALANCE.p3.souls.eliteDropChance === 0.05,
    'got ' + BALANCE.p3.souls.eliteDropChance
  );

  // ---- 8. 档案馆 DOM 存在 ----
  assert(
    '档案馆 DOM：#archiveov overlay 存在',
    !!document.getElementById('archiveov'),
    'found=' + !!document.getElementById('archiveov')
  );
  assert(
    '档案馆 DOM：#archivecontent 容器存在',
    !!document.getElementById('archivecontent'),
    'found=' + !!document.getElementById('archivecontent')
  );
  assert(
    '档案馆 DOM：#archiveclose 按钮存在',
    !!document.getElementById('archiveclose'),
    'found=' + !!document.getElementById('archiveclose')
  );
  assert(
    '魂印浮层 DOM：#soulmarkov overlay 存在',
    !!document.getElementById('soulmarkov'),
    'found=' + !!document.getElementById('soulmarkov')
  );

  // ---- 9. 档案馆 UI 导出：UI.showArchive / hideArchive ----
  assert(
    '档案馆 API：UI.showArchive 函数存在',
    typeof UI.showArchive === 'function',
    'type=' + typeof UI.showArchive
  );
  assert(
    '档案馆 API：UI.hideArchive 函数存在',
    typeof UI.hideArchive === 'function',
    'type=' + typeof UI.hideArchive
  );
  assert(
    '魂印 API：UI.showSoulMarkPick 函数存在',
    typeof UI.showSoulMarkPick === 'function',
    'type=' + typeof UI.showSoulMarkPick
  );

  // ---- 10. 旧档兼容：pet 记录有 bond/bondXp/soulMarks 空字段 ----
  const compatPet = Save.pet('__qa_compat__');
  assert(
    '旧档兼容：pet 懒初始化包含 bond 字段',
    'bond' in compatPet,
    'bond=' + compatPet.bond
  );
  assert(
    '旧档兼容：pet 懒初始化包含 bondXp 字段',
    'bondXp' in compatPet,
    'bondXp=' + compatPet.bondXp
  );
  assert(
    '旧档兼容：pet 懒初始化包含 soulMarks 数组',
    Array.isArray(compatPet.soulMarks),
    'soulMarks=' + JSON.stringify(compatPet.soulMarks)
  );
  // 魂印背包懒初始化不崩
  assert(
    '旧档兼容：soulInv() 不崩且返回对象',
    typeof Save.soulInv() === 'object',
    'type=' + typeof Save.soulInv()
  );
  delete Save.petData()['__qa_compat__'];
  Save.flush();

  // ---- 11. 图鉴卡可点击进入档案馆 ----
  // 打开图鉴，检查 codexbox 有 archivable class
  UI.refreshCodex();
  const codexOv = document.getElementById('codexov');
  codexOv.classList.remove('hidden');
  const archivableBoxes = codexOv.querySelectorAll('.codexbox.archivable');
  assert(
    '图鉴交互：存在可点击进入档案馆的卡片（≥1）',
    archivableBoxes.length >= 1,
    'count=' + archivableBoxes.length
  );
  codexOv.classList.add('hidden');

  // ---- 输出结果 ----
  let passN = 0, failN = 0;
  for (const r of results) {
    console.log((r.pass ? '[PASS]' : '[FAIL]') + ' ' + r.name + (r.detail ? ' (' + r.detail + ')' : ''));
    if (r.pass) passN++; else failN++;
  }
  console.log('====================');
  console.log('W4-B QA: ' + passN + ' passed, ' + failN + ' failed, ' + results.length + ' total');
  return { passed: passN, failed: failN, total: results.length, results };
})();
