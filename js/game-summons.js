// ===================== 召唤物 =====================
// 跨局熟练度档位（0~3）
function masteryTier(key) {
  const v = Save.masteryKills(key);
  let t = 0;
  for (const th of MASTERY_TIERS) if (v >= th) t++;
  return t;
}

// P3.3 晋升等级（1-10）：由 promoXp 累计阈值推算
function promoLvl(key) {
  // Union 超随从不走晋升系统
  if (SUMMON_DEFS[key] && SUMMON_DEFS[key].union) return 1;
  const pet = Save.pet(key);
  const xp = pet.promoXp || 0;
  let lvl = 1;
  for (let i = 0; i < PROMO_THRESHOLDS.length; i++) {
    if (xp >= PROMO_THRESHOLDS[i]) lvl = i + 2;
    else break;
  }
  return Math.min(10, lvl); // 晋升等级封顶 10（满级后走觉醒）
}

// ---------- P2.3 天赋树辅助 ----------
// 主修分支：3 层中选择最多的分支；平手取第一层（tier 3）选择
function dominantBranch(s) {
  const bp = s.branchPicks || {};
  const tiers = [3, 5, 7];
  const counts = {};
  let best = null, bestN = 0;
  for (const t of tiers) {
    const b = bp[t];
    if (!b) continue;
    counts[b] = (counts[b] || 0) + 1;
    if (counts[b] > bestN) { bestN = counts[b]; best = b; }
  }
  return best;
}
// 分支专精：3 层全部同分支
function isMastery(s) {
  const bp = s.branchPicks || {};
  return !!(bp[3] && bp[3] === bp[5] && bp[5] === bp[7]);
}
// 该随从某分支已点层数（用于 UI 显示 ●●○）
function branchPickCount(s, branchId) {
  const bp = s.branchPicks || {};
  let n = 0;
  for (const t of [3, 5, 7]) if (bp[t] === branchId) n++;
  return n;
}

// 战斗等级基类：1~10 级，靠输出涨经验（队友共享一部分），3/5/7 弹出二选一技能
class BaseSummon {
  constructor(key) {
    this.key = key; this.lvl = 1; this.evolved = false;
    this.cxp = 0; this.clvl = 1;
    this.sx = {};                       // 已选技能 {3:'id',5:'id',7:'id'}
    this.branchPicks = {};              // 天赋树分支选择 {3:'branchId',5:'branchId',7:'branchId'}
    this.lbLvl = 0;                     // P5.2 突破层数（局内字段，单局有效，不持久化）
    this.mtier = masteryTier(key);      // 跨局熟练度加成
    // P3.3 觉醒词条缓存（O(1) 查询，避免热路径反复查 localStorage/数组）
    this._awakenSet = new Set();
    // P3.4 魂印缓存（该随从镶嵌的魂印 id 集合）
    this._soulMarkSet = new Set();
    // Union 超随从不走资质/晋升/觉醒/魂印系统，跳过 pet 查询避免创建无用记录
    const _isUnion = SUMMON_DEFS[key] && SUMMON_DEFS[key].union;
    if (!_isUnion) {
      try {
        const pet = Save.pet(key);
        if (pet.awakens) for (const w of pet.awakens) if (w) this._awakenSet.add(w);
        if (pet.soulMarks) for (const sm of pet.soulMarks) if (sm) this._soulMarkSet.add(sm);
        // P3.5 亲密度等级
        this._bond = pet.bond || 0;
      } catch (e) {}
    }
    // P3.3 晋升等级
    this._promoLvl = promoLvl(key);
    if (this.mtier >= 2) this.clvl = 2;
    else if (this.mtier === 1) this.cxp = 60;
    // aw_start 先锋觉醒：开局直接 2 级
    if (this._awakenSet.has('aw_start') && this.clvl < BALANCE.p3.awaken.startClvl) this.clvl = BALANCE.p3.awaken.startClvl;
  }
  // P3.2 资质 → 成长曲线乘子：apt(dim) = aptBase + 资质/div（40→0.96、95→1.18）
  apt(dim) {
    const ad = APTITUDE_DEFS[this.key];
    if (!ad) return 1;
    return BALANCE.p3.apt.base + (ad[dim] || 60) / BALANCE.p3.apt.div;
  }
  // P3.3 aw_swift 迅捷血脉：护卫/跟随档移速 +15%
  swiftMul() {
    if (this._awakenSet.has('aw_swift') && (G.stance === 'guard' || G.stance === 'follow')) return 1 + BALANCE.p3.awaken.swiftSpdBonus;
    return 1;
  }
  // P3.2/P3.3 范围乘子：资质 domain × 觉醒领域扩张 × 魂印扩域
  domainMul() {
    let m = this.apt('domain') * (this._awakenSet.has('aw_area') ? (1 + BALANCE.p3.awaken.areaBonus) : 1);
    if (this._soulMarkSet && this._soulMarkSet.has('sm_aura')) m *= (1 + BALANCE.p3.souls.auraBonus);
    // P5.2 突破：范围乘子（每层递减防膨胀 + 里程碑加成）
    m *= this.lbStatMul('range');
    return m;
  }
  // P3.2 体质乘子：资质 vit（影响有 HP 的随从单位）× P5.2 突破 hp 加成
  vitMul() { return this.apt('vit') * this.lbStatMul('hp'); }
  // P5.2 突破乘子：第 N 层效果 ×0.95^N（防膨胀），每 5 层里程碑加成
  // stat: 'dmg' | 'atk' | 'range' | 'hp' —— 返回 1+bonus 的乘子
  lbStatMul(stat) {
    if (!this.lbLvl) return 1;
    const role = SUMMON_DEFS[this.key] ? SUMMON_DEFS[this.key].role : 'vanguard';
    const def = LIMIT_BREAK_DEFS[role];
    if (!def || !def.stats[stat]) return 1;
    const decay = BALANCE.p5.lb.decay;
    let total = 0;
    for (let n = 1; n <= this.lbLvl; n++) {
      total += def.stats[stat] * Math.pow(decay, n);
    }
    // 里程碑加成（每 5 层 1 次，通用 stat）
    const ms = LIMIT_BREAK_MILESTONES;
    const interval = BALANCE.p5.lb.milestoneInterval;
    for (let i = 0; i < ms.length; i++) {
      const layer = (i + 1) * interval;
      if (this.lbLvl >= layer && ms[i][stat]) total += ms[i][stat];
    }
    return 1 + total;
  }
  cMul() {
    let m = (1 + 0.06 * (this.clvl - 1)) * (this.clvl >= CLVL_MAX ? 1.15 : 1) * (1 + 0.02 * this.mtier) * (this.rDmg || 1) * (1 + (G.sacBonusDmg || 0));
    // P3.2 资质影响成长曲线：dmg 成长乘 apt('atk')
    m *= this.apt('atk');
    // P3.3 晋升等级：每级全属性 +1.5%（10 级满 +15%）
    m *= 1 + BALANCE.p3.promo.perLvlMul * (this._promoLvl - 1);
    // P2.3 天赋树专精：同分支 3 连点 → 伤害乘区 +masteryBonus
    if (FEATURES.talentTree && isMastery(this)) m *= (1 + BALANCE.talents.masteryBonus);
    // P2.7 献祭引爆：下次攻击伤害倍率（短时间窗口内有效）
    if (this._detonateMul) m *= this._detonateMul;
    // P2.6 献祭爆发 b 档：全队伤害/攻速加成
    if (G.sacBurstT > 0) m *= BALANCE.sacrifice.burstDmgMul;
    // P2.8 独宠之路：单只随从伤害加成
    if (G.soloMul > 0 && G.summons.length === 1) m *= G.soloMul;
    // P3.3 aw_guard 守护本能：玩家受击后 5 秒伤害 +25%
    if (this._guardT > 0) m *= (1 + BALANCE.p3.awaken.guardDmgBonus);
    // P3.5 亲密度 5 级：+2% 全属性
    if (this._bond >= 5) m *= (1 + BALANCE.p3.bond.maxStatBonus);
    // P5.2 突破：伤害乘子（每层递减防膨胀 + 里程碑加成）
    m *= this.lbStatMul('dmg');
    return m;
  }
  cAtk() {
    let a = 1 + 0.04 * (this.clvl - 1);
    // P3.2 资质影响成长曲线：cAtk 乘 apt('spd')
    a *= this.apt('spd');
    // P2.6 献祭爆发 b 档：全队攻速加成
    if (G.sacBurstT > 0) a *= BALANCE.sacrifice.burstAtkMul;
    // P2.8 独宠之路：单只随从攻速加成
    if (G.soloMul > 0 && G.summons.length === 1) a *= (1 + BALANCE.tradeoff.soloAtkBonus);
    // P3.1 亡灵牧师灌注：治疗链目标短时攻速提升；大招期间全队生效
    if (this._dcInfuseT > 0) a *= (1 + (this._dcInfuse || 0));
    if (G._dcInfuseUltT > 0) a *= (1 + BALANCE.talents.n.dc_infuse);
    // P3.3 aw_echo 突袭残影：大招后 3 秒攻速 +20%
    if (this._echoT > 0) a *= (1 + BALANCE.p3.awaken.echoAtkBonus);
    // P3.3 aw_rage 濒死狂怒：玩家 HP<30% 时攻速 +30%
    if (this._awakenSet.has('aw_rage') && G.player && G.player.hp < G.player.maxhp * BALANCE.p3.awaken.rageHpThresh) a *= (1 + BALANCE.p3.awaken.rageAtkBonus);
    // P3.5 亲密度 5 级：+2% 全属性（含攻速）
    if (this._bond >= 5) a *= (1 + BALANCE.p3.bond.maxStatBonus);
    // P5.2 突破：攻速乘子（每层递减防膨胀 + 里程碑加成）
    a *= this.lbStatMul('atk');
    // P5.3 flux 攻速波动变异因子：全队攻速周期性 ±25%
    if (G._fluxWave && G._fluxWave !== 1) a *= G._fluxWave;
    return a;
  }
  sk(n) { return this.clvl >= n; }
  has(id) { return this.sx[3] === id || this.sx[5] === id || this.sx[7] === id; }
  // P2.4：B 形态判定（evolved + evoForm==='b'）
  isB() { return this.evolved && this.evoForm === 'b'; }
  isA() { return this.evolved && this.evoForm !== 'b'; }
  gainCXP(v) {
    if (this.clvl >= CLVL_MAX) {
      // 满级溢出转化：攒满一管触发溢出爆发
      this.cxp += v;
      if (this.cxp >= OVERFLOW_XP) {
        this.cxp -= OVERFLOW_XP;
        overflowBurst(this);
      }
      return;
    }
    this.cxp += v;
    while (this.clvl < CLVL_MAX && this.cxp >= cxpNeed(this.clvl)) {
      this.cxp -= cxpNeed(this.clvl);
      this.clvl++;
      onCombatLevelUp(this);
    }
  }
  anchor() {
    if (this.units && this.units.length) return this.units[0];
    if (this.x !== undefined && this.y !== undefined) return this;
    return G.player;
  }
}

function onCombatLevelUp(s) {
  const a = s.anchor();
  G.effects.push({ type: 'clevel', x: a.x, y: a.y, t: 0.7, ttl: 0.7 });
  const d = SUMMON_DEFS[s.key];
  // P2.3：天赋树开启时走三选一（TALENT_TREES），否则走旧二选一（COMBAT_SKILLS）
  const opts = FEATURES.talentTree
    ? talentOptions(s.key, s.clvl)
    : (COMBAT_SKILLS[s.key] && COMBAT_SKILLS[s.key][s.clvl]);
  if (opts) {
    G.skillQueue.push({ key: s.key, tier: s.clvl });
    Sfx.evolve();
  } else {
    pushText(a.x, a.y - 18, 'Lv' + s.clvl + ' ↑', 0.9, 0.9, '#ffd866', 7);
    Sfx.grow();
  }
  if (s.clvl >= CLVL_MAX) banner(d.name + ' 登峰造极！解锁大招【' + ULT_DEFS[s.key].name + '】', 1);
  UI.updateSummonBar();
}

// 技能选择：玩家点选后调用（天赋树三选一 / 旧二选一 共用）
function applySkillChoice(item, opt) {
  const s = getSummon(item.key);
  if (s) {
    s.sx[item.tier] = opt.id;
    // P2.3：记录分支选择，用于专精判定与大招染色
    if (FEATURES.talentTree && opt.branch) s.branchPicks[item.tier] = opt.branch;
  }
  banner(SUMMON_DEFS[item.key].name + ' 习得【' + opt.name + '】', 1);
  // P2.3：专精触发提示
  if (FEATURES.talentTree && s && isMastery(s)) {
    const bd = talentBranchDef(s.key, s.branchPicks[3]);
    banner(SUMMON_DEFS[s.key].name + ' 【' + (bd ? bd.name : '') + '】专精达成！', 1);
    Sfx.evolve();
  }
  if (G.skillQueue.length) {
    UI.showSkillPick(G.skillQueue.shift());
  } else {
    UI.hideSkillPick();
    if (G.state === 'skillpick') G.state = 'playing';
  }
}

// P2.4：进化二选一选择回调（玩家在弹窗中选 A 或 B 后调用）
function applyEvoChoice(item, form) {
  const s = getSummon(item.key);
  if (!s || s.evolved) { resumeAfterEvoPick(); return; }
  s.evolved = true;
  s.evoForm = form;
  const d = SUMMON_DEFS[item.key];
  if (form === 'b') {
    Save.unlockCodex(item.key + '_evoB');
    banner('进化！' + d.evoBName + ' 降临！');
  } else {
    if (item.key === 'butterfly') G.reviveReady = true;
    Save.unlockCodex(item.key);
    banner('进化！' + d.evoName + ' 降临！');
  }
  // P6.3：进化仪式——全屏静默 → 闪光 → 新形态入场动画
  triggerEvoCeremony(s, 'evo');
  resumeAfterEvoPick();
}

// P6.3：进化/合体仪式效果（静默→闪光→放大入场→光环扩散）
function playCeremonySound(type) {
  if (type === 'union' && typeof Sfx.union === 'function') Sfx.union();
  else Sfx.evolve();
}

function triggerEvoCeremony(summon, type) {
  const P6 = BALANCE.p6;
  if (!P6) {
    // 回退：原有效果
    playCeremonySound(type);
    G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.8, ttl: 0.8 });
    return;
  }
  const EC = P6.evo;
  const anchor = summon.anchor ? summon.anchor() : { x: summon.x || G.player.x, y: summon.y || G.player.y };
  // 仪式状态（update 中推进）
  G._evoCeremony = { t: EC.silenceT, total: EC.silenceT, summon, type, anchor, phase: 'silence' };
  // 全屏静默
  G.cine = Math.max(G.cine, EC.silenceT + 0.1);
  hitStop(type === 'union' ? P6.hitstop.union : P6.hitstop.evo);
  // 仪式开始时先响一次音效
  playCeremonySound(type);
}

// P6.3：仪式更新（在 update 中调用）
function updateEvoCeremony(dt) {
  const cer = G._evoCeremony;
  if (!cer) return;
  const EC = BALANCE.p6.evo;
  cer.t -= dt;
  if (cer.phase === 'silence' && cer.t <= 0) {
    // 静默结束 → 闪光 + 入场动画
    cer.phase = 'entrance';
    cer.t = EC.bounceT;
    const P6 = BALANCE.p6;
    // 闪光
    G.effects.push({ type: 'flash', t: EC.flashT, ttl: EC.flashT });
    addTrauma(cer.type === 'union' ? P6.shake.union : P6.shake.evo);
    // 闪光时再响一次音效
    playCeremonySound(cer.type);
    // 光环扩散
    G.effects.push({ type: 'holy', x: cer.anchor.x, y: cer.anchor.y, t: EC.haloT, ttl: EC.haloT });
    // 随从放大标记（在 render 时读取，做回弹动画）
    if (cer.summon && G.summons.includes(cer.summon)) cer.summon._evoScaleT = EC.bounceT;
  } else if (cer.phase === 'entrance' && cer.t <= 0) {
    // 入场动画结束
    G._evoCeremony = null;
  }
}

// 进化选择完成后恢复游戏状态 / 继续消费队列
function resumeAfterEvoPick() {
  UI.hideEvoPick();
  if (G.state === 'evopick') G.state = 'playing';
  UI.updateSummonBar();
}

// ===================== P2.5 Union 合体机制 =====================
// 合体符拾取：检查所有 UNION_RECIPES，若场上同时有配对的已进化随从则排队弹窗
function tryPickupUnionToken() {
  if (!FEATURES.union) { banner('合体符：未激活合体机制'); return; }
  let found = 0;
  for (const r of UNION_RECIPES) {
    const sa = getSummon(r.a), sb = getSummon(r.b);
    if (!sa || !sb) continue;
    if (BALANCE.union.requireEvolved && !(sa.evolved && sb.evolved)) continue;
    // 已经有该超随从则跳过
    if (getSummon(r.result)) continue;
    G.pendingUnions.push(r);
    found++;
  }
  if (found > 0) {
    banner('合体符合一！发现 ' + found + ' 组可合体配对', 1);
    Sfx.evolve();
  } else {
    banner('合体符：当前无可合体的进化配对', 1);
  }
}

// 合体确认回调（玩家在弹窗中确认后调用）
function applyUnionChoice(recipe) {
  const sa = getSummon(recipe.a), sb = getSummon(recipe.b);
  if (!sa || !sb) { resumeAfterUnionPick(); return; }
  // 移除两只 parent
  const idxA = G.summons.indexOf(sa);
  if (idxA >= 0) G.summons.splice(idxA, 1);
  const idxB = G.summons.indexOf(sb);
  if (idxB >= 0) G.summons.splice(idxB, 1);
  // 创建超随从
  const cls = SUMMON_CLASSES[recipe.result];
  if (cls) {
    const union = new cls(sa, sb);
    G.summons.push(union);
    prepareIllustratedSummon(union);
  }
  // 图鉴解锁
  Save.unlockCodex(recipe.result);
  banner('合体！【' + recipe.name + '】降临！' + recipe.desc, 1);
  // P6.3：合体复用进化仪式（静默→闪光→入场动画）
  const unionSummon = getSummon(recipe.result);
  if (unionSummon) triggerEvoCeremony(unionSummon, 'union');
  refreshCombos();
  refreshClanBonds();
  resumeAfterUnionPick();
}

// 合体选择完成后恢复游戏状态 / 继续消费队列
function resumeAfterUnionPick() {
  UI.hideUnionPick();
  if (G.state === 'unionpick') G.state = 'playing';
  UI.updateSummonBar();
}

// 满级溢出爆发：金色冲击波 + 小额金币
function overflowBurst(s) {
  const a = s.anchor();
  G.effects.push({ type: 'enova', x: a.x, y: a.y, t: 0.4, ttl: 0.4, r: 90, col: '255,216,102' });
  Grid.query(a.x, a.y, 90, e => {
    const dd = Math.hypot(e.x - a.x, e.y - a.y) || 1;
    damageEnemy(e, 35 * G.dmgMulV, (e.x - a.x) / dd * 140, (e.y - a.y) / dd * 140, '#ffd866', s.key, false);
  });
  const gold = Math.round(3 * goldMul());
  G.goldRun += gold;
  Save.addGold(gold);
  pushText(a.x, a.y - 20, '溢出爆发 +' + gold + '◆', 0.9, 0.9, '#ffe94a', 6.5);
  Sfx.coin();
}

// ---------- 羁绊连携 ----------
function refreshCombos() {
  for (const c of COMBO_DEFS) {
    const a = getSummon(c.a), b = getSummon(c.b);
    const on = !!(a && b && a.clvl >= 5 && b.clvl >= 5);
    if (on && !G.comboSet.has(c.id)) {
      G.comboSet.add(c.id);
      banner('羁绊觉醒！【' + c.name + '】' + c.desc);
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.8, ttl: 0.8 });
    } else if (!on && G.comboSet.has(c.id)) {
      G.comboSet.delete(c.id);
    }
  }
}

// ---------- 系别阶梯羁绊（P2.2）----------
// 同系随从在场 2 只激活一档(tier1)、3 只激活二档(tier2)。
// FEATURES.bonds2=false 时阶梯完全不生效。
function clanOf(key) { const d = SUMMON_DEFS[key]; return d ? d.clan : null; }
function clanBondTier(clan) {
  if (!FEATURES.bonds2) return 0;
  return G.clanTier[clan] || 0;
}
// 风雷系攻速乘区（一档 +15%）
function stormAtkFactor() {
  let f = clanBondTier('storm') >= 1 ? 1 / BALANCE.bonds.storm.atkMul : 1;
  // P3.3 aw_bond 羁绊共鸣：同系 ≥2 且有 aw_bond 时效果 +10%（乘区反向：cd 乘子需除以加成倍率）
  if (G.awBondClans && G.awBondClans.has('storm') && clanBondTier('storm') >= 1) f /= (1 + BALANCE.p3.awaken.bondBonus);
  return f;
}
// P3.3 aw_bond 羁绊共鸣加成倍率（供各系别乘区读取）
function awBondMul(clan) {
  return (G.awBondClans && G.awBondClans.has(clan)) ? (1 + BALANCE.p3.awaken.bondBonus) : 1;
}
function refreshClanBonds() {
  if (!FEATURES.bonds2) { G.clanCounts = {}; G.clanTier = {}; return; }
  const counts = {};
  // P3.3 aw_bond 羁绊共鸣：有 aw_bond 的随从为自身系别多算 1 只（阶梯需求视作 -0）
  G.awBondClans = new Set();
  const awBondActual = {};
  for (const s of G.summons) {
    const c = clanOf(s.key);
    if (!c) continue;
    counts[c] = (counts[c] || 0) + 1;
    if (s._awakenSet && s._awakenSet.has('aw_bond')) {
      counts[c] = (counts[c] || 0) + 1;
      awBondActual[c] = (awBondActual[c] || 0) + 1;
    }
  }
  // 同系 ≥2 只实际随从且有 aw_bond → 效果 +10%（记录到 G.awBondClans 供各乘区读取）
  for (const c of CLAN_ORDER) {
    const actual = (counts[c] || 0) - (awBondActual[c] || 0);
    if (awBondActual[c] && actual >= 2) G.awBondClans.add(c);
  }
  G.clanCounts = counts;
  const tier = {};
  // P2.9 羁绊大师奥义卡：激活所需随从数 -1（2 只即二档）
  const bm = hasArcana('bond_master');
  for (const c of CLAN_ORDER) {
    const n = counts[c] || 0;
    const t2 = bm ? 2 : 3;   // 二档所需数量
    const t1 = 2;             // 一档所需数量（不受影响）
    const t = n >= t2 ? 2 : n >= t1 ? 1 : 0;
    tier[c] = t;
    // 新激活高亮计时
    if (t > 0 && (G.clanTier[c] || 0) < t) {
      G.clanNewT[c] = 2.4;
      const def = CLAN_BOND_DEFS[c];
      const label = t === 2 ? def.tier2.name : def.tier1.name;
      banner('系别羁绊觉醒！【' + label + '】', 1);
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.7, ttl: 0.7 });
    }
  }
  G.clanTier = tier;
}

// ===================== P2.7 随从 AI 三档指令 =====================
const STANCE_ORDER = ['follow', 'aggressive', 'guard'];
function cycleStance() {
  if (G.state !== 'playing') return;
  const i = STANCE_ORDER.indexOf(G.stance);
  G.stance = STANCE_ORDER[(i + 1) % STANCE_ORDER.length];
  const def = BALANCE.stance[G.stance];
  G.searchMul = def.searchMul;
  G.followMul = def.followMul;
  banner('随从指令：' + def.icon + ' ' + def.label, 1);
  Sfx.click();
  UI.updateStanceBtn();
}

// ===================== P2.7 标记集火 =====================
function setFocusTarget(e) {
  if (!e || e.dead || e.gone) { G.focusTarget = null; G.focusT = 0; return; }
  G.focusTarget = e;
  G.focusT = 5; // 5 秒集火标记
  G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.3, ttl: 0.3, r: 20, col: '255,80,80' });
  Sfx.zap();
}

// P2.7：点击/轻触 canvas → 屏幕坐标转世界坐标 → 找最近敌人 → 集火标记
function handleCanvasTap(clientX, clientY) {
  if (G.state !== 'playing') return;
  const z = G.camera.zoom;
  const wx = (clientX - VW / 2) / z + G.camera.x;
  const wy = (clientY - VH / 2) / z + G.camera.y;
  // 固定半径纯距离搜索，绕过档位 searchMul 与集火优先，保证点击切换目标精准一致
  const TAPR = 40;
  let best = null, bd = TAPR * TAPR;
  Grid.query(wx, wy, TAPR, e => {
    if (e.charmT > 0 || e.dead || e.gone) return;
    const d = dist2(wx, wy, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  });
  if (best) setFocusTarget(best);
}

// ===================== P2.6 献祭机制 =====================
// 满级(clvl=10)随从可献祭，三档回报可选
function canSacrifice(s) {
  return FEATURES.sacrifice && s && s.clvl >= CLVL_MAX;
}

// 清理随从残留：从 G.summons 移除 + 清理 golemPos / units / 光环等
function cleanupSummon(s) {
  const idx = G.summons.indexOf(s);
  if (idx < 0) return;
  // P2.9 死亡绽放奥义卡：随从死亡时引爆范围伤害
  if (hasArcana('death_blossom')) {
    const a = s.anchor ? s.anchor() : { x: G.player.x, y: G.player.y };
    deathBlossomBoom(a.x, a.y);
  }
  // 清理魔像位置引用
  if (s.key === 'golem') { G.golemPos = null; G.golemVuln = false; }
  // 清理单位引用
  if (s.units) s.units.length = 0;
  // P2.5 Union：清理 parent 残留
  if (s.parentA && s.parentA.units) s.parentA.units.length = 0;
  if (s.parentB && s.parentB.units) s.parentB.units.length = 0;
  G.summons.splice(idx, 1);
  refreshCombos();
  refreshClanBonds();
  UI.updateSummonBar();
}

// 献祭确认：弹出选择面板
function openSacrificePanel(idx) {
  const s = G.summons[idx];
  if (!s || !canSacrifice(s)) return;
  G.state = 'sacrifice';
  UI.showSacrifice(idx);
}

// 执行献祭
function applySacrifice(idx, choice) {
  const s = G.summons[idx];
  if (!s || !canSacrifice(s)) { closeSacrificePanel(); return; }
  const d = SUMMON_DEFS[s.key];
  const a = s.anchor();
  const SP = BALANCE.sacrifice;
  // 告别演出：光柱 + 全屏柔光 + banner
  G.effects.push({ type: 'pillar', x: a.x, y: a.y, t: SP.pillarT, ttl: SP.pillarT });
  G.effects.push({ type: 'flash', t: SP.flashT, ttl: SP.flashT });
  Sfx.evolve();

  // P3.1 焰缚之灵：献祭回报放大（emberSacBonus 每帧由光环刷新）
  const sacMul = 1 + (G.emberSacBonus || 0);
  switch (choice) {
    case 'a': // 全队大招立即充能
      G.ultCharge = ULT_KILLS;
      if (sacMul > 1) G.sacBurstT = Math.max(G.sacBurstT, SP.burstDur * (sacMul - 1)); // 焰缚加成：附赠短暂爆发
      banner(d.name + ' 化作星光…全队大招充能！', 1);
      break;
    case 'b': // 全队爆发：伤害+攻速 +40%，20 秒
      G.sacBurstT = SP.burstDur * sacMul;
      banner(d.name + ' 化作星光…全队爆发 ' + Math.round(SP.burstDur * sacMul) + ' 秒！', 1);
      break;
    case 'c': // 腾位强化：移除该随从空出 1 槽，本局全队伤害永久 +(clvl×3%)
      G.sacBonusDmg += s.clvl * SP.slotDmgPct * (hasArcana('sacrifice_empower') ? 1.5 : 1) * sacMul;
      if (G.maxSlots < MAX_SUMMON_SLOTS + 3) G.maxSlots++;
      banner(d.name + ' 化作星光…全队永久伤害 +' + Math.round(s.clvl * SP.slotDmgPct * 100) + '%，+1 槽位', 1);
      break;
  }
  cleanupSummon(s);
  closeSacrificePanel();
}

function closeSacrificePanel() {
  UI.hideSacrifice();
  if (G.state === 'sacrifice') G.state = 'playing';
}

// ===================== P2.8 数量 vs 质量取舍轴 =====================
const TRADEOFF_KINDS = ['legion', 'elite', 'solo'];
function applyTradeoff(kind) {
  if (G.tradeoffPicked) return;
  // solo 需玩家在面板二次确认，确认成功才提交（取消可回退）；a/b 立即生效即提交
  if (kind !== 'solo') G.tradeoffPicked = kind;
  const TP = BALANCE.tradeoff;
  switch (kind) {
    case 'legion': // +1 召唤槽，全体随从伤害 -10%
      G.maxSlots++;
      G.sacBonusDmg -= TP.legionDmgPenalty; // 用 sacBonusDmg 统一管伤害加成
      banner('军团之路！+1 召唤槽，全队伤害 -' + Math.round(TP.legionDmgPenalty * 100) + '%', 1);
      Sfx.evolve();
      break;
    case 'elite': // 召唤槽 -1（至少 4），在场随从全体 +25% 伤害
      G.maxSlots = Math.max(TP.eliteMinSlots, G.maxSlots - 1);
      // 若当前随从数超限，移除最后加入的
      while (G.summons.length > G.maxSlots) {
        const last = G.summons[G.summons.length - 1];
        cleanupSummon(last);
      }
      G.sacBonusDmg += TP.eliteDmgBonus;
      banner('精锐之路！召唤槽 -1，全队伤害 +' + Math.round(TP.eliteDmgBonus * 100) + '%', 1);
      Sfx.evolve();
      break;
    case 'solo': // 弹出选择保留哪只，其余移除，该随从强化
      if (G.summons.length <= 1) {
        // 只有一只时直接强化
        G.tradeoffPicked = 'solo';
        applySoloChoice(0);
      } else {
        G.state = 'solopick';
        UI.showSoloPick();
      }
      break;
  }
  UI.updateSummonBar();
}

function applySoloChoice(keepIdx) {
  const TP = BALANCE.tradeoff;
  const kept = G.summons[keepIdx];
  if (!kept) { closeSoloPick(); return; }
  G.tradeoffPicked = 'solo'; // 确认成功才提交取舍状态（面板取消不锁定）
  // 移除其余随从
  const toRemove = [];
  for (let i = 0; i < G.summons.length; i++) {
    if (i !== keepIdx) toRemove.push(G.summons[i]);
  }
  for (const s of toRemove) {
    const a = s.anchor();
    G.effects.push({ type: 'pillar', x: a.x, y: a.y, t: 0.8, ttl: 0.8 });
    cleanupSummon(s);
  }
  // 强化保留的随从
  G.soloMul = TP.soloDmgMul;
  G.maxSlots = 1;
  // 体型放大
  kept._soloSizeMul = TP.soloSizeMul;
  banner(SUMMON_DEFS[kept.key].name + ' 独宠之路！体型 +' + Math.round((TP.soloSizeMul - 1) * 100) + '%，伤害 ×' + TP.soloDmgMul, 1);
  Sfx.evolve();
  G.effects.push({ type: 'flash', t: 0.4, ttl: 0.4 });
  closeSoloPick();
}

function closeSoloPick() {
  UI.hideSoloPick();
  if (G.state === 'solopick') G.state = 'playing';
}

// 升级卡羁绊提示：若选某随从可使某系差 1 只即激活，返回提示文字（供 UI 展示角标）
function bondHintForSummon(key) {
  if (!FEATURES.bonds2) return null;
  const c = clanOf(key);
  if (!c) return null;
  // 已持有该随从则不提示（升级不改变系别计数）
  if (getSummon(key)) return null;
  const n = G.clanCounts[c] || 0;
  const def = CLAN_BOND_DEFS[c];
  if (n === 1) return '羁绊提示：再上 1 只' + CLAN_DEFS[c].name + '激活【' + def.tier1.name + '】';
  if (n === 2) return '羁绊提示：再上 1 只' + CLAN_DEFS[c].name + '激活【' + def.tier2.name + '】';
  return null;
}

// 亡灵羁绊：生成临时骷髅（复用 skeleton 单位逻辑；无 skeleton 随从时走 G.tempSkels 弱化单位）
function spawnBondSkeleton(x, y) {
  const B = BALANCE.bonds.undead;
  const t3 = clanBondTier('undead') >= 2;
  const dur = t3 ? B.skelDurT3 : B.skelDur;
  const dmgMul = t3 ? B.skelDmgMulT3 : 1;
  const sk = getSummon('skeleton');
  if (sk && sk.units && countTmpUnits(sk.units) < B.skelMax) {
    sk.units.push({ x, y, cd: 0, face: 1, tmp: dur, bondMul: dmgMul });
    G.effects.push({ type: 'poof', x, y, t: 0.25, ttl: 0.25, r: 8 });
    return;
  }
  // 无 skeleton 随从：生成弱化临时骷髅单位
  if (G.tempSkels.length < B.skelMax) {
    G.tempSkels.push({ x, y, cd: 0, face: 1, tmp: dur, dmg: B.skelDmg * dmgMul * G.dmgMulV });
    G.effects.push({ type: 'poof', x, y, t: 0.25, ttl: 0.25, r: 8 });
  }
}

// 更新 + 绘制临时骷髅（无 skeleton 随从时的弱化单位）
function updateTempSkels(dt) {
  const B = BALANCE.bonds.undead;
  let w = 0;
  for (const u of G.tempSkels) {
    u.tmp -= dt;
    if (u.tmp > 0) {
      u.cd -= dt;
      const tgt = nearestEnemy(u.x, u.y, B.skelAtkR + 250);
      let tx, ty;
      if (tgt) { tx = tgt.x; ty = tgt.y; } else {
        const a = Math.random() * Math.PI * 2;
        tx = G.player.x + Math.cos(a) * 30; ty = G.player.y + Math.sin(a) * 30;
      }
      const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
      if (dx !== 0) u.face = dx > 0 ? 1 : -1;
      if (d > (tgt ? tgt.r + 8 : 2)) { u.x += dx / d * B.skelSpd * dt; u.y += dy / d * B.skelSpd * dt; }
      if (tgt && d <= tgt.r + 12 && u.cd <= 0) {
        u.cd = 0.75;
        damageEnemy(tgt, u.dmg, dx / d * 30, dy / d * 30, '#ffe8c0', 'skeleton');
        spawnMeleeFx(tgt.x, tgt.y, Math.atan2(dy, dx));
      }
      G.tempSkels[w++] = u;
    } else if (hasArcana('death_blossom')) {
      // P2.9 死亡绽放：临时单位消亡时爆炸
      deathBlossomBoom(u.x, u.y);
    }
  }
  G.tempSkels.length = w;
}
function drawTempSkels() {
  for (const u of G.tempSkels) {
    friendMark(u.x, u.y, 5, 'summon:skeleton', 0.85);
    drawAlly('skeleton', u.x, u.y, 0.85, u.face < 0, 0.8, 'move', null, u);
  }
}

// 风雷羁绊二档：追加一道小闪电
function bondStormBolt(x, y) {
  const B = BALANCE.bonds.storm;
  const tgt = nearestEnemy(x, y, 200);
  if (!tgt) return;
  G.effects.push({ type: 'bolt', x: tgt.x, y: tgt.y, t: 0.25, ttl: 0.25 });
  Grid.query(tgt.x, tgt.y, B.boltR, e => damageEnemy(e, B.boltDmg * G.dmgMulV, 0, 0, '#9fdcff', 'storm_bond'));
  Sfx.zap();
}

// 冰霜羁绊一档：冰霜系攻击 25% 概率减速敌人 2 秒（e.bondSlowT 由敌人 AI 的 slowMul 读取）
function applyFrostBondSlow(e) {
  if (clanBondTier('frost') < 1) return;
  if (e.boss) return;
  if (Math.random() < BALANCE.bonds.frost.slowChance) {
    e.bondSlowT = Math.max(e.bondSlowT || 0, BALANCE.bonds.frost.slowDur);
  }
}
// 判断敌人是否处于减速状态（冰霜羁绊二档伤害加成 / 冻毒凝滞连携用）
function enemySlowed(e) {
  if (e.frozen > 0 || (e.bondSlowT || 0) > 0) return true;
  // 冰龟光环/地形/毒池等减速带也算减速状态
  for (const z of G.slowZones) {
    if (dist2(e.x, e.y, z.x, z.y) < z.r * z.r) return true;
  }
  return false;
}
// 判断敌人是否站在毒池中（羁绊·烈焰毒沼用）
function enemyInGreenPool(e) {
  for (const pl of G.pools) {
    if (pl.hue !== 'green') continue;
    if (dist2(e.x, e.y, pl.x, pl.y) < pl.r * pl.r) return true;
  }
  return false;
}

//---------- 诱惑之光：魅惑敌人倒戈 ----------
function tryCharm(e) {
  const lv = plv('charm');
  if (!lv || e.dead || e.gone || e.boss || e.mini || e.elite || e.charmT > 0) return;
  if (e.hp >= e.maxhp * 0.3) return;
  let cnt = 0;
  for (const x of G.enemies) if (x.charmT > 0 && !x.dead && !x.gone) cnt++;
  if (cnt >= 3) return;
  if (Math.random() >= 0.04 * lv) return;
  e.charmT = 15;
  e.dotT = 0; e.dotKind = null; e.tauntT = 0; e.vulnT = 0; e.stunT = 0; e.frozen = 0;
  e.kbx = 0; e.kby = 0; e.atkCd = 0;
  e.hp = Math.max(e.hp, e.maxhp * 0.4);
  G.effects.push({ type: 'charm', x: e.x, y: e.y - e.r, t: 0.8, ttl: 0.8 });
  if (!G.charmSeen) { G.charmSeen = true; banner('诱惑之光！' + nameOf(e.type) + ' 倒戈了！'); }
  else pushText(e.x, e.y - e.r - 8, '倒戈！', 0.8, 0.8, '#ff9ad5', 7);
  Sfx.heal();
}

// 骷髅随从数值表：基础伤害随战斗等级成长，技能触发概率集中在类外便于调参
const SKELETON_DMG_BY_LVL = [8, 8, 12, 16];
const SKELETON_CRIT_CHANCE = 0.2;    // sk_crit：20% 暴击（伤害 ×2）
const SKELETON_STUN_CHANCE = 0.2;    // sk_stun：20% 眩晕（对 Boss 无效）
const SKELETON_REVIVE_CHANCE = 0.25; // sk_revive：25% 击杀复活临时骷髅

class SkeletonSummon extends BaseSummon {
  constructor() { super('skeleton'); this.units = []; this.chargeCd = 7; this.chargeT = 0; }
  count() {
    let base = [1, 2, 3, 3][this.lvl - 1] + plv('horn') + (this.isA() ? 2 : 0) + (this.has('sk_reinforce') ? BALANCE.talents.n.sk_reinforce : 0) + plv('scount');
    if (this.isB()) { const eb = BALANCE.evoB.skeleton; base = Math.max(eb.countFloor, Math.ceil(base * eb.countMul)); }
    return base;
  }
  dmg() { return (this.isB() ? 30 * BALANCE.evoB.skeleton.dmgMul : (this.isA() ? 30 : SKELETON_DMG_BY_LVL[this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.chargeT > 0 ? 1.5 : 1) * (this.has('sk_giant') ? 1.35 : 1); }
  cd() { return (this.isA() ? 0.5 : (this.lvl >= 4 ? 0.6 : 0.75)) / (G.atkMulV * this.cAtk()); }
  spd() { return (this.isA() ? 185 : 150) * (this.chargeT > 0 ? 1.8 : 1) * (this.has('sk_charge') ? (1 + BALANCE.talents.n.sk_charge) : 1) * this.swiftMul(); }
  update(dt) {
    const p = G.player, n = this.count();
    // 临时骷髅（亡者唤醒）倒计时
    for (const u of this.units) if (u.tmp) u.tmp -= dt;
    let uw = 0;
    for (let ui = 0; ui < this.units.length; ui++) {
      const u = this.units[ui];
      if (!u.tmp || u.tmp > 0) this.units[uw++] = u;
    }
    this.units.length = uw;
    let perm = 0;
    for (const u of this.units) if (!u.tmp) perm++;
    while (perm < n) {
      this.units.push({ x: p.x + rand(-20, 20), y: p.y + rand(-20, 20), cd: 0, face: 1 });
      spawnSmokeFx(this.units[this.units.length - 1].x, this.units[this.units.length - 1].y);
      perm++;
    }
    if (this.isA()) {
      this.chargeCd -= dt;
      if (this.chargeCd <= 0) { this.chargeCd = 7; this.chargeT = 2; banner('骨潮冲锋！', 1); }
      if (this.chargeT > 0) this.chargeT -= dt;
    }
    const spd = this.spd();
    this.units.forEach((u, i) => {
      u.cd -= dt;
      const tgt = nearestEnemy(u.x, u.y, 320);
      let tx, ty;
      if (tgt) { tx = tgt.x; ty = tgt.y; } else {
        const a = i / this.units.length * Math.PI * 2 + G.time * 0.6;
        tx = p.x + Math.cos(a) * 30; ty = p.y + Math.sin(a) * 30;
      }
      const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
      if (dx !== 0) u.face = dx > 0 ? 1 : -1;
      const stop = tgt ? tgt.r + 8 : 2;
      u.moving = d > stop;
      if (u.moving) { u.x += dx / d * spd * dt; u.y += dy / d * spd * dt; }
      // 白骨投掷：定期扔骨刀
      if (this.has('sk_bone')) {
        u.bcd = (u.bcd === undefined ? rand(0.5, 3) : u.bcd) - dt;
        if (u.bcd <= 0) {
          const bt = nearestEnemy(u.x, u.y, 260);
          if (bt) {
            u.bcd = 3;
            const bd = Math.hypot(bt.x - u.x, bt.y - u.y) || 1;
            G.projectiles.push({
              x: u.x, y: u.y - 6, vx: (bt.x - u.x) / bd * 260, vy: (bt.y - u.y) / bd * 260,
              dmg: this.dmg() * 0.7, pierce: 0, life: 1.1, hit: new Set(), src: 'skeleton', kind: 'rock'
            });
          } else u.bcd = 0.5;
        }
      }
      if (tgt && d <= tgt.r + 12 && u.cd <= 0) {
        u.cd = this.cd();
        let dm = this.dmg();
        // 亡灵羁绊二档：羁绊生成的临时骷髅伤害 +50%；大招变体：临时骷髅增伤
        if (u.tmp && (u.bondMul || (u.ultMul && u.ultMul > 1))) dm *= (u.bondMul || u.ultMul);
        if (this.has('sk_crit') && Math.random() < SKELETON_CRIT_CHANCE) dm *= 2;
        if (this.has('sk_stun') && Math.random() < SKELETON_STUN_CHANCE && !tgt.boss) tgt.stunT = Math.max(tgt.stunT || 0, 0.6);
        // 羁绊·掩护冲锋：震地震晕的敌人受骷髅兵伤害 ×2
        if (G.comboSet.has('shieldcharge') && (tgt.quakeT || 0) > 0) dm *= 2;
        // 羁绊·圣骨冲锋：被嘲讽的敌人受骷髅兵伤害 ×2
        if (G.comboSet.has('holycharge') && (tgt.tauntT || 0) > 0) dm *= 2;
        // P2.4 B 形态：骸骨巨像攻击附带击退
        const kb = this.isB() ? BALANCE.evoB.skeleton.knockback : 30;
        damageEnemy(tgt, dm, dx / d * kb, dy / d * kb, '#ffe8c0', 'skeleton');
        spawnMeleeFx(tgt.x, tgt.y, Math.atan2(dy, dx));
        // 横扫劈砍
        if (this.has('sk_cleave') && Math.random() < 0.15) {
          G.effects.push({ type: 'quake', x: u.x, y: u.y, r: 22, t: 0.2, ttl: 0.2 });
          Grid.query(u.x, u.y, 22, e2 => { if (e2 !== tgt) damageEnemy(e2, dm * 0.6, 0, 0, '#ffe8c0', 'skeleton'); });
        }
        // 战吼横扫（天赋树新节点）：独立大范围横扫
        if (this.has('sk_warcry') && Math.random() < BALANCE.talents.n.sk_warcryProb) {
          const wr = BALANCE.talents.n.sk_warcryR;
          G.effects.push({ type: 'quake', x: u.x, y: u.y, r: wr, t: 0.2, ttl: 0.2 });
          Grid.query(u.x, u.y, wr, e2 => { if (e2 !== tgt) damageEnemy(e2, dm * 0.6, 0, 0, '#ffe8c0', 'skeleton'); });
        }
        // 亡者唤醒
        if (tgt.dead && this.has('sk_revive') && Math.random() < SKELETON_REVIVE_CHANCE && countTmpUnits(this.units) < 5) {
          this.units.push({ x: tgt.x, y: tgt.y, cd: 0, face: 1, tmp: 8 });
          spawnSmokeFx(tgt.x, tgt.y);
        }
      }
    });
  }
  draw() {
    const img = this.isB() ? 'skelgiant' : (this.isA() ? 'skelgeneral' : 'skeleton');
    const sc = (this.has('sk_giant') ? 1.18 : 1) * (this.isB() ? BALANCE.evoB.skeleton.sizeMul : 1);
    for (const u of this.units) {
      if (this.chargeT > 0) blob(u.x, u.y + 2, 9, 'rgba(255,60,60,0.25)');
      const action = u.cd > Math.max(0, this.cd() - 0.18) ? 'attack' : (u.moving ? 'move' : 'idle');
      drawAlly(img, u.x, u.y, sc, u.face < 0, u.tmp ? 0.8 : 1, action, null, u);
    }
  }
}

class FireSpriteSummon extends BaseSummon {
  constructor() { super('firesprite'); this.units = []; this.breathCd = 6; this.rainCd = 9; }
  count() { return (this.lvl >= 4 ? 2 : 1) + plv('horn') + plv('scount'); }
  dmg() { return (this.isB() ? 28 : (this.isA() ? 28 : [10, 14, 14, 20][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('fs_soul') ? 1.2 : 1) * (this.isB() ? BALANCE.evoB.firesprite.burnMul : 1); }
  cd() { return (this.isA() ? 0.85 : (this.isB() ? 0.85 : [1.6, 1.4, 1.1, 1.0][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * (this.has('fs_rapid') ? 0.85 : 1); }
  pierce() { return this.isB() ? 2 : (this.isA() ? 2 : (this.lvl >= 3 ? 1 : 0)); }
  update(dt) {
    const p = G.player, n = this.count();
    while (this.units.length < n) {
      const unit = { a: Math.random() * Math.PI * 2, cd: rand(0.2, 0.8), x: p.x, y: p.y };
      this.units.push(unit);
      spawnSmokeFx(unit.x, unit.y, 0.75);
    }
    if (this.units.length > n) this.units.length = n;
    this.units.forEach((u, i) => {
      u.a += dt * 1.3;
      const ang = u.a + i / n * Math.PI * 2;
      u.x = p.x + Math.cos(ang) * 32;
      u.y = p.y + Math.sin(ang) * 32 - 6;
      u.cd -= dt;
      if (u.cd <= 0) {
        const tgt = nearestEnemy(u.x, u.y, 340);
        if (tgt) {
          u.cd = this.cd();
          const burnDps = (this.has('fs_soul') ? 8 : (this.has('fs_burn') ? 4 : (this.has('fs_ember') ? 3 : 0))) * G.dmgMulV;
          const fire = (t2, mul) => {
            const d = Math.hypot(t2.x - u.x, t2.y - u.y) || 1;
            const eb = this.isB() ? BALANCE.evoB.firesprite : null;
            G.projectiles.push({
              x: u.x, y: u.y, vx: (t2.x - u.x) / d * 300, vy: (t2.y - u.y) / d * 300,
              dmg: this.dmg() * mul, pierce: this.pierce(), life: 1.3, hit: new Set(), src: 'firesprite',
              boomR: eb ? 0 : (this.isA() ? 36 : (this.has('fs_boom') ? 22 : (this.has('fs_concuss') ? BALANCE.talents.n.fs_concuss : 0))),
              burn: burnDps,
              burnDur: this.has('fs_ember') ? Math.round(2 * (1 + BALANCE.talents.n.fs_ember)) : 2,
              evoBPool: eb,   // B 形态：命中留火海
            });
          };
          fire(tgt, 1);
          // 双联火球：找第二个目标
          if (this.has('fs_twin')) {
            const v2 = new Set([tgt]);
            const tgt2 = nearestEnemy(u.x, u.y, 340, v2) || tgt;
            fire(tgt2, 0.6);
          }
          // 连珠火球（天赋树新节点）：额外 1 颗
          if (this.has('fs_salvo')) {
            const v3 = new Set([tgt]);
            if (this.has('fs_twin')) v3.add(nearestEnemy(u.x, u.y, 340, v3) || tgt);
            const tgt3 = nearestEnemy(u.x, u.y, 340, v3) || tgt;
            fire(tgt3, 0.5);
          }
          Sfx.shoot();
        } else u.cd = 0.3;
      }
    });
    // 流星火雨
    if (this.has('fs_rain')) {
      this.rainCd -= dt;
      if (this.rainCd <= 0) {
        const targets = [];
        Grid.query(p.x, p.y, 360, e => { if (targets.length < 20) targets.push(e); });
        if (targets.length) {
          this.rainCd = 9;
          shuffle(targets);
          for (const t of targets.slice(0, 4)) {
            G.effects.push({ type: 'boom', x: t.x, y: t.y, t: 0.3, ttl: 0.3, r: 30 });
            Grid.query(t.x, t.y, 30, e => {
              damageEnemy(e, 20 * G.dmgMulV * this.cMul(), 0, 0, '#ff9040', 'firesprite');
              applyDot(e, 4 * G.dmgMulV, 2, '#ff9040', 'firesprite', 'burn');
            });
          }
          banner('流星火雨！', 1);
          Sfx.zap();
        } else this.rainCd = 1;
      }
    }
    if (this.isA()) {
      this.breathCd -= dt;
      if (this.breathCd <= 0) {
        const tgt = nearestEnemy(p.x, p.y, 340);
        if (tgt) {
          this.breathCd = 6;
          const base = Math.atan2(tgt.y - p.y, tgt.x - p.x);
          for (let i = 0; i < 14; i++) {
            const a = base + rand(-0.45, 0.45), sp = rand(150, 230);
            G.flames.push({ x: p.x, y: p.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, t: 0.6, ttl: 0.6, dmg: 12 * G.dmgMulV * this.cMul(), hit: new Set() });
          }
          Sfx.zap();
        } else this.breathCd = 1;
      }
    }
  }
  draw() {
    const img = this.isB() ? 'flameember' : (this.isA() ? 'flamedemon' : 'firesprite');
    for (const u of this.units) {
      const action = u.cd > Math.max(0, this.cd() - 0.18) ? 'attack' : 'move';
      drawAlly(img, u.x, u.y + Math.sin(G.time * 5 + u.a) * 2, 1, false, 1, action, null, u);
    }
  }
}

class HawkSummon extends BaseSummon {
  constructor() { super('hawk'); this.a = 0; this.cdT = 1; this.stormCd = 5; this.novaCd = 8; this.x = 0; this.y = 0; this.face = 1; }
  chains() {
    let base = (this.isA() ? 8 : [3, 4, 5, 6][this.lvl - 1]) + (this.has('hk_chain') ? 1 : 0) + (this.has('hk_overload') ? BALANCE.talents.n.hk_overload : 0);
    if (this.isB()) { const eb = BALANCE.evoB.hawk; base = Math.max(eb.chainFloor, Math.ceil(base * eb.chainMul)); }
    return base;
  }
  dmg() { return (this.isB() ? 30 * BALANCE.evoB.hawk.dmgMul : (this.isA() ? 30 : [12, 14, 18, 22][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('hk_static') ? (1 + BALANCE.talents.n.hk_static) : 1); }
  cd() { return (this.isA() ? 2.0 : (this.isB() ? 2.0 : [3.4, 3.0, 2.6, 2.3][this.lvl - 1])) / (G.atkMulV * this.cAtk() * (this.has('hk_surge') ? (1 + BALANCE.talents.n.hk_surge) : 1)) * stormAtkFactor(); }
  doChain(first, mult) {
    const visited = new Set();
    const pts = [{ x: this.x, y: this.y }];
    let cur = first, last = first;
    for (let i = 0; i < this.chains() && cur; i++) {
      visited.add(cur);
      pts.push({ x: cur.x, y: cur.y });
      last = cur;
      if (this.has('hk_mark') || this.isB()) cur.vulnT = Math.max(cur.vulnT || 0, this.isB() ? BALANCE.evoB.hawk.markT : 3);
      // 羁绊·雷刃共振：被闪电命中的敌人 2 秒内受飞剑伤害 +40%
      if (G.comboSet.has('resoblade')) cur.shockT = Math.max(cur.shockT || 0, 2);
      let dm = this.dmg() * mult;
      if (this.has('hk_super') && (cur.frozen > 0 || cur.stunT > 0)) dm *= 1.5;   // 超导
      // 羁绊·雷火引爆：灼烧目标被闪电命中即爆炸
      if (G.comboSet.has('thunderfire') && cur.dotKind === 'burn' && cur.dotT > 0) {
        G.effects.push({ type: 'boom', x: cur.x, y: cur.y, t: 0.25, ttl: 0.25, r: 30 });
        Grid.query(cur.x, cur.y, 30, e2 => { if (e2 !== cur) damageEnemy(e2, 22 * G.dmgMulV, 0, 0, '#ff9040', 'hawk'); });
      }
      damageEnemy(cur, dm, 0, 0, '#9fdcff', 'hawk');
      // 风雷羁绊二档：风雷系攻击 20% 概率追加一道小闪电
      if (clanBondTier('storm') >= 2 && Math.random() < BALANCE.bonds.storm.boltChance) bondStormBolt(cur.x, cur.y);
      // 羁绊·蜂雷天罗：被蜂针标记的敌人被闪电链优先索敌
      cur = G.comboSet.has('beesthunder')
        ? nearestEnemyMarked(cur.x, cur.y, 150, visited, 'huntT') || nearestEnemy(cur.x, cur.y, 150, visited)
        : nearestEnemy(cur.x, cur.y, 150, visited);
    }
    // 天罚落雷：链尾轰一发范围落雷
    if (this.has('hk_judge') && last) {
      G.effects.push({ type: 'bolt', x: last.x, y: last.y, t: 0.3, ttl: 0.3 });
      Grid.query(last.x, last.y, 55, e2 => damageEnemy(e2, 22 * G.dmgMulV * this.cMul(), 0, 0, '#9fdcff', 'hawk'));
    }
    G.effects.push({ type: 'lightning', pts: jagged(pts), t: 0.22, ttl: 0.22 });
  }
  update(dt) {
    const p = G.player;
    this.a += dt * 2.0;
    const fm = G.followMul || 1;
    const nx = p.x + Math.cos(this.a) * 56 * fm, ny = p.y + Math.sin(this.a) * 40 * fm - 14;
    this.face = nx > this.x ? 1 : -1;
    this.x = nx; this.y = ny;
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const first = nearestEnemy(p.x, p.y, 360);
      if (first) {
        this.cdT = this.cd();
        this.doChain(first, 1);
        if (this.has('hk_double') && Math.random() < 0.25) {     // 连环雷暴
          const again = nearestEnemy(p.x, p.y, 360);
          if (again) this.doChain(again, 0.6);
        }
        Sfx.zap();
      } else this.cdT = 0.4;
    }
    // 雷霆新星
    if (this.has('hk_nova')) {
      this.novaCd -= dt;
      if (this.novaCd <= 0) {
        const near = nearestEnemy(this.x, this.y, 90);
        if (near) {
          this.novaCd = 8;
          G.effects.push({ type: 'enova', x: this.x, y: this.y, t: 0.35, ttl: 0.35, r: 90 });
          Grid.query(this.x, this.y, 90, e => {
            if (!e.boss) e.stunT = Math.max(e.stunT || 0, 0.4);
            damageEnemy(e, 18 * G.dmgMulV * this.cMul(), 0, 0, '#ffe94a', 'hawk');
          });
          Sfx.zap();
        } else this.novaCd = 0.5;
      }
    }
    if (this.isA()) {
      this.stormCd -= dt;
      if (this.stormCd <= 0) {
        this.stormCd = 5;
        const targets = [];
        Grid.query(p.x, p.y, 380, e => { if (targets.length < 30) targets.push(e); });
        shuffle(targets);
        const picks = targets.slice(0, 5);
        for (const t of picks) {
          G.effects.push({ type: 'bolt', x: t.x, y: t.y, t: 0.3, ttl: 0.3 });
          Grid.query(t.x, t.y, 55, e => damageEnemy(e, 30 * G.dmgMulV * this.cMul(), 0, 0, '#9fdcff', 'hawk'));
        }
        if (picks.length) Sfx.zap();
      }
    }
  }
  draw() {
    drawAlly(this.isB() ? 'stormjudge' : (this.isA() ? 'stormlord' : 'hawk'), this.x, this.y + Math.sin(G.time * 6) * 2, 1, this.face < 0, 1, 'idle', null, this);
  }
}

class TurtleSummon extends BaseSummon {
  constructor() { super('turtle'); this.x = 0; this.y = 0; this.tick = 0; this.thorn = 0; this.freezeCd = 6; this.eroT = 0; this.novaCd = 10; this.init = false; }
  radius() { return (this.isB() ? 150 * BALANCE.evoB.turtle.radiusMul : (this.isA() ? 150 : [80, 95, 110, 125][this.lvl - 1])) * (this.has('tt_wide') ? 1.2 : 1) * (this.has('tt_glacier') ? (1 + BALANCE.talents.n.tt_glacier) : 1) * (G.stance === 'guard' ? BALANCE.stance.guard.turtleAuraMul : 1) * G.areaMulV * this.domainMul(); }
  slow() { return (this.isB() ? 0.5 : (this.isA() ? 0.5 : 0.35)) + (this.has('tt_deep') ? 0.15 : 0); }
  dmg() { return (this.isA() ? 24 : (this.isB() ? 24 : [10, 12, 16, 20][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x; this.y = p.y + 20; this.init = true; }
    const d = Math.hypot(p.x - this.x, p.y - this.y) || 1;
    if (d > 28) { this.x += (p.x - this.x) / d * 90 * dt; this.y += (p.y - this.y) / d * 90 * dt; }
    G.slowZones.push({ x: this.x, y: this.y, r: this.radius(), slow: this.slow() });
    this.tick -= dt;
    if (this.tick <= 0) {
      this.tick = 0.5 / (G.atkMulV * this.cAtk());
      Grid.query(this.x, this.y, 26, e => {
        const dd = Math.hypot(e.x - this.x, e.y - this.y) || 1;
        damageEnemy(e, this.dmg(), (e.x - this.x) / dd * 90, (e.y - this.y) / dd * 90, '#bfe6ff', 'turtle');
        applyFrostBondSlow(e);   // 冰霜羁绊一档：减速
      });
    }
    // 寒气侵蚀
    if (this.has('tt_erode')) {
      this.eroT -= dt;
      if (this.eroT <= 0) {
        this.eroT = 0.5;
        const erodeDmg = 3 * G.dmgMulV * this.cMul() * (this.has('tt_iceage') ? (1 + BALANCE.talents.n.tt_iceage) : 1);
        Grid.query(this.x, this.y, this.radius(), e => damageEnemy(e, erodeDmg, 0, 0, '#bfe6ff', 'turtle'));
      }
    }
    // 极寒新星
    if (this.has('tt_nova')) {
      this.novaCd -= dt;
      if (this.novaCd <= 0) {
        const near = nearestEnemy(this.x, this.y, this.radius());
        if (near) {
          this.novaCd = 10;
          Grid.query(this.x, this.y, this.radius(), e => { if (!e.boss) e.frozen = Math.max(e.frozen, 1.2); });
          G.effects.push({ type: 'freeze', x: this.x, y: this.y, t: 0.5, ttl: 0.5, r: this.radius() });
          Sfx.zap();
        } else this.novaCd = 0.5;
      }
    }
    if (this.isA()) {
      this.thorn -= dt;
      if (this.thorn <= 0) {
        this.thorn = 0.5;
        Grid.query(this.x, this.y, this.radius(), e => damageEnemy(e, 4 * G.dmgMulV * this.cMul(), 0, 0, '#bfe6ff', 'turtle'));
      }
      this.freezeCd -= dt;
      if (this.freezeCd <= 0) {
        this.freezeCd = 6;
        Grid.query(this.x, this.y, this.radius(), e => { if (!e.boss) e.frozen = 1.6; });
        G.effects.push({ type: 'freeze', x: this.x, y: this.y, t: 0.5, ttl: 0.5, r: this.radius() });
        Sfx.zap();
      }
    } else if (this.isB()) {
      // B 形态：冰刺反甲强化 + 范围内玩家减伤
      this.thorn -= dt;
      if (this.thorn <= 0) {
        this.thorn = 0.5;
        const tdmg = 4 * BALANCE.evoB.turtle.thornMul * G.dmgMulV * this.cMul();
        Grid.query(this.x, this.y, this.radius(), e => damageEnemy(e, tdmg, 0, 0, '#bfe6ff', 'turtle'));
      }
    }
  }
  draw() {
    const r = this.radius();
    blob(this.x, this.y, r, 'rgba(110,190,255,0.10)');
    ctx.strokeStyle = 'rgba(140,210,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.stroke();
    drawAlly(this.isB() ? 'iceguardian' : (this.isA() ? 'glacier' : 'turtle'), this.x, this.y, 1, false, 1, 'idle', null, this);
  }
}

class WolfSummon extends BaseSummon {
  constructor() { super('wolf'); this.units = []; this.frenzyT = 0; this.ultDmgT = 0; this.ultDmgMul = 1; }
  count() {
    if (this.isB()) return BALANCE.evoB.wolf.countFixed;
    return [1, 2, 2, 3][this.lvl - 1] + plv('horn') + (this.isA() ? 2 : 0) + (this.has('wf_howl') ? BALANCE.talents.n.wf_howl : 0) + plv('scount');
  }
  dmg() { return (this.isB() ? 38 * BALANCE.evoB.wolf.dmgMul : (this.isA() ? 38 : [14, 16, 22, 26][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('wf_pack') ? 1 + 0.06 * this.units.length : 1) * (this.has('wf_alpha') ? 1 + BALANCE.talents.n.wf_alpha * this.units.length : 1) * (this.ultDmgT > 0 ? this.ultDmgMul : 1); }
  dashCd() { return (this.isB() ? 0.9 * BALANCE.evoB.wolf.dashCdMul : (this.isA() ? 0.9 : [1.6, 1.4, 1.2, 1.1][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * (this.frenzyT > 0 ? 0.7 : 1) * (this.has('wf_swift') ? (1 - BALANCE.talents.n.wf_swift) : 1) * stormAtkFactor(); }
  startDash(u) {
    const tgt = nearestEnemy(G.player.x, G.player.y, 380);
    if (!tgt) return false;
    const ddx = tgt.x - u.x, ddy = tgt.y - u.y, dd = Math.hypot(ddx, ddy) || 1;
    u.vx = ddx / dd * 440; u.vy = ddy / dd * 440;
    u.t = Math.min(0.6, dd / 440 + 0.1);
    u.state = 'dash'; u.hit = new Set(); u.gotKill = false;
    u.face = ddx > 0 ? 1 : -1;
    return true;
  }
  update(dt) {
    const p = G.player, n = this.count();
    if (this.frenzyT > 0) this.frenzyT -= dt;
    if (this.ultDmgT > 0) this.ultDmgT -= dt;
    while (this.units.length < n) {
      const unit = { x: p.x + rand(-24, 24), y: p.y + rand(-24, 24), state: 'idle', cd: rand(0.3, 1), vx: 0, vy: 0, t: 0, hit: null, face: 1, trailT: 0, chain: 0, gotKill: false };
      this.units.push(unit);
      spawnSmokeFx(unit.x, unit.y, 0.85);
    }
    if (this.units.length > n) this.units.length = n;
    this.units.forEach((u, i) => {
      if (u.state === 'idle') {
        const a = i / n * Math.PI * 2 + G.time * 0.8;
        const fm = G.followMul || 1;
        const tx = p.x + Math.cos(a) * 38 * fm, ty = p.y + Math.sin(a) * 38 * fm;
        const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
        if (d > 4) { u.x += dx / d * Math.min(220, d * 4) * this.swiftMul() * dt; u.y += dy / d * Math.min(220, d * 4) * this.swiftMul() * dt; u.face = dx > 0 ? 1 : -1; }
        u.cd -= dt;
        if (u.cd <= 0) {
          u.chain = 0;
          if (!this.startDash(u)) u.cd = 0.4;
        }
      } else if (u.state === 'dash') {
        u.x += u.vx * dt; u.y += u.vy * dt;
        u.t -= dt;
        Grid.query(u.x, u.y, 16, e => {
          if (u.hit.has(e)) return;
          u.hit.add(e);
          let dm = this.dmg();
          if (this.has('wf_hunt') && e.hp < e.maxhp * 0.3) dm *= 2;          // 猎杀本能
          if (G.comboSet.has('huntmark') && e.huntT > 0) dm *= 1.3;          // 羁绊·围猎本能
          // 羁绊·燎原突袭：影狼突袭灼烧中的敌人伤害 ×1.5
          if (G.comboSet.has('scorchedraid') && e.dotKind === 'burn' && e.dotT > 0) dm *= 1.5;
          // 羁绊·冰原追猎：减速敌人受影狼突袭伤害 +50%
          if (G.comboSet.has('frosthunt') && ((e.bondSlowT || 0) > 0 || (e.frozen || 0) > 0)) dm *= 1.5;
          if (this.has('wf_bleed')) applyDot(e, 5 * G.dmgMulV, 2, '#d8b0ff', 'wolf', 'bleed'); // 撕裂利爪
          damageEnemy(e, dm, u.vx * 0.12, u.vy * 0.12, '#d8b0ff', 'wolf');
          // 风雷羁绊二档：风雷系攻击 20% 概率追加一道小闪电
          if (clanBondTier('storm') >= 2 && Math.random() < BALANCE.bonds.storm.boltChance) bondStormBolt(e.x, e.y);
          if (e.dead) {
            u.gotKill = true;
            if (this.has('wf_rage')) {                                       // 嗜血狂怒
              p.hp = Math.min(p.maxhp, p.hp + 2);
              this.frenzyT = 3;
            }
          }
        });
        if (this.isA()) {
          u.trailT -= dt;
          if (u.trailT <= 0) { u.trailT = 0.05; G.trails.push({ x: u.x, y: u.y, t: 1.1, ttl: 1.1 }); }
        }
        if (u.t <= 0) {
          // 月影爪击：突袭终点爆发范围爪击
          if (this.has('wf_phantom')) {
            spawnMeleeFx(u.x, u.y, Math.atan2(u.vy, u.vx));
            Grid.query(u.x, u.y, 18, e2 => damageEnemy(e2, this.dmg() * 0.6, 0, 0, '#d8b0ff', 'wolf'));
          }
          // 连环突袭：击杀后立刻再次突袭（至多连 3 段）
          if (this.has('wf_chain') && u.gotKill && u.chain < 2 && this.startDash(u)) {
            u.chain++;
          } else {
            u.state = 'rest'; u.t = 0.35; u.chain = 0;
          }
        }
      } else {
        u.t -= dt;
        if (u.t <= 0) { u.state = 'idle'; u.cd = this.dashCd(); }
      }
    });
  }
  draw() {
    const img = this.isB() ? 'wolfhunter' : (this.isA() ? 'wolfking' : 'wolf');
    const sc = this.isB() ? BALANCE.evoB.wolf.sizeMul : 1;
    for (const u of this.units) {
      if (u.state === 'dash') blob(u.x, u.y + 3, 8, 'rgba(150,80,255,0.25)');
      if (this.frenzyT > 0) blob(u.x, u.y + 2, 7, 'rgba(255,60,60,0.18)');
      const action = u.state === 'dash' ? 'attack' : (u.state === 'rest' ? 'hit' : 'move');
      drawAlly(img, u.x, u.y, sc, u.face < 0, 1, action, null, u);
    }
  }
}

class ButterflySummon extends BaseSummon {
  constructor() { super('butterfly'); this.a = 0; this.beamCd = 8; this.beamT = 0; this.beamA = 0; this.beamTick = 0; this.healAcc = 0; this.flashCd = 7; this.guardCd = 0; this.boltCd = 6; this.rayT = 0; this.px = 0; this.py = 0; }
  heal() { return (this.isB() ? 3.2 * BALANCE.evoB.butterfly.healMul : (this.isA() ? 3.2 : [0.8, 1.1, 1.5, 2.0][this.lvl - 1])) * this.cMul() * (this.has('bf_heal') ? 1.4 : 1) * (this.has('bf_sanc') ? (1 + BALANCE.talents.n.bf_sanc) : 1); }
  aura() { return (this.isA() ? 1.3 : (this.isB() ? 1.15 : [1.08, 1.12, 1.16, 1.2][this.lvl - 1])) + (this.has('bf_inspire') ? 0.08 : 0); }
  update(dt) {
    const p = G.player;
    this.a += dt * 2.4;
    if (this.guardCd > 0) this.guardCd -= dt;
    G.auraAtk = Math.max(G.auraAtk, this.aura());
    if (p.hp < p.maxhp || this.has('bf_shield')) {
      this.healAcc += this.heal() * healMul() * dt;
      if (this.healAcc >= 1) {
        const h = Math.floor(this.healAcc);
        this.healAcc -= h;
        const toHp = Math.min(p.maxhp - p.hp, h);
        if (toHp > 0) {
          p.hp += toHp;
          pushText(p.x, p.y - 14, '+' + toHp, 0.6, 0.6, '#7dff9a', 5.5, 'heal');
        }
        // 圣光护盾：溢出治疗转护盾
        let toShield = 0;
        if (this.has('bf_shield')) {
          const shieldCap = this.has('bf_aegis') ? BALANCE.talents.n.bf_aegis : 25;
          const over = h - toHp;
          if (over > 0) {
            toShield = Math.min(shieldCap - p.shield, over);
            if (toShield > 0) p.shield += toShield;
          }
        }
        this.gainCXP((toHp + toShield) * 8);
      }
    }
    // 圣光闪耀
    if (this.has('bf_flash')) {
      this.flashCd -= dt;
      if (this.flashCd <= 0) {
        const near = nearestEnemy(p.x, p.y, 110);
        if (near) {
          this.flashCd = 7;
          G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.5, ttl: 0.5 });
          Grid.query(p.x, p.y, 110, e => {
            if (!e.boss) e.stunT = Math.max(e.stunT || 0, 0.6);
            damageEnemy(e, 8 * G.dmgMulV * this.cMul(), 0, 0, '#fff6cf', 'butterfly');
          });
          Sfx.zap();
        } else this.flashCd = 0.5;
      }
    }
    // 圣光光环（天赋树新节点）：周期性灼伤周围敌人
    if (this.has('bf_ray')) {
      this.rayT -= dt;
      if (this.rayT <= 0) {
        this.rayT = 0.6;
        Grid.query(p.x, p.y, 80, e => damageEnemy(e, BALANCE.talents.n.bf_ray * G.dmgMulV * this.cMul(), 0, 0, '#fff6cf', 'butterfly'));
      }
    }
    // 圣光弹幕
    if (this.has('bf_bolt')) {
      this.boltCd -= dt;
      if (this.boltCd <= 0) {
        this.updatePos();
        const o = this;
        const visited = new Set();
        let shot = 0;
        for (let i = 0; i < 3; i++) {
          let tgt = nearestEnemy(o.px, o.py, 320, visited);
          if (!tgt) tgt = nearestEnemy(o.px, o.py, 320);
          if (!tgt) break;
          visited.add(tgt);
          const dd = Math.hypot(tgt.x - o.px, tgt.y - o.py) || 1;
          G.projectiles.push({
            x: o.px, y: o.py, vx: (tgt.x - o.px) / dd * 250, vy: (tgt.y - o.py) / dd * 250,
            spd: 250, dmg: 12 * G.dmgMulV * this.cMul(), pierce: 0, life: 2.2, hit: new Set(),
            src: 'butterfly', kind: 'holy', home: tgt
          });
          shot++;
        }
        this.boltCd = shot ? 6 : 0.5;
        if (shot) Sfx.shoot();
      }
    }
    if (this.isA()) {
      if (this.beamT > 0) {
        this.beamT -= dt;
        this.beamA += dt * 4.2;
        this.beamTick -= dt;
        if (this.beamTick <= 0) {
          this.beamTick = 0.1;
          const ca = Math.cos(this.beamA), sa = Math.sin(this.beamA);
          Grid.query(p.x, p.y, 280, e => {
            const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1;
            const dot = (dx * ca + dy * sa) / d;
            if (dot > 0.985) damageEnemy(e, 16 * G.dmgMulV * this.cMul(), 0, 0, '#fff6cf', 'butterfly');
          });
        }
      } else {
        this.beamCd -= dt;
        if (this.beamCd <= 0) { this.beamCd = 8; this.beamT = 1.4; this.beamA = Math.random() * Math.PI * 2; Sfx.zap(); }
      }
    } else if (this.isB()) {
      // B 形态：圣光弹幕持续轰炸 + 眩晕光环
      this.boltCd -= dt;
      if (this.boltCd <= 0) {
        this.updatePos();
        const eb = BALANCE.evoB.butterfly;
        const visited = new Set();
        let shot = 0;
        for (let i = 0; i < 3; i++) {
          let tgt = nearestEnemy(this.px, this.py, eb.boltR, visited);
          if (!tgt) tgt = nearestEnemy(this.px, this.py, eb.boltR);
          if (!tgt) break;
          visited.add(tgt);
          const dd = Math.hypot(tgt.x - this.px, tgt.y - this.py) || 1;
          G.projectiles.push({
            x: this.px, y: this.py, vx: (tgt.x - this.px) / dd * 250, vy: (tgt.y - this.py) / dd * 250,
            spd: 250, dmg: eb.boltDmg * G.dmgMulV * this.cMul(), pierce: 0, life: 2.2, hit: new Set(),
            src: 'butterfly', kind: 'holy', home: tgt
          });
          shot++;
        }
        this.boltCd = shot ? eb.boltInterval : 0.5;
        if (shot) Sfx.shoot();
      }
      // 眩晕光环
      Grid.query(p.x, p.y, BALANCE.evoB.butterfly.stunR, e => {
        if (!e.boss && Math.random() < dt * 0.5) e.stunT = Math.max(e.stunT || 0, 0.4);
      });
    }
  }
  updatePos() {
    const p = G.player;
    this.px = p.x + Math.cos(this.a) * 24;
    this.py = p.y - 18 + Math.sin(this.a) * 10;
  }
  pos() {
    this.updatePos();
    return { x: this.px, y: this.py };
  }
  draw() {
    const p = G.player;
    this.updatePos();
    if (this.isA() && this.beamT > 0) {
      const ca = Math.cos(this.beamA), sa = Math.sin(this.beamA);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const grad = ctx.createLinearGradient(p.x, p.y, p.x + ca * 280, p.y + sa * 280);
      grad.addColorStop(0, 'rgba(255,246,200,0.9)');
      grad.addColorStop(1, 'rgba(255,246,200,0)');
      ctx.strokeStyle = grad; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + ca * 280, p.y + sa * 280); ctx.stroke();
      ctx.restore();
    }
    drawAlly(this.isB() ? 'lightjudge' : (this.isA() ? 'angel' : 'butterfly'), this.px, this.py + Math.sin(G.time * 7) * 1.5, 1, false, 1, 'idle', null, this);
  }
}

class OrbitBladeSummon extends BaseSummon {
  constructor() { super('orbitblade'); this.a = 0; this.pulseCd = 5; this.pulseT = 0; this.p2Cd = 7; this.p2T = 0; }
  count() {
    let base = [2, 3, 3, 4][this.lvl - 1] + (this.isA() ? 2 : 0) + (this.has('ob_five') ? 1 : 0) + plv('scount');
    if (this.isB()) { const eb = BALANCE.evoB.orbitblade; base = Math.max(eb.countFloor, Math.ceil(base * eb.countMul)); }
    return base;
  }
  dmg() { return (this.isB() ? 28 : (this.isA() ? 28 : [10, 12, 16, 20][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('ob_edge') ? (1 + BALANCE.talents.n.ob_edge) : 1); }
  rotSpd() {
    let s = ((this.isA() ? 3.6 : (this.isB() ? 3.6 : (this.lvl >= 4 ? 3.2 : 2.6)))) * (0.6 + 0.4 * G.atkMulV * this.cAtk()) * (this.has('ob_spin') ? 1.25 : 1) * (this.has('ob_swift') ? (1 + BALANCE.talents.n.ob_swift) : 1);
    // 羁绊·磐石剑阵：魔像持续嘲讽，连携激活即魔像在场，转速 +50%
    if (G.comboSet.has('rockblade')) s *= 1.5;
    return s;
  }
  radius() {
    if (this.isA() && this.pulseT > 0) {
      return (46 + Math.sin((1 - this.pulseT / 1.6) * Math.PI) * 70) * G.areaMulV * this.domainMul();
    }
    if (this.p2T > 0) {
      return (46 + Math.sin((1 - this.p2T / 1.2) * Math.PI) * 34) * G.areaMulV * this.domainMul();
    }
    return 46 * G.areaMulV * this.domainMul();
  }
  hitBlade(bx, by) {
    const p = G.player;
    Grid.query(bx, by, 13, e => {
      if (e.bladeCd > 0) return;
      e.bladeCd = 0.38;
      const dd = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      let dm = this.dmg();
      // 暴风绞杀（天赋树新节点）：外扩期间伤害 +30%
      if (this.has('ob_tempest') && (this.pulseT > 0 || this.p2T > 0)) dm *= (1 + BALANCE.talents.n.ob_tempest);
      if (this.has('ob_bleed') && Math.random() < 0.25) applyDot(e, 4 * G.dmgMulV, 2, '#d8b0ff', 'orbitblade', 'bleed');
      if (this.has('ob_five') && Math.random() < 0.15 && !e.boss) e.frozen = Math.max(e.frozen, 0.5);
      if (G.comboSet.has('shatterice') && e.frozen > 0) dm *= 2;   // 羁绊·碎冰共鸣
      // 羁绊·雷刃共振：被闪电命中的敌人 2 秒内受飞剑伤害 +40%
      if (G.comboSet.has('resoblade') && (e.shockT || 0) > 0) dm *= 1.4;
      // 剑气外放
      if (this.has('ob_wave') && Math.random() < 0.2) {
        G.projectiles.push({
          x: bx, y: by, vx: (e.x - p.x) / dd * 280, vy: (e.y - p.y) / dd * 280,
          dmg: this.dmg() * 0.6, pierce: 1, life: 0.7, hit: new Set(), src: 'orbitblade', kind: 'wave'
        });
      }
      damageEnemy(e, dm, (e.x - p.x) / dd * 60, (e.y - p.y) / dd * 60, '#bfe6ff', 'orbitblade');
    });
  }
  update(dt) {
    this.a += this.rotSpd() * dt;
    if (this.isA()) {
      if (this.pulseT > 0) this.pulseT -= dt;
      else {
        this.pulseCd -= dt;
        if (this.pulseCd <= 0) { this.pulseCd = 5; this.pulseT = 1.6; Sfx.zap(); }
      }
    } else if (this.isB()) {
      // B 形态：持续射出穿透剑气
      if (this.pulseT > 0) this.pulseT -= dt;
      else {
        this.pulseCd -= dt;
        if (this.pulseCd <= 0) {
          const eb = BALANCE.evoB.orbitblade;
          this.pulseCd = eb.waveInterval;
          const p = G.player;
          for (let i = 0; i < this.count(); i++) {
            const ang = this.a + i / this.count() * Math.PI * 2 + Math.random() * 0.3;
            G.projectiles.push({
              x: p.x + Math.cos(ang) * this.radius(), y: p.y + Math.sin(ang) * this.radius(),
              vx: Math.cos(ang) * 280, vy: Math.sin(ang) * 280,
              dmg: this.dmg() * eb.waveDmgMul, pierce: 3, life: 0.8, hit: new Set(), src: 'orbitblade', kind: 'wave'
            });
          }
          Sfx.zap();
        }
      }
    } else if (this.has('ob_storm')) {
      // 剑刃风暴
      if (this.p2T > 0) this.p2T -= dt;
      else {
        this.p2Cd -= dt;
        if (this.p2Cd <= 0) { this.p2Cd = 7; this.p2T = 1.2; Sfx.zap(); }
      }
    } else if (this.p2T > 0) this.p2T -= dt;   // 大招触发的外扩也要回收
    const p = G.player, n = this.count(), r = this.radius();
    for (let i = 0; i < n; i++) {
      const ang = this.a + i / n * Math.PI * 2;
      this.hitBlade(p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r);
    }
    // 双环剑阵：外圈 2 把反向飞剑
    if (this.has('ob_dual')) {
      for (let i = 0; i < 2; i++) {
        const ang = -this.a * 0.8 + i * Math.PI;
        this.hitBlade(p.x + Math.cos(ang) * 78, p.y + Math.sin(ang) * 78);
      }
    }
  }
  drawBlade(img, oimg, bx, by, ang, sc) {
    sc = sc || 1;
    ctx.save();
    ctx.translate(bx, by);
    ctx.rotate(ang + Math.PI / 2);
    ctx.globalAlpha = 0.85;
    ctx.drawImage(oimg, -oimg.width / 2 * sc, -oimg.height / 2 * sc, oimg.width * sc, oimg.height * sc);
    ctx.globalAlpha = 1;
    ctx.drawImage(img, -img.width / 2 * sc, -img.height / 2 * sc, img.width * sc, img.height * sc);
    ctx.restore();
  }
  draw() {
    const p = G.player, n = this.count(), r = this.radius();
    const key = this.isB() ? 'bladeaura' : (this.isA() ? 'orbitblade2' : 'orbitblade');
    const img = Sprites[key], oimg = SpritesO[key];
    const bsc = this.isB() ? BALANCE.evoB.orbitblade.sizeMul : 1;
    for (let i = 0; i < n; i++) {
      const ang = this.a + i / n * Math.PI * 2;
      this.drawBlade(img, oimg, p.x + Math.cos(ang) * r, p.y + Math.sin(ang) * r, ang, bsc);
    }
    if (this.has('ob_dual')) {
      for (let i = 0; i < 2; i++) {
        const ang = -this.a * 0.8 + i * Math.PI;
        this.drawBlade(img, oimg, p.x + Math.cos(ang) * 78, p.y + Math.sin(ang) * 78, ang, bsc);
      }
    }
  }
}

class GolemSummon extends BaseSummon {
  constructor() { super('golem'); this.x = 0; this.y = 0; this.cd = 2; this.init = false; this.squash = 0; this.afterT = 0; }
  dmg() { return (this.isB() ? 45 : (this.isA() ? 45 : [15, 18, 24, 30][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  slamCd() { return (this.isA() ? 2.6 : (this.isB() ? 2.6 : [4, 3.6, 3.2, 2.8][this.lvl - 1])) / (G.atkMulV * this.cAtk()); }
  slamR() { return (this.isA() ? 110 : (this.isB() ? 110 : [60, 65, 70, 75][this.lvl - 1])) * (this.has('gl_shield') ? 1.25 : 1) * this.domainMul(); }
  tauntR() { return (this.isB() ? 160 * BALANCE.evoB.golem.tauntMul : (this.isA() ? 160 : [90, 100, 110, 120][this.lvl - 1])) * (this.has('gl_taunt') ? 1.3 : 1) * (this.has('gl_provoke') ? (1 + BALANCE.talents.n.gl_provoke) : 1); }
  doSlam(mul) {
    const R = this.slamR(), stun = this.isA() ? 1.0 : (this.isB() ? 1.0 : 0.5);
    const slamMul = mul * (this.has('gl_slam') ? (1 + BALANCE.talents.n.gl_slam) : 1);
    G.effects.push({ type: 'quake', x: this.x, y: this.y, r: R, t: 0.4, ttl: 0.4 });
    Grid.query(this.x, this.y, R, e => {
      const dd = Math.hypot(e.x - this.x, e.y - this.y) || 1;
      e.stunT = Math.max(e.stunT || 0, stun);
      // 羁绊·掩护冲锋：震地震晕的敌人受骷髅兵伤害 ×2
      if (G.comboSet.has('shieldcharge')) e.quakeT = Math.max(e.quakeT || 0, 2);
      if (G.comboSet.has('frostquake') && !e.boss) e.frozen = Math.max(e.frozen, 1.2);   // 羁绊·震土封冰
      damageEnemy(e, this.dmg() * slamMul, (e.x - this.x) / dd * 120, (e.y - this.y) / dd * 120, '#d8d8e8', 'golem');
      applyFrostBondSlow(e);   // 冰霜羁绊一档：减速
    });
    // 飞石四溅
    if (this.has('gl_rock')) {
      const rockN = 3 + (this.has('gl_crater') ? BALANCE.talents.n.gl_crater : 0);
      for (let i = 0; i < rockN; i++) {
        const a = Math.random() * Math.PI * 2;
        G.projectiles.push({
          x: this.x, y: this.y - 6, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220,
          dmg: this.dmg() * 0.5 * (this.has('gl_crater') ? 1.2 : 1), pierce: 0, life: 0.5, hit: new Set(), src: 'golem', kind: 'rock'
        });
      }
    }
    // 地裂：留下减速灼伤裂地带
    if (this.has('gl_fissure')) spawnPool(this.x, this.y, R * 0.7, this.dmg() * 0.25, 3, 'golem', { noDot: true, hue: 'orange', slow: 0.3 });
    Sfx.slam();
    if (this.isA()) addTrauma(0.12);
  }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x - 20; this.y = p.y - 20; this.init = true; }
    if (this.has('gl_vuln')) G.golemVuln = true;  // 破绽打击
    const dp = Math.hypot(p.x - this.x, p.y - this.y) || 1;
    const tgt = nearestEnemy(p.x, p.y, 320);
    let tx, ty;
    if (tgt && dp < 240) { tx = tgt.x; ty = tgt.y; } else { tx = p.x - 26; ty = p.y - 10; }
    const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy) || 1;
    const spdMul = this.isB() ? BALANCE.evoB.golem.spdMul : 1;
    const spd = (dp > 220 ? 200 : 65) * spdMul * this.swiftMul();
    if (d > 10) { this.x += dx / d * spd * dt; this.y += dy / d * spd * dt; }
    G.golemPos = { x: this.x, y: this.y };
    // 嘲讽
    Grid.query(this.x, this.y, this.tauntR(), e => {
      if (!e.boss && !e.mini && !e.elite) e.tauntT = 0.6;
    });
    // P2.4 B 形态：磐岩堡垒持续为玩家充能护盾
    if (this.isB()) {
      this.shieldCd = (this.shieldCd || 0) - dt;
      if (this.shieldCd <= 0) {
        this.shieldCd = BALANCE.evoB.golem.shieldInterval;
        p.shield = Math.min(40, p.shield + BALANCE.evoB.golem.shieldAmt);
      }
    }
    // 余震：延迟二段震击
    if (this.afterT > 0) {
      this.afterT -= dt;
      if (this.afterT <= 0) { this.squash = 0.2; this.doSlam(0.5); }
    }
    // 震地
    if (this.squash > 0) this.squash -= dt;
    this.cd -= dt;
    if (this.cd <= 0) {
      const near = nearestEnemy(this.x, this.y, this.slamR());
      if (near) {
        this.cd = this.slamCd();
        this.squash = 0.25;
        this.doSlam(1);
        if (this.has('gl_after')) this.afterT = 0.45;
        // 不动如山：护盾充能
        if (this.has('gl_shield')) p.shield = Math.min(25, p.shield + 8);
      } else this.cd = 0.4;
    }
  }
  draw() {
    const sc = (this.squash > 0 ? 1.12 : 1) * (this.isB() ? BALANCE.evoB.golem.sizeMul : 1);
    drawAlly(this.isB() ? 'rockfortress' : (this.isA() ? 'golem2' : 'golem'), this.x, this.y, sc, false, 1, 'idle', null, this);
  }
}

// ---------- 新召唤物：毒蛙 ----------
class FrogSummon extends BaseSummon {
  constructor() { super('frog'); this.x = 0; this.y = 0; this.init = false; this.cdT = 1; this.hopT = 0; this.mistCd = 8; this.leapCd = 8; this.face = 1; }
  dmg() { return (this.isB() ? 16 * BALANCE.evoB.frog.dmgMul : (this.isA() ? 16 : [7, 9, 11, 14][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('fg_potent') ? 1.3 : 1); }
  cd() { return (this.isA() ? 1.4 : (this.isB() ? 1.4 : [2.2, 2.0, 1.7, 1.6][this.lvl - 1])) / (G.atkMulV * this.cAtk()); }
  poolR() { return (this.evolved ? 44 : [24, 27, 29, 33][this.lvl - 1]) * (this.has('fg_spread') ? (1 + BALANCE.talents.n.fg_spread) : 1); }
  poolSlow() { return this.has('fg_sticky') ? 0.35 : 0; }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 18; this.y = p.y + 14; this.init = true; }
    const dx = p.x + 16 - this.x, dy = p.y + 12 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 26) {
      this.x += dx / d * 110 * dt; this.y += dy / d * 110 * dt;
      this.hopT += dt * 9;
      this.face = dx > 0 ? 1 : -1;
    } else this.hopT += dt * 2;
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const shots = (this.has('fg_twin') ? 2 : 1) + (this.has('fg_swarm') ? BALANCE.talents.n.fg_swarm : 0);  // 双毒腺 / 毒弹群射
      const visited = new Set();
      let fired = 0;
      for (let i = 0; i < shots; i++) {
        const tgt = nearestEnemy(this.x, this.y, 300, visited);
        if (!tgt) break;
        visited.add(tgt);
        fired++;
        const dd = Math.hypot(tgt.x - this.x, tgt.y - this.y) || 1;
        G.projectiles.push({
          x: this.x, y: this.y - 4, vx: (tgt.x - this.x) / dd * 220, vy: (tgt.y - this.y) / dd * 220,
          dmg: this.dmg(), pierce: 0, life: dd / 220 + 0.05, hit: new Set(), src: 'frog', kind: 'glob', glob: this.poolR()
        });
      }
      this.cdT = fired ? this.cd() : 0.3;
      if (fired) Sfx.shoot();
    }
    // 毒王蛙跳：跃入敌群炸出大毒池
    if (this.has('fg_leap')) {
      this.leapCd -= dt;
      if (this.leapCd <= 0) {
        const tgt = nearestEnemy(p.x, p.y, 280);
        if (tgt) {
          this.leapCd = 8;
          this.x = tgt.x; this.y = tgt.y;
          this.hopT = 0;
          G.effects.push({ type: 'boom', x: tgt.x, y: tgt.y, t: 0.25, ttl: 0.25, r: 40 });
          Grid.query(tgt.x, tgt.y, 40, e => damageEnemy(e, this.dmg() * 1.5, 0, 0, '#9be84a', 'frog'));
          spawnPool(tgt.x, tgt.y, 46, this.dmg() * 0.7, 3.5, 'frog', { slow: this.poolSlow() });
          banner('毒王蛙跳！', 1);
          Sfx.slam();
        } else this.leapCd = 0.5;
      }
    }
    if (this.isA()) {
      this.mistCd -= dt;
      if (this.mistCd <= 0) {
        this.mistCd = 8;
        spawnPool(p.x, p.y, 70, this.dmg() * 0.5, 4, 'frog', { slow: this.poolSlow() });
        banner('瘟疫毒雾！', 1);
        Sfx.zap();
      }
    } else if (this.isB()) {
      // B 形态：中毒的残血敌人直接毒发身亡
      Grid.query(p.x, p.y, 400, e => {
        if (e.dead || e.boss || e.mini || e.elite) return;
        if (e.dotKind === 'poison' && e.dotT > 0 && e.hp <= e.maxhp * BALANCE.evoB.frog.executeThresh) {
          damageEnemy(e, e.hp + 1, 0, 0, '#9be84a', 'frog');
          G.effects.push({ type: 'poof', x: e.x, y: e.y, t: 0.25, ttl: 0.25, r: 8 });
        }
      });
    }
  }
  draw() {
    const hop = Math.abs(Math.sin(this.hopT)) * 4;
    drawAlly(this.isB() ? 'toadvenom' : (this.isA() ? 'toadking' : 'frog'), this.x, this.y - hop, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- 新召唤物：镰灵 ----------
class ReaperSummon extends BaseSummon {
  constructor() { super('reaper'); this.x = 0; this.y = 0; this.init = false; this.cdT = 1; this.face = 1; this.swing = 0; this.doomCd = 12; this.soulCnt = 0; this.curseT = 0; }
  dmg() { return (this.isB() ? 34 : (this.isA() ? 34 : [13, 16, 21, 26][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.curseT > 0 ? BALANCE.talents.n.rp_curseMul : 1); }
  cd() { return (this.isA() ? 1.1 : (this.isB() ? 1.1 : [1.8, 1.6, 1.45, 1.3][this.lvl - 1])) / (G.atkMulV * this.cAtk()); }
  range() { return (this.isA() ? 40 : (this.isB() ? 40 : [26, 28, 32, 34][this.lvl - 1])) + (this.has('rp_whisper') ? 8 : 0); }
  threshold() { return (this.isB() ? 0.15 * BALANCE.evoB.reaper.threshMul : (this.isA() ? 0.15 : [0.07, 0.08, 0.09, 0.11][this.lvl - 1])) + (this.has('rp_whisper') ? 0.04 : 0); }
  execute(e) {
    if (e.dead || e.gone || e.boss || e.mini || e.elite) return false;
    G.dmgStats.reaper = (G.dmgStats.reaper || 0) + Math.max(0, e.hp);
    pushText(e.x, e.y - e.r - 6, '收割', 0.55, 0.55, '#d8b0ff', 6.5);
    G.effects.push({ type: 'soul', x: e.x, y: e.y - 4, t: 0.6, ttl: 0.6 });
    const ex = e.x, ey = e.y;
    killEnemy(e);
    G.killStats.reaper = (G.killStats.reaper || 0) + 1;
    this.gainCXP(10 + e.xp * 2);
    const heal = (this.has('rp_siphon') ? 2 : 0) + (this.isA() ? 2 : 0);  // 灵魂虹吸 / A 形态进化回血
    if (heal > 0) G.player.hp = Math.min(G.player.maxhp, G.player.hp + heal);
    // 羁绊·亡灵军团：处决有几率化为临时骷髅
    if (G.comboSet.has('deadlegion') && Math.random() < 0.2) {
      const sk = getSummon('skeleton');
      if (sk && countTmpUnits(sk.units) < 5) {
        sk.units.push({ x: ex, y: ey, cd: 0, face: 1, tmp: 8 });
        G.effects.push({ type: 'poof', x: ex, y: ey, t: 0.25, ttl: 0.25, r: 8 });
      }
    }
    // 羁绊·超度：镰灵处决时圣光蝶立即治疗全队
    if (G.comboSet.has('salvation')) {
      const healAmt = 8 * healMul();
      G.player.hp = Math.min(G.player.maxhp, G.player.hp + healAmt);
      pushText(G.player.x, G.player.y - 14, '+' + Math.round(healAmt), 0.6, 0.6, '#7dff9a', 6, 'heal');
      G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.4, ttl: 0.4 });
    }
    // 灵魂风暴：每处决 5 个爆发镰刃风暴
    if (this.has('rp_storm')) {
      this.soulCnt++;
      if (this.soulCnt >= 5) {
        this.soulCnt = 0;
        G.effects.push({ type: 'enova', x: this.x, y: this.y, t: 0.4, ttl: 0.4, r: 80, col: '216,176,255' });
        Grid.query(this.x, this.y, 80, e2 => {
          const dd = Math.hypot(e2.x - this.x, e2.y - this.y) || 1;
          damageEnemy(e2, this.dmg() * 1.2, (e2.x - this.x) / dd * 120, (e2.y - this.y) / dd * 120, '#d8b0ff', 'reaper');
        });
        banner('灵魂风暴！', 1);
        Sfx.zap();
      }
    }
    // 灵魂诅咒（天赋树新节点）：处决后自身伤害 +20% 持续 6 秒
    if (this.has('rp_curse')) this.curseT = BALANCE.talents.n.rp_curse;
    return true;
  }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x - 18; this.y = p.y + 8; this.init = true; }
    if (this.curseT > 0) this.curseT -= dt;
    const tgt = nearestEnemy(this.x, this.y, 340);
    let tx, ty;
    if (tgt) { tx = tgt.x; ty = tgt.y; } else { tx = p.x - 22; ty = p.y + 6; }
    const dx = tx - this.x, dy = ty - this.y, d = Math.hypot(dx, dy) || 1;
    if (dx !== 0) this.face = dx > 0 ? 1 : -1;
    const stop = tgt ? Math.min(this.range() - 4, tgt.r + 10) : 4;
    if (d > stop) { this.x += dx / d * 150 * dt; this.y += dy / d * 150 * dt; }
    if (this.swing > 0) this.swing -= dt;
    this.cdT -= dt;
    if (this.cdT <= 0) {
      if (tgt && d <= this.range() + 6) {
        this.cdT = this.cd();
        this.swing = 0.18;
        const R = this.range(), th = this.threshold();
        const sweep = (mul) => {
          G.effects.push({ type: 'reapslash', x: this.x, y: this.y, t: 0.18, ttl: 0.18, r: R });
          Grid.query(this.x, this.y, R, e => {
            if (!e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * th) { this.execute(e); return; }
            const dd = Math.hypot(e.x - this.x, e.y - this.y) || 1;
            if (this.has('rp_mark') || this.has('rp_hex') || this.isB()) e.vulnT = Math.max(e.vulnT || 0, 3);   // 死神印记 / 印记加深 / B 形态印记
            let sweepDm = this.dmg() * mul;
            if (this.has('rp_reap')) sweepDm *= (1 + BALANCE.talents.n.rp_reap);   // 收割利刃
            if (this.has('rp_hex') && (e.vulnT || 0) > 0) sweepDm *= (1 + BALANCE.talents.n.rp_hex); // 印记加深
            damageEnemy(e, sweepDm, (e.x - this.x) / dd * 40, (e.y - this.y) / dd * 40, '#d8c8ff', 'reaper');
            // P2.4 B 形态：印记引爆 — 已有印记的敌人被横扫时爆炸
            if (this.isB() && (e.vulnT || 0) > 0 && !e._markBoom) {
              e._markBoom = true;
              const eb = BALANCE.evoB.reaper;
              G.effects.push({ type: 'boom', x: e.x, y: e.y, t: 0.25, ttl: 0.25, r: eb.markExplosionR });
              Grid.query(e.x, e.y, eb.markExplosionR, e2 => { if (e2 !== e) damageEnemy(e2, eb.markExplosionDmg * G.dmgMulV, 0, 0, '#d8b0ff', 'reaper'); });
              e._markBoomT = 0.5;
            }
            if (!e.dead && !e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * th) this.execute(e);
          });
        };
        sweep(1);
        if (this.has('rp_double')) sweep(0.5);   // 二连斩
        Sfx.shoot();
      } else this.cdT = 0.25;
    }
    // 死亡宣告
    if (this.has('rp_doom')) {
      this.doomCd -= dt;
      if (this.doomCd <= 0) {
        let cnt = 0;
        Grid.query(p.x, p.y, 320, e => {
          if (cnt >= 3) return;
          if (!e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * 0.3) { if (this.execute(e)) cnt++; }
        });
        if (cnt > 0) {
          this.doomCd = 12;
          banner('死亡宣告！', 1);
          Sfx.zap();
        } else this.doomCd = 1;
      }
    }
  }
  draw() {
    drawAlly(this.isB() ? 'reapermark' : (this.isA() ? 'reaper2' : 'reaper'), this.x, this.y + Math.sin(G.time * 3) * 2, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- 新召唤物：蜂后 ----------
class QueenBeeSummon extends BaseSummon {
  constructor() { super('queenbee'); this.a = Math.random() * 6; this.cdT = 1; this.burstCd = 10; this.x = 0; this.y = 0; this.ga = 0; }
  beeCount() {
    let base = (this.isA() ? 4 : (this.isB() ? 4 : [2, 3, 3, 3][this.lvl - 1])) + (this.has('qb_extra') ? 1 : 0) + plv('scount');
    if (this.isB()) { const eb = BALANCE.evoB.queenbee; base = Math.max(eb.beeFloor, Math.ceil(base * eb.beeMul)); }
    return base;
  }
  dmg() { return (this.isB() ? 15 : (this.isA() ? 15 : [6, 8, 11, 12][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  cd() { return (this.isA() ? 1.2 : (this.isB() ? 1.2 : [2.4, 2.3, 2.2, 1.8][this.lvl - 1])) / (G.atkMulV * this.cAtk()); }
  fire(n) {
    const visited = new Set();
    let shot = 0;
    const beeSpd = 230 * (this.has('qb_hive') ? (1 + BALANCE.talents.n.qb_hive) : 1) * (this.isB() ? BALANCE.evoB.queenbee.spdMul : 1);
    const ebPierce = this.isB() ? BALANCE.evoB.queenbee.pierce : (this.has('qb_pierce') ? 1 : 0);
    for (let i = 0; i < n; i++) {
      let tgt = nearestEnemy(this.x, this.y, 340, visited);
      if (!tgt) tgt = nearestEnemy(this.x, this.y, 340);
      if (!tgt) break;
      visited.add(tgt);
      const dd = Math.hypot(tgt.x - this.x, tgt.y - this.y) || 1;
      G.projectiles.push({
        x: this.x, y: this.y, vx: (tgt.x - this.x) / dd * beeSpd, vy: (tgt.y - this.y) / dd * beeSpd,
        spd: beeSpd, dmg: this.dmg(), pierce: ebPierce, life: 2.6, hit: new Set(),
        src: 'queenbee', kind: 'bee',
        home: tgt, stun: this.has('qb_stun') || this.isB(), poison: this.isA() || this.isB() || this.has('qb_venom'),
        stunAlways: this.isB() ? 0.8 : 0,
        poisonMul: this.has('qb_toxin') ? (1 + BALANCE.talents.n.qb_toxin) : 1,
        poisonDur: this.has('qb_toxicswarm') ? Math.round(2 * (1 + BALANCE.talents.n.qb_toxicswarm)) : 2,
      });
      shot++;
    }
    return shot;
  }
  update(dt) {
    const p = G.player;
    this.a += dt * 2.0;
    this.x = p.x + Math.cos(this.a) * 30;
    this.y = p.y - 14 + Math.sin(this.a) * 12;
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const s = this.fire(this.beeCount());
      this.cdT = s ? this.cd() : 0.35;
      if (s) Sfx.shoot();
    }
    // 蜂群狂怒
    if (this.has('qb_burst')) {
      this.burstCd -= dt;
      if (this.burstCd <= 0) {
        const s = this.fire(10);
        if (s) {
          this.burstCd = 10;
          banner('蜂群狂怒！', 1);
          Sfx.zap();
        } else this.burstCd = 1;
      }
    }
    // 蜂巢卫队：3 只护卫蜂环绕玩家撞击敌人
    if (this.has('qb_guard')) {
      this.ga += dt * 3.2;
      for (let i = 0; i < 3; i++) {
        const ang = this.ga + i / 3 * Math.PI * 2;
        const bx = p.x + Math.cos(ang) * 38, by = p.y + Math.sin(ang) * 38;
        Grid.query(bx, by, 10, e => {
          if (e.guardCd > 0) return;
          e.guardCd = 0.5;
          const dd = Math.hypot(e.x - p.x, e.y - p.y) || 1;
          damageEnemy(e, this.dmg() * 0.8, (e.x - p.x) / dd * 60, (e.y - p.y) / dd * 60, '#ffd34a', 'queenbee');
        });
      }
    }
  }
  draw() {
    // 护卫蜂
    if (this.has('qb_guard')) {
      const p = G.player, img = Sprites.queenbee;
      for (let i = 0; i < 3; i++) {
        const ang = this.ga + i / 3 * Math.PI * 2;
        const bx = p.x + Math.cos(ang) * 38, by = p.y + Math.sin(ang) * 38;
        ctx.save();
        ctx.translate(bx, by);
        ctx.scale(0.6, 0.6);
        ctx.drawImage(img, -img.width / 2, -img.height / 2);
        ctx.restore();
      }
    }
    drawAlly(this.isB() ? 'beeassassin' : (this.isA() ? 'hivelord' : 'queenbee'), this.x, this.y + Math.sin(G.time * 8) * 1.5, 1, false, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：烈焰守卫（召墙）----------
class FlameGuardSummon extends BaseSummon {
  constructor() { super('flameguard'); this.x = 0; this.y = 0; this.init = false; this.wallCd = 2; this.face = 1; this.walls = []; this.shieldCd = 5; }
  dmg() { return (this.isB() ? 18 * BALANCE.evoB.flameguard.dmgMul : (this.isA() ? 18 : [8, 10, 13, 16][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  wallDps() { return this.dmg() * 0.5 * (this.has('fg_burn') ? (1 + BALANCE.talents.n.fg_burn) : 1) * (this.has('fg_inferno') ? (1 + BALANCE.talents.n.fg_inferno) : 1); }
  wallLen() {
    let base = (this.isA() ? 90 : [50, 56, 64, 72][this.lvl - 1]) * (this.has('fg_wall') ? (1 + BALANCE.talents.n.fg_wall) : 1) * (this.has('fg_wide') ? (1 + BALANCE.talents.n.fg_wide) : 1) * (G.areaMulV || 1);
    return base;
  }
  wallDur() { return (this.isA() ? 4 : [3, 3.2, 3.5, 4][this.lvl - 1]) * (this.has('fg_rampart') ? (1 + BALANCE.talents.n.fg_rampart) : 1) * (this.has('fg_ember') ? (1 + BALANCE.talents.n.fg_ember) : 1); }
  tauntR() { return (this.isA() ? 100 : 70) * (this.has('fg_provoke') ? (1 + BALANCE.talents.n.fg_provoke) : 1); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x - 16; this.y = p.y + 8; this.init = true; }
    // 跟随玩家
    const dx = p.x - 18 - this.x, dy = p.y + 6 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 22) { this.x += dx / d * 95 * dt; this.y += dy / d * 95 * dt; this.face = dx > 0 ? 1 : -1; }
    // 火墙倒计时与灼烧
    for (const w of this.walls) {
      w.t -= dt;
      w.tick -= dt;
      if (w.tick <= 0) {
        w.tick = 0.4;
        Grid.query(w.x, w.y, w.len * 0.55, e => {
          if (e.dead || e.gone) return;
          // 判断敌人是否在墙的线段附近（简化为矩形检测）
          const ex = e.x - w.x, ey = e.y - w.y;
          const lx = Math.cos(w.a) * w.len * 0.5, ly = Math.sin(w.a) * w.len * 0.5;
          const proj = (ex * lx + ey * ly) / (w.len * w.len * 0.25 + 1);
          const px = Math.max(-1, Math.min(1, proj)) * lx, py = Math.max(-1, Math.min(1, proj)) * ly;
          const dist = Math.hypot(ex - px, ey - py);
          if (dist < 22 + e.r) {
            damageEnemy(e, this.wallDps() * 0.4, 0, 0, '#ff9040', 'flameguard', true, 'dot');
            applyDot(e, this.wallDps() * 0.3, 2, '#ff9040', 'flameguard', 'burn');
            // 羁绊·冰火壁垒：火墙中的敌人受冰霜系攻击冻结
            if (G.comboSet.has('icefirewall')) e.bondSlowT = Math.max(e.bondSlowT || 0, 1.5);
            // 羁绊·炎狱共鸣：火墙灼烧的敌人受全队伤害 +15%
            if (G.comboSet.has('fireinferno')) e.vulnT = Math.max(e.vulnT || 0, 2);
            // A 形态嘲讽：墙内敌人被嘲讽
            if (this.isA() && !e.boss && !e.mini && !e.elite) e.tauntT = Math.max(e.tauntT || 0, 0.6);
          }
        });
      }
    }
    this.walls = this.walls.filter(w => w.t > 0);
    // B 形态：移动火域（跟随随从的持续灼烧光环）
    if (this.isB()) {
      const eb = BALANCE.evoB.flameguard;
      this.fieldTick = (this.fieldTick || 0) - dt;
      if (this.fieldTick <= 0) {
        this.fieldTick = 0.4;
        Grid.query(this.x, this.y, eb.wallR, e => {
          damageEnemy(e, eb.wallDps * G.dmgMulV * 0.4, 0, 0, '#ff7030', 'flameguard', true, 'dot');
          applyDot(e, eb.wallDps * G.dmgMulV * 0.3, 2, '#ff7030', 'flameguard', 'burn');
        });
      }
    }
    // 周期召墙
    this.wallCd -= dt;
    if (this.wallCd <= 0) {
      const tgt = nearestEnemy(this.x, this.y, 300);
      const a = tgt ? Math.atan2(tgt.y - this.y, tgt.x - this.x) : (this.face > 0 ? 0 : Math.PI);
      this.walls.push({ x: this.x + Math.cos(a) * this.wallLen() * 0.3, y: this.y + Math.sin(a) * this.wallLen() * 0.3, a, len: this.wallLen(), t: this.wallDur(), tick: 0 });
      G.effects.push({ type: 'enova', x: this.x, y: this.y, t: 0.3, ttl: 0.3, r: 24, col: '255,140,40' });
      Sfx.zap();
      this.wallCd = this.isA() ? 3.5 : (this.isB() ? 99 : [4, 3.6, 3.2, 2.8][this.lvl - 1]) / (G.atkMulV * this.cAtk());
    }
    // 堡垒天赋：火墙为玩家充能护盾
    if (this.has('fg_bastion')) {
      this.shieldCd -= dt;
      if (this.shieldCd <= 0 && this.walls.length > 0) {
        this.shieldCd = 4;
        p.shield = Math.min(30, p.shield + BALANCE.talents.n.fg_bastion);
      }
    }
  }
  drawGround() {
    // 火墙绘制
    for (const w of this.walls) {
      const k = Math.min(1, w.t / 0.6);
      const hx = w.x - Math.cos(w.a) * w.len * 0.5, hy = w.y - Math.sin(w.a) * w.len * 0.5;
      const tx = w.x + Math.cos(w.a) * w.len * 0.5, ty = w.y + Math.sin(w.a) * w.len * 0.5;
      let drewWallArt = false;
      if (typeof IllustratedArt !== 'undefined') {
        const segments = Math.max(2, Math.ceil(w.len / 24));
        const wallAnimation = illustratedAnimationState(w, 'idle');
        for (let i = 0; i < segments; i++) {
          const p = (i + 0.5) / segments - 0.5;
          drewWallArt = IllustratedArt.draw({
            ctx, entity: 'fx:firewall_segment', action: 'idle',
            ...wallAnimation, animKey: `${wallAnimation.animKey}-${i}`, stage: G.stageKey,
            x: w.x + Math.cos(w.a) * w.len * p,
            y: w.y + Math.sin(w.a) * w.len * p,
            scale: 0.9 * k, rotation: w.a, anchor: { x: 0.5, y: 0.72 },
            flip: i % 2 === 1, alpha: k, sy: 0.9,
          }) || drewWallArt;
        }
      }
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      if (!drewWallArt) {
        ctx.strokeStyle = `rgba(255,${100 + k * 80 | 0},40,${0.5 * k})`;
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
      }
      // 细线只承担持续伤害边界提示，主体由正式素材负责。
      ctx.strokeStyle = `rgba(255,200,80,${0.6 * k})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
      ctx.restore();
    }
    // B 形态移动火域
    if (this.isB()) {
      const eb = BALANCE.evoB.flameguard;
      const drewFieldArt = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
        ctx, entity: 'fx:fire_pool', action: 'idle',
        ...illustratedAnimationState(this, 'idle'), stage: G.stageKey,
        x: this.x, y: this.y, scale: eb.wallR * 2 / 30,
        anchor: { x: 0.5, y: 0.5 }, flip: false, alpha: 0.72, sy: 0.58,
      });
      if (!drewFieldArt) blob(this.x, this.y, eb.wallR, 'rgba(255,100,40,0.10)');
      ctx.strokeStyle = 'rgba(255,140,40,0.3)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(this.x, this.y, eb.wallR, 0, Math.PI * 2); ctx.stroke();
    }
  }
  draw() {
    drawAlly(this.isB() ? 'flamejudge' : (this.isA() ? 'lavawall' : 'flameguard'), this.x, this.y, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：焚天术士（标记引爆）----------
class PyromancerSummon extends BaseSummon {
  constructor() { super('pyromancer'); this.x = 0; this.y = 0; this.init = false; this.cdT = 1; this.face = 1; }
  dmg() { return (this.isB() ? 22 * BALANCE.evoB.pyromancer.dmgMul : (this.isA() ? 22 : [10, 12, 16, 20][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('py_power') ? (1 + BALANCE.talents.n.py_power) : 1) * (this.has('py_devastate') ? (1 + BALANCE.talents.n.py_devastate) : 1); }
  cd() { return (this.isA() ? 1.4 : (this.isB() ? 1.4 : [2.4, 2.2, 1.9, 1.7][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * (this.has('py_frenzy') ? (1 - BALANCE.talents.n.py_frenzy * 0.5) : 1) * G.cdrV; }
  markDur() { return (this.isA() ? 1.5 : 2) - (this.has('py_rapid') ? BALANCE.talents.n.py_rapid : 0); }
  boomR() { return (this.isA() ? 44 : 32) * (this.has('py_radius') ? (1 + BALANCE.talents.n.py_radius) : 1) * (G.areaMulV || 1); }
  markCount() { return (this.isA() ? 3 : 2) + (this.has('py_multi') ? BALANCE.talents.n.py_multi : 0); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 14; this.y = p.y - 10; this.init = true; }
    // 跟随
    const dx = p.x + 12 - this.x, dy = p.y - 8 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 24) { this.x += dx / d * 90 * dt; this.y += dy / d * 90 * dt; this.face = dx > 0 ? 1 : -1; }
    // 标记引爆倒计时
    Grid.query(p.x, p.y, 380, e => {
      if (e.dead || e.gone) return;
      if (e.pyroMarkT > 0) {
        e.pyroMarkT -= dt;
        if (e.pyroMarkT <= 0) {
          this.detonate(e);
        }
      }
    });
    // 周期标记
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const visited = new Set();
      let marked = 0;
      for (let i = 0; i < this.markCount(); i++) {
        const tgt = nearestEnemy(this.x, this.y, 320, visited);
        if (!tgt) break;
        visited.add(tgt);
        tgt.pyroMarkT = this.markDur();
        G.effects.push({ type: 'spark', x: tgt.x, y: tgt.y, col: '255,140,40', r: 8, t: 0.3, ttl: 0.3 });
        marked++;
      }
      this.cdT = marked ? this.cd() : 0.3;
      if (marked) Sfx.shoot();
    }
  }
  detonate(e) {
    if (e.dead || e.gone) return;
    const R = this.boomR();
    let boomDm = this.dmg() * 1.5;
    // 羁绊·死爆连锁：被死神印记标记的敌人引爆伤害 ×2
    if (G.comboSet.has('deathblast') && (e.vulnT || 0) > 0) boomDm *= 2;
    G.effects.push({ type: 'boom', x: e.x, y: e.y, t: 0.3, ttl: 0.3, r: R });
    Grid.query(e.x, e.y, R, e2 => {
      if (e2 === e) { damageEnemy(e2, boomDm, 0, 0, '#ff9040', 'pyromancer'); return; }
      damageEnemy(e2, boomDm * 0.6, 0, 0, '#ff9040', 'pyromancer');
      applyDot(e2, this.dmg() * 0.2, 2, '#ff9040', 'pyromancer', 'burn');
      // B 形态连锁：爆炸波及的敌人有概率被标记
      if (this.isB() && Math.random() < 0.35) e2.pyroMarkT = this.markDur() * 0.8;
      // 连锁天赋：爆炸触发额外标记
      if (this.has('py_chain') && Math.random() < BALANCE.talents.n.py_chain) e2.pyroMarkT = this.markDur() * 0.8;
      // 标记扩散天赋
      if (this.has('py_spread') && Math.random() < BALANCE.talents.n.py_spread) e2.pyroMarkT = this.markDur() * 0.6;
    });
    Sfx.zap();
  }
  draw() {
    // 标记倒计时光圈
    Grid.query(G.player.x, G.player.y, 380, e => {
      if (e.pyroMarkT > 0) {
        const k = e.pyroMarkT / this.markDur();
        ctx.strokeStyle = `rgba(255,140,40,${k * 0.6})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4 + (1 - k) * 6, 0, Math.PI * 2); ctx.stroke();
      }
    });
    drawAlly(this.isB() ? 'ashlord' : (this.isA() ? 'pyromaster' : 'pyromancer'), this.x, this.y + Math.sin(G.time * 4) * 2, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：雷纹先知（连接激光）----------
class StormSeerSummon extends BaseSummon {
  constructor() { super('stormseer'); this.x = 0; this.y = 0; this.init = false; this.linkT = 0; this.face = 1; this.tickT = 0; }
  dmg() { return (this.isB() ? 24 * BALANCE.evoB.stormseer.dmgMul : (this.isA() ? 24 : [10, 13, 17, 21][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('ss_voltage') ? (1 + BALANCE.talents.n.ss_voltage) : 1) * (this.has('ss_overload') ? (1 + BALANCE.talents.n.ss_overload) : 1) * (this.has('ss_storm') ? (1 + BALANCE.talents.n.ss_storm) : 1); }
  cd() { return (this.isA() ? 2.2 : (this.isB() ? 2.2 : [3.2, 2.8, 2.5, 2.2][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * stormAtkFactor() * G.cdrV; }
  maxLinks() {
    let base = (this.isA() ? 6 : [3, 4, 4, 5][this.lvl - 1]) + (this.has('ss_link') ? BALANCE.talents.n.ss_link : 0) + (this.has('ss_mesh') ? BALANCE.talents.n.ss_mesh : 0);
    if (this.isB()) { const eb = BALANCE.evoB.stormseer; base = Math.max(eb.linkFloor, Math.ceil(base * eb.linkMul)); }
    return base;
  }
  linkRange() { return (this.isA() ? 260 : 200) * (this.has('ss_wide') ? (1 + BALANCE.talents.n.ss_wide) : 1) * (G.areaMulV || 1); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 10; this.y = p.y - 14; this.init = true; }
    // 跟随
    const dx = p.x + 8 - this.x, dy = p.y - 12 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 26) { this.x += dx / d * 85 * dt; this.y += dy / d * 85 * dt; this.face = dx > 0 ? 1 : -1; }
    // 连接周期
    this.linkT -= dt;
    if (this.linkT <= 0) {
      this.linkT = this.cd();
      this.links = [];
      const visited = new Set();
      let first = nearestEnemy(this.x, this.y, this.linkRange());
      let cur = first;
      for (let i = 0; i < this.maxLinks() && cur; i++) {
        this.links.push(cur);
        visited.add(cur);
        cur = nearestEnemy(cur.x, cur.y, this.linkRange() * 0.6, visited);
      }
      if (this.links.length) Sfx.zap();
    }
    // 激光持续伤害
    this.tickT -= dt;
    if (this.tickT <= 0 && this.links && this.links.length) {
      this.tickT = 0.3;
      for (const e of this.links) {
        if (e.dead || e.gone) continue;
        damageEnemy(e, this.dmg() * 0.3, 0, 0, '#9fdcff', 'stormseer');
        // 天劫天赋：激光末端落雷
        if (this.has('ss_judge')) {
          Grid.query(e.x, e.y, 30, e2 => { if (e2 !== e) damageEnemy(e2, this.dmg() * 0.15, 0, 0, '#9fdcff', 'stormseer'); });
        }
        // 麻痹电场
        if (this.has('ss_paralyze') && Math.random() < BALANCE.talents.n.ss_paralyze && !e.boss) e.stunT = Math.max(e.stunT || 0, 0.4);
        // B 形态：激光眩晕
        if (this.isB() && !e.boss) e.stunT = Math.max(e.stunT || 0, BALANCE.evoB.stormseer.stunDur * 0.5);
        // 天劫宣告：被连接敌人受全队伤害 +15%
        if (this.has('ss_doom')) e.vulnT = Math.max(e.vulnT || 0, BALANCE.talents.n.ss_doom);
        // 羁绊·雷剑天网：被激光连接的敌人受飞剑伤害 +40%
        if (G.comboSet.has('laserblade')) e.shockT = Math.max(e.shockT || 0, 2);
        // 羁绊·双雷共振：被激光连接的敌人被闪电链优先索敌
        if (G.comboSet.has('dualstorm')) e.huntT = Math.max(e.huntT || 0, 3);
      }
    }
  }
  draw() {
    // 激光绘制
    if (this.links && this.links.length) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const w = this.isB() ? 3 : 2;
      let prev = { x: this.x, y: this.y };
      for (const e of this.links) {
        if (e.dead || e.gone) { prev = { x: this.x, y: this.y }; continue; }
        ctx.strokeStyle = `rgba(160,220,255,0.7)`;
        ctx.lineWidth = w;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(e.x, e.y); ctx.stroke();
        ctx.strokeStyle = `rgba(220,240,255,0.9)`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(prev.x, prev.y); ctx.lineTo(e.x, e.y); ctx.stroke();
        prev = { x: e.x, y: e.y };
      }
      ctx.restore();
    }
    drawAlly(this.isB() ? 'doomprophecy' : (this.isA() ? 'stormweaver' : 'stormseer'), this.x, this.y + Math.sin(G.time * 3) * 2, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：霜羽射手（冰锥穿透弹）----------
class FrostArcherSummon extends BaseSummon {
  constructor() { super('frostarcher'); this.x = 0; this.y = 0; this.init = false; this.cdT = 1; this.face = 1; }
  dmg() { return (this.isB() ? 26 * BALANCE.evoB.frostarcher.dmgMul : (this.isA() ? 26 : [9, 11, 15, 19][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('fa_power') ? (1 + BALANCE.talents.n.fa_power) : 1); }
  cd() { return (this.isA() ? 1.2 : (this.isB() ? 1.6 : [2.0, 1.8, 1.6, 1.4][this.lvl - 1])) / (G.atkMulV * this.cAtk()); }
  pierce() {
    if (this.isB()) return BALANCE.evoB.frostarcher.pierce;
    return (this.isA() ? 3 : 1) + (this.has('fa_pierce') ? BALANCE.talents.n.fa_pierce : 0) + (this.has('fa_rail') ? BALANCE.talents.n.fa_rail : 0);
  }
  shots() { return (this.isB() ? 1 : (this.isA() ? 2 : 1)) + (this.has('fa_multi') ? BALANCE.talents.n.fa_multi : 0); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 18; this.y = p.y - 6; this.init = true; }
    // 跟随
    const dx = p.x + 16 - this.x, dy = p.y - 4 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 26) { this.x += dx / d * 100 * dt; this.y += dy / d * 100 * dt; this.face = dx > 0 ? 1 : -1; }
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const tgt = nearestEnemy(this.x, this.y, 340);
      if (tgt) {
        this.cdT = this.cd();
        this.face = tgt.x > this.x ? 1 : -1;
        const base = Math.atan2(tgt.y - this.y, tgt.x - this.x);
        const n = this.shots();
        for (let i = 0; i < n; i++) {
          const a = base + (n > 1 ? (i - (n - 1) / 2) * 0.18 : 0);
          G.projectiles.push({
            x: this.x, y: this.y - 4, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340,
            dmg: this.dmg(), pierce: this.pierce(), life: 1.2, hit: new Set(),
            src: 'frostarcher', kind: 'frost',
            slow: 0.4 + (this.has('fa_chill') ? BALANCE.talents.n.fa_chill : 0),
            freeze: this.isB() ? BALANCE.evoB.frostarcher.freezeDur : (this.has('fa_freeze') ? BALANCE.talents.n.fa_freeze : 0),
            home: this.has('fa_sniper') ? tgt : undefined,   // 神射流 tier7：冰锥追踪残血目标
          });
        }
        Sfx.shoot();
      } else this.cdT = 0.3;
    }
  }
  draw() {
    drawAlly(this.isB() ? 'wintergod' : (this.isA() ? 'polarhunter' : 'frostarcher'), this.x, this.y + Math.sin(G.time * 6) * 1.5, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：圣堂武士（嘲讽+反伤光环）----------
class TemplarSummon extends BaseSummon {
  constructor() { super('templar'); this.x = 0; this.y = 0; this.init = false; this.face = 1; this.reflectTick = 0; this.judgeTick = 0; this.shieldCd = 5; }
  dmg() { return (this.isB() ? 16 * BALANCE.evoB.templar.judgeDmg : (this.isA() ? 14 : [8, 10, 12, 14][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  tauntR() {
    let base = (this.isA() ? 120 : [70, 80, 90, 100][this.lvl - 1]) * (this.has('tp_provoke') ? (1 + BALANCE.talents.n.tp_provoke) : 1) * (this.has('tp_fortress') ? (1 + BALANCE.talents.n.tp_fortress) : 1) * (G.areaMulV || 1);
    if (this.isB()) base *= BALANCE.evoB.templar.tauntMul;
    return base;
  }
  tauntDur() { return (this.isA() ? 1.0 : 0.6) * (this.has('tp_hold') ? (1 + BALANCE.talents.n.tp_hold) : 1); }
  reflectDmg() { return this.dmg() * (this.isA() ? 1.5 : 1) * (this.has('tp_thorn') ? (1 + BALANCE.talents.n.tp_thorn) : 1) * (this.has('tp_mirror') ? BALANCE.talents.n.tp_mirror : 1); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x - 14; this.y = p.y + 10; this.init = true; }
    // 跟随
    const dx = p.x - 12 - this.x, dy = p.y + 8 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 24) { this.x += dx / d * 90 * dt; this.y += dy / d * 90 * dt; this.face = dx > 0 ? 1 : -1; }
    // 嘲讽
    Grid.query(this.x, this.y, this.tauntR(), e => {
      if (e.dead || e.gone || e.charmT > 0) return;
      if (!e.boss && !e.mini && !e.elite) e.tauntT = Math.max(e.tauntT || 0, this.tauntDur());
    });
    // 反伤光环：对嘲讽中的敌人周期反伤
    this.reflectTick -= dt;
    if (this.reflectTick <= 0) {
      this.reflectTick = 0.5;
      Grid.query(this.x, this.y, this.tauntR() + 20, e => {
        if (e.dead || e.gone || e.tauntT <= 0) return;
        damageEnemy(e, this.reflectDmg() * 0.5, 0, 0, '#fff6cf', 'templar');
      });
    }
    // 圣光惩戒/审判光环
    if (this.has('tp_smite') || this.isB()) {
      this.judgeTick -= dt;
      if (this.judgeTick <= 0) {
        const interval = this.isB() ? BALANCE.evoB.templar.judgeInterval : 0.6;
        this.judgeTick = interval;
        const jr = this.isB() ? BALANCE.evoB.templar.judgeR : 50;
        const jDmg = this.has('tp_smite') ? BALANCE.talents.n.tp_smite : 0;
        const jMul = this.has('tp_judge') ? (1 + BALANCE.talents.n.tp_judge) : 1;
        const jMul2 = this.has('tp_crusade') ? (1 + BALANCE.talents.n.tp_crusade) : 1;
        Grid.query(this.x, this.y, jr, e => {
          if (e.dead || e.gone) return;
          let dm = jDmg * jMul * jMul2 * G.dmgMulV * this.cMul();
          if (this.isB()) dm += BALANCE.evoB.templar.judgeDmg * G.dmgMulV * this.cMul();
          if (dm > 0) {
            damageEnemy(e, dm, 0, 0, '#fff6cf', 'templar');
            // 十字军天赋：附带眩晕
            if (this.has('tp_crusade') && !e.boss) e.stunT = Math.max(e.stunT || 0, 0.4);
          }
        });
      }
    }
    // A 形态：为玩家充能护盾
    if (this.isA()) {
      this.shieldCd -= dt;
      if (this.shieldCd <= 0) {
        this.shieldCd = 4;
        p.shield = Math.min(35, p.shield + 6);
      }
    }
    // 羁绊·圣光庇佑：嘲讽期间圣光蝶治疗 +50%
    if (G.comboSet.has('holybless') && p.hp < p.maxhp) {
      this.blessTick = (this.blessTick || 0) - dt;
      if (this.blessTick <= 0) {
        this.blessTick = 1.5;
        p.hp = Math.min(p.maxhp, p.hp + 4 * healMul());
        pushText(p.x, p.y - 14, '+4', 0.5, 0.5, '#7dff9a', 5.5, 'heal');
      }
    }
  }
  draw() {
    // 嘲讽光环
    const tr = this.tauntR();
    ctx.strokeStyle = 'rgba(255,230,128,0.2)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, tr, 0, Math.PI * 2); ctx.stroke();
    // 审判光环（B 形态或惩戒天赋）
    if (this.isB() || this.has('tp_smite')) {
      const jr = this.isB() ? BALANCE.evoB.templar.judgeR : 50;
      blob(this.x, this.y, jr, 'rgba(255,246,200,0.08)');
    }
    drawAlly(this.isB() ? 'judgeknight' : (this.isA() ? 'holyfortress' : 'templar'), this.x, this.y, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：瘟疫巫医（腐蚀护甲）----------
class PlagueWitchSummon extends BaseSummon {
  constructor() { super('plaguewitch'); this.x = 0; this.y = 0; this.init = false; this.cdT = 1; this.face = 1; }
  dmg() { return (this.isB() ? 14 * BALANCE.evoB.plaguewitch.corrodeMul : (this.isA() ? 14 : [7, 9, 11, 13][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  cd() { return (this.isA() ? 1.6 : (this.isB() ? 1.6 : [2.4, 2.2, 2.0, 1.8][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * G.cdrV; }
  corrodeMul() {
    let base = 0.15 + (this.has('pw_corrode') ? BALANCE.talents.n.pw_corrode : 0) + (this.has('pw_deep') ? BALANCE.talents.n.pw_deep : 0) + (this.has('pw_shatter') ? BALANCE.talents.n.pw_shatter : 0);
    if (this.isB()) base *= BALANCE.evoB.plaguewitch.corrodeMul;
    return base;
  }
  corrodeDur() { return (this.isA() ? 5 : 4) * (G.areaMulV || 1); }
  markCount() { return (this.isA() ? 4 : 3); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 12; this.y = p.y + 12; this.init = true; }
    // 跟随
    const dx = p.x + 10 - this.x, dy = p.y + 10 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 28) { this.x += dx / d * 85 * dt; this.y += dy / d * 85 * dt; this.face = dx > 0 ? 1 : -1; }
    // 腐蚀持续效果与 DoT
    Grid.query(p.x, p.y, 400, e => {
      if (e.dead || e.gone) return;
      if (e.corrodeT > 0) {
        e.corrodeMul = this.corrodeMul();
        // B 形态/腐烂天赋：腐蚀附带 DoT
        if (this.isB() || this.has('pw_rot')) {
          const rotDps = (this.isB() ? BALANCE.evoB.plaguewitch.rotDps : BALANCE.talents.n.pw_rot) * G.dmgMulV * (this.has('pw_decay') ? (1 + BALANCE.talents.n.pw_decay) : 1) * (this.has('pw_blight') ? BALANCE.talents.n.pw_blight : 1);
          e.plagueTick = (e.plagueTick || 0) - dt;
          if (e.plagueTick <= 0) {
            e.plagueTick = 0.5;
            damageEnemy(e, rotDps * 0.5, 0, 0, '#9be84a', 'plaguewitch', true, 'dot');
          }
        }
      }
    });
    // 周期施放腐蚀
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const visited = new Set();
      let cast = 0;
      for (let i = 0; i < this.markCount(); i++) {
        const tgt = nearestEnemy(this.x, this.y, 300, visited);
        if (!tgt) break;
        visited.add(tgt);
        tgt.corrodeT = this.corrodeDur();
        tgt.corrodeMul = this.corrodeMul();
        G.effects.push({ type: 'spark', x: tgt.x, y: tgt.y, col: '122,255,90', r: 8, t: 0.3, ttl: 0.3 });
        cast++;
      }
      this.cdT = cast ? this.cd() : 0.3;
      if (cast) Sfx.shoot();
    }
  }
  draw() {
    // 腐蚀标记
    Grid.query(G.player.x, G.player.y, 400, e => {
      if (e.corrodeT > 0) {
        ctx.strokeStyle = `rgba(122,255,90,0.4)`;
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 3, 0, Math.PI * 2); ctx.stroke();
      }
    });
    drawAlly(this.isB() ? 'rotqueen' : (this.isA() ? 'plaguemother' : 'plaguewitch'), this.x, this.y + Math.sin(G.time * 3) * 2, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 新随从：骨弓手（吞尸成长）----------
class BoneArcherSummon extends BaseSummon {
  constructor() { super('bonearcher'); this.x = 0; this.y = 0; this.init = false; this.cdT = 1; this.face = 1; this.feastBonus = 0; }
  dmg() {
    let base = (this.isB() ? 18 * BALANCE.evoB.bonearcher.dmgMul : (this.isA() ? 18 : [8, 10, 13, 16][this.lvl - 1])) * G.dmgMulV * this.cMul();
    base *= (1 + this.feastBonus * 0.01);   // 每吞一具尸体 +1% 永久伤害
    return base;
  }
  cd() { return (this.isA() ? 1.1 : (this.isB() ? 1.1 : [1.8, 1.6, 1.4, 1.2][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * (this.has('ba_rapid') ? (1 - BALANCE.talents.n.ba_rapid * 0.5) : 1); }
  pierce() {
    if (this.isB()) return BALANCE.evoB.bonearcher.pierce;
    return (this.has('ba_pierce') ? BALANCE.talents.n.ba_pierce : 0) + (this.has('ba_railgun') ? BALANCE.talents.n.ba_railgun : 0);
  }
  shots() { return (this.isA() ? 2 : 1) + (this.has('ba_twin') ? BALANCE.talents.n.ba_twin : 0); }
  feastR() { return 80 * (1 + (this.has('ba_hunger') ? BALANCE.talents.n.ba_hunger : 0)); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 20; this.y = p.y + 4; this.init = true; }
    // 跟随
    const dx = p.x + 18 - this.x, dy = p.y + 2 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 24) { this.x += dx / d * 95 * dt; this.y += dy / d * 95 * dt; this.face = dx > 0 ? 1 : -1; }
    // 吞尸：扫描死亡敌人
    const feastMul = (this.has('ba_feast') ? (1 + BALANCE.talents.n.ba_feast) : 1) * (this.has('ba_gluttony') ? (1 + BALANCE.talents.n.ba_gluttony) : 1) * (this.isB() ? BALANCE.evoB.bonearcher.feastMul : 1);
    for (const e of G.enemies) {
      if (!e.dead || e.gone || e.devoured) continue;
      const dd = Math.hypot(e.x - this.x, e.y - this.y);
      if (dd < this.feastR()) {
        e.devoured = true;
        this.feastBonus += 2 * feastMul;   // 每具尸体 +2% × 加成
        G.effects.push({ type: 'soul', x: e.x, y: e.y - 4, t: 0.4, ttl: 0.4 });
        // 羁绊·亡灵收割：骨弓手吞尸时镰灵处决冷却减半
        if (G.comboSet.has('bonereap')) {
          const rp = getSummon('reaper');
          if (rp && rp.cdT > 0) rp.cdT *= 0.5;
        }
      }
    }
    // 射击
    this.cdT -= dt;
    if (this.cdT <= 0) {
      const tgt = nearestEnemy(this.x, this.y, 340);
      if (tgt) {
        this.cdT = this.cd();
        this.face = tgt.x > this.x ? 1 : -1;
        const base = Math.atan2(tgt.y - this.y, tgt.x - this.x);
        const n = this.shots();
        for (let i = 0; i < n; i++) {
          const a = base + (n > 1 ? (i - (n - 1) / 2) * 0.15 : 0);
          G.projectiles.push({
            x: this.x, y: this.y - 4, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320,
            dmg: this.dmg(), pierce: this.pierce(), life: 1.3, hit: new Set(),
            src: 'bonearcher', kind: 'rock',
            home: this.isB() ? tgt : (this.has('ba_hunter') ? tgt : undefined),
            boneArrow: true,
            skeleton: this.has('ba_skeleton'),
          });
        }
        Sfx.shoot();
      } else this.cdT = 0.3;
    }
  }
  draw() {
    drawAlly(this.isB() ? 'undeadhunter' : (this.isA() ? 'bonesniper' : 'bonearcher'), this.x, this.y + Math.sin(G.time * 5) * 1.5, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 第二批新随从：圣光祭司（镜像玩家路径·圣光地雷）----------
class LightPriestSummon extends BaseSummon {
  constructor() { super('lightpriest'); this.x = 0; this.y = 0; this.init = false; this.face = 1; this.trail = []; this.mineCd = 1; this.mines = []; }
  dmg() { return (this.isB() ? 16 * BALANCE.evoB.lightpriest.dmgMul : (this.isA() ? 16 : [7, 9, 12, 15][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('lp_mine') ? (1 + BALANCE.talents.n.lp_mine) : 1); }
  trailDur() { return (3 + (this.has('lp_trail') ? BALANCE.talents.n.lp_trail * 2 : 0)) * (this.isA() ? 1.3 : 1); }
  boomR() { return (this.isA() ? 50 : 40) * (1 + (this.has('lp_boom') ? BALANCE.talents.n.lp_boom : 0)) * (this.has('lp_density') ? BALANCE.talents.n.lp_density : 1) * G.areaMulV; }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 12; this.y = p.y - 8; this.init = true; }
    // 跟随玩家
    const dx = p.x + 10 - this.x, dy = p.y - 6 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 20) { this.x += dx / d * 90 * dt; this.y += dy / d * 90 * dt; this.face = dx > 0 ? 1 : -1; }
    // 记录玩家轨迹
    this.trail.push({ x: p.x, y: p.y, t: this.trailDur() });
    for (const tp of this.trail) tp.t -= dt;
    this.trail = this.trail.filter(tp => tp.t > 0);
    if (this.trail.length > 60) this.trail = this.trail.slice(-60);
    // 周期在轨迹上布雷
    this.mineCd -= dt;
    if (this.mineCd <= 0 && this.trail.length > 2) {
      const tp = this.trail[(Math.random() * this.trail.length) | 0];
      this.mines.push({ x: tp.x, y: tp.y, r: this.boomR(), t: 5, armed: 0.3 });
      G.effects.push({ type: 'enova', x: tp.x, y: tp.y, t: 0.3, ttl: 0.3, r: 12, col: '255,230,128' });
      this.mineCd = (this.isA() ? 0.8 : [1.4, 1.2, 1.0, 0.8][this.lvl - 1]) / (G.atkMulV * this.cAtk());
    }
    // 地雷检测与爆炸
    for (const m of this.mines) {
      m.t -= dt;
      m.armed -= dt;
      if (m.armed > 0) continue;
      let detonate = m.t <= 0;
      if (!detonate) {
        Grid.query(m.x, m.y, m.r + 8, e => {
          if (e.dead || e.gone) return;
          if (dist2(e.x, e.y, m.x, m.y) < (m.r + e.r) * (m.r + e.r)) detonate = true;
        });
      }
      if (detonate) {
        m.t = -1;
        G.effects.push({ type: 'boom', x: m.x, y: m.y, t: 0.3, ttl: 0.3, r: m.r });
        Grid.query(m.x, m.y, m.r, e => {
          if (e.dead || e.gone) return;
          const dd = Math.hypot(e.x - m.x, e.y - m.y) || 1;
          damageEnemy(e, this.dmg(), (e.x - m.x) / dd * 80, (e.y - m.y) / dd * 80, '#ffe680', 'lightpriest');
          if (this.has('lp_stun') && !e.boss) e.stunT = Math.max(e.stunT || 0, BALANCE.talents.n.lp_stun);
          // 羁绊·圣光冰雷：地雷上的敌人受冰锥伤害 ×2
          if (G.comboSet.has('lightmine')) e.vulnT = Math.max(e.vulnT || 0, 2);
          // 羁绊·圣光审判：地雷上的被嘲讽敌人受伤害 +50%
          if (G.comboSet.has('lightjudge') && e.tauntT > 0) e.vulnT = Math.max(e.vulnT || 0, 2);
        });
        // B 形态：连锁引爆
        if (this.isB()) {
          const eb = BALANCE.evoB.lightpriest;
          for (const m2 of this.mines) {
            if (m2 === m || m2.t < 0) continue;
            if (dist2(m2.x, m2.y, m.x, m.y) < eb.chainR * eb.chainR) { m2.armed = 0; m2.t = Math.min(m2.t, 0.1); }
          }
          // 残血裁决
          Grid.query(m.x, m.y, m.r, e => {
            if (!e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * eb.executeThresh) {
              damageEnemy(e, this.dmg() * 3, 0, 0, '#ffd866', 'lightpriest');
            }
          });
        }
        Sfx.boom();
      }
    }
    this.mines = this.mines.filter(m => m.t > -0.1);
  }
  draw() {
    // 轨迹虚线
    if (this.trail.length > 1) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,230,128,0.15)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.trail[0].x, this.trail[0].y);
      for (let i = 1; i < this.trail.length; i++) ctx.lineTo(this.trail[i].x, this.trail[i].y);
      ctx.stroke();
      ctx.restore();
    }
    // 地雷
    for (const m of this.mines) {
      if (m.t < 0) continue;
      const blink = m.armed > 0 ? 0.3 : (0.4 + Math.sin(G.time * 8) * 0.2);
      blob(m.x, m.y, m.r * 0.3, `rgba(255,230,128,${blink * 0.5})`);
      ctx.strokeStyle = `rgba(255,230,128,${blink})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r * 0.4, 0, Math.PI * 2); ctx.stroke();
    }
    drawAlly(this.isB() ? 'pathjudge' : (this.isA() ? 'lightoracle' : 'lightpriest'), this.x, this.y + Math.sin(G.time * 4) * 2, 1, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 第二批新随从：冰晶傀儡（牵引锁链·冰封聚集）----------
class IceGolemSummon extends BaseSummon {
  constructor() { super('icegolem'); this.x = 0; this.y = 0; this.init = false; this.face = 1; this.chainCd = 2; this.chains = []; this.freezeDone = false; }
  dmg() { return (this.isB() ? 20 * BALANCE.evoB.icegolem.dmgMul : (this.isA() ? 20 : [9, 11, 15, 18][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  pullR() { return (this.isA() ? 300 : 240) * (1 + (this.has('ig_range') ? BALANCE.talents.n.ig_range : 0)) * G.areaMulV; }
  pullN() { return (this.isA() ? 4 : 3) + (this.has('ig_pull') ? BALANCE.talents.n.ig_pull : 0); }
  freezeDur() { return (this.isA() ? 2 : 1.5) + (this.has('ig_freeze') ? BALANCE.talents.n.ig_freeze : 0); }
  tauntR() { return (this.isA() ? 120 : 90) * (1 + (this.has('cb_taunt') ? 0 : 0)); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x - 16; this.y = p.y + 12; this.init = true; }
    // 跟随玩家（慢速坦克）
    const dx = p.x - 14 - this.x, dy = p.y + 10 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 28) { this.x += dx / d * 70 * dt; this.y += dy / d * 70 * dt; this.face = dx > 0 ? 1 : -1; }
    // 锁链牵引
    this.chainCd -= dt;
    if (this.chainCd <= 0) {
      const targets = [];
      Grid.query(this.x, this.y, this.pullR(), e => {
        if (e.dead || e.gone || e.charmT > 0) return;
        if (e.boss || e.mini) return;
        targets.push(e);
      });
      shuffle(targets);
      for (const t of targets.slice(0, this.pullN())) {
        this.chains.push({ tgt: t, t: 0.5, sx: this.x, sy: this.y });
      }
      if (targets.length) { Sfx.zap(); this.chainCd = (this.isA() ? 3.5 : [4.5, 4, 3.5, 3][this.lvl - 1]) / (G.atkMulV * this.cAtk()); this.freezeDone = false; }
      else this.chainCd = 0.5;
    }
    // 锁链更新：把敌人拉向自身
    for (const c of this.chains) {
      c.t -= dt;
      if (c.tgt && !c.tgt.dead && !c.tgt.gone) {
        const dx2 = this.x - c.tgt.x, dy2 = this.y - c.tgt.y, d2 = Math.hypot(dx2, dy2) || 1;
        if (d2 > 30) {
          const pullSpd = 280;
          c.tgt.kbx = dx2 / d2 * pullSpd;
          c.tgt.kby = dy2 / d2 * pullSpd;
        }
      }
    }
    this.chains = this.chains.filter(c => c.t > 0);
    // 锁链结束后冰封聚集的敌人（仅触发一次，用 freezeDone 防止每帧重复）
    if (this.chains.length === 0 && this.chainCd > 2.5 && !this.freezeDone) {
      this.freezeDone = true;
      // 刚发射完锁链，聚集后冰封
      const massR = 60 * (1 + (this.has('ig_mass') ? BALANCE.talents.n.ig_mass : 0));
      Grid.query(this.x, this.y, massR, e => {
        if (e.dead || e.gone) return;
        if (!e.boss) e.frozen = Math.max(e.frozen || 0, this.freezeDur());
        const shatterDmg = this.dmg() * (this.has('ig_shatter') ? (1 + BALANCE.talents.n.ig_shatter) : 1);
        damageEnemy(e, shatterDmg, 0, 0, '#bfe6ff', 'icegolem');
        // 羁绊·锁链雷网：被拉来的敌人受激光伤害 +40%
        if (G.comboSet.has('chainfreeze')) e.vulnT = Math.max(e.vulnT || 0, 3);
        // 羁绊·冰腐处刑：被冰封的敌人腐蚀增伤翻倍
        if (G.comboSet.has('icecorrupt') && e.corrodeT > 0) e.corrodeMul = (e.corrodeMul || 0.15) * 2;
        // B 形态：处刑
        if (this.isB()) {
          const eb = BALANCE.evoB.icegolem;
          if (!e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * eb.executeThresh) {
            damageEnemy(e, eb.executeDmg * G.dmgMulV * this.cMul(), 0, 0, '#6ea8ff', 'icegolem');
          }
        }
      });
      if (massR > 0) G.effects.push({ type: 'freeze', x: this.x, y: this.y, t: 0.4, ttl: 0.4, r: massR });
    }
    // 嘲讽近敌
    Grid.query(this.x, this.y, this.tauntR(), e => {
      if (e.dead || e.gone || e.boss || e.mini || e.elite) return;
      e.tauntT = Math.max(e.tauntT || 0, 0.6);
    });
  }
  draw() {
    // 锁链绘制
    for (const c of this.chains) {
      if (!c.tgt || c.tgt.dead || c.tgt.gone) continue;
      ctx.strokeStyle = 'rgba(140,210,255,0.6)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(c.tgt.x, c.tgt.y); ctx.stroke();
      ctx.strokeStyle = 'rgba(200,240,255,0.8)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(c.tgt.x, c.tgt.y); ctx.stroke();
    }
    drawAlly(this.isB() ? 'iceexecutioner' : (this.isA() ? 'glacierpull' : 'icegolem'), this.x, this.y, 1.2, false, 1, 'idle', null, this);
  }
}

// ---------- P3.1 第二批新随从：风灵歌者（风之祝福·移速闪避光环）----------
class WindSongSummon extends BaseSummon {
  constructor() { super('windsong'); this.x = 0; this.y = 0; this.init = false; this.bladeCd = 2; }
  dmg() { return (this.isB() ? 12 * BALANCE.evoB.windsong.dmgMul : (this.isA() ? 12 : [5, 7, 9, 11][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('ws_blade') ? (1 + BALANCE.talents.n.ws_blade) : 1); }
  radius() { return (this.isA() ? 130 : [70, 80, 95, 110][this.lvl - 1]) * (1 + (this.has('ws_aura') ? BALANCE.talents.n.ws_aura : 0)) * G.areaMulV * this.domainMul(); }
  evade() {
    if (this.isB()) return BALANCE.evoB.windsong.evadeMul; // B 形态：闪避降为 5%
    return (this.isA() ? 0.25 : 0.15) + (this.has('ws_evade') ? BALANCE.talents.n.ws_evade : 0);
  }
  speedBonus() { return 0.15 + (this.has('ws_speed') ? BALANCE.talents.n.ws_speed : 0); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 6; this.y = p.y - 12; this.init = true; }
    // 跟随玩家（漂浮）
    const dx = p.x + 4 - this.x, dy = p.y - 10 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 18) { this.x += dx / d * 110 * dt; this.y += dy / d * 110 * dt; }
    // 风之祝福光环：全队移速 +15%、闪避
    G.dodgeChance = Math.max(G.dodgeChance, this.evade());
    G.windSpeedBonus = Math.max(G.windSpeedBonus, this.speedBonus());
    // 周期性释放风刃
    this.bladeCd -= dt;
    if (this.bladeCd <= 0) {
      const tgt = nearestEnemy(this.x, this.y, 300);
      if (tgt) {
        this.bladeCd = (this.isA() ? 1.2 : [2, 1.7, 1.4, 1.2][this.lvl - 1]) / (G.atkMulV * this.cAtk()) * (this.has('ws_rapid') ? (1 - BALANCE.talents.n.ws_rapid * 0.5) : 1);
        const a = Math.atan2(tgt.y - this.y, tgt.x - this.x);
        G.projectiles.push({
          x: this.x, y: this.y, vx: Math.cos(a) * 360, vy: Math.sin(a) * 360,
          dmg: this.dmg(), pierce: 2, life: 1.0, hit: new Set(),
          src: 'windsong', kind: 'wave',
        });
        Sfx.shoot();
        // 羁绊·风雷共振：光环内风雷系随从攻速额外 +15%
        if (G.comboSet.has('windblades')) G.auraAtk = Math.max(G.auraAtk, this.aura() + 0.15);
      } else this.bladeCd = 0.3;
    }
    // B 形态：风暴持续绞杀
    if (this.isB()) {
      const eb = BALANCE.evoB.windsong;
      this.stormTick = (this.stormTick || 0) - dt;
      if (this.stormTick <= 0) {
        this.stormTick = 0.3;
        Grid.query(this.x, this.y, eb.stormR, e => {
          if (e.dead || e.gone) return;
          damageEnemy(e, eb.stormDps * G.dmgMulV * this.cMul() * 0.3, 0, 0, '#9fd8ff', 'windsong');
        });
      }
    }
  }
  aura() { return 1 + this.speedBonus(); }
  draw() {
    const r = this.radius();
    blob(this.x, this.y, r, 'rgba(110,168,255,0.08)');
    ctx.strokeStyle = 'rgba(160,200,255,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.stroke();
    // B 形态风暴圈
    if (this.isB()) {
      const eb = BALANCE.evoB.windsong;
      blob(this.x, this.y, eb.stormR, 'rgba(160,200,255,0.06)');
      ctx.strokeStyle = 'rgba(180,220,255,0.2)';
      ctx.beginPath(); ctx.arc(this.x, this.y, eb.stormR, 0, Math.PI * 2); ctx.stroke();
    }
    drawAlly(this.isB() ? 'stormsinger' : (this.isA() ? 'windmaiden' : 'windsong'), this.x, this.y + Math.sin(G.time * 6) * 3, 1, false, 1, 'idle', null, this);
  }
}

// ---------- P3.1 第二批新随从：腐化巨兽（吞尸成长坦克·嘲讽）----------
class CorruptBeastSummon extends BaseSummon {
  constructor() { super('corruptbeast'); this.x = 0; this.y = 0; this.init = false; this.face = 1; this.devourCount = 0; this.sizeMul = 1; this.plagueTick = 0; }
  dmg() { return (this.isB() ? 14 * BALANCE.evoB.corruptbeast.dmgMul : (this.isA() ? 14 : [6, 8, 11, 13][this.lvl - 1])) * G.dmgMulV * this.cMul() * (1 + this.devourCount * 0.02); }
  devourR() { return 70 * (1 + (this.has('cb_devour') ? BALANCE.talents.n.cb_devour : 0)); }
  tauntR() { return (this.isA() ? 130 : 90) * (1 + (this.has('cb_taunt') ? BALANCE.talents.n.cb_taunt : 0)); }
  maxhp() { return (200 + this.devourCount * (BALANCE.talents.n.cb_hp || 20)) * this.vitMul(); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x - 18; this.y = p.y + 14; this.init = true; this.hp = this.maxhp(); }
    // 跟随玩家（重型坦克，慢速）
    const dx = p.x - 16 - this.x, dy = p.y + 12 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 32) { this.x += dx / d * 65 * dt; this.y += dy / d * 65 * dt; this.face = dx > 0 ? 1 : -1; }
    // 体型成长
    const growthMul = (this.has('cb_growth') ? (1 + BALANCE.talents.n.cb_growth) : 1) * (this.isB() && BALANCE.evoB.corruptbeast.growthNoCap ? 1 : 1);
    this.sizeMul = 1 + this.devourCount * 0.03 * growthMul;
    if (this.sizeMul > 3) this.sizeMul = 3;
    // 吞噬附近死亡敌人
    for (const e of G.enemies) {
      if (!e.dead || e.gone || e.devoured) continue;
      const dd = Math.hypot(e.x - this.x, e.y - this.y);
      if (dd < this.devourR()) {
        e.devoured = true;
        this.devourCount++;
        this.hp = Math.min(this.maxhp(), (this.hp || this.maxhp()) + (BALANCE.talents.n.cb_hp || 20));
        G.effects.push({ type: 'soul', x: e.x, y: e.y - 4, t: 0.4, ttl: 0.4 });
        // 羁绊·腐化吞尸：腐化巨兽吞噬时骨弓手也获得伤害加成
        if (G.comboSet.has('corruptdevour')) {
          const ba = getSummon('bonearcher');
          if (ba) ba.feastBonus = (ba.feastBonus || 0) + 3;
        }
        // B 形态：释放毒雾
        if (this.isB()) {
          const eb = BALANCE.evoB.corruptbeast;
          spawnPool(e.x, e.y, eb.plagueR, eb.plagueDps * G.dmgMulV * this.cMul(), eb.plagueDur, 'corruptbeast', { hue: 'green' });
        }
        // 天赋：吞噬后释放毒雾
        if (this.has('cb_plague')) {
          spawnPool(e.x, e.y, 40, BALANCE.talents.n.cb_plague * G.dmgMulV * this.cMul() * 2, 3, 'corruptbeast', { hue: 'green' });
        }
      }
    }
    // 嘲讽近敌
    Grid.query(this.x, this.y, this.tauntR(), e => {
      if (e.dead || e.gone || e.boss || e.mini || e.elite) return;
      e.tauntT = Math.max(e.tauntT || 0, 0.8);
    });
    // 近身攻击
    this.atkCd = (this.atkCd || 0) - dt;
    if (this.atkCd <= 0) {
      const tgt = nearestEnemy(this.x, this.y, 35);
      if (tgt) {
        this.atkCd = 1.2 / (G.atkMulV * this.cAtk());
        damageEnemy(tgt, this.dmg(), 0, 0, '#7ec850', 'corruptbeast');
        applyDot(tgt, this.dmg() * 0.3, 2, '#7ec850', 'corruptbeast', 'poison');
      } else this.atkCd = 0.3;
    }
  }
  draw() {
    drawAlly(this.isB() ? 'plaguecolossus' : (this.isA() ? 'corrupttyrant' : 'corruptbeast'), this.x, this.y, this.sizeMul, this.face < 0, 1, 'idle', null, this);
  }
}

// ---------- P3.1 第二批新随从：亡灵牧师（连接治疗链·隐藏）----------
class DeathClericSummon extends BaseSummon {
  constructor() { super('deathcleric'); this.x = 0; this.y = 0; this.init = false; this.healAcc = 0; this.chainTick = 0; }
  heal() { return (this.isB() ? 2.5 * BALANCE.evoB.deathcleric.dmgMul : (this.isA() ? 2.5 : [0.7, 1.0, 1.3, 1.8][this.lvl - 1])) * this.cMul() * (this.has('dc_heal') ? (1 + BALANCE.talents.n.dc_heal) : 1); }
  maxLinks() { return (this.isA() ? 5 : 4) + (this.has('dc_link') ? BALANCE.talents.n.dc_link : 0); }
  chainR() { return 160 * (1 + (this.has('dc_radius') ? BALANCE.talents.n.dc_radius : 0)) * G.areaMulV; }
  shieldCap() { return 30 + (this.has('dc_ward') ? BALANCE.talents.n.dc_ward : 0); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 8; this.y = p.y - 10; this.init = true; }
    // 跟随玩家
    const dx = p.x + 6 - this.x, dy = p.y - 8 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 20) { this.x += dx / d * 85 * dt; this.y += dy / d * 85 * dt; }
    // 治疗链：连接附近随从 + 玩家
    this.chainTick -= dt;
    if (this.chainTick <= 0) {
      this.chainTick = 0.5;
      this.links = [];
      // 找附近随从
      const candidates = G.summons.filter(s => s !== this && s.anchor);
      for (const s of candidates) {
        const a = s.anchor();
        if (dist2(a.x, a.y, this.x, this.y) < this.chainR() * this.chainR()) this.links.push(s);
      }
      this.links = this.links.slice(0, this.maxLinks() - 1); // -1 留给玩家
    }
    // 持续治疗
    this.healAcc += this.heal() * healMul() * dt;
    if (this.healAcc >= 1) {
      const h = Math.floor(this.healAcc);
      this.healAcc -= h;
      // 治疗玩家
      const toHp = Math.min(p.maxhp - p.hp, h);
      if (toHp > 0) { p.hp += toHp; pushText(p.x, p.y - 14, '+' + toHp, 0.6, 0.6, '#a8c0d0', 5.5, 'heal'); }
      // 溢出转护盾
      let over = h - toHp;
      if (over > 0 && (this.has('dc_shield') || this.isA())) {
        const rate = this.has('dc_shield') ? (1 + BALANCE.talents.n.dc_shield) : 0.5;
        const toShield = Math.min(this.shieldCap() - p.shield, Math.floor(over * rate));
        if (toShield > 0) p.shield += toShield;
      }
      // 治疗连接的随从（恢复其内部 hp 如果有）
      for (const s of (this.links || [])) {
        if (s.hp !== undefined && s.maxhp) s.hp = Math.min(s.maxhp, s.hp + h * 0.5);
      }
      this.gainCXP((toHp + over) * 6);
      // 羁绊·亡灵共生：治疗链连接镰灵时处决冷却减半
      if (G.comboSet.has('deathheal') && this.links) {
        const rp = this.links.find(s => s.key === 'reaper');
        if (rp && rp.cdT > 0) rp.cdT *= 0.5;
      }
    }
    // B 形态：灌注亡灵能量，连接者攻速 +20%
    if (this.isB() && this.links) {
      for (const s of this.links) {
        if (s.cAtk) s._dcInfuseT = (s._dcInfuseT || 0);
      }
    }
    // 天赋：灌注
    if (this.has('dc_infuse') && this.links) {
      for (const s of this.links) {
        s._dcInfuse = BALANCE.talents.n.dc_infuse;
        s._dcInfuseT = 0.6;
        if (this.has('dc_ward') && s.anchor) {
          const a = s.anchor();
          // 灌注者获得护盾（加到玩家而非随从，随从无 shield 概念）
        }
      }
    }
  }
  draw() {
    // 治疗链绘制
    if (this.links && this.links.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(168,192,208,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(this.x, this.y);
      for (const s of this.links) {
        const a = s.anchor();
        ctx.lineTo(a.x, a.y);
      }
      ctx.stroke();
      // 连到玩家
      ctx.strokeStyle = 'rgba(168,192,208,0.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(this.x, this.y); ctx.lineTo(G.player.x, G.player.y); ctx.stroke();
      ctx.restore();
    }
    drawAlly(this.isB() ? 'deathhighpriest' : (this.isA() ? 'bonepriest' : 'deathcleric'), this.x, this.y + Math.sin(G.time * 3) * 2, 1, false, 1, 'idle', null, this);
  }
}

// ---------- P3.1 第二批新随从：焰缚之灵（献祭增益光环·隐藏）----------
class EmberBoundSummon extends BaseSummon {
  constructor() { super('emberbound'); this.x = 0; this.y = 0; this.init = false; this.burnTick = 0; }
  dmg() { return (this.isB() ? 10 * BALANCE.evoB.emberbound.dmgMul : (this.isA() ? 10 : [4, 6, 8, 9][this.lvl - 1])) * G.dmgMulV * this.cMul(); }
  radius() { return (this.isA() ? 120 : [65, 75, 90, 105][this.lvl - 1]) * (1 + (this.has('eb_aura') ? BALANCE.talents.n.eb_aura : 0)) * G.areaMulV * this.domainMul(); }
  atkBonus() { return 0.10 + (this.has('eb_atk') ? BALANCE.talents.n.eb_atk : 0); }
  sacBonus() { return 0.30 + (this.has('eb_sac') ? BALANCE.talents.n.eb_sac : 0); }
  update(dt) {
    const p = G.player;
    if (!this.init) { this.x = p.x + 14; this.y = p.y + 6; this.init = true; }
    // 跟随玩家
    const dx = p.x + 12 - this.x, dy = p.y + 4 - this.y, d = Math.hypot(dx, dy) || 1;
    if (d > 22) { this.x += dx / d * 88 * dt; this.y += dy / d * 88 * dt; }
    // 献祭增益光环：全队攻速 +10%
    G.auraAtk = Math.max(G.auraAtk, 1 + this.atkBonus());
    // 献祭回报加成（全局）
    G.emberSacBonus = this.sacBonus();
    // 周期灼烧周围敌人
    this.burnTick -= dt;
    if (this.burnTick <= 0) {
      this.burnTick = 0.5;
      const burnDmg = (this.has('eb_burn') ? BALANCE.talents.n.eb_burn : 0) * G.dmgMulV * this.cMul();
      if (burnDmg > 0 || this.isA()) {
        Grid.query(this.x, this.y, this.radius(), e => {
          if (e.dead || e.gone) return;
          if (burnDmg > 0) damageEnemy(e, burnDmg, 0, 0, '#ff8c4a', 'emberbound', true, 'dot');
          // B 形态：焰甲反伤标记
          if (this.isB()) e.emberWard = true;
          // 羁绊·焰缚引爆：光环内被标记的敌人引爆伤害 ×1.5
          if (G.comboSet.has('emberburn') && e.pyroMarkT > 0) e.vulnT = Math.max(e.vulnT || 0, 2);
        });
      }
    }
  }
  draw() {
    const r = this.radius();
    blob(this.x, this.y, r, 'rgba(255,140,40,0.08)');
    ctx.strokeStyle = 'rgba(255,140,60,0.25)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, r, 0, Math.PI * 2); ctx.stroke();
    drawAlly(this.isB() ? 'embervessel' : (this.isA() ? 'flamewarden' : 'emberbound'), this.x, this.y + Math.sin(G.time * 5) * 2, 1, false, 1, 'idle', null, this);
  }
}

// ===================== P2.5 Union 合体超随从 =====================
// 超随从内部持有两个 parent 实例，每帧驱动两个 parent 的 update/draw（从同一位置发出），数值 ×1.3，占 1 槽。
class UnionSummon extends BaseSummon {
  constructor(key, parentA, parentB) {
    super(key);
    this.parentA = parentA;
    this.parentB = parentB;
    this.x = parentA.x !== undefined ? parentA.x : G.player.x;
    this.y = parentA.y !== undefined ? parentA.y : G.player.y;
    this.evolved = true;
    this.evoForm = 'a';
    // 继承较高 parent 的战斗等级
    this.clvl = Math.max(parentA.clvl || 1, parentB.clvl || 1);
    this.cxp = 0;
    // 数值 ×1.3：包装 parent 的 cMul
    const mul = BALANCE.union.powerMul;
    const wrapCmul = (parent) => {
      const orig = parent.cMul.bind(parent);
      parent.cMul = function () { return orig() * mul; };
    };
    wrapCmul(parentA);
    wrapCmul(parentB);
    // parent 标记为 union 成员（不再被 G.summons 直接遍历）
    parentA._inUnion = true;
    parentB._inUnion = true;
  }
  cMul() {
    let m = (1 + 0.06 * (this.clvl - 1)) * (this.clvl >= CLVL_MAX ? 1.15 : 1) * BALANCE.union.powerMul;
    if (G.sacBurstT > 0) m *= BALANCE.sacrifice.burstDmgMul;
    return m;
  }
  anchor() { return this; }
  update(dt) {
    // 同步位置：跟随玩家
    const p = G.player;
    const dx = p.x - this.x, dy = p.y - this.y, d = Math.hypot(dx, dy) || 1;
    this._artMoving = d > 10;
    if (dx !== 0) this.face = dx > 0 ? 1 : -1;
    if (d > 10) { this.x += dx / d * 80 * dt; this.y += dy / d * 80 * dt; }
    // 驱动两个 parent 的 update（从同一位置发出）
    this.parentA.x = this.x; this.parentA.y = this.y;
    this.parentB.x = this.x; this.parentB.y = this.y;
    this.parentA.update(dt);
    this.parentB.update(dt);
    // 收集 parent 产生的 projectiles/effects 不需要额外处理（parent 直接 push 到全局数组）
  }
  draw() {
    if (illustratedReady()) {
      const action = illustratedPresentationAction(this, this._artMoving ? 'move' : 'idle');
      const animation = illustratedAnimationState(this, action);
      if (IllustratedArt.draw({
        ctx, entity: 'summon:' + this.key, action,
        animKey: animation.animKey, actionStart: animation.actionStart, speed: animation.speed,
        time: G.time, stage: G.stageKey, x: this.x, y: this.y,
        scale: 1, flip: this.face < 0, alpha: 1, sy: 1,
      })) return;
    }
    // 驱动两个 parent 的 draw
    this.parentA.x = this.x; this.parentA.y = this.y;
    this.parentB.x = this.x; this.parentB.y = this.y;
    this.parentA.draw();
    this.parentB.draw();
    // 合体光环
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    blob(this.x, this.y, 28, 'rgba(255,216,102,0.08)');
    ctx.strokeStyle = 'rgba(255,216,102,0.3)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(this.x, this.y, 24, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

class UnionDeathGuardSummon extends UnionSummon {
  constructor(a, b) { super('union_deathguard', a, b); }
}
class UnionStormFireSummon extends UnionSummon {
  constructor(a, b) { super('union_stormfire', a, b); }
}
class UnionGlacialWallSummon extends UnionSummon {
  constructor(a, b) { super('union_glacialwall', a, b); }
}
class UnionSwarmHuntSummon extends UnionSummon {
  constructor(a, b) { super('union_swarmhunt', a, b); }
}
class UnionLifeDeathSummon extends UnionSummon {
  constructor(a, b) { super('union_lifedeath', a, b); }
}
class UnionHolyBladeSummon extends UnionSummon {
  constructor(a, b) { super('union_holyblade', a, b); }
}

const SUMMON_CLASSES = {
  skeleton: SkeletonSummon, firesprite: FireSpriteSummon, hawk: HawkSummon,
  turtle: TurtleSummon, wolf: WolfSummon, butterfly: ButterflySummon,
  orbitblade: OrbitBladeSummon, golem: GolemSummon,
  frog: FrogSummon, reaper: ReaperSummon, queenbee: QueenBeeSummon,
  // P3.1 第一批新随从
  flameguard: FlameGuardSummon, pyromancer: PyromancerSummon, stormseer: StormSeerSummon,
  frostarcher: FrostArcherSummon, templar: TemplarSummon, plaguewitch: PlagueWitchSummon,
  bonearcher: BoneArcherSummon,
  // P3.1 第二批新随从
  lightpriest: LightPriestSummon, icegolem: IceGolemSummon, windsong: WindSongSummon,
  corruptbeast: CorruptBeastSummon, deathcleric: DeathClericSummon, emberbound: EmberBoundSummon,
  // P2.5 Union 合体超随从
  union_deathguard: UnionDeathGuardSummon, union_stormfire: UnionStormFireSummon,
  union_glacialwall: UnionGlacialWallSummon, union_swarmhunt: UnionSwarmHuntSummon,
  union_lifedeath: UnionLifeDeathSummon, union_holyblade: UnionHolyBladeSummon,
};

function getSummon(key) { return G.summons.find(s => s.key === key); }
// P2.9 合体之力奥义卡：Union 超随从不占槽位
function usedSlots() {
  if (!hasArcana('union_power')) return G.summons.length;
  return G.summons.reduce((n, s) => n + ((SUMMON_DEFS[s.key] && SUMMON_DEFS[s.key].union) ? 0 : 1), 0);
}

// ===================== 终极爆发（10 级大招） =====================
function ultReady() {
  return G.ultCharge >= ULT_KILLS && G.summons.some(s => s.clvl >= CLVL_MAX);
}

function castUlt() {
  if (G.state !== 'playing' || !ultReady()) return;
  const casters = G.summons.filter(s => s.clvl >= CLVL_MAX);
  if (!casters.length) return;
  G.ultCharge = 0;
  G.ults = (G.ults || 0) + 1;
  G.ultCasts = G.ultCasts || {};
  for (const s of casters) G.ultCasts[s.key] = (G.ultCasts[s.key] || 0) + 1;
  // P6.1：大招反馈堆叠（80ms hitstop + shake 0.35 + flash 0.35）
  const P6 = BALANCE.p6;
  const fT = P6 ? P6.flash.ult : 0.35;
  G.effects.push({ type: 'flash', t: fT, ttl: fT });
  addTrauma(P6 ? P6.shake.ult : 0.35);
  hitStop(P6 ? P6.hitstop.ult : 0.08);
  G.cine = 1.0;
  banner('★ 终 极 爆 发 ★');
  Sfx.boom();
  for (const s of casters) {
    summonUlt(s);
    const a = s.anchor();
    G.effects.push({ type: 'holy', x: a.x, y: a.y, t: 0.7, ttl: 0.7 });
    pushText(a.x, a.y - 24, '【' + ULT_DEFS[s.key].name + '】', 1.2, 1.2, '#ffd866', 7);
    // P3.3 aw_echo 突袭残影：大招后 3 秒攻速 +20%
    if (s._awakenSet.has('aw_echo')) s._echoT = BALANCE.p3.awaken.echoDur;
  }
}

function summonUlt(s) {
  const p = G.player;
  // P2.3 大招染色：按主修分支附加轻量变体（talentTree 关闭时无变体）
  const U = FEATURES.talentTree ? BALANCE.talents.ult[s.key] : null;
  const db = U ? dominantBranch(s) : null;
  const uv = U && db ? U[db] : null;   // 当前分支变体参数
  switch (s.key) {
    case 'skeleton': {
      // 白骨天军：召起临时骸骨武士并触发全军冲锋
      const cnt = uv && uv.count ? uv.count : 8;
      for (let i = 0; i < cnt; i++) {
        const a = i / cnt * Math.PI * 2;
        const x = p.x + Math.cos(a) * 32, y = p.y + Math.sin(a) * 32;
        s.units.push({ x, y, cd: 0, face: 1, tmp: 12, ultMul: uv && uv.tmpMul ? uv.tmpMul : 1 });
        G.effects.push({ type: 'poof', x, y, t: 0.25, ttl: 0.25, r: 8 });
      }
      s.chargeT = uv && uv.chargeT ? uv.chargeT : 4;
      break;
    }
    case 'firesprite': {
      // 焚天火雨：流星轰炸多个目标
      const targets = [];
      Grid.query(p.x, p.y, 400, e => targets.push(e));
      shuffle(targets);
      const cnt = uv && uv.count ? uv.count : 14;
      const br = uv && uv.boomR ? uv.boomR : 36;
      const dotDur = uv && uv.dotDur ? uv.dotDur : 3;
      for (const t of targets.slice(0, cnt)) {
        G.effects.push({ type: 'boom', x: t.x, y: t.y, t: 0.35, ttl: 0.35, r: br });
        Grid.query(t.x, t.y, br, e => {
          damageEnemy(e, 40 * G.dmgMulV * s.cMul(), 0, 0, '#ff9040', 'firesprite');
          applyDot(e, 8 * G.dmgMulV, dotDur, '#ff9040', 'firesprite', 'burn');
        });
      }
      // 灼烧流变体：落点留火海
      if (uv && uv.poolDps) {
        for (const t of targets.slice(0, cnt)) spawnPool(t.x, t.y, 30, uv.poolDps * G.dmgMulV, 4, 'firesprite', { hue: 'orange' });
      }
      break;
    }
    case 'hawk': {
      // 雷神之怒：落雷麻痹 + 强化闪电链
      const targets = [];
      Grid.query(p.x, p.y, 400, e => targets.push(e));
      shuffle(targets);
      const boltDmg = uv && uv.dmg ? uv.dmg : 30;
      const stunDur = uv && uv.stun ? uv.stun : 1.2;
      for (const t of targets.slice(0, 12)) {
        G.effects.push({ type: 'bolt', x: t.x, y: t.y, t: 0.3, ttl: 0.3 });
        Grid.query(t.x, t.y, 50, e => {
          if (!e.boss) e.stunT = Math.max(e.stunT || 0, stunDur);
          damageEnemy(e, boltDmg * G.dmgMulV * s.cMul(), 0, 0, '#9fdcff', 'hawk');
        });
      }
      const chainN = uv && uv.chains ? uv.chains : 3;
      for (let i = 0; i < chainN; i++) {
        const first = nearestEnemy(p.x + rand(-80, 80), p.y + rand(-80, 80), 360);
        if (first) s.doChain(first, 1.5);
      }
      break;
    }
    case 'turtle': {
      // 绝对零度：全屏冻结 + 冰蚀伤害
      const freezeDur = uv && uv.freeze ? uv.freeze : 3;
      const ultDmg = uv && uv.dmg ? uv.dmg : 25;
      Grid.query(p.x, p.y, 420, e => {
        if (!e.boss) e.frozen = Math.max(e.frozen, freezeDur);
        damageEnemy(e, ultDmg * G.dmgMulV * s.cMul(), 0, 0, '#bfe6ff', 'turtle');
      });
      // 守护流变体：冻结时你获得护盾
      if (uv && uv.shield) p.shield = Math.max(p.shield, uv.shield);
      G.effects.push({ type: 'freeze', x: p.x, y: p.y, t: 0.7, ttl: 0.7, r: 420 });
      break;
    }
    case 'wolf': {
      // 狼魂狂猎：狂怒并全员立刻突袭
      s.frenzyT = uv && uv.frenzy ? uv.frenzy : 8;
      // 群狼流变体：突袭伤害提升
      if (uv && uv.dmgMul) { s.ultDmgMul = uv.dmgMul; s.ultDmgT = uv.dur || 8; }
      for (const u of s.units) { u.chain = 0; s.startDash(u); }
      // 撕裂流变体：突袭附带流血
      if (uv && uv.bleedDps) Grid.query(p.x, p.y, 200, e => applyDot(e, uv.bleedDps * G.dmgMulV, uv.bleedDur || 3, '#d8b0ff', 'wolf', 'bleed'));
      break;
    }
    case 'butterfly': {
      // 神圣庇护：满血 + 巨盾 + 无敌 + 震慑近敌
      p.hp = p.maxhp;
      p.shield = Math.max(p.shield, uv && uv.shield ? uv.shield : 60);
      p.iframes = Math.max(p.iframes, uv && uv.iframes ? uv.iframes : 3);
      const sr = uv && uv.stunR ? uv.stunR : 160;
      Grid.query(p.x, p.y, sr, e => {
        if (!e.boss) e.stunT = Math.max(e.stunT || 0, 1.5);
        // 圣光流变体：震慑附带伤害
        if (uv && uv.dmg) damageEnemy(e, uv.dmg * G.dmgMulV * s.cMul(), 0, 0, '#fff6cf', 'butterfly');
      });
      break;
    }
    case 'orbitblade': {
      // 万剑归宗：剑阵外扩 + 全向剑气
      const pulse = uv && uv.pulse ? uv.pulse : (s.isA() ? 1.6 : 1.2);
      if (s.isA()) s.pulseT = pulse; else s.p2T = pulse;
      const bladeN = uv && uv.blades ? uv.blades : 16;
      for (let i = 0; i < bladeN; i++) {
        const a = i / bladeN * Math.PI * 2;
        G.projectiles.push({
          x: p.x, y: p.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
          dmg: s.dmg() * 1.5, pierce: 3, life: 1.2, hit: new Set(), src: 'orbitblade', kind: 'wave',
          bleed: db === 'blade'   // 仅剑气流变体：剑气附带流血
        });
      }
      break;
    }
    case 'golem': {
      // 天崩地裂：全屏震地眩晕 + 自动余震
      s.squash = 0.3;
      const R = 300;
      const stun = uv && uv.stun ? uv.stun : 2;
      const dmgMul = uv && uv.dmgMul ? uv.dmgMul : 1;
      G.effects.push({ type: 'quake', x: s.x, y: s.y, r: R, t: 0.5, ttl: 0.5 });
      Grid.query(s.x, s.y, R, e => {
        e.stunT = Math.max(e.stunT || 0, stun);
        const dd = Math.hypot(e.x - s.x, e.y - s.y) || 1;
        damageEnemy(e, 60 * G.dmgMulV * s.cMul() * dmgMul, (e.x - s.x) / dd * 150, (e.y - s.y) / dd * 150, '#d8d8e8', 'golem');
      });
      // 岩爆流变体：震地迸出飞石
      if (uv && uv.rocks) {
        for (let i = 0; i < uv.rocks; i++) {
          const a = Math.random() * Math.PI * 2;
          G.projectiles.push({
            x: s.x, y: s.y, vx: Math.cos(a) * 220, vy: Math.sin(a) * 220,
            dmg: s.dmg() * 0.6, pierce: 0, life: 0.6, hit: new Set(), src: 'golem', kind: 'rock'
          });
        }
      }
      s.afterT = 0.5;
      break;
    }
    case 'frog': {
      // 毒海漫灌：身边铺满大毒池并让周围敌人中毒
      const poolDmg = s.dmg() * 0.8 * (uv && uv.dmgMul ? uv.dmgMul : 1);
      const poolN = uv && uv.pools ? uv.pools : 7;
      const dotDur = uv && uv.dotDur ? uv.dotDur : 3;
      spawnPool(p.x, p.y, 60, poolDmg, 6, 'frog', { slow: 0.3 });
      for (let i = 0; i < poolN; i++) {
        const a = i / poolN * Math.PI * 2;
        spawnPool(p.x + Math.cos(a) * 85, p.y + Math.sin(a) * 85, 55, poolDmg, 6, 'frog', { slow: 0.3 });
      }
      Grid.query(p.x, p.y, 300, e => applyDot(e, 8 * G.dmgMulV, dotDur, '#9be84a', 'frog', 'poison'));
      break;
    }
    case 'reaper': {
      // 死神降临：收割残血敌人 + 大横扫
      const thresh = uv && uv.thresh ? uv.thresh : 0.35;
      let cnt = 0;
      Grid.query(p.x, p.y, 420, e => {
        if (cnt >= 15) return;
        if (!e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * thresh) { if (s.execute(e)) cnt++; }
      });
      G.effects.push({ type: 'enova', x: s.x, y: s.y, t: 0.5, ttl: 0.5, r: 120, col: '216,176,255' });
      const sweepDmg = s.dmg() * (uv && uv.dmgMul ? uv.dmgMul * 2 : 2);
      Grid.query(s.x, s.y, 120, e => {
        damageEnemy(e, sweepDmg, 0, 0, '#d8b0ff', 'reaper');
        // 印记流变体：横扫附加印记
        if (uv && uv.vulnT) e.vulnT = Math.max(e.vulnT || 0, uv.vulnT);
      });
      break;
    }
    case 'queenbee': {
      // 蜂群末日：剧毒麻痹蜂兵
      const beeN = uv && uv.count ? uv.count : 24;
      const visited = new Set();
      for (let i = 0; i < beeN; i++) {
        let tgt = nearestEnemy(s.x, s.y, 380, visited);
        if (!tgt) { visited.clear(); tgt = nearestEnemy(s.x, s.y, 380); }
        if (!tgt) break;
        visited.add(tgt);
        const a = Math.random() * Math.PI * 2;
        G.projectiles.push({
          x: s.x, y: s.y, vx: Math.cos(a) * 230, vy: Math.sin(a) * 230,
          spd: 230, dmg: s.dmg() * 1.2, pierce: 1, life: 3, hit: new Set(),
          src: 'queenbee', kind: 'bee', home: tgt,
          stun: true, poison: true,
          stunAlways: !!(uv && uv.stunAlways), stunAlwaysDur: 1.0,
          poisonMul: uv && uv.poisonMul ? uv.poisonMul : 1,
        });
      }
      break;
    }
    // —— P3.1 新随从大招 ——
    case 'flameguard': {
      // 烈焰长城：环绕玩家的巨型火墙
      const wallR = uv && uv.wallR ? uv.wallR : 100;
      const wallDur = uv && uv.wallDur ? uv.wallDur : 5;
      const segs = 12;
      for (let i = 0; i < segs; i++) {
        const a = i / segs * Math.PI * 2;
        const wx = p.x + Math.cos(a) * wallR, wy = p.y + Math.sin(a) * wallR;
        const next = ((i + 1) / segs) * Math.PI * 2;
        const na = Math.atan2(Math.sin(next) - Math.sin(a), Math.cos(next) - Math.cos(a));
        s.walls.push({ x: wx, y: wy, a: na + Math.PI / 2, len: wallR * 0.6, t: wallDur, tick: 0 });
      }
      G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: wallR, col: '255,140,40' });
      if (uv && uv.shield) p.shield = Math.max(p.shield, uv.shield);
      if (uv && uv.poolDps) {
        for (let i = 0; i < 6; i++) {
          const a = i / 6 * Math.PI * 2;
          spawnPool(p.x + Math.cos(a) * 60, p.y + Math.sin(a) * 60, 36, uv.poolDps * G.dmgMulV, uv.poolDur, 'flameguard', { hue: 'orange' });
        }
      }
      banner('烈焰长城！', 1);
      break;
    }
    case 'pyromancer': {
      // 爆炎天罚：标记全屏敌人并同步引爆
      const targets = [];
      Grid.query(p.x, p.y, 420, e => targets.push(e));
      const cnt = uv && uv.count ? uv.count : Math.min(15, targets.length);
      shuffle(targets);
      for (const t of targets.slice(0, cnt)) {
        t.pyroMarkT = 0.3;   // 短延迟后同步引爆
      }
      // 大招变体：爆炸时连锁
      if (uv && uv.chainR) {
        for (const t of targets.slice(0, cnt)) {
          G.effects.push({ type: 'boom', x: t.x, y: t.y, t: 0.3, ttl: 0.3, r: uv.chainR });
          Grid.query(t.x, t.y, uv.chainR, e2 => damageEnemy(e2, (uv.chainDmg || 30) * G.dmgMulV * s.cMul(), 0, 0, '#ff9040', 'pyromancer'));
        }
      }
      G.effects.push({ type: 'flash', t: 0.3, ttl: 0.3 });
      banner('爆炎天罚！', 1);
      break;
    }
    case 'stormseer': {
      // 雷网天罗：在所有敌人间织出激光网
      const targets = [];
      Grid.query(p.x, p.y, 400, e => targets.push(e));
      shuffle(targets);
      const links = uv && uv.links ? uv.links : 8;
      s.links = targets.slice(0, Math.min(links, targets.length));
      s.linkT = 3;   // 激光持续 3 秒
      const surgeDmg = uv && uv.dmg ? uv.dmg : 40;
      if (uv && uv.stun) {
        for (const e of s.links) { if (e && !e.boss) e.stunT = Math.max(e.stunT || 0, uv.stun); }
      }
      // 立即造成一次爆发伤害
      for (const e of s.links) {
        if (!e || e.dead || e.gone) continue;
        damageEnemy(e, surgeDmg * G.dmgMulV * s.cMul(), 0, 0, '#9fdcff', 'stormseer');
      }
      G.effects.push({ type: 'flash', t: 0.3, ttl: 0.3 });
      banner('雷网天罗！', 1);
      break;
    }
    case 'frostarcher': {
      // 凛冬风暴：向四面八方射出穿透冰锥
      const cnt = uv && uv.count ? uv.count : 20;
      const freezeDur = uv && uv.freeze ? uv.freeze : 0;
      const dmgMul = uv && uv.dmgMul ? uv.dmgMul : 1.5;
      for (let i = 0; i < cnt; i++) {
        const a = i / cnt * Math.PI * 2;
        G.projectiles.push({
          x: s.x, y: s.y, vx: Math.cos(a) * 320, vy: Math.sin(a) * 320,
          dmg: s.dmg() * dmgMul, pierce: 5, life: 1.5, hit: new Set(),
          src: 'frostarcher', kind: 'frost', slow: 0.5, freeze: freezeDur,
        });
      }
      G.effects.push({ type: 'freeze', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: 200 });
      banner('凛冬风暴！', 1);
      break;
    }
    case 'templar': {
      // 圣光审判：嘲讽全屏敌人并爆发圣光
      const tauntR = uv && uv.tauntR ? uv.tauntR : 300;
      const dur = uv && uv.dur ? uv.dur : 4;
      Grid.query(p.x, p.y, tauntR, e => {
        if (e.dead || e.gone) return;
        if (!e.boss && !e.mini && !e.elite) e.tauntT = Math.max(e.tauntT || 0, dur);
        if (uv && uv.dmg) damageEnemy(e, uv.dmg * G.dmgMulV * s.cMul(), 0, 0, '#fff6cf', 'templar');
      });
      const reflectMul = uv && uv.reflectMul ? uv.reflectMul : 2;
      Grid.query(p.x, p.y, tauntR, e => {
        if (e.dead || e.gone || e.tauntT <= 0) return;
        damageEnemy(e, s.reflectDmg() * reflectMul, 0, 0, '#fff6cf', 'templar');
      });
      if (uv && uv.judgeR) G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
      G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: tauntR, col: '255,233,74' });
      banner('圣光审判！', 1);
      break;
    }
    case 'plaguewitch': {
      // 疫病降临：腐蚀全屏敌人
      const vuln = uv && uv.vuln ? uv.vuln : 0.4;
      const dur = uv && uv.dur ? uv.dur : 6;
      Grid.query(p.x, p.y, 420, e => {
        if (e.dead || e.gone) return;
        e.corrodeT = dur;
        e.corrodeMul = vuln;
        G.effects.push({ type: 'spark', x: e.x, y: e.y, col: '122,255,90', r: 8, t: 0.3, ttl: 0.3 });
        if (uv && uv.dotDps) applyDot(e, uv.dotDps * G.dmgMulV, uv.dotDur || 4, '#9be84a', 'plaguewitch', 'poison');
      });
      G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: 420, col: '122,255,90' });
      banner('疫病降临！', 1);
      break;
    }
    case 'bonearcher': {
      // 亡灵大军：吞食全场尸体并射出骨箭洪流
      let devoured = 0;
      for (const e of G.enemies) {
        if (!e.dead || e.gone || e.devoured) continue;
        e.devoured = true; devoured++;
        G.effects.push({ type: 'soul', x: e.x, y: e.y - 4, t: 0.4, ttl: 0.4 });
      }
      const boost = (uv && uv.dmgBoost ? uv.dmgBoost : 1.5) * Math.max(1, devoured * 0.1);
      s.feastBonus = (s.feastBonus || 0) + boost * 50;
      // 射出骨箭洪流
      const cnt = uv && uv.count ? uv.count : 16;
      const pierce = uv && uv.pierce ? uv.pierce : 5;
      for (let i = 0; i < cnt; i++) {
        const a = i / cnt * Math.PI * 2;
        G.projectiles.push({
          x: s.x, y: s.y, vx: Math.cos(a) * 300, vy: Math.sin(a) * 300,
          dmg: s.dmg() * 2, pierce, life: 1.5, hit: new Set(),
          src: 'bonearcher', kind: 'rock', boneArrow: true,
        });
      }
      // 军团变体：召唤临时骷髅
      if (uv && uv.skelCount) {
        const sk = getSummon('skeleton');
        if (sk) {
          for (let i = 0; i < uv.skelCount; i++) {
            const a = i / uv.skelCount * Math.PI * 2;
            sk.units.push({ x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 30, cd: 0, face: 1, tmp: 10 });
            G.effects.push({ type: 'poof', x: p.x + Math.cos(a) * 30, y: p.y + Math.sin(a) * 30, t: 0.25, ttl: 0.25, r: 8 });
          }
        }
      }
      G.effects.push({ type: 'flash', t: 0.3, ttl: 0.3 });
      banner('亡灵大军！', 1);
      break;
    }
    // —— P3.1 第二批新随从大招 ——
    case 'lightpriest': {
      // 圣光轨迹：在玩家走过的路径上铺满地雷并引爆
      const mineN = uv && uv.mineN ? uv.mineN : 20;
      const boomR = uv && uv.boomR ? uv.boomR : 60;
      const stunDur = uv && uv.stun ? uv.stun : 1.5;
      for (let i = 0; i < mineN; i++) {
        const a = i / mineN * Math.PI * 2;
        const dist = 30 + (i % 3) * 40;
        const mx = p.x + Math.cos(a) * dist, my = p.y + Math.sin(a) * dist;
        G.effects.push({ type: 'boom', x: mx, y: my, t: 0.4, ttl: 0.4, r: boomR });
        Grid.query(mx, my, boomR, e => {
          if (e.dead || e.gone) return;
          damageEnemy(e, s.dmg() * 1.5, 0, 0, '#ffe680', 'lightpriest');
          if (!e.boss) e.stunT = Math.max(e.stunT || 0, stunDur);
        });
      }
      // B 形态连锁引爆：残血裁决
      if (uv && uv.executeThresh) {
        Grid.query(p.x, p.y, 300, e => {
          if (!e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * uv.executeThresh)
            damageEnemy(e, s.dmg() * 4, 0, 0, '#ffd866', 'lightpriest');
        });
      }
      G.effects.push({ type: 'flash', t: 0.4, ttl: 0.4 });
      banner('圣光轨迹！', 1);
      break;
    }
    case 'icegolem': {
      // 绝对冰牢：锁链拉拢全屏敌人至中心，冰封后碎裂处决
      const pullR = uv && uv.pullR ? uv.pullR : 350;
      const freezeDur = uv && uv.freeze ? uv.freeze : 3;
      Grid.query(p.x, p.y, pullR, e => {
        if (e.dead || e.gone || e.boss || e.mini) return;
        const dd = Math.hypot(s.x - e.x, s.y - e.y) || 1;
        e.kbx = (s.x - e.x) / dd * 400;
        e.kby = (s.y - e.y) / dd * 400;
        if (!e.boss) e.frozen = Math.max(e.frozen || 0, freezeDur);
      });
      const freezeDmg = uv && uv.dmg ? uv.dmg : 40;
      const dmgMul = uv && uv.dmgMul ? uv.dmgMul : 2;
      Grid.query(s.x, s.y, 120, e => {
        if (e.dead || e.gone) return;
        damageEnemy(e, freezeDmg * G.dmgMulV * s.cMul() * dmgMul, 0, 0, '#bfe6ff', 'icegolem');
        if (uv && uv.thresh && !e.boss && !e.mini && !e.elite && e.hp <= e.maxhp * uv.thresh)
          damageEnemy(e, s.dmg() * 3, 0, 0, '#6ea8ff', 'icegolem');
      });
      G.effects.push({ type: 'freeze', x: s.x, y: s.y, t: 0.7, ttl: 0.7, r: 150 });
      banner('绝对冰牢！', 1);
      break;
    }
    case 'windsong': {
      // 风暴圣歌：全队闪避飙升，释放全屏风暴风刃
      const bladeN = uv && uv.bladeN ? uv.bladeN : 28;
      const dmgMul = uv && uv.dmgMul ? uv.dmgMul : 1.5;
      for (let i = 0; i < bladeN; i++) {
        const a = i / bladeN * Math.PI * 2;
        G.projectiles.push({
          x: s.x, y: s.y, vx: Math.cos(a) * 340, vy: Math.sin(a) * 340,
          dmg: s.dmg() * dmgMul, pierce: 4, life: 1.5, hit: new Set(),
          src: 'windsong', kind: 'wave',
        });
      }
      if (uv && uv.evade) G.dodgeChance = Math.max(G.dodgeChance, uv.evade);
      if (uv && uv.stormR) {
        Grid.query(s.x, s.y, uv.stormR, e => damageEnemy(e, (uv.dmg || 30) * G.dmgMulV * s.cMul(), 0, 0, '#9fd8ff', 'windsong'));
      }
      G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: 200, col: '160,200,255' });
      banner('风暴圣歌！', 1);
      break;
    }
    case 'corruptbeast': {
      // 吞噬万物：吞噬全场尸体巨量成长，毒雾覆盖
      let devoured = 0;
      for (const e of G.enemies) {
        if (!e.dead || e.gone || e.devoured) continue;
        e.devoured = true; devoured++;
        G.effects.push({ type: 'soul', x: e.x, y: e.y - 4, t: 0.4, ttl: 0.4 });
      }
      s.devourCount = (s.devourCount || 0) + devoured;
      if (s.maxhp) s.hp = Math.min(s.maxhp(), (s.hp || s.maxhp()) + devoured * 20);
      const heal = uv && uv.heal ? uv.heal : 60;
      p.hp = Math.min(p.maxhp, p.hp + heal);
      // 毒雾覆盖
      const poolN = uv && uv.poolN ? uv.poolN : 6;
      const dotDps = uv && uv.dotDps ? uv.dotDps : 10;
      for (let i = 0; i < poolN; i++) {
        const a = i / poolN * Math.PI * 2;
        spawnPool(p.x + Math.cos(a) * 70, p.y + Math.sin(a) * 70, 50, dotDps * G.dmgMulV, 5, 'corruptbeast', { hue: 'green' });
      }
      // 嘲讽全屏
      const tauntR = uv && uv.tauntR ? uv.tauntR : 300;
      Grid.query(p.x, p.y, tauntR, e => {
        if (e.dead || e.gone || e.boss || e.mini || e.elite) return;
        e.tauntT = Math.max(e.tauntT || 0, uv && uv.dur ? uv.dur : 4);
      });
      G.effects.push({ type: 'flash', t: 0.3, ttl: 0.3 });
      banner('吞噬万物！', 1);
      break;
    }
    case 'deathcleric': {
      // 亡灵链疗：全队治疗链满溢护盾，灌注亡灵狂暴
      const healAmt = uv && uv.heal ? uv.heal : 80;
      const shieldAmt = uv && uv.shield ? uv.shield : 50;
      p.hp = Math.min(p.maxhp, p.hp + healAmt);
      p.shield = Math.max(p.shield, shieldAmt);
      pushText(p.x, p.y - 14, '+' + healAmt, 0.8, 0.8, '#a8c0d0', 7, 'heal');
      // 灌注全队攻速
      if (uv && uv.atkBoost) {
        G.auraAtk = Math.max(G.auraAtk, 1 + uv.atkBoost);
        G._dcInfuseUltT = uv.dur || 8;
      }
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
      banner('亡灵链疗！', 1);
      break;
    }
    case 'emberbound': {
      // 焰魂献祭：全队攻速飙升，焰甲反弹灼烧
      const atkBoost = uv && uv.atkBoost ? uv.atkBoost : 0.25;
      G.auraAtk = Math.max(G.auraAtk, 1 + atkBoost);
      if (uv && uv.dur) G._emberUltT = uv.dur;
      if (uv && uv.heal) { p.hp = Math.min(p.maxhp, p.hp + uv.heal); }
      // 焰甲反弹：灼烧周围敌人
      if (uv && uv.wardR) {
        Grid.query(p.x, p.y, uv.wardR, e => {
          if (e.dead || e.gone) return;
          damageEnemy(e, (uv.wardDmg || 20) * G.dmgMulV * s.cMul(), 0, 0, '#ff8c4a', 'emberbound');
          applyDot(e, (uv.wardDmg || 20) * 0.3 * G.dmgMulV, 3, '#ff8c4a', 'emberbound', 'burn');
        });
        G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: uv.wardR, col: '255,140,40' });
      }
      if (uv && uv.sacBoost) G.emberSacBonus = Math.max(G.emberSacBonus || 0, uv.sacBoost);
      G.effects.push({ type: 'flash', t: 0.3, ttl: 0.3 });
      banner('焰魂献祭！', 1);
      break;
    }
    // —— P2.5 Union 合体超随从大招（两 parent 大招连发）——
    default:
      if (s.key && s.key.indexOf('union_') === 0 && s.parentA && s.parentB) {
        // 临时伪装成 parent 调用 summonUlt
        const saveKey = s.key;
        s.parentA.x = s.x; s.parentA.y = s.y;
        s.parentB.x = s.x; s.parentB.y = s.y;
        summonUlt(s.parentA);
        summonUlt(s.parentB);
        s.key = saveKey;
        banner(ULT_DEFS[saveKey] ? ULT_DEFS[saveKey].name + '！' : '合体大招！', 1);
        break;
      }
      break;
  }
}
