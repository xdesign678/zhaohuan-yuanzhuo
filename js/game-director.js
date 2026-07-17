// ===================== 刷怪 =====================
function currentWave() {
  const waves = curStage().waves;
  let w = waves[0];
  for (const x of waves) { if (G.time >= x.t) w = x; else break; }
  return w;
}
function currentWaveIdx() {
  const waves = curStage().waves;
  let idx = 0;
  for (let i = 0; i < waves.length; i++) { if (G.time >= waves[i].t) idx = i; else break; }
  return idx;
}

function spawnPos() {
  const z = G.camera.zoom;
  const hw = VW / z / 2 + 30, hh = VH / z / 2 + 30;
  let x = 0, y = 0;
  for (let attempt = 0; attempt < 6; attempt++) {
    const side = (Math.random() * 4) | 0;
    if (side === 0) { x = G.camera.x + rand(-hw, hw); y = G.camera.y - hh; }
    else if (side === 1) { x = G.camera.x + rand(-hw, hw); y = G.camera.y + hh; }
    else if (side === 2) { x = G.camera.x - hw; y = G.camera.y + rand(-hh, hh); }
    else { x = G.camera.x + hw; y = G.camera.y + rand(-hh, hh); }
    if (!terrainBlocksSpawn(x, y)) return { x, y };
  }
  return { x, y };
}

// 刷怪点是否落在固体地形内（避免敌人卡进岩石）
function terrainBlocksSpawn(x, y) {
  if (!G.terrains || !G.terrains.length) return false;
  for (const t of G.terrains) {
    if (!t.def.solid) continue;
    const dx = x - t.x, dy = y - t.y, rr = t.def.r + 18;
    if (dx * dx + dy * dy < rr * rr) return true;
  }
  return false;
}

function spawnEnemy(type, opts = {}) {
  const def = ENEMY_DEFS[type];
  const mul = curStage().mul;
  const scale = hpScale(G.time) * mul.hp;
  const pos = opts.x !== undefined ? { x: opts.x, y: opts.y } : spawnPos();
  const hpMul = opts.mini ? 40 : opts.elite ? 14 : 1;
  // 无尽变异因子：敌人属性乘子（乘法叠加）
  let mutHp = 1, mutSpd = 1, mutDmg = 1;
  if (hasMutation('hardened')) mutHp *= 1.25;
  if (hasMutation('swift')) mutSpd *= 1.15;
  if (hasMutation('greed_curse')) mutDmg *= 1.15;
  // P4.0 诅咒：敌人 HP +15%/级
  const curseHp = 1 + (G.curseLevel || 0) * BALANCE.p4.curse.hpMulPerLvl;
  // P4.2 Hyper：敌人移速 +20%
  const hyperSpd = G.hyper ? BALANCE.p4.hyper.enemySpdMul : 1;
  const e = {
    type, def, x: pos.x, y: pos.y,
    hp: def.hp * scale * hpMul * mutHp * curseHp, maxhp: def.hp * scale * hpMul * mutHp * curseHp,
    spd: def.spd * mul.spd * (opts.mini ? 0.95 : opts.elite ? 0.85 : rand(0.9, 1.1)) * mutSpd * hyperSpd,
    dmg: def.dmg * mul.dmg * (opts.mini ? 2 : opts.elite ? 1.5 : 1) * mutDmg,
    xp: def.xp, r: def.r * (opts.mini ? 2.2 : opts.elite ? 1.6 : 1),
    elite: !!opts.elite, mini: !!opts.mini, boss: !!def.boss, ghost: !!def.ghost,
    flee: !!def.flee, fleeT: 0,
    sweep: opts.sweep || null,
    kbx: 0, kby: 0, jit: 0, frozen: 0, stunT: 0, bladeCd: 0, tauntT: 0, guardCd: 0,
    huntT: 0, charmT: 0, atkCd: 0,
    vulnT: 0, dotT: 0, dotDps: 0, dotTick: 0, dotKind: null, dotColor: '#fff', dotSrc: null,
    dead: false, gone: false,
    bob: Math.random() * Math.PI * 2, face: 1,
    // P4.5 护甲轴：10 分钟后新刷敌人获得随时间成长的护甲（Boss/mini 不吃）
    armor: 0,
  };
  // P4.5 护甲：非 Boss/mini 的敌人，10 分钟后随时间获得护甲
  // P5.3 armor_up 变异因子：护甲更早出现（提前到 5 分钟）且增长更快（×2）
  if (!e.boss && !e.mini) {
    const armorCfg = BALANCE.p4.armor;
    const armorStart = hasMutation('armor_up') ? armorCfg.startTime * 0.5 : armorCfg.startTime;
    const armorRate = hasMutation('armor_up') ? armorCfg.perMin * 2 : armorCfg.perMin;
    if (G.time > armorStart) {
      e.armor = Math.min(armorCfg.cap, (G.time - armorStart) / 60 * armorRate);
    }
  }
  // Boss 技能组初始化
  if (e.boss) {
    const set = BOSS_SKILL_SETS[type] || ['radial', 'summon', 'enrage'];
    e.skills = set.slice();
    e.skCd = {};
    for (const sk of e.skills) {
      if (sk === 'enrage') continue;
      e.skCd[sk] = rand(3, BOSS_SKILLS[sk].cd);
    }
    e.enraged = false;
    e.warns = [];
    e.charging = 0; e.chargeVx = 0; e.chargeVy = 0;
    // 记录基础速度，供阶段/狂暴使用绝对乘法（不叠加），并设 1.5x 硬上限
    e.baseSpd = e.spd;
    e.spdMul = 1;
  }
  // 精英词缀初始化：随机 1-2 个，深层关卡/无尽更易出 2 个
  if (e.elite) {
    const stageIdx = STAGE_ORDER.indexOf(G.stageKey);
    let twoChance = 0.2 + stageIdx * 0.08 + (G.endlessOn ? 0.15 : 0);
    if (hasMutation('elite_revolt')) twoChance = 1;        // 精英暴动：必出 2 词缀
    let affixCount = Math.random() < twoChance ? 2 : 1;
    if (hasMutation('affix_party')) affixCount += 1;        // 词缀狂欢：+1 词缀
    // P4.0 诅咒：3 级/5 级各 +1 精英词缀
    const curseAffix = BALANCE.p4.curse.eliteAffixBonus;
    for (const lvl in curseAffix) {
      if ((G.curseLevel || 0) >= parseInt(lvl)) affixCount += curseAffix[lvl];
    }
    const pool = ELITE_AFFIX_POOL.slice();
    e.affixes = [];
    for (let i = 0; i < affixCount && pool.length; i++) {
      const idx = (Math.random() * pool.length) | 0;
      e.affixes.push(pool.splice(idx, 1)[0]);
    }
    if (e.affixes.indexOf('swift') >= 0) e.spd *= 1.5;
    e.shieldT = 5; e.shieldHp = 0;
  }
  G.enemies.push(e);
  return e;
}

function triggerEvent(ev) {
  const p = G.player;
  if (ev.kind === 'ring') {
    banner(ev.msg, 1);
    const z = G.camera.zoom;
    const R = Math.max(VW, VH) / z / 2 + 40;
    for (let i = 0; i < ev.count; i++) {
      const a = i / ev.count * Math.PI * 2;
      spawnEnemy(ev.enemy, { x: p.x + Math.cos(a) * R, y: p.y + Math.sin(a) * R });
    }
  } else if (ev.kind === 'horde') {
    banner(ev.msg, 1);
    const z = G.camera.zoom;
    const hw = VW / z / 2 + 40;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x0 = G.camera.x - dir * hw;
    for (let i = 0; i < ev.count; i++) {
      spawnEnemy(ev.enemy, { x: x0 + rand(-30, 30), y: p.y + rand(-380, 380), sweep: { vx: dir * 60, vy: 0 } });
    }
  } else if (ev.kind === 'mini') {
    const e = spawnEnemy(ev.enemy, { mini: true });
    e.name = ev.name;
    banner('⚠ ' + ev.name + ' 出现！');
  }
}

function spawnBoss() {
  const b = curStage().boss;
  G.bossRef = spawnEnemy(b.type);
  G.bossRef.name = b.name;
  // P4.4 Boss 初始只激活前 2 个技能（不含 enrage），转阶段后逐步解锁
  G.bossRef.allSkills = G.bossRef.skills.slice();
  const activeSkills = G.bossRef.skills.filter(s => s !== 'enrage');
  G.bossRef.skills = activeSkills.slice(0, Math.min(2, activeSkills.length));
  // 把 enrage 放回去（被动触发不占主动槽位）
  if (G.bossRef.allSkills.indexOf('enrage') >= 0) G.bossRef.skills.push('enrage');
  G.bossRef.phaseInvuln = 0;
  const feel = BALANCE.p6?.feel;
  G.camZoom.value = feel?.bossZoomStart || 0.92;
  setCamZoom(1, feel?.bossZoomDuration || 1.2);
  G._bossEntrance = { startedAt: performance.now(), durationMs: 1200 };
  addTrauma(0.16);
  banner('⚠ ' + b.name + ' 现身 ⚠');
  if (typeof Sfx.bossIntro === 'function') Sfx.bossIntro();
  else Sfx.slam();
}

// P4.4 Boss 转阶段：切换技能组 + 全屏闪光 + 召唤一圈小怪 + 短暂无敌
function bossPhaseTransition(e, phase) {
  const cfg = BALANCE.p4.boss;
  // 全屏警示闪光
  G.effects.push({ type: 'flash', t: cfg.phaseFlashT, ttl: cfg.phaseFlashT });
  addTrauma(0.3);
  hitStop(0.08);
  // 短暂无敌
  e.phaseInvuln = cfg.phaseInvulnT;
  // 切换技能组：轮换技能顺序，解锁下一个技能
  if (e.allSkills) {
    const actives = e.allSkills.filter(s => s !== 'enrage');
    const currentActives = e.skills.filter(s => s !== 'enrage');
    // 找到还没激活的技能
    const unused = actives.filter(s => currentActives.indexOf(s) < 0);
    if (unused.length) {
      // 轮换：移除第一个主动技能，添加一个新技能
      e.skills = e.skills.filter(s => s !== currentActives[0]);
      e.skills.push(unused[0]);
    } else {
      // 全部技能都已激活：轮换顺序
      e.skills.push(e.skills.shift());
    }
    // 重置全部主动技能冷却，防止轮换回来的技能残留 ≤0 冷却导致转阶段瞬间连发
    for (const sk of e.skills) {
      if (sk === 'enrage') continue;
      e.skCd[sk] = rand(3, BOSS_SKILLS[sk].cd);
    }
  }
  // 召唤一圈小怪
  const adds = curStage().boss.adds;
  for (let i = 0; i < cfg.phaseAddsCount; i++) {
    const a = i / cfg.phaseAddsCount * Math.PI * 2;
    spawnEnemy(adds, { x: e.x + Math.cos(a) * 70, y: e.y + Math.sin(a) * 70 });
  }
  // 阶段强化
  if (phase === 2) {
    e.spdMul = Math.max(e.spdMul || 1, 1.3);
    e.spd = e.baseSpd * Math.min(e.spdMul, 1.5);
    e.dmg *= 1.2;
    banner('⚠ ' + (e.name || nameOf(e.type)) + ' 进入第二阶段！');
  } else {
    e.spdMul = Math.max(e.spdMul || 1, 1.5);
    e.spd = e.baseSpd * Math.min(e.spdMul, 1.8);
    e.dmg *= 1.3;
    banner('⚠ ' + (e.name || nameOf(e.type)) + ' 进入最终阶段！');
  }
}

// P4.1 死神生成：从屏幕外随机方位出现，追击玩家
function spawnReaper() {
  const z = G.camera.zoom;
  const hw = VW / z / 2 + 80, hh = VH / z / 2 + 80;
  const side = (Math.random() * 4) | 0;
  let x, y;
  if (side === 0) { x = G.camera.x + rand(-hw, hw); y = G.camera.y - hh; }
  else if (side === 1) { x = G.camera.x + rand(-hw, hw); y = G.camera.y + hh; }
  else if (side === 2) { x = G.camera.x - hw; y = G.camera.y + rand(-hh, hh); }
  else { x = G.camera.x + hw; y = G.camera.y + rand(-hh, hh); }
  G.reapers.push({ x, y, r: BALANCE.p4.reaper.r, bob: 0, dead: false });
  Sfx.boom();
}

// P4.1 死神覆盖层：选择离开（结算胜利）
function chooseDeathLeave() {
  // P5.1 金蛋：深渊档撤离时额外掉 1 颗（深渊是 30 分钟长线高难档）
  if (G.stageKey === 'abyss') {
    const axis = Save.addEgg();
    recomputeEggMul();
    if (axis === 'hp' && G._eggMul) { G.player.maxhp += BALANCE.p5.egg.axes.hp.per; G.player.hp += BALANCE.p5.egg.axes.hp.per; }
    const aDef = (typeof EGG_AXES !== 'undefined') ? EGG_AXES.find(a => a.key === axis) : null;
    banner('🥚 深渊撤离奖励！召唤师 ' + (aDef ? aDef.name : axis) + ' 永久 +1', 0);
  }
  G.state = 'playing';
  endRun(true);
}

// P4.1 死神覆盖层：选择继续搜刮
function chooseDeathContinue() {
  G.state = 'playing';
  G.winLocked = true;
  // 首只死神在 duration + 30 秒生成（即标准局 15:30）
  G.reaperTimer = BALANCE.p4.reaper.firstSpawnOffset;
  banner('继续搜刮！死神即将降临…', 1);
}

// P4.3 深渊远古宝匣：开局在距玩家 1500-2500 随机方位放 3 个
function spawnAncientChests() {
  const p = G.player;
  const cfg = BALANCE.p4.abyss;
  G.ancientChests = [];
  for (let i = 0; i < cfg.chestCount; i++) {
    const angle = (i / cfg.chestCount) * Math.PI * 2 + rand(-0.3, 0.3);
    const dist = rand(cfg.chestMinDist, cfg.chestMaxDist);
    G.ancientChests.push({
      x: p.x + Math.cos(angle) * dist,
      y: p.y + Math.sin(angle) * dist,
      opened: false,
      bob: Math.random() * Math.PI * 2,
    });
  }
}

// P4.3 远古宝匣开启：掉落 1 被动道具箱 + 1 堆金币 + 1 union_token
function openAncientChest(ch) {
  ch.opened = true;
  G.chestsOpened = (G.chestsOpened || 0) + 1;
  // 被动道具箱
  dropItem(ch.x, ch.y, 'chest');
  // 金币堆
  const goldAmt = Math.round(80 * goldMul());
  for (let i = 0; i < 5; i++) {
    dropItem(ch.x + rand(-20, 20), ch.y + rand(-20, 20), 'coin', Math.round(goldAmt / 5));
  }
  // union_token
  dropItem(ch.x + 15, ch.y, 'union_token');
  spawnPickupFlash(ch.x, ch.y);
  banner('远古宝匣开启！', 1);
  Sfx.chest();
}

// Boss 技能组：每帧 ticking，按冷却触发技能，预警到期执行效果
function bossSkillUpdate(e, dt) {
  if (!e.skills) return;
  const p = G.player;
  // 狂暴（被动触发：血量低于阈值时永久强化）
  if (e.skills.indexOf('enrage') >= 0 && !e.enraged && e.hp < e.maxhp * BOSS_SKILLS.enrage.trigger) {
    e.enraged = true;
    e.spdMul = Math.max(e.spdMul || 1, 1.4);
    e.spd = e.baseSpd * Math.min(e.spdMul, 1.5);
    e.dmg *= 1.3;
    banner('⚠ ' + (e.name || nameOf(e.type)) + ' 进入狂暴状态！', 1);
    addTrauma(0.2);
    G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.5, ttl: 0.5, r: 60, col: '255,80,40' });
  }
  // 预警 ticking：到期触发效果
  if (e.warns && e.warns.length) {
    for (const w of e.warns) {
      w.t -= dt;
      if (w.t <= 0 && !w.fired) {
        w.fired = true;
        if (w.kind === 'radial') {
          if (G.eprojectiles.length < 120) {
            const n = BOSS_SKILLS.radial.count;
            for (let i = 0; i < n; i++) {
              const a = i / n * Math.PI * 2 + w.angle;
              G.eprojectiles.push({ x: e.x, y: e.y, vx: Math.cos(a) * BOSS_SKILLS.radial.projSpd, vy: Math.sin(a) * BOSS_SKILLS.radial.projSpd, dmg: e.dmg * 0.6, life: 4, r: 5 });
            }
            triggerIllustratedAction(e, `enemy:${e.type}`, 'attack', 'start');
          }
          G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.3, ttl: 0.3, r: 30, col: '255,100,60' });
          Sfx.shoot();
        } else if (w.kind === 'bombard') {
          G.effects.push({ type: 'boom', x: w.x, y: w.y, t: 0.35, ttl: 0.35, r: BOSS_SKILLS.bombard.r });
          G.effects.push({ type: 'enova', x: w.x, y: w.y, t: 0.3, ttl: 0.3, r: BOSS_SKILLS.bombard.r + 6, col: '255,170,60' });
          if (dist2(p.x, p.y, w.x, w.y) < BOSS_SKILLS.bombard.r * BOSS_SKILLS.bombard.r) {
            damagePlayer(e.dmg * 0.8, e);
          }
          addTrauma(0.1);
          Sfx.boom();
        } else if (w.kind === 'charge') {
          e.charging = BOSS_SKILLS.charge.dashTime;
          const dx = w.tx - e.x, dy = w.ty - e.y, d = Math.hypot(dx, dy) || 1;
          e.chargeVx = dx / d * BOSS_SKILLS.charge.dashSpd;
          e.chargeVy = dy / d * BOSS_SKILLS.charge.dashSpd;
        }
      }
    }
    compactTimed(e.warns, -0.2);
  }
  // 冲锋中不触发新技能
  if (e.charging > 0) return;
  // 冷却递减 + 技能触发
  for (const sk of e.skills) {
    if (sk === 'enrage') continue;
    e.skCd[sk] -= dt;
    if (e.skCd[sk] <= 0) {
      e.skCd[sk] = BOSS_SKILLS[sk].cd;
      if (sk === 'radial') {
        e.warns.push({ kind: 'radial', t: BOSS_SKILLS.radial.telegraph, ttl: BOSS_SKILLS.radial.telegraph, angle: Math.random() * Math.PI * 2, fired: false });
      } else if (sk === 'charge') {
        e.warns.push({ kind: 'charge', t: BOSS_SKILLS.charge.telegraph, ttl: BOSS_SKILLS.charge.telegraph, tx: p.x, ty: p.y, fired: false });
      } else if (sk === 'summon') {
        if (G.enemies.length < 230) {
          const adds = curStage().boss.adds;
          for (let i = 0; i < BOSS_SKILLS.summon.count; i++) {
            const a = i / BOSS_SKILLS.summon.count * Math.PI * 2;
            spawnEnemy(adds, { x: e.x + Math.cos(a) * 60, y: e.y + Math.sin(a) * 60 });
          }
          G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.3, ttl: 0.3, r: 50, col: '180,150,255' });
          banner('⚠ ' + (e.name || nameOf(e.type)) + ' 召唤了援军！', 1);
        }
      } else if (sk === 'bombard') {
        for (let i = 0; i < BOSS_SKILLS.bombard.count; i++) {
          const a = Math.random() * Math.PI * 2, d = rand(40, 160);
          e.warns.push({ kind: 'bombard', x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d, t: BOSS_SKILLS.bombard.telegraph, ttl: BOSS_SKILLS.bombard.telegraph, fired: false });
        }
      }
    }
  }
}

// 在玩家附近随机生成一座祭坛（30% 为诅咒祭坛）
function spawnShrine() {
  const p = G.player;
  const a = Math.random() * Math.PI * 2, d = rand(90, 170);
  const cursed = Math.random() < 0.3;
  dropItem(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d, cursed ? 'cursedshrine' : 'shrine');
}

// 踩上祭坛触发增益；诅咒祭坛回报更大但永久提升刷怪速度
function triggerShrine(cursed) {
  const p = G.player;
  G.shrinesUsed = (G.shrinesUsed || 0) + 1;
  spawnPickupFlash(p.x, p.y);
  if (cursed) {
    G.curse++;
    G.rageT = Math.max(G.rageT, 40);
    p.hp = p.maxhp;
    p.shield = Math.max(p.shield, 30);
    const g = Math.round(60 * goldMul());
    G.goldRun += g; Save.addGold(g);
    banner('诅咒祭坛！力量涌入，但怪潮更汹涌了…');
    Sfx.evolve();
    addTrauma(0.25);
    hitStop(0.05);
    return;
  }
  const kinds = ['heal', 'rage', 'boom', 'gold', 'xp', 'magnet'];
  const k = kinds[(Math.random() * kinds.length) | 0];
  if (k === 'heal') { p.hp = p.maxhp; banner('祭坛：生命之泉！已回满', 1); Sfx.heal(); }
  else if (k === 'rage') { G.rageT = Math.max(G.rageT, 30); banner('祭坛：战意奔涌！伤害 +30%（30 秒）', 1); Sfx.evolve(); }
  else if (k === 'boom') { applyChoice({ kind: 'boom' }); banner('祭坛：震爆冲击！', 1); }
  else if (k === 'gold') { const g = Math.round(50 * goldMul()); G.goldRun += g; Save.addGold(g); banner('祭坛：黄金祝福 +' + g, 1); Sfx.coin(); }
  else if (k === 'xp') { gainXP(40); banner('祭坛：智慧涌泉！经验大涨', 1); Sfx.levelup(); }
  else { for (const g of G.gems) g.pull = true; for (const o of G.items) if (o.type === 'coin') o.pull = true; banner('祭坛：磁力共鸣！全图吸取', 1); Sfx.chest(); }
}

// ===================== 神秘商人 + 恶魔契约 =====================
// 在玩家附近生成神秘商人 NPC（类比 spawnShrine），停留一段时间后消失
function spawnMerchant() {
  const p = G.player;
  const a = Math.random() * Math.PI * 2, d = rand(100, 180);
  G.merchant = {
    x: p.x + Math.cos(a) * d,
    y: p.y + Math.sin(a) * d,
    ttl: MERCHANT_LIFETIME,
    goods: rollMerchantGoods(),
    pactId: rollMerchantPact(),
    bob: Math.random() * Math.PI * 2,
  };
  banner('神秘商人出现了！靠近他开启商店', 1);
  Sfx.chest();
}

// 生成 3~4 件随机商品
function rollMerchantGoods() {
  const pool = [
    { id: 'heal', name: '生命药水', icon: 'chicken', desc: '立即回复 50 点生命', price: 18, kind: 'mheal' },
    { id: 'fullheal', name: '圣洁之水', icon: 'heart', desc: '立即回满生命', price: 32, kind: 'mfullheal' },
    { id: 'rage', name: '血怒药剂', icon: 'icon_banner', desc: '随从伤害 +30%（30 秒）', price: 24, kind: 'mrage' },
    { id: 'maxhp', name: '生命护符', icon: 'icon_amulet', desc: '生命上限 +30 并回满', price: 30, kind: 'mmaxhp' },
    { id: 'shield', name: '护盾卷轴', icon: 'bomb', desc: '获得 45 点护盾', price: 20, kind: 'mshield' },
    { id: 'gold', name: '战利品袋', icon: 'coin', desc: '立即获得 60 金币', price: 12, kind: 'mgold' },
    { id: 'upgrade', name: '神秘卷轴', icon: 'gem', desc: '随机强化（稀有度以上）', price: 38, kind: 'mupgrade' },
    // P5.1 金蛋：天价 300 金出售 1 颗，随机 +1 召唤师属性
    { id: 'goldenegg', name: '🥚 金蛋', icon: 'icon_amulet', desc: '召唤师随机属性永久 +1（无上限）', price: BALANCE.p5.egg.merchantPrice, kind: 'mgoldenegg' },
  ];
  shuffle(pool);
  const n = Math.random() < 0.5 ? 4 : 3;
  return pool.slice(0, n);
}

// 随机选一个玩家尚未签订的契约
function rollMerchantPact() {
  const avail = PACT_DEFS.filter(p => !hasPact(p.id));
  if (!avail.length) return null;
  return avail[(Math.random() * avail.length) | 0].id;
}

// 花费本局金币（G.goldRun 与 Save.gold 保持同步）
function spendRunGold(v) {
  if (G.goldRun < v) return false;
  G.goldRun -= v;
  Save.addGold(-v);
  return true;
}

// 购买商人商品
function buyMerchantGood(idx) {
  const m = G.merchant;
  if (!m || !m.goods[idx]) return;
  const g = m.goods[idx];
  if (g.sold) return;
  if (!spendRunGold(g.price)) { banner('金币不足！', 1); Sfx.click(); return; }
  g.sold = true;
  const p = G.player;
  Sfx.coin();
  switch (g.kind) {
    case 'mheal':
      p.hp = Math.min(p.maxhp, p.hp + 50);
      Sfx.heal();
      break;
    case 'mfullheal':
      p.hp = p.maxhp;
      Sfx.heal();
      break;
    case 'mrage':
      G.rageT = Math.max(G.rageT, 30);
      Sfx.evolve();
      break;
    case 'mmaxhp':
      p.maxhp += 30; p.hp = p.maxhp;
      Sfx.heal();
      break;
    case 'mshield':
      p.shield = Math.max(p.shield, 45);
      break;
    case 'mgold': {
      const gv = Math.round(60 * goldMul());
      G.goldRun += gv; Save.addGold(gv);
      Sfx.coin();
      break;
    }
    case 'mupgrade':
      applyMerchantUpgrade();
      break;
    case 'mgoldenegg': {
      // P5.1 金蛋购买：随机 +1 召唤师属性，永久生效
      const axis = Save.addEgg();
      recomputeEggMul();
      if (axis === 'hp' && G._eggMul) { p.maxhp += BALANCE.p5.egg.axes.hp.per; p.hp += BALANCE.p5.egg.axes.hp.per; }
      const aDef = (typeof EGG_AXES !== 'undefined') ? EGG_AXES.find(a => a.key === axis) : null;
      banner('🥚 金蛋！召唤师 ' + (aDef ? aDef.name : axis) + ' 永久提升！', 0);
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
      break;
    }
  }
  banner('购入：' + g.name, 1);
  UI.showMerchant();
}

// 神秘卷轴：随机强化，稀有度以上
function applyMerchantUpgrade() {
  const pool = [];
  for (const s of G.summons) if (s.lvl < SUMMON_MAX_LV) pool.push({ kind: 'sup', key: s.key });
  for (const key in PASSIVE_DEFS) {
    const lv = plv(key);
    if (lv > 0 && lv < PASSIVE_DEFS[key].max) pool.push({ kind: 'pup', key });
  }
  if (!pool.length) { // 无可升级项时退化为满血+护盾
    G.player.hp = G.player.maxhp;
    G.player.shield = Math.max(G.player.shield, 30);
    banner('神秘之力：回满生命并加护盾！', 1);
    Sfx.evolve();
    return;
  }
  const opt = pool[(Math.random() * pool.length) | 0];
  // 强制稀有度以上：rare 50% / epic 35% / legendary 15%
  const rr = Math.random();
  const rar = rr < 0.5 ? RARITY_DEFS.rare : rr < 0.85 ? RARITY_DEFS.epic : RARITY_DEFS.legendary;
  opt.rarity = rar; opt.rmul = rar.mul;
  applyChoice(opt);
  G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.6, ttl: 0.6 });
  Sfx.evolve();
}

// 签订恶魔契约（增益与代价在相关公式中实际生效）
function applyPact(pactId) {
  if (hasPact(pactId)) return;
  const def = PACT_DEFS.find(p => p.id === pactId);
  if (!def) return;
  G.pacts.push(pactId);
  const p = G.player;
  // 立即生效的代价（P2.9 迅捷契约奥义卡：代价 -50%）
  const sp = hasArcana('swift_pact') ? 0.5 : 1;
  if (pactId === 'pact_power') {
    p.maxhp = Math.round(p.maxhp * (1 - 0.25 * sp));
    p.hp = Math.min(p.hp, p.maxhp);
  }
  G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8, col: '255,80,80' });
  addTrauma(0.2);
  hitStop(0.04);
  banner('签订' + def.name + '！' + def.boon + ' / ' + def.cost, 0);
  Sfx.evolve();
  // 标记已用，刷新 UI
  if (G.merchant) G.merchant.pactId = null;
  UI.showMerchant();
}

// 打开商店（暂停游戏）
function openMerchant() {
  if (!G.merchant) return;
  G.state = 'merchant';
  Sfx.chest();
  UI.showMerchant();
}

// 关闭商店（恢复游戏）
function closeMerchant() {
  document.getElementById('merchantov').classList.add('hidden');
  if (G.state === 'merchant') G.state = 'playing';
  // 离开即让商人消失（避免反复触发）
  G.merchant = null;
}

// ===================== 无尽模式变异因子 =====================
// 随机叠加一个本局永久变异因子（仅无尽模式，从可用池中不重复抽取）
function addMutation() {
  if (!MUTATION_DEFS || !MUTATION_DEFS.length) return;
  const avail = MUTATION_DEFS.filter(m => !hasMutation(m.id));
  if (!avail.length) return;
  const def = avail[(Math.random() * avail.length) | 0];
  G.mutations.push(def.id);
  banner('⚠ 变异因子：' + def.name + '！' + def.desc);
  Sfx.evolve();
  addTrauma(0.2);
  G.effects.push({ type: 'enova', x: G.player.x, y: G.player.y, t: 0.6, ttl: 0.6, r: 80, col: '255,100,160' });
  // 熔岩之地：立即在玩家外围额外生成岩浆地形（复用 W2 地形系统）
  if (def.id === 'lavaland') spawnExtraLava();
  UI.updateMutationBar();
}

// P5.3 因子三选一：玩家主动挑一个变异因子（借鉴 20MTD Darkness）
function showMutationPick() {
  if (!MUTATION_DEFS || !MUTATION_DEFS.length) return;
  const avail = MUTATION_DEFS.filter(m => !hasMutation(m.id));
  if (!avail.length) return;
  shuffle(avail);
  const opts = avail.slice(0, 3);
  G.state = 'mutationpick';
  UI.showMutationPick(opts);
}

// P5.3 玩家选定的变异因子应用
function pickMutation(id) {
  const def = MUTATION_DEFS.find(m => m.id === id);
  if (!def || hasMutation(id)) {
    // 已拥有或无效 → 回退随机
    addMutation();
  } else {
    G.mutations.push(def.id);
    banner('⚠ 变异因子：' + def.name + '！' + def.desc);
    Sfx.evolve();
    addTrauma(0.2);
    G.effects.push({ type: 'enova', x: G.player.x, y: G.player.y, t: 0.6, ttl: 0.6, r: 80, col: '255,100,160' });
    if (def.id === 'lavaland') spawnExtraLava();
    UI.updateMutationBar();
  }
  UI.hideMutationPick();
  if (G.state === 'mutationpick') G.state = 'playing';
}

// 额外生成几片岩浆地形（避开起点与已有元素）
function spawnExtraLava() {
  if (!TERRAIN_TYPES || !TERRAIN_TYPES.lava) return;
  const p = G.player;
  const def = TERRAIN_TYPES.lava;
  let placed = 0;
  for (let i = 0; i < 3; i++) {
    let ok = false;
    for (let attempt = 0; attempt < 30; attempt++) {
      const a = Math.random() * Math.PI * 2, d = rand(180, 520);
      const x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d;
      if (terrainOverlap(x, y, def.r + 50)) continue;
      G.terrains.push({ type: 'lava', def, x, y, r: def.r, pairId: 0, cd: 0, bob: Math.random() * Math.PI * 2 });
      ok = true;
      break;
    }
    if (ok) placed++;
  }
  // 全部尝试失败：用 banner 提示，避免变异因子「熔岩之地」静默无效果
  if (placed === 0) banner('地形过于拥挤，熔岩未能涌出', 1);
}

// 2.5 分钟后，普通刷怪有一定概率替换为行为型敌人，增加战斗变数
function pickSpawnType(w) {
  if (G.time > 150) {
    const r = Math.random();
    if (r < 0.10) return 'archer';
    if (r < 0.17) return 'bomber';
    if (r < 0.24) return 'splitter';
  }
  return w.types[(Math.random() * w.types.length) | 0];
}

function updateSpawns(dt) {
  if (G.bench && G.bench.lockEnemies) {
    G.spawnAcc = 0;
    return;
  }
  const stage = curStage();
  // 最终狂暴期：狂暴时间起刷怪压力陡增（per-stage: duration-180）
  if (!G.frenzyOn && G.time >= stageFrenzyTime()) {
    G.frenzyOn = true;
    banner('⚠ 最终狂暴！怪物倾巢而出 ⚠');
  }
  const w = currentWave();
  let rate = w.rate * (1 + G.time / 600 * 0.5) * (G.frenzyOn ? 1.35 : 1) * (1 + G.curse * BALANCE.p4.curse.spawnMulPerLvl);
  if (G.hyper) rate *= BALANCE.p4.hyper.spawnMul;       // P4.2 Hyper：刷怪率 +40%
  if (G.endlessOn) rate *= 1 + (G.time - stageDuration()) / 120 * 0.25;
  if (hasMutation('frenzy')) rate *= 1.3;
  G.spawnAcc += rate * dt;
  while (G.spawnAcc >= 1) {
    G.spawnAcc -= 1;
    if (G.enemies.length < 240) {
      spawnEnemy(pickSpawnType(w));
    }
  }
  G.eliteTimer -= dt;
  if (G.eliteTimer <= 0) {
    G.eliteTimer = G.endlessOn ? 45 : G.frenzyOn ? ELITE_INTERVAL_FRENZY : ELITE_INTERVAL;
    if (hasMutation('elite_revolt')) G.eliteTimer *= 0.5;
    const e = spawnEnemy(w.types[w.types.length - 1], { elite: true });
    banner('精英 ' + nameOf(e.type) + ' 出现了！', 1);
  }
  // 财宝哥布林：定时尝试刷一只
  G.goblinTimer -= dt;
  if (G.goblinTimer <= 0) {
    G.goblinTimer = GOBLIN_INTERVAL + rand(-12, 12);
    if (G.enemies.length < 240) {
      spawnEnemy('goblin');
      banner('财宝哥布林出现，追上它！', 1);
      Sfx.coin();
    }
  }
  // 增益祭坛 / 诅咒祭坛：定时在玩家附近生成
  G.shrineTimer -= dt;
  if (G.shrineTimer <= 0) {
    G.shrineTimer = SHRINE_INTERVAL + rand(-10, 10);
    spawnShrine();
  }
  // 神秘商人：定时在玩家附近生成（不与已有商人重叠）
  G.merchantTimer -= dt;
  if (G.merchantTimer <= 0 && !G.merchant) {
    G.merchantTimer = MERCHANT_INTERVAL + rand(-20, 20);
    spawnMerchant();
  }
  // P3.1 隐藏随从：3 分钟后在特定关卡出现可驯服的神秘灵体（宝可梦式偶遇）
  if (!G.tameSpawned && G.time >= 180) {
    G.tameSpawned = true;
    const tameKey = (G.stageKey === 'graveyard' || G.stageKey === 'void') ? 'deathcleric'
                  : (G.stageKey === 'lava') ? 'emberbound' : null;
    if (tameKey && !Save.hasStarter(tameKey) && SUMMON_DEFS[tameKey]) {
      const ta = Math.random() * Math.PI * 2, td = 500 + Math.random() * 150;
      G.tameSpirit = { key: tameKey, x: G.player.x + Math.cos(ta) * td, y: G.player.y + Math.sin(ta) * td, bob: Math.random() * 6 };
    }
  }
  // 狂热契约：波次升级时最大生命 -1%
  const widx = currentWaveIdx();
  if (widx !== G.lastWaveIdx) {
    G.lastWaveIdx = widx;
    if (hasPact('pact_frenzy')) {
      const p = G.player;
      const sp = hasArcana('swift_pact') ? 0.5 : 1;
      p.maxhp = Math.max(1, Math.round(p.maxhp * (1 - 0.01 * sp)));
      p.hp = Math.min(p.hp, p.maxhp);
    }
  }
  const events = stage.events;
  while (G.eventIdx < events.length && G.time >= events[G.eventIdx].t) {
    triggerEvent(events[G.eventIdx++]);
  }
  if (!G.bossSpawned && G.time >= stageBossTime()) {
    G.bossSpawned = true;
    spawnBoss();
  }
  // P2.9 奥义卡：开局选 1 + 第 6/11 分钟发光精英掉"奥义卡箱"各选 1
  if (FEATURES.arcana && G.state === 'playing') {
    if (G.arcanaPickShown === 0 && G.time > 2) {
      G.arcanaPickShown = 1;
      showArcanaPick();
    }
    while (G.arcanaDropIdx < ARCANUM_DROP_TIMES.length && G.time >= ARCANUM_DROP_TIMES[G.arcanaDropIdx]) {
      G.arcanaDropIdx++;
      if (G.arcana.length < ARCANUM_MAX_PER_RUN) {
        showArcanaPick();
        break;
      }
    }
  }
  // 无尽模式：事件与 Boss 周期性重现
  if (G.endlessOn) {
    G.endlessEventT -= dt;
    if (G.endlessEventT <= 0) {
      G.endlessEventT = ENDLESS_EVENT_INTERVAL;
      triggerEvent(events[(Math.random() * events.length) | 0]);
    }
    if (!G.bossRef) {
      G.endlessBossT -= dt;
      if (G.endlessBossT <= 0) {
        // P5.3 boss_rush 变异因子：Boss 周期缩短一半
        G.endlessBossT = ENDLESS_BOSS_INTERVAL * (hasMutation('boss_rush') ? 0.5 : 1);
        spawnBoss();
      }
    }
  }
}
function nameOf(type) {
  const def = ENEMY_DEFS[type];
  return (def && def.name) || type;
}

// ===================== 经验 / 升级 / 宝箱 =====================
function gainXP(v) {
  G.xp += v * xpMul();
  while (G.xp >= xpNeed(G.level)) {
    G.xp -= xpNeed(G.level);
    G.level++;
    G.pendingLv++;
  }
}

function optSig(o) { return o.kind + ':' + (o.key || ''); }

// 按权重随机滚动一个稀有度；玩家等级与关卡序号越高，rare+ 权重缓慢增长（运气成长）。
function rollRarity() {
  const stageIdx = STAGE_ORDER.indexOf(G.stageKey);
  const baseLuck = (G.level || 1) + (stageIdx > 0 ? stageIdx * 2 : 0);
  const luck = baseLuck + (G.luck || 0);    // P2.10：运气轴加成
  const RL = BALANCE.rarityLuck;
  const w = {
    common:    RARITY_DEFS.common.weight    - luck * RL.commonDec,
    rare:      RARITY_DEFS.rare.weight      + luck * RL.rareInc,
    epic:      RARITY_DEFS.epic.weight      + luck * RL.epicInc,
    legendary: RARITY_DEFS.legendary.weight + luck * RL.legendaryInc,
  };
  let total = 0;
  for (const k of RARITY_ORDER) total += Math.max(1, w[k]);
  let r = Math.random() * total;
  for (const k of RARITY_ORDER) { r -= Math.max(1, w[k]); if (r <= 0) return RARITY_DEFS[k]; }
  return RARITY_DEFS.common;
}

// 数值型升级种类：这些选项会滚动稀有度并缩放数值；其余(进化/新随从/新被动/血怒)保持原样。
const RARITY_NUMERIC_KINDS = { sup: 1, pup: 1, heal: 1, gold: 1, boom: 1, xp: 1 };

function buildOptions() {
  const UW = BALANCE.upgradeWeight.bias;
  const pool = [];
  for (const s of G.summons) {
    if (s.lvl < SUMMON_MAX_LV) {
      pool.push({ kind: 'sup', key: s.key, w: 10 * UW });  // P2.10：升级类加权
    } else if (!s.evolved && evoPairOk(s) && !G.pendingEvos.some(pe => pe.key === s.key)) {
      pool.push({ kind: 'evolve', key: s.key, w: 16 * UW });
    }
  }
  if (usedSlots() < G.maxSlots) {
    for (const key in SUMMON_DEFS) {
      if (!Unlocks.contentAvailable('summon', key)) continue;   // P1：未解锁随从不出现在升级池
      // P5.4 冒险模式 onlyClans/forbiddenClans 过滤
      if (G.adventure && G.adventure.rules) {
        const d = SUMMON_DEFS[key];
        if (G.adventure.rules.onlyClans && G.adventure.rules.onlyClans.indexOf(d.clan) < 0) continue;
        if (G.adventure.rules.forbiddenClans && G.adventure.rules.forbiddenClans.indexOf(d.clan) >= 0) continue;
      }
      if (!getSummon(key)) pool.push({ kind: 'snew', key, w: 8 }); // P2.10：新项保持原 w
    }
  }
  const pCount = Object.keys(G.passives).length;
  for (const key in PASSIVE_DEFS) {
    const lv = plv(key);
    if (lv > 0 && lv < PASSIVE_DEFS[key].max) pool.push({ kind: 'pup', key, w: 7 * UW });  // P2.10：升级类加权
    else if (lv === 0 && pCount < MAX_PASSIVE_SLOTS) pool.push({ kind: 'pnew', key, w: 6 });
  }
  // P2.8：数量 vs 质量取舍轴——互斥三选一，高档稀有度，未选过时才出现
  if (!G.tradeoffPicked) {
    pool.push({ kind: 'tradeoff', key: 'legion', w: 5, rarity: RARITY_DEFS.epic });
    if (G.summons.length > BALANCE.tradeoff.eliteMinSlots || G.maxSlots > BALANCE.tradeoff.eliteMinSlots) {
      pool.push({ kind: 'tradeoff', key: 'elite', w: 5, rarity: RARITY_DEFS.epic });
    }
    if (G.summons.length > 1) {
      pool.push({ kind: 'tradeoff', key: 'solo', w: 5, rarity: RARITY_DEFS.legendary });
    }
  }
  // P5.2 Limit Break：突破石解锁后，满级随从可继续出"突破升级"卡
  // 已进化或无法进化（无配对被动）的满级随从才出突破卡，避免与进化卡冲突
  if (hasLimitBreak()) {
    for (const s of G.summons) {
      if (s.lvl >= SUMMON_MAX_LV && (s.evolved || !evoPairOk(s))) {
        pool.push({ kind: 'lbreak', key: s.key, w: BALANCE.p5.lb.breakWeight });
      }
    }
  }
  // 过滤本局已封禁的选项（全被封禁则回退到完整池，避免无选项）
  const banned = G.banned || new Set();
  let avail = pool.filter(o => !banned.has(optSig(o)));
  if (!avail.length) avail = pool;
  // P2.10 全满级判定：当 pool 里没有升级/新项/取舍类/突破选项时，变为纯供给
  const hasProgression = pool.some(o => ['sup', 'pup', 'evolve', 'snew', 'pnew', 'tradeoff', 'lbreak'].indexOf(o.kind) >= 0);
  const picks = [];
  if (!hasProgression) {
    // 全满级：纯供给选项，金币数额提升
    const supply = [
      { kind: 'heal' },
      { kind: 'gold', boosted: true },
      { kind: 'chestvoucher' },
      { kind: 'rage' },
      { kind: 'xp' },
    ];
    shuffle(supply);
    for (const s of supply) {
      if (picks.length >= 3) break;
      picks.push(s);
    }
  } else {
    while (picks.length < 3 && avail.length > 0) {
      let total = 0;
      for (const o of avail) total += o.w;
      let r = Math.random() * total, idx = 0;
      for (let i = 0; i < avail.length; i++) { r -= avail[i].w; if (r <= 0) { idx = i; break; } }
      picks.push(avail.splice(idx, 1)[0]);
    }
    // 不足 3 个时用补给选项补齐
    if (picks.length < 3) {
      const supply = [{ kind: 'heal' }, { kind: 'gold' }, { kind: 'rage' }, { kind: 'boom' }, { kind: 'xp' }];
      shuffle(supply);
      for (const s of supply) {
        if (picks.length >= 3) break;
        if (!picks.some(p => p.kind === s.kind)) picks.push(s);
      }
    }
  }
  // 为数值型选项随机赋予稀有度（进化/新随从/新被动/血怒保持原有金色或普通样式）
  for (const p of picks) {
    if (RARITY_NUMERIC_KINDS[p.kind]) {
      const rar = rollRarity();
      p.rarity = rar;
      p.rmul = rar.mul;
    }
  }
  return picks;
}

// ---------- P2.9 奥义卡选择 ----------
// 从未选过的卡中随机抽 3 张供玩家选择
function arcanaOptions() {
  const avail = ARCANUM_ORDER.filter(id => G.arcana.indexOf(id) < 0);
  shuffle(avail);
  return avail.slice(0, 3);
}
function showArcanaPick() {
  if (!FEATURES.arcana) return;
  if (G.arcana.length >= ARCANUM_MAX_PER_RUN) return;
  const opts = arcanaOptions();
  if (!opts.length) return;
  G.state = 'levelup';  // 复用暂停态防止战斗继续
  UI.showArcanaPick(opts);
}
function applyArcana(id) {
  if (G.arcana.indexOf(id) < 0) {
    G.arcana.push(id);
    const def = ARCANUM_DEFS[id];
    banner('奥义：' + def.name + '！', 1);
    Sfx.evolve();
    G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.8, ttl: 0.8 });
    UI.updateArcanaBar();
    // P2.9 过载：选中立即生效充能上限，补齐额外充能，避免延迟一个周期
    if (id === 'overcharge') { G.spellMaxCharges = 2; G.spellCharges = Math.max(G.spellCharges, 2); }
  }
  // 关闭弹窗，恢复战斗
  UI.hideArcanaPick();
  G.state = 'playing';
}

function applyChoice(opt) {
  const rmul = opt.rmul || 1;
  switch (opt.kind) {
    case 'snew':
      {
        const summon = new SUMMON_CLASSES[opt.key]();
        G.summons.push(summon);
        prepareIllustratedSummon(summon);
        if (summon.units) {
          for (const unit of summon.units) spawnSmokeFx(unit.x, unit.y, 0.8);
        } else if (summon.x !== undefined && summon.y !== undefined) {
          spawnSmokeFx(summon.x, summon.y, 0.9);
        }
      }
      Save.unlockStarter(opt.key);
      banner(SUMMON_DEFS[opt.key].name + ' 加入战斗！', 1);
      break;
    case 'sup': {
      const s = getSummon(opt.key);
      s.lvl++;
      // 稀有度伤害加成：按 RARITY_SUP_SHARE 比例累加进该随从，多次升级温和叠加
      s.rDmg = (s.rDmg || 1) + (rmul - 1) * RARITY_SUP_SHARE;
      const d = SUMMON_DEFS[opt.key];
      if (s.lvl >= SUMMON_MAX_LV && !s.evolved && plv(d.pair) === 0) {
        banner(d.name + ' 已满级！获得【' + PASSIVE_DEFS[d.pair].name + '】后可进化', 1);
      }
      break;
    }
    case 'evolve': {
      const s = getSummon(opt.key);
      if (FEATURES.branchEvo) {
        // P2.4：分支进化开启时不立即进化，排队等待进化二选一弹窗
        G.pendingEvos.push({ key: opt.key });
      } else {
        s.evolved = true;
        s.evoForm = 'a';
        if (opt.key === 'butterfly') G.reviveReady = true;
        Save.unlockCodex(opt.key);
        banner('进化！' + SUMMON_DEFS[opt.key].evoName + ' 降临！');
        Sfx.evolve();
        G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.8, ttl: 0.8 });
      }
      break;
    }
    case 'pnew':
    case 'pup':
      G.passives[opt.key] = plv(opt.key) + 1;
      if (opt.key === 'amulet') {
        const hp = Math.round(25 * rmul);
        G.player.maxhp += hp; G.player.hp += hp;
      } else {
        // 其余数值型被动：把稀有度倍率折算成等效力度的永久加成，叠入对应全局倍率
        G.rnBonus = G.rnBonus || {};
        G.rnBonus[opt.key] = (G.rnBonus[opt.key] || 0) + (rmul - 1);
      }
      break;
    case 'heal':
      G.player.hp = Math.min(G.player.maxhp, G.player.hp + Math.round(40 * rmul));
      Sfx.heal();
      break;
    case 'xp':
      gainXP(Math.round(15 * rmul));
      break;
    case 'gold': {
      const boost = opt.boosted ? BALANCE.supplyGoldBoost : 1;  // P2.10：全满级供给金币提升
      const g = Math.round(30 * rmul * boost * goldMul());
      G.goldRun += g; Save.addGold(g);
      Sfx.coin();
      break;
    }
    case 'chestvoucher':   // P2.10：宝箱券——立即开一个宝箱
      UI.showChest(openChest());
      Sfx.chest();
      break;
    case 'rage':
      G.rageT = 30;
      banner('血怒觉醒！随从伤害 +30%（30 秒）', 1);
      Sfx.evolve();
      break;
    case 'boom':
      G.effects.push({ type: 'flash', t: 0.35, ttl: 0.35 });
      addTrauma(0.3);
      hitStop(0.05);
      Grid.query(G.player.x, G.player.y, 380, e => damageEnemy(e, 180 * rmul * G.dmgMulV, 0, 0, '#ffd866', 'bomb'));
      Sfx.boom();
      break;
    case 'tradeoff':
      applyTradeoff(opt.key);
      break;
    case 'lbreak': {
      // P5.2 Limit Break：满级随从突破 +1 层（局内有效，不持久化）
      const s = getSummon(opt.key);
      if (s) {
        s.lbLvl = (s.lbLvl || 0) + 1;
        const role = SUMMON_DEFS[opt.key].role;
        const lbDef = LIMIT_BREAK_DEFS[role] || LIMIT_BREAK_DEFS.vanguard;
        const isMilestone = (s.lbLvl % BALANCE.p5.lb.milestoneInterval) === 0;
        banner(SUMMON_DEFS[opt.key].name + ' 突破 +' + s.lbLvl + '！' + lbDef.desc + (isMilestone ? ' ★里程碑强化' : ''), 1);
        Sfx.evolve();
        G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.6, ttl: 0.6 });
      }
      break;
    }
  }
  UI.updateSummonBar();
}

// 开宝箱：自动获得 1~3 个强化（满级+持有被动时必出进化）+ 金币
function openChest() {
  const opts = [];
  for (const s of G.summons) {
    if (s.lvl >= SUMMON_MAX_LV && !s.evolved && evoPairOk(s) && !G.pendingEvos.some(pe => pe.key === s.key)) {
      opts.push({ kind: 'evolve', key: s.key });
      break;
    }
  }
  let n;
  if (opts.length) n = Math.random() < 0.35 ? 2 : 1;
  else { const r = Math.random(); n = r < 0.1 ? 3 : r < 0.45 ? 2 : 1; }
  const pool = [];
  for (const s of G.summons) if (s.lvl < SUMMON_MAX_LV) pool.push({ kind: 'sup', key: s.key });
  for (const key in PASSIVE_DEFS) {
    const lv = plv(key);
    if (lv > 0 && lv < PASSIVE_DEFS[key].max) pool.push({ kind: 'pup', key });
  }
  shuffle(pool);
  while (opts.length < n && pool.length) opts.push(pool.pop());
  const infos = opts.map(o => UI.optionInfo(o));
  opts.forEach(applyChoice);
  const gold = Math.round((12 + n * 14 + Math.random() * 12) * goldMul());
  G.goldRun += gold;
  Save.addGold(gold);
  return { infos, gold };
}

// ===================== 关卡地形 =====================
// 在玩家起点（0,0）外围环形撒布地形，避开起点 ~150px 与已有元素重叠。
// 4 种类型：岩石障碍(固体阻挡) / 岩浆池(持续伤害) / 减速泥沼(减速) / 传送门(成对互传)
function generateTerrain() {
  G.terrains = [];
  const cfg = STAGE_TERRAIN[G.stageKey];
  if (!cfg) return;
  const SPAWN_CLEAR = 150, ARENA = 760, MIN_GAP = 60;
  const place = (type, pairId) => {
    const def = TERRAIN_TYPES[type];
    for (let attempt = 0; attempt < 40; attempt++) {
      const a = Math.random() * Math.PI * 2, d = rand(SPAWN_CLEAR + 30, ARENA);
      const x = Math.cos(a) * d, y = Math.sin(a) * d;
      if (terrainOverlap(x, y, def.r + MIN_GAP)) continue;
      G.terrains.push({ type, def, x, y, r: def.r, pairId: pairId || 0, cd: 0, bob: Math.random() * Math.PI * 2 });
      return true;
    }
    return false;
  };
  for (const type in cfg) {
    const n = cfg[type];
    if (type === 'portal') {
      // 每对：放两个传送门，互为出口
      for (let i = 0; i < n; i++) { const pid = i + 1; place('portal', pid) && place('portal', pid); }
    } else {
      for (let i = 0; i < n; i++) place(type);
    }
  }
}
function terrainOverlap(x, y, rr) {
  for (const t of G.terrains) {
    const dx = t.x - x, dy = t.y - y, mn = t.r + rr;
    if (dx * dx + dy * dy < mn * mn) return true;
  }
  return false;
}

// 某点地形减速倍率（泥沼）：1=正常，<1=减速
function terrainSlowAt(x, y) {
  let mul = 1;
  for (const t of G.terrains) {
    if (!t.def.slow) continue;
    if (dist2(x, y, t.x, t.y) < t.r * t.r) mul = Math.min(mul, 1 - t.def.slow);
  }
  return mul;
}

// 把实体推出固体地形（岩石）—— 简单圆-圆推挤
function pushOutTerrain(e, er) {
  for (const t of G.terrains) {
    if (!t.def.solid) continue;
    const dx = e.x - t.x, dy = e.y - t.y, rr = t.r + er;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr) {
      if (d2 > 0.0001) {
        const d = Math.sqrt(d2);
        e.x = t.x + dx / d * rr; e.y = t.y + dy / d * rr;
      } else {
        e.x = t.x + rr;   // 恰在圆心，向 +x 推出
      }
    }
  }
}

// 地形危险效果：岩浆持续伤害（按 tick）+ 传送门互传
function terrainHazardPass(e, dt, isPlayer) {
  if (!G.terrains.length) return;
  // 岩浆：累积 0.5s 一跳，避免每帧飘字/音效刷屏（仅持续伤害地形；虚空裂隙走脉冲逻辑）
  let lavaDps = 0;
  for (const t of G.terrains) {
    if (!t.def.dmg || t.def.pulse) continue;
    if (dist2(e.x, e.y, t.x, t.y) < t.r * t.r) lavaDps += t.def.dmg;
  }
  if (lavaDps > 0) {
    e.terrainTick = (e.terrainTick || 0) + dt;
    if (e.terrainTick >= 0.5) {
      e.terrainTick = 0;
      const dmg = lavaDps * 0.5;
      if (isPlayer) {
        // 统一走 damagePlayer：护盾/契约/天使守护/大天使复活等保护全部生效
        if (e.iframes <= 0) {
          pushText(e.x, e.y - 16, '-' + Math.round(dmg), 0.5, 0.5, '#ff7030', 6);
          damagePlayer(dmg, null);
        }
      } else {
        damageEnemy(e, dmg, 0, 0, '#ff7030', 'terrain', true, 'dot');
      }
    }
  } else {
    e.terrainTick = 0;
  }
  // 流沙：向心牵引（玩家与敌人都受影响）
  for (const t of G.terrains) {
    if (!t.def.pull) continue;
    if (dist2(e.x, e.y, t.x, t.y) < t.r * t.r) {
      const d = Math.sqrt(dist2(e.x, e.y, t.x, t.y)) || 1;
      e.x += (t.x - e.x) / d * t.def.pull * dt;
      e.y += (t.y - e.y) / d * t.def.pull * dt;
    }
  }
  // 传送门：踏入一个门，传送到同 pairId 的另一个门（双方进入冷却）
  for (const t of G.terrains) {
    if (!t.def.portal || t.cd > 0) continue;
    if (dist2(e.x, e.y, t.x, t.y) < (t.r * 0.6) * (t.r * 0.6)) {
      const dest = G.terrains.find(o => o !== t && o.pairId === t.pairId);
      if (dest) {
        e.x = dest.x; e.y = dest.y;
        // 落点立即推出固体地形，避免卡进岩石/墓碑
        pushOutTerrain(e, isPlayer ? 8 : e.r);
        t.cd = 1.2; dest.cd = 1.2;
        G.effects.push({ type: 'enova', x: t.x, y: t.y, t: 0.4, ttl: 0.4, r: t.r, col: '159,110,255' });
        G.effects.push({ type: 'enova', x: dest.x, y: dest.y, t: 0.4, ttl: 0.4, r: dest.r, col: '159,110,255' });
        if (isPlayer) Sfx.zap();
      }
      break;
    }
  }
}

