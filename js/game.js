// ===================== 核心玩法 =====================
let canvas, ctx, VW = 0, VH = 0, DPR = 1;

const G = {
  state: 'menu', // menu | playing | levelup | chest | paused | over | win
  time: 0, kills: 0, goldRun: 0,
  player: null,
  enemies: [], summons: [], projectiles: [], flames: [], gems: [], items: [],
  effects: [], texts: [], trails: [],
  camera: { x: 0, y: 0, zoom: 1 },
  passives: {},
  xp: 0, level: 1, pendingLv: 0,
  spawnAcc: 0, eliteTimer: ELITE_INTERVAL, bossSpawned: false, bossRef: null,
  eventIdx: 0, mileIdx: 0,
  slowZones: [], golemPos: null, golemVuln: false, pools: [],
  auraAtk: 1, dmgMulV: 1, atkMulV: 1,
  dmgStats: {}, killStats: {},
  skillQueue: [], comboSet: new Set(), charmSeen: false, masteryUps: [],
  pendingEvos: [],
  // P2.2 系别阶梯羁绊
  clanCounts: {}, clanTier: {}, clanNewT: {}, tempSkels: [], holyShieldT: 0,
  reviveReady: false,
  shake: 0,
  stageKey: 'graveyard', endless: false,
  frenzyOn: false, rageT: 0,
  endlessOn: false, endlessEventT: 0, endlessBossT: 0,
  ultCharge: 0,
  rerolls: 0, skips: 0, banishes: 0, banned: null,
  hitstop: 0, cine: 0,
  goblinTimer: 0, shrineTimer: 0, curse: 0,
  spell: DEFAULT_SPELL, spellCd: 0, spellMax: 0, eprojectiles: [],
  spellCasts: 0, goblinKills: 0, achUnlocked: [],
  terrains: [],
  merchant: null, merchantTimer: 0, pacts: [], lastWaveIdx: 0,
  affixBooms: [],
  mutations: [], mutationTimer: 0,
  bench: null,
  perf: { stage: 0, dprScale: 1, reduceText: false, reduceParticles: false, frameSkip: false, degradeEvents: [] },
};

// 定帧：短暂冻结时间，强化打击感（主循环按此缩放 dt）
function hitStop(s) { if (s > G.hitstop) G.hitstop = s; }

// ---------- 召唤师主动技 ----------
function castSpell() {
  if (G.state !== 'playing' || G.spellCd > 0) return;
  const p = G.player;
  G.spellCd = G.spellMax;
  G.spellCasts++;
  if (G.spell === 'rally') {
    for (const s of G.summons) {
      if (s.units) {
        const n = Math.max(1, s.units.length);
        s.units.forEach((u, i) => {
          const a = i / n * Math.PI * 2;
          u.x = p.x + Math.cos(a) * 26; u.y = p.y + Math.sin(a) * 26;
          if (u.state) { u.state = 'idle'; u.cd = 0.1; }
        });
      } else if (s.x !== undefined && s.y !== undefined) {
        s.x = p.x + rand(-20, 20); s.y = p.y + rand(-20, 20);
      }
    }
    G.rageT = Math.max(G.rageT, 5);
    G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.5, ttl: 0.5 });
    banner('集结号令！随从归位，狂暴 5 秒', 1);
    Sfx.evolve();
  } else if (G.spell === 'blink') {
    const v = Input.vec();
    let dx = v.x, dy = v.y;
    if (dx === 0 && dy === 0) { dx = p.face; dy = 0; }
    const d = Math.hypot(dx, dy) || 1, dist = 130;
    for (let i = 1; i <= 3; i++) {
      G.effects.push({ type: 'poof', x: p.x + dx / d * dist * (i / 4), y: p.y + dy / d * dist * (i / 4), t: 0.3, ttl: 0.3, r: 7 });
    }
    p.x += dx / d * dist; p.y += dy / d * dist;
    p.iframes = Math.max(p.iframes, 0.6);
    G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.4, ttl: 0.4 });
    banner('暗影闪现！', 1);
    Sfx.zap();
  } else if (G.spell === 'nova') {
    const R = 140;
    G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.4, ttl: 0.4, r: R, col: '180,150,255' });
    G.shake = Math.max(G.shake, 0.2);
    hitStop(0.04);
    Grid.query(p.x, p.y, R, e => {
      if (e.boss) { damageEnemy(e, 30 * G.dmgMulV, 0, 0, '#c8a0ff', 'spell'); return; }
      const dd = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      e.stunT = Math.max(e.stunT || 0, 0.8);
      damageEnemy(e, 40 * G.dmgMulV, (e.x - p.x) / dd * 200, (e.y - p.y) / dd * 200, '#c8a0ff', 'spell');
    });
    banner('亡魂冲击！', 1);
    Sfx.boom();
  }
}
function curStage() { return STAGE_DEFS[G.stageKey] || STAGE_DEFS.graveyard; }

function plv(key) { return G.passives[key] || 0; }
function rand(a, b) { return a + Math.random() * (b - a); }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }
function goldMul() { return (1 + 0.1 * Save.shopLvl('gold')) * (hasPact('pact_greed') ? 2 : 1) * (hasMutation('greed_curse') ? 1.5 : 1); }
function xpMul() { return 1 + 0.05 * Save.shopLvl('xp'); }
function perfTextLimit(base) { return G.perf && G.perf.reduceText ? Math.max(8, base >> 1) : base; }

const TextPool = [];
function pushText(x, y, txt, t, ttl, color, size) {
  if (G.texts.length >= perfTextLimit(50)) return null;
  const o = TextPool.pop() || {};
  o.x = x; o.y = y; o.txt = txt; o.t = t; o.ttl = ttl; o.color = color; o.size = size;
  G.texts.push(o);
  return o;
}
function recycleText(o) {
  if (TextPool.length < 96) TextPool.push(o);
}

function compactLife(arr) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i];
    if (o.life > 0) arr[w++] = o;
  }
  arr.length = w;
}
function compactTimed(arr, minT = 0) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i];
    if (o.t > minT) arr[w++] = o;
  }
  arr.length = w;
}
function compactTexts() {
  let w = 0;
  for (let i = 0; i < G.texts.length; i++) {
    const o = G.texts[i];
    if (o.t > 0) G.texts[w++] = o;
    else recycleText(o);
  }
  G.texts.length = w;
}
function compactEnemies() {
  let w = 0;
  for (let i = 0; i < G.enemies.length; i++) {
    const e = G.enemies[i];
    if (!e.dead && !e.gone) G.enemies[w++] = e;
  }
  G.enemies.length = w;
}
function compactGot(arr) {
  let w = 0;
  for (let i = 0; i < arr.length; i++) {
    const o = arr[i];
    if (!o.got) arr[w++] = o;
  }
  arr.length = w;
}
function countTmpUnits(units) {
  let n = 0;
  for (let i = 0; i < units.length; i++) if (units[i].tmp) n++;
  return n;
}

const RenderSwap = [];
let RenderAlpha = 1;
function markPrevPoint(o) {
  if (!o || typeof o.x !== 'number' || typeof o.y !== 'number') return;
  o._px = o.x; o._py = o.y;
}
function visitRenderPoints(fn) {
  fn(G.player);
  for (let i = 0; i < G.enemies.length; i++) fn(G.enemies[i]);
  for (let i = 0; i < G.projectiles.length; i++) fn(G.projectiles[i]);
  for (let i = 0; i < G.eprojectiles.length; i++) fn(G.eprojectiles[i]);
  for (let i = 0; i < G.flames.length; i++) fn(G.flames[i]);
  for (let i = 0; i < G.gems.length; i++) fn(G.gems[i]);
  for (let i = 0; i < G.items.length; i++) fn(G.items[i]);
  for (let i = 0; i < G.effects.length; i++) {
    const fx = G.effects[i];
    fn(fx);
    if (fx.parts) for (let j = 0; j < fx.parts.length; j++) fn(fx.parts[j]);
  }
  for (let i = 0; i < G.trails.length; i++) fn(G.trails[i]);
  for (let i = 0; i < G.pools.length; i++) fn(G.pools[i]);
  for (let i = 0; i < G.terrains.length; i++) fn(G.terrains[i]);
  for (let i = 0; i < G.affixBooms.length; i++) fn(G.affixBooms[i]);
  fn(G.merchant);
  for (let i = 0; i < G.summons.length; i++) {
    const s = G.summons[i];
    fn(s);
    if (s.units) for (let j = 0; j < s.units.length; j++) fn(s.units[j]);
  }
}
function capturePrevPositions() {
  visitRenderPoints(markPrevPoint);
}
function swapInterpolatedPoint(o, alpha) {
  if (!o || typeof o._px !== 'number' || typeof o._py !== 'number') return;
  if (typeof o.x !== 'number' || typeof o.y !== 'number') return;
  o._sx = o.x; o._sy = o.y;
  o.x = o._px + (o.x - o._px) * alpha;
  o.y = o._py + (o.y - o._py) * alpha;
  RenderSwap.push(o);
}
function beginInterpolatedRender(alpha) {
  RenderSwap.length = 0;
  const a = Math.max(0, Math.min(1, alpha === undefined ? 1 : alpha));
  if (a >= 0.999) return;
  RenderAlpha = a;
  visitRenderPoints(swapInterpolatedVisit);
}
function swapInterpolatedVisit(o) { swapInterpolatedPoint(o, RenderAlpha); }
function endInterpolatedRender() {
  for (let i = RenderSwap.length - 1; i >= 0; i--) {
    const o = RenderSwap[i];
    o.x = o._sx; o.y = o._sy;
  }
  RenderSwap.length = 0;
}
function entityCount() {
  let n = G.enemies.length + G.projectiles.length + G.eprojectiles.length + G.flames.length + G.gems.length + G.items.length + G.effects.length + G.trails.length + G.pools.length;
  for (let i = 0; i < G.summons.length; i++) n += G.summons[i].units ? G.summons[i].units.length : 1;
  return n;
}

// 恶魔契约：检查本局是否已签订某契约
function hasPact(id) { return G.pacts && G.pacts.indexOf(id) >= 0; }

// 无尽变异因子：检查本局是否已激活某变异
function hasMutation(id) { return G.mutations && G.mutations.indexOf(id) >= 0; }
// 血月变异下玩家治疗效果衰减；圣光羁绊一档：全体治疗量 +30%
function healMul() {
  let m = hasMutation('bloodmoon') ? 0.7 : 1;
  if (clanBondTier('holy') >= 1) m *= BALANCE.bonds.holy.healMul;
  return m;
}

// ---------- 空间网格（加速碰撞查询） ----------
const Grid = {
  cell: 72, map: new Map(),
  rebuild(list) {
    this.map.clear();
    for (const e of list) {
      const k = ((e.x / this.cell) | 0) + ',' + ((e.y / this.cell) | 0);
      let arr = this.map.get(k);
      if (!arr) { arr = []; this.map.set(k, arr); }
      arr.push(e);
    }
  },
  query(x, y, r, cb) {
    const c = this.cell;
    const x0 = ((x - r) / c) | 0, x1 = ((x + r) / c) | 0;
    const y0 = ((y - r) / c) | 0, y1 = ((y + r) / c) | 0;
    const r2 = r * r;
    for (let cx = x0; cx <= x1; cx++) for (let cy = y0; cy <= y1; cy++) {
      const arr = this.map.get(cx + ',' + cy);
      if (!arr) continue;
      for (const e of arr) {
        if (e.dead || e.gone) continue;
        if (dist2(x, y, e.x, e.y) <= r2) cb(e);
      }
    }
  }
};

function nearestEnemy(x, y, maxR, visited) {
  let best = null, bd = maxR * maxR;
  Grid.query(x, y, maxR, e => {
    if (e.charmT > 0) return;
    if (visited && visited.has(e)) return;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  });
  return best;
}
// 优先索敌带某标记（如 huntT 蜂针标记）的敌人（羁绊·蜂雷天罗）
function nearestEnemyMarked(x, y, maxR, visited, mark) {
  let best = null, bd = maxR * maxR;
  Grid.query(x, y, maxR, e => {
    if (e.charmT > 0) return;
    if (visited && visited.has(e)) return;
    if (!(e[mark] > 0)) return;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  });
  return best;
}

// ---------- 伤害与击杀 ----------
function damageEnemy(e, dmg, kx = 0, ky = 0, color = '#fff', src = null) {
  if (e.dead || e.gone || e.charmT > 0) return;
  let mult = 1;
  if (e.vulnT > 0) mult += 0.15;                  // 静电烙印
  if (e.tauntT > 0 && G.golemVuln) mult += 0.15;  // 破绽打击
  // 冰霜羁绊二档：被减速/冻结的敌人受全队伤害 +20%
  if (clanBondTier('frost') >= 2 && (e.frozen > 0 || (e.bondSlowT || 0) > 0)) mult += BALANCE.bonds.frost.dmgMul - 1;
  dmg *= mult;
  // 精英护盾词缀：吸收伤害
  if (e.shieldHp > 0) {
    const ab = Math.min(e.shieldHp, dmg);
    e.shieldHp -= ab;
    dmg -= ab;
    if (dmg <= 0.5) {
      e.jit = 0.1;
      pushText(e.x + rand(-4, 4), e.y - e.r - 4, '盾', 0.5, 0.5, '#7de4ff', 5.5);
      Sfx.hit();
      return;
    }
  }
  const hpBefore = e.hp;
  e.hp -= dmg;
  e.jit = 0.1;
  if (src) G.dmgStats[src] = (G.dmgStats[src] || 0) + dmg;
  if (!e.boss && !e.mini) {
    const km = (e.elite && e.affixes && e.affixes.indexOf('magnet') >= 0) ? 0.3 : 1;
    e.kbx += kx * km; e.kby += ky * km;
  }
  pushText(e.x + rand(-4, 4), e.y - e.r - 4, Math.round(dmg), 0.6, 0.6, color, dmg >= 25 ? 7 : 5.5);
  Sfx.hit();
  if (e.hp <= 0) killEnemy(e);
  // 战斗经验与击杀归属（团队共享一部分，辅助型随从也能成长）
  if (src) {
    if (e.dead) G.killStats[src] = (G.killStats[src] || 0) + 1;
    const s = getSummon(src);
    if (s && s.gainCXP) {
      const v = Math.min(hpBefore, dmg) * 0.9 + (e.dead ? 6 + e.xp * 2 : 0);
      s.gainCXP(v);
      for (const o of G.summons) if (o !== s) o.gainCXP(v * CXP_SHARE);
    }
    // 亡灵羁绊一档：己方击杀有概率生成临时骷髅
    if (e.dead && clanBondTier('undead') >= 1 && Math.random() < BALANCE.bonds.undead.skelChance) {
      spawnBondSkeleton(e.x, e.y);
    }
  }
  // 剧毒蔓延（毒蛙技能）：中毒残血直接毒发
  if (!e.dead && e.dotT > 0 && e.dotKind === 'poison' && !e.boss && !e.mini && !e.elite && e.hp < e.maxhp * 0.12) {
    const fs = getSummon('frog');
    if (fs && fs.has('fg_execute')) {
      pushText(e.x, e.y - e.r - 6, '毒发', 0.5, 0.5, '#9be84a', 6);
      killEnemy(e);
      if (src) G.killStats[src] = (G.killStats[src] || 0) + 1;
    }
  }
  // 诱惑之光：残血敌人可能倒戈
  if (!e.dead) tryCharm(e);
}

// 持续伤害（灼烧/中毒/流血共用一个槽位，强者覆盖弱者）
function applyDot(e, dps, dur, color, src, kind) {
  if (e.dead || e.gone) return;
  // 羁绊·冻毒凝滞：减速敌人中毒持续时间 ×2
  if (kind === 'poison' && G.comboSet.has('frostvenom') && enemySlowed(e)) dur *= 2;
  if (e.dotT > 0 && e.dotDps > dps) { e.dotT = Math.max(e.dotT, dur); return; }
  e.dotDps = dps; e.dotT = dur; e.dotColor = color; e.dotSrc = src; e.dotKind = kind;
}

// 地面池（毒池 / 裂地带）
function spawnPool(x, y, r, dps, dur, src, opts = {}) {
  if (G.pools.length >= 40) G.pools.shift();
  G.pools.push({
    x, y, r, dps, t: dur, ttl: dur, tick: 0, src,
    noDot: !!opts.noDot, hue: opts.hue || 'green', slow: opts.slow || 0,
  });
}

function dropItem(x, y, type, v) {
  G.items.push({ x, y, type, v: v || 0, bob: Math.random() * Math.PI * 2 });
}

let infernalChainDepth = 0;
function killEnemy(e) {
  e.dead = true;
  G.kills++;
  if (G.ultCharge < ULT_KILLS) G.ultCharge++;
  // 毒液飞溅（毒蛙技能）：中毒敌人死亡炸出小毒池
  if (e.dotT > 0 && e.dotKind === 'poison') {
    const fs = getSummon('frog');
    if (fs && fs.has('fg_splash')) spawnPool(e.x, e.y, 16, fs.dmg() * 0.5, 1.6, 'frog', { slow: fs.poolSlow() });
    // 剧毒羁绊二档：中毒敌人死亡时毒素扩散到周围 1 个敌人
    if (clanBondTier('venom') >= 2) {
      const VB = BALANCE.bonds.venom;
      const tgt = nearestEnemy(e.x, e.y, VB.spreadR);
      if (tgt && tgt !== e) {
        applyDot(tgt, (e.dotDps || 5 * G.dmgMulV), VB.spreadDur, '#9be84a', e.dotSrc || 'frog', 'poison');
        G.effects.push({ type: 'spark', x: e.x, y: e.y, col: '122,255,90', r: 10, t: 0.2, ttl: 0.2 });
      }
    }
  }
  // 炎狱羁绊：灼烧状态的敌人死亡时小范围爆炸（二档额外点燃波及敌人）
  // 爆炸击杀可再触发爆炸，限深 2 层防止密集敌群同步递归过深
  if (e.dotT > 0 && e.dotKind === 'burn' && clanBondTier('infernal') >= 1 && infernalChainDepth < 2) {
    const IB = BALANCE.bonds.infernal;
    infernalChainDepth++;
    G.effects.push({ type: 'boom', x: e.x, y: e.y, t: 0.25, ttl: 0.25, r: IB.boomR });
    Grid.query(e.x, e.y, IB.boomR, e2 => {
      if (e2 === e || e2.dead || e2.gone) return;
      damageEnemy(e2, IB.boomDmg * G.dmgMulV, 0, 0, '#ff9040', 'infernal_bond');
      // 二档：爆炸点燃波及的敌人
      if (clanBondTier('infernal') >= 2) applyDot(e2, IB.igniteDps * G.dmgMulV, IB.igniteDur, '#ff9040', 'infernal_bond', 'burn');
    });
    infernalChainDepth--;
  }
  // 死亡碎裂粒子
  if (G.effects.length < 80) {
    const parts = [];
    for (let i = 0; i < 5; i++) {
      const a = Math.random() * Math.PI * 2, sp = rand(30, 90);
      parts.push({ x: e.x, y: e.y - e.r * 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp });
    }
    G.effects.push({ type: 'shatter', parts, c: e.def.color, t: 0.4, ttl: 0.4 });
  }
  // 击杀里程碑
  if (G.mileIdx < KILL_MILESTONES.length && G.kills >= KILL_MILESTONES[G.mileIdx]) {
    banner('击杀 ' + KILL_MILESTONES[G.mileIdx] + ' ！', 1);
    Sfx.coin();
    G.mileIdx++;
  }
  // 财宝哥布林：炸出一大堆金币
  if (e.type === 'goblin') {
    for (let i = 0; i < GOBLIN_COINS; i++) {
      const a = Math.random() * Math.PI * 2, d = rand(6, 34);
      dropItem(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, 'coin', Math.random() < 0.3 ? 2 : 1);
    }
    G.goblinKills++;
    banner('财宝被击破！金币四溅！', 1);
    Sfx.chest();
    hitStop(0.06);
    return;
  }
  // 分裂史莱姆：死亡裂成数只小史莱姆（小史莱姆不再分裂）
  if (e.def.splits && !e.isSplit && G.enemies.length < 230) {
    G.effects.push({ type: 'spark', x: e.x, y: e.y, col: '120,224,160', r: 12, t: 0.22, ttl: 0.22 });
    const goo = [];
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, sp = rand(40, 100); goo.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }); }
    G.effects.push({ type: 'shatter', parts: goo, c: '#5ec88a', t: 0.4, ttl: 0.4 });
    Sfx.splat();
    for (let i = 0; i < e.def.splits; i++) {
      const a = Math.random() * Math.PI * 2;
      const c = spawnEnemy('splitling', { x: e.x + Math.cos(a) * 12, y: e.y + Math.sin(a) * 12 });
      c.isSplit = true;
      G.effects.push({ type: 'poof', x: c.x, y: c.y, t: 0.2, ttl: 0.2, r: 7 });
    }
  }
  if (e.boss) {
    hitStop(0.12);
    for (let i = 0; i < 10; i++) G.gems.push({ x: e.x + rand(-30, 30), y: e.y + rand(-30, 30), v: 20 });
    dropItem(e.x, e.y, 'chest');
    dropItem(e.x + 20, e.y, 'chicken');
    banner((e.name || nameOf(e.type)) + ' 被击败！');
    G.bossRef = null;
    return;
  }
  if (e.mini) {
    hitStop(0.06);
    for (let i = 0; i < 5; i++) G.gems.push({ x: e.x + rand(-20, 20), y: e.y + rand(-20, 20), v: 8 });
    dropItem(e.x, e.y, 'chest');
    return;
  }
  if (e.elite) {
    hitStop(0.04);
    G.elitesKilled = (G.elitesKilled || 0) + 1;
    G.gems.push({ x: e.x, y: e.y, v: 35 });
    dropItem(e.x + 10, e.y, 'chest');
    // 精英爆炸词缀：死亡时延迟引爆（有预警圈）
    if (e.affixes && e.affixes.indexOf('explode') >= 0) {
      G.affixBooms.push({ x: e.x, y: e.y, t: 0.6, ttl: 0.6, r: 55, dmg: e.dmg * 1.5, fired: false });
    }
    // 精英分裂词缀：死亡时分裂成 2 只小型同种敌人
    if (e.affixes && e.affixes.indexOf('split') >= 0 && !e.affixSplit && G.enemies.length < 230) {
      for (let i = 0; i < 2; i++) {
        const a = (i / 2) * Math.PI * 2 + Math.random() * 0.5;
        const c = spawnEnemy(e.type, { x: e.x + Math.cos(a) * 16, y: e.y + Math.sin(a) * 16 });
        c.hp = c.maxhp = e.maxhp * 0.35;
        c.r = e.r * 0.6;
        c.spd = e.spd * 1.1;
        c.dmg = e.dmg * 0.7;
        c.affixSplit = true;
        G.effects.push({ type: 'poof', x: c.x, y: c.y, t: 0.2, ttl: 0.2, r: 8 });
      }
      G.effects.push({ type: 'spark', x: e.x, y: e.y, col: '122,255,90', r: 14, t: 0.25, ttl: 0.25 });
    }
    return;
  }
  // 普通怪掉落
  if (e.xp > 0) {
    if (G.gems.length >= 220) {
      G.gems[(Math.random() * G.gems.length) | 0].v += e.xp;
    } else {
      G.gems.push({ x: e.x, y: e.y, v: e.xp });
    }
  }
  const r = Math.random();
  if (r < 0.003) dropItem(e.x, e.y, 'bomb');
  else if (r < 0.007) dropItem(e.x, e.y, 'magnet');
  else if (r < 0.016) dropItem(e.x, e.y, 'chicken');
  else if (r < 0.10) dropItem(e.x, e.y, 'coin', Math.random() < 0.2 ? 2 : 1);
}

function endRun(win) {
  G.state = win ? 'win' : 'over';
  Music.stop();
  Save.setBest(G.time, G.kills);
  if (win) Save.setStageClear(G.stageKey);
  if (G.endless && G.time >= GAME_DURATION) {
    Save.setStageClear(G.stageKey);
    Save.setEndlessBest(G.stageKey, G.time);
    Save.setMutationBest(G.stageKey, (G.mutations || []).length);
  }
  // 生涯熟练度结算（只记召唤物，魅惑随从不算）
  G.masteryUps = [];
  for (const key in G.killStats) {
    if (!SUMMON_DEFS[key]) continue;
    const before = masteryTier(key);
    Save.addMastery(key, G.killStats[key]);
    const after = masteryTier(key);
    if (after > before) G.masteryUps.push(SUMMON_DEFS[key].name + ' 晋升【' + MASTERY_TITLES[after] + '】');
  }
  // 成就结算（达成即发放永久金币）
  Save.addGoblins(G.goblinKills);
  const astats = {
    win, kills: G.kills, time: G.time, level: G.level,
    summons: G.summons.length,
    combos: G.comboSet ? G.comboSet.size : 0,
    spellCasts: G.spellCasts,
    totalGoblins: Save.totalGoblins,
    endless: G.endless,
    allStagesClear: STAGE_ORDER.every(k => Save.stageCleared(k)),
    // —— P1 新增字段 ——
    stageKey: G.stageKey,
    goblinKills: G.goblinKills,
    chestsOpened: G.chestsOpened || 0,
    elitesKilled: G.elitesKilled || 0,
    pactsSigned: (G.pacts || []).length,
    shrinesUsed: G.shrinesUsed || 0,
    ults: G.ults || 0,
    summonArr: G.summons.map(s => ({ key: s.key, lvl: s.lvl, evolved: s.evolved, clvl: s.clvl })),
    evolvedAny: G.summons.some(s => s.evolved),
  };
  G.achUnlocked = [];
  for (const a of ACHIEVEMENT_DEFS) {
    if (!Save.hasAch(a.id) && a.check(astats)) {
      Save.unlockAch(a.id);
      Save.addGold(a.gold);
      G.achUnlocked.push(a);
    }
  }
  // —— P1：统一解锁引擎 + 任务板结算 ——
  G.unlockResult = Unlocks.onRunEnd({
    win, stageKey: G.stageKey, endless: G.endless,
    time: G.time, kills: G.kills, level: G.level, goldRun: G.goldRun,
    summonArr: astats.summonArr,
    combos: astats.combos, spellCasts: astats.spellCasts, goblinKills: astats.goblinKills,
    chestsOpened: astats.chestsOpened, elitesKilled: astats.elitesKilled,
    pactsSigned: astats.pactsSigned, shrinesUsed: astats.shrinesUsed,
    ults: astats.ults, ultCasts: G.ultCasts,
    evolvedCount: G.summons.filter(s => s.evolved).length,
  });
  Save.flush();
  if (win) Sfx.win(); else Sfx.lose();
  UI.showOver(win);
}

function damagePlayer(dmg, attacker) {
  const p = G.player;
  if (p.iframes > 0 || G.state !== 'playing') return;
  // 贪婪契约：受到伤害 +30%
  if (hasPact('pact_greed')) dmg *= 1.3;
  // 剧毒羁绊一档：中毒的敌人造成的伤害 -15%
  if (attacker && attacker.dotT > 0 && attacker.dotKind === 'poison' && clanBondTier('venom') >= 1) {
    dmg *= 1 - BALANCE.bonds.venom.dmgReduction;
  }
  const tu = getSummon('turtle');
  const inAura = tu && tu.init && dist2(p.x, p.y, tu.x, tu.y) < tu.radius() * tu.radius();
  // 冰霜庇护：光环内减伤
  if (tu && tu.has('tt_guard') && inAura) dmg *= 0.85;
  // P2.4 B 形态：寒冰守护者光环内玩家减伤 50%
  if (tu && tu.isB() && inAura) dmg *= (1 - BALANCE.evoB.turtle.pDmgReduce);
  // 冰霜护佑（天赋树新节点）：光环内额外减伤
  if (tu && tu.has('tt_ward') && inAura) dmg *= (1 - BALANCE.talents.n.tt_ward);
  // 冰棘反甲：光环内攻击你的敌人被冰刺反伤
  if (tu && tu.has('tt_thorns') && inAura && attacker && !attacker.dead && !attacker.gone) {
    const dd = Math.hypot(attacker.x - p.x, attacker.y - p.y) || 1;
    damageEnemy(attacker, 20 * G.dmgMulV * tu.cMul(), (attacker.x - p.x) / dd * 100, (attacker.y - p.y) / dd * 100, '#bfe6ff', 'turtle');
  }
  // 圣光护盾
  if (p.shield > 0) {
    const ab = Math.min(p.shield, dmg);
    p.shield -= ab; dmg -= ab;
    if (dmg <= 0.5) { p.iframes = 0.5; Sfx.hit(); return; }
  }
  // 天使守护：挡下致命伤
  if (p.hp - dmg <= 0) {
    const bf = getSummon('butterfly');
    if (bf && bf.has('bf_guard') && bf.guardCd <= 0) {
      bf.guardCd = 30;
      p.hp = Math.min(p.maxhp, p.hp + 15);
      p.iframes = 1.2;
      banner('天使守护！', 1);
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.6, ttl: 0.6 });
      Sfx.heal();
      return;
    }
  }
  p.hp -= dmg;
  p.iframes = 0.6;
  G.shake = 0.18;
  Sfx.hurt();
  // 精英吸血词缀：攻击玩家时回复自身生命
  if (attacker && attacker.affixes && attacker.affixes.indexOf('lifesteal') >= 0 && !attacker.dead && !attacker.gone) {
    const heal = Math.min(dmg * 0.5, attacker.maxhp - attacker.hp);
    if (heal > 0) attacker.hp += heal;
  }
  if (p.hp <= 0) {
    if (G.reviveReady) {
      G.reviveReady = false;
      p.hp = p.maxhp * 0.5;
      p.iframes = 2.5;
      banner('大天使的祝福！你复活了！');
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
    } else {
      p.hp = 0;
      endRun(false);
    }
  }
}

// ===================== 召唤物 =====================
// 跨局熟练度档位（0~3）
function masteryTier(key) {
  const v = Save.masteryKills(key);
  let t = 0;
  for (const th of MASTERY_TIERS) if (v >= th) t++;
  return t;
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
    this.mtier = masteryTier(key);      // 跨局熟练度加成
    if (this.mtier >= 2) this.clvl = 2;
    else if (this.mtier === 1) this.cxp = 60;
  }
  cMul() {
    let m = (1 + 0.06 * (this.clvl - 1)) * (this.clvl >= CLVL_MAX ? 1.15 : 1) * (1 + 0.02 * this.mtier) * (this.rDmg || 1);
    // P2.3 天赋树专精：同分支 3 连点 → 伤害乘区 +masteryBonus
    if (FEATURES.talentTree && isMastery(this)) m *= (1 + BALANCE.talents.masteryBonus);
    return m;
  }
  cAtk() { return 1 + 0.04 * (this.clvl - 1); }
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
  Sfx.evolve();
  G.effects.push({ type: 'holy', x: G.player.x, y: G.player.y, t: 0.8, ttl: 0.8 });
  resumeAfterEvoPick();
}

// 进化选择完成后恢复游戏状态 / 继续消费队列
function resumeAfterEvoPick() {
  UI.hideEvoPick();
  if (G.state === 'evopick') G.state = 'playing';
  UI.updateSummonBar();
}

// 满级溢出爆发：金色冲击波 + 小额金币
function overflowBurst(s) {
  const a = s.anchor();
  G.effects.push({ type: 'enova', x: a.x, y: a.y, t: 0.4, ttl: 0.4, r: 90, col: '255,216,102' });
  Grid.query(a.x, a.y, 90, e => {
    const dd = Math.hypot(e.x - a.x, e.y - a.y) || 1;
    damageEnemy(e, 35 * G.dmgMulV, (e.x - a.x) / dd * 140, (e.y - a.y) / dd * 140, '#ffd866', s.key);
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
  return clanBondTier('storm') >= 1 ? 1 / BALANCE.bonds.storm.atkMul : 1;
}
function refreshClanBonds() {
  if (!FEATURES.bonds2) { G.clanCounts = {}; G.clanTier = {}; return; }
  const counts = {};
  for (const s of G.summons) {
    const c = clanOf(s.key);
    if (!c) continue;
    counts[c] = (counts[c] || 0) + 1;
  }
  G.clanCounts = counts;
  const tier = {};
  for (const c of CLAN_ORDER) {
    const n = counts[c] || 0;
    const t = n >= 3 ? 2 : n >= 2 ? 1 : 0;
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
        G.effects.push({ type: 'slash', x: tgt.x, y: tgt.y, t: 0.12, ttl: 0.12, a: Math.atan2(dy, dx) });
      }
      G.tempSkels[w++] = u;
    }
  }
  G.tempSkels.length = w;
}
function drawTempSkels() {
  for (const u of G.tempSkels) {
    friendMark(u.x, u.y, 5);
    drawAlly('skeleton', u.x, u.y, 0.85, u.face < 0, 0.8);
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

class SkeletonSummon extends BaseSummon {
  constructor() { super('skeleton'); this.units = []; this.chargeCd = 7; this.chargeT = 0; }
  count() {
    let base = [1, 2, 3, 3][this.lvl - 1] + plv('horn') + (this.isA() ? 2 : 0) + (this.has('sk_reinforce') ? BALANCE.talents.n.sk_reinforce : 0);
    if (this.isB()) { const eb = BALANCE.evoB.skeleton; base = Math.max(eb.countFloor, Math.ceil(base * eb.countMul)); }
    return base;
  }
  dmg() { return (this.isB() ? 30 * BALANCE.evoB.skeleton.dmgMul : (this.isA() ? 30 : [8, 8, 12, 16][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.chargeT > 0 ? 1.5 : 1) * (this.has('sk_giant') ? 1.35 : 1); }
  cd() { return (this.isA() ? 0.5 : (this.lvl >= 4 ? 0.6 : 0.75)) / (G.atkMulV * this.cAtk()); }
  spd() { return (this.isA() ? 185 : 150) * (this.chargeT > 0 ? 1.8 : 1) * (this.has('sk_charge') ? (1 + BALANCE.talents.n.sk_charge) : 1); }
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
      G.effects.push({ type: 'poof', x: this.units[this.units.length - 1].x, y: this.units[this.units.length - 1].y, t: 0.25, ttl: 0.25, r: 8 });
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
      if (d > stop) { u.x += dx / d * spd * dt; u.y += dy / d * spd * dt; }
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
        if (this.has('sk_crit') && Math.random() < 0.2) dm *= 2;
        if (this.has('sk_stun') && Math.random() < 0.2 && !tgt.boss) tgt.stunT = Math.max(tgt.stunT || 0, 0.6);
        // 羁绊·掩护冲锋：震地震晕的敌人受骷髅兵伤害 ×2
        if (G.comboSet.has('shieldcharge') && (tgt.quakeT || 0) > 0) dm *= 2;
        // P2.4 B 形态：骸骨巨像攻击附带击退
        const kb = this.isB() ? BALANCE.evoB.skeleton.knockback : 30;
        damageEnemy(tgt, dm, dx / d * kb, dy / d * kb, '#ffe8c0', 'skeleton');
        G.effects.push({ type: 'slash', x: tgt.x, y: tgt.y, t: 0.12, ttl: 0.12, a: Math.atan2(dy, dx) });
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
        if (tgt.dead && this.has('sk_revive') && Math.random() < 0.25 && countTmpUnits(this.units) < 5) {
          this.units.push({ x: tgt.x, y: tgt.y, cd: 0, face: 1, tmp: 8 });
          G.effects.push({ type: 'poof', x: tgt.x, y: tgt.y, t: 0.25, ttl: 0.25, r: 8 });
        }
      }
    });
  }
  draw() {
    const img = this.isB() ? 'skelgiant' : (this.isA() ? 'skelgeneral' : 'skeleton');
    const sc = (this.has('sk_giant') ? 1.18 : 1) * (this.isB() ? BALANCE.evoB.skeleton.sizeMul : 1);
    for (const u of this.units) {
      if (this.chargeT > 0) blob(u.x, u.y + 2, 9, 'rgba(255,60,60,0.25)');
      drawAlly(img, u.x, u.y, sc, u.face < 0, u.tmp ? 0.8 : 1);
    }
  }
}

class FireSpriteSummon extends BaseSummon {
  constructor() { super('firesprite'); this.units = []; this.breathCd = 6; this.rainCd = 9; }
  count() { return (this.lvl >= 4 ? 2 : 1) + plv('horn'); }
  dmg() { return (this.isB() ? 28 : (this.isA() ? 28 : [10, 14, 14, 20][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.has('fs_soul') ? 1.2 : 1) * (this.isB() ? BALANCE.evoB.firesprite.burnMul : 1); }
  cd() { return (this.isA() ? 0.85 : (this.isB() ? 0.85 : [1.6, 1.4, 1.1, 1.0][this.lvl - 1])) / (G.atkMulV * this.cAtk()) * (this.has('fs_rapid') ? 0.85 : 1); }
  pierce() { return this.isB() ? 2 : (this.isA() ? 2 : (this.lvl >= 3 ? 1 : 0)); }
  update(dt) {
    const p = G.player, n = this.count();
    while (this.units.length < n) this.units.push({ a: Math.random() * Math.PI * 2, cd: rand(0.2, 0.8), x: p.x, y: p.y });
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
    for (const u of this.units) drawAlly(img, u.x, u.y + Math.sin(G.time * 5 + u.a) * 2, 1, false);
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
    const nx = p.x + Math.cos(this.a) * 56, ny = p.y + Math.sin(this.a) * 40 - 14;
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
    drawAlly(this.isB() ? 'stormjudge' : (this.isA() ? 'stormlord' : 'hawk'), this.x, this.y + Math.sin(G.time * 6) * 2, 1, this.face < 0);
  }
}

class TurtleSummon extends BaseSummon {
  constructor() { super('turtle'); this.x = 0; this.y = 0; this.tick = 0; this.thorn = 0; this.freezeCd = 6; this.eroT = 0; this.novaCd = 10; this.init = false; }
  radius() { return (this.isB() ? 150 * BALANCE.evoB.turtle.radiusMul : (this.isA() ? 150 : [80, 95, 110, 125][this.lvl - 1])) * (this.has('tt_wide') ? 1.2 : 1) * (this.has('tt_glacier') ? (1 + BALANCE.talents.n.tt_glacier) : 1); }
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
    drawAlly(this.isB() ? 'iceguardian' : (this.isA() ? 'glacier' : 'turtle'), this.x, this.y, 1, false);
  }
}

class WolfSummon extends BaseSummon {
  constructor() { super('wolf'); this.units = []; this.frenzyT = 0; this.ultDmgT = 0; this.ultDmgMul = 1; }
  count() {
    if (this.isB()) return BALANCE.evoB.wolf.countFixed;
    return [1, 2, 2, 3][this.lvl - 1] + plv('horn') + (this.isA() ? 2 : 0) + (this.has('wf_howl') ? BALANCE.talents.n.wf_howl : 0);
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
      this.units.push({ x: p.x + rand(-24, 24), y: p.y + rand(-24, 24), state: 'idle', cd: rand(0.3, 1), vx: 0, vy: 0, t: 0, hit: null, face: 1, trailT: 0, chain: 0, gotKill: false });
    }
    if (this.units.length > n) this.units.length = n;
    this.units.forEach((u, i) => {
      if (u.state === 'idle') {
        const a = i / n * Math.PI * 2 + G.time * 0.8;
        const tx = p.x + Math.cos(a) * 38, ty = p.y + Math.sin(a) * 38;
        const dx = tx - u.x, dy = ty - u.y, d = Math.hypot(dx, dy) || 1;
        if (d > 4) { u.x += dx / d * Math.min(220, d * 4) * dt; u.y += dy / d * Math.min(220, d * 4) * dt; u.face = dx > 0 ? 1 : -1; }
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
            G.effects.push({ type: 'slash', x: u.x, y: u.y, t: 0.15, ttl: 0.15, a: Math.atan2(u.vy, u.vx) });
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
      drawAlly(img, u.x, u.y, sc, u.face < 0);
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
          pushText(p.x, p.y - 14, '+' + toHp, 0.6, 0.6, '#7dff9a', 5.5);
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
    drawAlly(this.isB() ? 'lightjudge' : (this.isA() ? 'angel' : 'butterfly'), this.px, this.py + Math.sin(G.time * 7) * 1.5, 1, false);
  }
}

class OrbitBladeSummon extends BaseSummon {
  constructor() { super('orbitblade'); this.a = 0; this.pulseCd = 5; this.pulseT = 0; this.p2Cd = 7; this.p2T = 0; }
  count() {
    let base = [2, 3, 3, 4][this.lvl - 1] + (this.isA() ? 2 : 0) + (this.has('ob_five') ? 1 : 0);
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
      return 46 + Math.sin((1 - this.pulseT / 1.6) * Math.PI) * 70;
    }
    if (this.p2T > 0) {
      return 46 + Math.sin((1 - this.p2T / 1.2) * Math.PI) * 34;
    }
    return 46;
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
  slamR() { return (this.isA() ? 110 : (this.isB() ? 110 : [60, 65, 70, 75][this.lvl - 1])) * (this.has('gl_shield') ? 1.25 : 1); }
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
    if (this.isA()) G.shake = Math.max(G.shake, 0.12);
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
    const spd = (dp > 220 ? 200 : 65) * spdMul;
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
    drawAlly(this.isB() ? 'rockfortress' : (this.isA() ? 'golem2' : 'golem'), this.x, this.y, sc, false);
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
    drawAlly(this.isB() ? 'toadvenom' : (this.isA() ? 'toadking' : 'frog'), this.x, this.y - hop, 1, this.face < 0);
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
      pushText(G.player.x, G.player.y - 14, '+' + Math.round(healAmt), 0.6, 0.6, '#7dff9a', 6);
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
    drawAlly(this.isB() ? 'reapermark' : (this.isA() ? 'reaper2' : 'reaper'), this.x, this.y + Math.sin(G.time * 3) * 2, 1, this.face < 0);
  }
}

// ---------- 新召唤物：蜂后 ----------
class QueenBeeSummon extends BaseSummon {
  constructor() { super('queenbee'); this.a = Math.random() * 6; this.cdT = 1; this.burstCd = 10; this.x = 0; this.y = 0; this.ga = 0; }
  beeCount() {
    let base = (this.isA() ? 4 : (this.isB() ? 4 : [2, 3, 3, 3][this.lvl - 1])) + (this.has('qb_extra') ? 1 : 0);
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
    drawAlly(this.isB() ? 'beeassassin' : (this.isA() ? 'hivelord' : 'queenbee'), this.x, this.y + Math.sin(G.time * 8) * 1.5, 1, false);
  }
}

const SUMMON_CLASSES = {
  skeleton: SkeletonSummon, firesprite: FireSpriteSummon, hawk: HawkSummon,
  turtle: TurtleSummon, wolf: WolfSummon, butterfly: ButterflySummon,
  orbitblade: OrbitBladeSummon, golem: GolemSummon,
  frog: FrogSummon, reaper: ReaperSummon, queenbee: QueenBeeSummon,
};

function getSummon(key) { return G.summons.find(s => s.key === key); }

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
  G.effects.push({ type: 'flash', t: 0.35, ttl: 0.35 });
  G.shake = Math.max(G.shake, 0.35);
  hitStop(0.1);
  G.cine = 1.0;
  banner('★ 终 极 爆 发 ★');
  Sfx.evolve();
  for (const s of casters) {
    summonUlt(s);
    const a = s.anchor();
    G.effects.push({ type: 'holy', x: a.x, y: a.y, t: 0.7, ttl: 0.7 });
    pushText(a.x, a.y - 24, '【' + ULT_DEFS[s.key].name + '】', 1.2, 1.2, '#ffd866', 7);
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
  }
}

// ---------- 工具 ----------
function jagged(pts) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    out.push(a);
    for (let k = 1; k <= 2; k++) {
      const t = k / 3;
      out.push({ x: a.x + (b.x - a.x) * t + rand(-6, 6), y: a.y + (b.y - a.y) * t + rand(-6, 6) });
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}
function banner(txt, small) {
  const el = document.getElementById('banner');
  el.textContent = txt;
  el.classList.remove('hidden');
  el.style.fontSize = small ? '18px' : '26px';
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
  clearTimeout(banner._t);
  banner._t = setTimeout(() => el.classList.add('hidden'), 2400);
}

// ===================== 开局 / 重置 =====================
function startRun(starterKey, stageKey = 'graveyard', endless = false, spellKey = DEFAULT_SPELL) {
  G.bench = null; // bench 模式在 startRun 之后才设置 G.bench，此处兜底清理上次残留
  G.stageKey = STAGE_DEFS[stageKey] ? stageKey : 'graveyard';
  G.endless = !!endless;
  G.frenzyOn = false; G.rageT = 0; G.ultCharge = 0;
  G.endlessOn = false; G.endlessEventT = 0; G.endlessBossT = 0;
  buildGround(curStage().theme);
  generateTerrain();
  G.state = 'playing';
  G.time = 0; G.kills = 0; G.goldRun = 0;
  const hp = 100 + 10 * Save.shopLvl('hp');
  G.player = { x: 0, y: 0, hp, maxhp: hp, shield: 0, iframes: 0, face: 1, moving: false, vx: 0, vy: 0 };
  G.enemies = []; G.summons = []; G.projectiles = []; G.flames = []; G.pools = [];
  G.gems = []; G.items = []; G.effects = []; G.texts = []; G.trails = [];
  G.passives = {}; G.xp = 0; G.level = 1; G.pendingLv = 0; G.rnBonus = {};
  G.spawnAcc = 0; G.eliteTimer = ELITE_INTERVAL; G.bossSpawned = false; G.bossRef = null;
  G.eventIdx = 0; G.mileIdx = 0; G.dmgStats = {}; G.killStats = {};
  G.skillQueue = []; G.comboSet = new Set(); G.charmSeen = false; G.masteryUps = [];
  G.pendingEvos = [];
  // P2.2 系别阶梯羁绊
  G.clanCounts = {}; G.clanTier = {}; G.clanNewT = {}; G.tempSkels = []; G.holyShieldT = 0;
  G.reviveReady = false; G.shake = 0; G.golemPos = null; G.golemVuln = false;
  G.rerolls = REROLLS_BASE; G.skips = SKIPS_BASE; G.banishes = BANISH_BASE; G.banned = new Set();
  G.hitstop = 0; G.cine = 0;
  G.goblinTimer = 42; G.shrineTimer = 26; G.curse = 0;
  G.merchant = null; G.merchantTimer = MERCHANT_FIRST; G.pacts = []; G.lastWaveIdx = 0;
  G.affixBooms = [];
  G.mutations = []; G.mutationTimer = 0;
  G.spell = SPELL_DEFS[spellKey] ? spellKey : DEFAULT_SPELL;
  G.spellMax = SPELL_DEFS[G.spell].cd; G.spellCd = 0; G.eprojectiles = [];
  G.spellCasts = 0; G.goblinKills = 0; G.achUnlocked = [];
  // P1 解锁引擎：局内事件计数
  G.chestsOpened = 0; G.elitesKilled = 0; G.shrinesUsed = 0;
  G.ults = 0; G.ultCasts = {};
  G.camera.x = 0; G.camera.y = 0;
  G.summons.push(new SUMMON_CLASSES[starterKey]());
  Save.unlockStarter(starterKey);
  UI.updateSummonBar();
  Music.start();
}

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
  const e = {
    type, def, x: pos.x, y: pos.y,
    hp: def.hp * scale * hpMul * mutHp, maxhp: def.hp * scale * hpMul * mutHp,
    spd: def.spd * mul.spd * (opts.mini ? 0.95 : opts.elite ? 0.85 : rand(0.9, 1.1)) * mutSpd,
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
  };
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
  banner('⚠ ' + b.name + ' 现身 ⚠');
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
    G.shake = Math.max(G.shake, 0.2);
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
          }
          G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.3, ttl: 0.3, r: 30, col: '255,100,60' });
          Sfx.shoot();
        } else if (w.kind === 'bombard') {
          G.effects.push({ type: 'boom', x: w.x, y: w.y, t: 0.35, ttl: 0.35, r: BOSS_SKILLS.bombard.r });
          G.effects.push({ type: 'enova', x: w.x, y: w.y, t: 0.3, ttl: 0.3, r: BOSS_SKILLS.bombard.r + 6, col: '255,170,60' });
          if (dist2(p.x, p.y, w.x, w.y) < BOSS_SKILLS.bombard.r * BOSS_SKILLS.bombard.r) {
            damagePlayer(e.dmg * 0.8, e);
          }
          G.shake = Math.max(G.shake, 0.1);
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
  G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.7, ttl: 0.7 });
  if (cursed) {
    G.curse++;
    G.rageT = Math.max(G.rageT, 40);
    p.hp = p.maxhp;
    p.shield = Math.max(p.shield, 30);
    const g = Math.round(60 * goldMul());
    G.goldRun += g; Save.addGold(g);
    banner('诅咒祭坛！力量涌入，但怪潮更汹涌了…');
    Sfx.evolve();
    G.shake = Math.max(G.shake, 0.25);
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
  // 立即生效的代价
  if (pactId === 'pact_power') {
    p.maxhp = Math.round(p.maxhp * 0.75);
    p.hp = Math.min(p.hp, p.maxhp);
  }
  G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8, col: '255,80,80' });
  G.shake = Math.max(G.shake, 0.2);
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
  G.shake = Math.max(G.shake, 0.2);
  G.effects.push({ type: 'enova', x: G.player.x, y: G.player.y, t: 0.6, ttl: 0.6, r: 80, col: '255,100,160' });
  // 熔岩之地：立即在玩家外围额外生成岩浆地形（复用 W2 地形系统）
  if (def.id === 'lavaland') spawnExtraLava();
  UI.updateMutationBar();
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
  // 最终狂暴期：12 分钟起刷怪压力陡增
  if (!G.frenzyOn && G.time >= FRENZY_TIME) {
    G.frenzyOn = true;
    banner('⚠ 最终狂暴！怪物倾巢而出 ⚠');
  }
  const w = currentWave();
  let rate = w.rate * (1 + G.time / 600 * 0.5) * (G.frenzyOn ? 1.35 : 1) * (1 + G.curse * CURSE_SPAWN_MUL);
  if (G.endlessOn) rate *= 1 + (G.time - GAME_DURATION) / 120 * 0.25;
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
  // 狂热契约：波次升级时最大生命 -1%
  const widx = currentWaveIdx();
  if (widx !== G.lastWaveIdx) {
    G.lastWaveIdx = widx;
    if (hasPact('pact_frenzy')) {
      const p = G.player;
      p.maxhp = Math.max(1, Math.round(p.maxhp * 0.99));
      p.hp = Math.min(p.hp, p.maxhp);
    }
  }
  const events = stage.events;
  while (G.eventIdx < events.length && G.time >= events[G.eventIdx].t) {
    triggerEvent(events[G.eventIdx++]);
  }
  if (!G.bossSpawned && G.time >= BOSS_TIME) {
    G.bossSpawned = true;
    spawnBoss();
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
        G.endlessBossT = ENDLESS_BOSS_INTERVAL;
        spawnBoss();
      }
    }
  }
}
function nameOf(type) {
  return ENEMY_NAMES[type] || type;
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
  const luck = (G.level || 1) + (stageIdx > 0 ? stageIdx * 2 : 0);
  const w = {
    common:    RARITY_DEFS.common.weight    - luck * 1.2,
    rare:      RARITY_DEFS.rare.weight      + luck * 0.8,
    epic:      RARITY_DEFS.epic.weight      + luck * 0.35,
    legendary: RARITY_DEFS.legendary.weight + luck * 0.12,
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
  const pool = [];
  for (const s of G.summons) {
    if (s.lvl < SUMMON_MAX_LV) {
      pool.push({ kind: 'sup', key: s.key, w: 10 });
    } else if (!s.evolved && plv(SUMMON_DEFS[s.key].pair) > 0 && !G.pendingEvos.some(pe => pe.key === s.key)) {
      pool.push({ kind: 'evolve', key: s.key, w: 16 });
    }
  }
  if (G.summons.length < MAX_SUMMON_SLOTS) {
    for (const key in SUMMON_DEFS) {
      if (!Unlocks.contentAvailable('summon', key)) continue;   // P1：未解锁随从不出现在升级池
      if (!getSummon(key)) pool.push({ kind: 'snew', key, w: 8 });
    }
  }
  const pCount = Object.keys(G.passives).length;
  for (const key in PASSIVE_DEFS) {
    const lv = plv(key);
    if (lv > 0 && lv < PASSIVE_DEFS[key].max) pool.push({ kind: 'pup', key, w: 7 });
    else if (lv === 0 && pCount < MAX_PASSIVE_SLOTS) pool.push({ kind: 'pnew', key, w: 6 });
  }
  // 过滤本局已封禁的选项（全被封禁则回退到完整池，避免无选项）
  const banned = G.banned || new Set();
  let avail = pool.filter(o => !banned.has(optSig(o)));
  if (!avail.length) avail = pool;
  const picks = [];
  while (picks.length < 3 && avail.length > 0) {
    let total = 0;
    for (const o of avail) total += o.w;
    let r = Math.random() * total, idx = 0;
    for (let i = 0; i < avail.length; i++) { r -= avail[i].w; if (r <= 0) { idx = i; break; } }
    picks.push(avail.splice(idx, 1)[0]);
  }
  // 构建满配后的补给选项：金币 / 血怒 / 震爆 / 回血 / 经验
  if (picks.length < 3) {
    const supply = [{ kind: 'heal' }, { kind: 'gold' }, { kind: 'rage' }, { kind: 'boom' }, { kind: 'xp' }];
    shuffle(supply);
    for (const s of supply) {
      if (picks.length >= 3) break;
      if (!picks.some(p => p.kind === s.kind)) picks.push(s);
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

function applyChoice(opt) {
  const rmul = opt.rmul || 1;
  switch (opt.kind) {
    case 'snew':
      G.summons.push(new SUMMON_CLASSES[opt.key]());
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
      const g = Math.round(30 * rmul * goldMul());
      G.goldRun += g; Save.addGold(g);
      Sfx.coin();
      break;
    }
    case 'rage':
      G.rageT = 30;
      banner('血怒觉醒！随从伤害 +30%（30 秒）', 1);
      Sfx.evolve();
      break;
    case 'boom':
      G.effects.push({ type: 'flash', t: 0.35, ttl: 0.35 });
      G.shake = Math.max(G.shake, 0.3);
      hitStop(0.05);
      Grid.query(G.player.x, G.player.y, 380, e => damageEnemy(e, 180 * rmul * G.dmgMulV, 0, 0, '#ffd866', 'bomb'));
      Sfx.boom();
      break;
  }
  UI.updateSummonBar();
}

// 开宝箱：自动获得 1~3 个强化（满级+持有被动时必出进化）+ 金币
function openChest() {
  const opts = [];
  for (const s of G.summons) {
    if (s.lvl >= SUMMON_MAX_LV && !s.evolved && plv(SUMMON_DEFS[s.key].pair) > 0 && !G.pendingEvos.some(pe => pe.key === s.key)) {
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
        damageEnemy(e, dmg, 0, 0, '#ff7030', 'terrain');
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

// ===================== 主更新 =====================
let trailTick = 0;
function update(dt) {
  const p = G.player;
  G.time += dt;
  if (G.cine > 0) G.cine -= dt;
  if (G.spellCd > 0) G.spellCd -= dt;

  // 数值
  G.auraAtk = 1;
  if (G.rageT > 0) G.rageT -= dt;
  G.dmgMulV = (1 + 0.12 * plv('banner') + 0.12 * (G.rnBonus && G.rnBonus.banner || 0)) * (1 + 0.05 * Save.shopLvl('dmg')) * (G.rageT > 0 ? 1.3 : 1) * (hasPact('pact_power') ? 1.4 : 1);
  G.slowZones.length = 0;
  G.golemPos = null;
  G.golemVuln = false;
  // 地形：泥沼/流沙减速带注入 slowZones（供敌人 AI 的 slowMul 读取）+ 传送门冷却递减 + 虚空裂隙周期脉冲
  if (G.terrains.length) {
    for (const t of G.terrains) {
      if (t.def.slow) G.slowZones.push({ x: t.x, y: t.y, r: t.r, slow: t.def.slow });
      if (t.cd > 0) t.cd -= dt;
      // 虚空裂隙：周期性脉冲（预警窗口后范围爆发，每帧只 tick 一次）
      if (t.def.pulse) {
        if (t.pulseT === undefined) t.pulseT = t.def.pulse;
        t.pulseT -= dt;
        if (t.pulseT <= 0) {
          t.pulseT = t.def.pulse;
          G.effects.push({ type: 'enova', x: t.x, y: t.y, t: 0.3, ttl: 0.3, r: t.def.pulseR, col: '200,110,255' });
          // 玩家（统一走 damagePlayer，复活/护盾等保护生效）
          if (p && dist2(p.x, p.y, t.x, t.y) < t.def.pulseR * t.def.pulseR) damagePlayer(t.def.dmg, null);
          // 敌人
          for (const en of G.enemies) {
            if (en.dead || en.gone) continue;
            if (dist2(en.x, en.y, t.x, t.y) < t.def.pulseR * t.def.pulseR) {
              damageEnemy(en, t.def.dmg, 0, 0, t.def.color, 'terrain');
            }
          }
        }
      }
    }
  }

  // 大招（电脑：空格 / J）
  if (Input.keys['Space'] || Input.keys['KeyJ']) castUlt();
  if (Input.keys['ShiftLeft'] || Input.keys['ShiftRight'] || Input.keys['KeyK']) castSpell();

  // 玩家移动
  const v = Input.vec();
  const spd = 115 * (1 + 0.08 * plv('boots') + 0.08 * (G.rnBonus && G.rnBonus.boots || 0)) * (1 + 0.03 * Save.shopLvl('spd')) * terrainSlowAt(p.x, p.y);
  p.moving = (v.x !== 0 || v.y !== 0);
  // 冰面滑行：踩在冰面上保留惯性、低摩擦滑动；其余地形正常移动
  let onIce = false;
  if (G.terrains.length) {
    for (const t of G.terrains) {
      if (t.def.slide && dist2(p.x, p.y, t.x, t.y) < t.r * t.r) { onIce = true; break; }
    }
  }
  if (onIce) {
    if (p.moving) {
      const vn = Math.hypot(v.x, v.y) || 1;
      p.vx += v.x / vn * spd * 2.4 * dt;
      p.vy += v.y / vn * spd * 2.4 * dt;
      if (v.x !== 0) p.face = v.x > 0 ? 1 : -1;
    }
    const sp = Math.hypot(p.vx, p.vy), mx = spd * 1.18;
    if (sp > mx) { p.vx = p.vx / sp * mx; p.vy = p.vy / sp * mx; }
    p.x += p.vx * dt; p.y += p.vy * dt;
    const fr = Math.pow(0.12, dt);
    p.vx *= fr; p.vy *= fr;
  } else {
    if (p.moving) {
      p.x += v.x * spd * dt;
      p.y += v.y * spd * dt;
      if (v.x !== 0) p.face = v.x > 0 ? 1 : -1;
    }
    // 非冰面：快速消散残留惯性
    p.vx *= Math.pow(0.0008, dt); p.vy *= Math.pow(0.0008, dt);
    if (Math.abs(p.vx) < 1.5) p.vx = 0;
    if (Math.abs(p.vy) < 1.5) p.vy = 0;
  }
  // 地形：岩石阻挡（推出）+ 岩浆伤害 / 传送门
  pushOutTerrain(p, 8);
  terrainHazardPass(p, dt, true);
  if (p.iframes > 0) p.iframes -= dt;

  // 回血护符
  const reg = plv('amulet') * 0.4;
  if (reg > 0 && p.hp < p.maxhp) p.hp = Math.min(p.maxhp, p.hp + reg * healMul() * dt);

  updateSpawns(dt);
  Grid.rebuild(G.enemies);

  // 召唤物（先让蝶设置光环，再算攻速）
  for (const s of G.summons) if (s.key === 'butterfly') s.update(dt);
  G.atkMulV = (1 + 0.10 * plv('drum') + 0.10 * (G.rnBonus && G.rnBonus.drum || 0)) * G.auraAtk * (hasPact('pact_frenzy') ? 1.35 : 1);
  for (const s of G.summons) if (s.key !== 'butterfly') s.update(dt);
  // 战斗经验涓流：辅助型召唤物也能慢慢成长
  for (const s of G.summons) s.gainCXP(2 * dt);
  // 羁绊连携检测
  refreshCombos();
  // 系别阶梯羁绊检测
  refreshClanBonds();
  // 亡灵羁绊临时骷髅（无 skeleton 随从时的弱化单位）
  updateTempSkels(dt);
  // 圣光羁绊二档：召唤师周期获得护盾
  if (clanBondTier('holy') >= 2) {
    G.holyShieldT -= dt;
    if (G.holyShieldT <= 0) {
      G.holyShieldT = BALANCE.bonds.holy.shieldInterval;
      p.shield = Math.min(25, p.shield + BALANCE.bonds.holy.shieldAmt);
      pushText(p.x, p.y - 14, '圣光护盾', 0.7, 0.7, '#ffe680', 6);
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.4, ttl: 0.4 });
    }
  }
  // 系别新激活高亮计时衰减
  for (const c in G.clanNewT) { G.clanNewT[c] -= dt; if (G.clanNewT[c] <= 0) delete G.clanNewT[c]; }

  // 投射物
  for (const pr of G.projectiles) {
    // 蜂兵追踪
    if (pr.home !== undefined && pr.home !== null) {
      if (pr.home.dead || pr.home.gone) pr.home = nearestEnemy(pr.x, pr.y, 220);
      if (pr.home) {
        const hx = pr.home.x - pr.x, hy = pr.home.y - pr.y, hd = Math.hypot(hx, hy) || 1;
        const sp = pr.spd || 230;
        const k = Math.min(1, dt * 8);
        pr.vx += (hx / hd * sp - pr.vx) * k;
        pr.vy += (hy / hd * sp - pr.vy) * k;
      }
    }
    pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
    // 岩石阻挡投射物
    if (pr.life > 0 && G.terrains.length) {
      for (const t of G.terrains) {
        if (!t.def.blockProj) continue;
        if (dist2(pr.x, pr.y, t.x, t.y) < (t.r - 2) * (t.r - 2)) { pr.life = 0; pr.rocked = true; break; }
      }
    }
    Grid.query(pr.x, pr.y, 14, e => {
      if (pr.life <= 0 || pr.hit.has(e)) return;
      pr.hit.add(e);
      if (e.charmT > 0) return;
      const col = pr.kind === 'bee' ? '#ffd23f' : pr.kind === 'glob' ? '#9be84a' : pr.kind === 'rock' ? '#d8d8e8'
        : pr.kind === 'holy' ? '#fff6cf' : pr.kind === 'wave' ? '#bfe6ff' : '#ffc060';
      damageEnemy(e, pr.dmg, pr.vx * 0.05, pr.vy * 0.05, col, pr.src || 'firesprite');
      if (pr.burn) applyDot(e, pr.burn, pr.burnDur || 2, '#ff9040', pr.src, 'burn');
      if (pr.poison) applyDot(e, (pr.poisonMul || 1) * 5 * G.dmgMulV, pr.poisonDur || 2, '#9be84a', pr.src, 'poison');
      if (pr.bleed) applyDot(e, 5 * G.dmgMulV, 2, '#d8b0ff', pr.src, 'bleed');
      if (pr.stunAlways) { if (!e.boss) e.stunT = Math.max(e.stunT || 0, pr.stunAlwaysDur || 1.0); }
      else if (pr.stun && Math.random() < 0.15 && !e.boss) e.stunT = Math.max(e.stunT || 0, 0.5);
      if (pr.kind === 'bee') e.huntT = 4;   // 蜂针标记（羁绊·围猎本能）
      if (pr.boomR) {
        G.effects.push({ type: 'boom', x: pr.x, y: pr.y, t: 0.25, ttl: 0.25, r: pr.boomR });
        Grid.query(pr.x, pr.y, pr.boomR, e2 => { if (e2 !== e) damageEnemy(e2, pr.dmg * 0.6, 0, 0, '#ffc060', pr.src); });
      }
      // P2.4 B 形态：焚天火灵命中留火海
      if (pr.evoBPool && !pr._pooled) {
        pr._pooled = true;
        spawnPool(pr.x, pr.y, pr.evoBPool.poolR, pr.evoBPool.poolDps * G.dmgMulV, pr.evoBPool.poolDur, 'firesprite', { hue: 'orange' });
      }
      pr.pierce--;
      if (pr.pierce < 0) pr.life = 0;
    });
    // 毒弹落地成毒池
    if (pr.life <= 0 && pr.glob && !pr.rocked) {
      const fs = getSummon('frog');
      const poolDur = fs && fs.has('fg_acid') ? 3.2 * (1 + BALANCE.talents.n.fg_acid) : 3.2;
      spawnPool(pr.x, pr.y, pr.glob, pr.dmg * 0.6, poolDur, pr.src, { slow: fs ? fs.poolSlow() : 0 });
    }
  }
  compactLife(G.projectiles);

  // 敌方弹丸（暗影弓手射出）：飞行并命中玩家
  if (G.eprojectiles.length) {
    const pp = G.player;
    for (const pr of G.eprojectiles) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      // 岩石阻挡敌方弹丸
      if (pr.life > 0 && G.terrains.length) {
        for (const t of G.terrains) {
          if (!t.def.blockProj) continue;
          if (dist2(pr.x, pr.y, t.x, t.y) < (t.r - 2) * (t.r - 2)) { pr.life = 0; break; }
        }
      }
      if (pr.life > 0 && dist2(pr.x, pr.y, pp.x, pp.y) < (9 + pr.r) * (9 + pr.r)) {
        damagePlayer(pr.dmg, null);
        G.effects.push({ type: 'spark', x: pr.x, y: pr.y, col: '210,120,230', r: 9, t: 0.2, ttl: 0.2 });
        Sfx.arrowhit();
        pr.life = 0;
      }
    }
    compactLife(G.eprojectiles);
  }

  // 地面池（毒池 / 裂地带）
  if (G.pools.length) {
    const frogS = getSummon('frog');
    const evoSlow = frogS && frogS.evolved;
    const bloom = G.comboSet.has('toxicbloom');
    for (const pl of G.pools) {
      pl.t -= dt;
      pl.tick -= dt;
      if (pl.tick <= 0) {
        pl.tick = 0.5;
        const col = pl.hue === 'orange' ? '#ffb060' : '#9be84a';
        Grid.query(pl.x, pl.y, pl.r, e => {
          damageEnemy(e, pl.dps * 0.5, 0, 0, col, pl.src);
          if (!pl.noDot) applyDot(e, pl.dps * 0.4, 2, '#9be84a', pl.src, 'poison');
        });
        // 羁绊·腐生之愈：站在毒池里回血
        if (bloom && pl.hue === 'green' && p.hp < p.maxhp && dist2(p.x, p.y, pl.x, pl.y) < pl.r * pl.r) {
          p.hp = Math.min(p.maxhp, p.hp + 2);
          pushText(p.x, p.y - 14, '+2', 0.5, 0.5, '#7dff9a', 5.5);
        }
      }
      const sl = Math.max(pl.slow || 0, (evoSlow && pl.hue === 'green') ? 0.25 : 0);
      if (sl) G.slowZones.push({ x: pl.x, y: pl.y, r: pl.r, slow: sl });
    }
    compactTimed(G.pools);
  }

  // 火焰粒子
  for (const f of G.flames) {
    f.x += f.vx * dt; f.y += f.vy * dt; f.t -= dt;
    Grid.query(f.x, f.y, 12, e => {
      if (f.hit.has(e)) return;
      f.hit.add(e);
      damageEnemy(e, f.dmg, f.vx * 0.04, f.vy * 0.04, '#ff9040', 'firesprite');
    });
  }
  compactTimed(G.flames);

  // 狼王暗影轨迹
  if (G.trails.length) {
    trailTick -= dt;
    if (trailTick <= 0) {
      trailTick = 0.25;
      for (const tr of G.trails) {
        Grid.query(tr.x, tr.y, 18, e => damageEnemy(e, 6 * G.dmgMulV, 0, 0, '#d8b0ff', 'wolf'));
      }
    }
    for (const tr of G.trails) tr.t -= dt;
    compactTimed(G.trails);
  }

  // 敌人
  for (const e of G.enemies) {
    if (e.dead || e.gone) continue;
    if (e.jit > 0) e.jit -= dt;
    if (e.bladeCd > 0) e.bladeCd -= dt;
    if (e.guardCd > 0) e.guardCd -= dt;
    if (e.tauntT > 0) e.tauntT -= dt;
    if (e.vulnT > 0) e.vulnT -= dt;
    if (e.huntT > 0) e.huntT -= dt;
    // 血月变异：敌人持续缓慢回血（每秒约 0.8% 最大生命）
    if (hasMutation('bloodmoon') && e.hp < e.maxhp) {
      e.bmAcc = (e.bmAcc || 0) + dt;
      if (e.bmAcc >= 1) { e.bmAcc -= 1; e.hp = Math.min(e.maxhp, e.hp + e.maxhp * 0.008); }
    }
    // 精英护盾词缀：周期性获得护盾
    if (e.elite && e.affixes && e.affixes.indexOf('shield') >= 0) {
      e.shieldT -= dt;
      if (e.shieldT <= 0 && e.shieldHp <= 0) {
        e.shieldT = 8;
        e.shieldHp = e.maxhp * 0.15;
      }
    }
    // 被魅惑：倒戈攻击其他敌人
    if (e.charmT > 0) {
      e.charmT -= dt;
      if (e.charmT <= 0) {
        pushText(e.x, e.y - e.r - 6, '清醒了', 0.7, 0.7, '#aab', 5.5);
      } else {
        if (e.atkCd > 0) e.atkCd -= dt;
        const tgt = nearestEnemy(e.x, e.y, 240);
        if (tgt) {
          const dx = tgt.x - e.x, dy = tgt.y - e.y, d = Math.hypot(dx, dy) || 1;
          e.face = dx > 0 ? 1 : -1;
          if (d > tgt.r + e.r) {
            e.x += dx / d * e.spd * 1.1 * dt;
            e.y += dy / d * e.spd * 1.1 * dt;
          } else if (e.atkCd <= 0) {
            e.atkCd = 0.7;
            damageEnemy(tgt, e.dmg * 1.2, dx / d * 40, dy / d * 40, '#ff9ad5');
            G.effects.push({ type: 'slash', x: tgt.x, y: tgt.y, t: 0.12, ttl: 0.12, a: Math.atan2(dy, dx) });
          }
        } else {
          // 没有目标就跟着玩家走
          const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
          if (d > 60) { e.x += dx / d * e.spd * dt; e.y += dy / d * e.spd * dt; e.face = dx > 0 ? 1 : -1; }
        }
        e.bob += dt * 6;
        continue;
      }
    }
    // 持续伤害（灼烧/中毒/流血）
    if (e.dotT > 0) {
      e.dotT -= dt;
      e.dotTick -= dt;
      if (e.dotTick <= 0) {
        e.dotTick = 0.4;
        let dotDmg = e.dotDps * 0.4;
        // 羁绊·烈焰毒沼：毒池中被点燃的敌人灼烧伤害 ×1.5
        if (e.dotKind === 'burn' && G.comboSet.has('lavabog') && enemyInGreenPool(e)) dotDmg *= 1.5;
        damageEnemy(e, dotDmg, 0, 0, e.dotColor, e.dotSrc);
      }
      if (e.dotT <= 0) e.dotKind = null;
      if (e.dead || e.gone) continue;
    }
    let slowMul = 1;
    for (const z of G.slowZones) {
      if (dist2(e.x, e.y, z.x, z.y) < z.r * z.r) slowMul = Math.min(slowMul, 1 - z.slow);
    }
    // 冰霜羁绊一档减速（bondSlowT）
    if ((e.bondSlowT || 0) > 0) { e.bondSlowT -= dt; slowMul = Math.min(slowMul, 1 - BALANCE.bonds.frost.slowAmt); }
    // 羁绊临时标记计时衰减
    if ((e.shockT || 0) > 0) e.shockT -= dt;
    if ((e.quakeT || 0) > 0) e.quakeT -= dt;
    // 镰灵 B 形态印记引爆冷却（帧时驱动，尊重暂停/hitstop）
    if ((e._markBoomT || 0) > 0) { e._markBoomT -= dt; if (e._markBoomT <= 0) e._markBoom = false; }
    if (e.frozen > 0) { e.frozen -= dt; slowMul = 0; }
    if (e.stunT > 0) { e.stunT -= dt; slowMul = 0; }
    // Boss 技能组 ticking（在移动之前，以便冲锋覆盖正常移动）
    if (e.boss) bossSkillUpdate(e, dt);
    const dxp = p.x - e.x, dyp = p.y - e.y, dp = Math.hypot(dxp, dyp) || 1;
    // 财宝哥布林：远离玩家逃跑，太久追不上就溜走
    if (e.flee) {
      const fx = e.x - p.x, fy = e.y - p.y;
      e.x += (fx / dp * e.spd * slowMul + e.kbx) * dt;
      e.y += (fy / dp * e.spd * slowMul + e.kby) * dt;
      e.face = fx > 0 ? 1 : -1;
      e.kbx *= Math.max(0, 1 - dt * 7);
      e.kby *= Math.max(0, 1 - dt * 7);
      e.bob += dt * 10;
      e.fleeT = (e.fleeT || 0) + dt;
      if (e.fleeT > 16 || dp > 900) e.gone = true;
      continue;
    }
    // 暗影弓手：保持中距离，定期射出敌方弹丸
    if (e.def.ranged) {
      if (e.shootCd === undefined) e.shootCd = rand(1, 2.5);
      e.shootCd -= dt;
      const want = 175;
      let mvx = 0, mvy = 0;
      if (dp > want + 25) { mvx = dxp / dp; mvy = dyp / dp; }
      else if (dp < want - 35) { mvx = -dxp / dp; mvy = -dyp / dp; }
      e.x += (mvx * e.spd * slowMul + e.kbx) * dt;
      e.y += (mvy * e.spd * slowMul + e.kby) * dt;
      e.face = dxp > 0 ? 1 : -1;
      e.kbx *= Math.max(0, 1 - dt * 7); e.kby *= Math.max(0, 1 - dt * 7);
      e.bob += dt * 6;
      if (e.shootCd <= 0 && slowMul > 0 && dp < 360 && G.eprojectiles.length < 120) {
        e.shootCd = rand(2, 3.2);
        const sp = 155;
        G.eprojectiles.push({ x: e.x, y: e.y - 4, vx: dxp / dp * sp, vy: dyp / dp * sp, dmg: e.dmg, life: 3, r: 4 });
        G.effects.push({ type: 'spark', x: e.x, y: e.y - 4, col: '200,150,255', r: 7, t: 0.16, ttl: 0.16 });
        Sfx.arrow();
      }
      if (dp < e.r + 9) damagePlayer(e.dmg, e);
      continue;
    }
    // 自爆魔：贴近后点燃引信，引爆造成范围伤害
    if (e.def.bomber) {
      if (e.fuse === undefined) e.fuse = 0;
      if (e.fuse > 0) {
        e.fuse -= dt;
        e.bob += dt * 34;
        // 引信预警：脉冲红环 + 滴答声，给玩家躲避窗口
        e.fuseTick = (e.fuseTick || 0) - dt;
        if (e.fuseTick <= 0) {
          e.fuseTick = 0.13;
          G.effects.push({ type: 'enova', x: e.x, y: e.y - 2, t: 0.14, ttl: 0.14, r: 18, col: '255,90,60' });
          Sfx.fuse();
        }
        if (e.fuse <= 0) {
          // 爆炸：橙色冲击波 + 火光环 + 飞溅碎片 + 强震 + 定帧
          const R = 52;
          G.effects.push({ type: 'boom', x: e.x, y: e.y, t: 0.32, ttl: 0.32, r: R });
          G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.3, ttl: 0.3, r: R + 6, col: '255,170,60' });
          const parts = [];
          for (let i = 0; i < 8; i++) { const a = Math.random() * Math.PI * 2, sp = rand(60, 150); parts.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp }); }
          G.effects.push({ type: 'shatter', parts, c: '#ff8c3a', t: 0.45, ttl: 0.45 });
          G.shake = Math.max(G.shake, 0.22);
          hitStop(0.05);
          if (dist2(p.x, p.y, e.x, e.y) < R * R) damagePlayer(e.dmg, e);
          Sfx.boom();
          e.dead = true;
        }
        continue;
      }
      e.face = dxp > 0 ? 1 : -1;
      e.x += (dxp / dp * e.spd * slowMul + e.kbx) * dt;
      e.y += (dyp / dp * e.spd * slowMul + e.kby) * dt;
      e.kbx *= Math.max(0, 1 - dt * 7); e.kby *= Math.max(0, 1 - dt * 7);
      e.bob += dt * 8;
      if (dp < e.r + 22) { e.fuse = 0.55; Sfx.fuse(); }
      continue;
    }
    if (e.sweep) {
      e.x += (e.sweep.vx * slowMul + e.kbx) * dt;
      e.y += (e.sweep.vy * slowMul + e.kby) * dt;
      e.face = e.sweep.vx > 0 ? 1 : -1;
      if (dp > 850) { e.gone = true; continue; }
    } else if (e.boss && e.charging > 0) {
      // Boss 冲锋：高速冲刺，接触玩家造成伤害
      e.charging -= dt;
      e.x += e.chargeVx * dt;
      e.y += e.chargeVy * dt;
      e.face = e.chargeVx > 0 ? 1 : -1;
      if (dist2(p.x, p.y, e.x, e.y) < (e.r + 10) * (e.r + 10)) {
        damagePlayer(e.dmg * 1.3, e);
        e.charging = 0;
        G.effects.push({ type: 'enova', x: e.x, y: e.y, t: 0.2, ttl: 0.2, r: 20, col: '255,200,100' });
      }
    } else {
      let tx = p.x, ty = p.y;
      if (e.tauntT > 0 && G.golemPos) { tx = G.golemPos.x; ty = G.golemPos.y; }
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
      e.face = dx > 0 ? 1 : -1;
      const stop = (e.tauntT > 0 && G.golemPos) ? 14 : 0;
      if (d > stop) {
        e.x += (dx / d * e.spd * slowMul + e.kbx) * dt;
        e.y += (dy / d * e.spd * slowMul + e.kby) * dt;
      } else {
        e.x += e.kbx * dt; e.y += e.kby * dt;
      }
      if (dp > 900) { const np = spawnPos(); e.x = np.x; e.y = np.y; }
    }
    e.kbx *= Math.max(0, 1 - dt * 7);
    e.kby *= Math.max(0, 1 - dt * 7);
    e.bob += dt * 6;
    // 精英磁力词缀：吸引玩家
    if (e.elite && e.affixes && e.affixes.indexOf('magnet') >= 0) {
      const md2 = dist2(e.x, e.y, p.x, p.y);
      if (md2 < 14400 && md2 > 400) {
        const md = Math.sqrt(md2);
        const force = 35 * (1 - md / 120);
        p.x += (e.x - p.x) / md * force * dt;
        p.y += (e.y - p.y) / md * force * dt;
      }
    }
    if (dp < e.r + 9 && !(e.boss && e.charging > 0)) damagePlayer(e.dmg, e);
    // Boss 阶段：半血狂暴召唤援军，残血再度加速
    if (e.boss) {
      if (!e.phase2 && e.hp < e.maxhp * 0.5) {
        e.phase2 = true;
        e.spdMul = Math.max(e.spdMul || 1, 1.3);
        e.spd = e.baseSpd * Math.min(e.spdMul, 1.5);
        e.dmg *= 1.2;
        banner('⚠ ' + (e.name || nameOf(e.type)) + ' 狂暴了！');
        G.shake = Math.max(G.shake, 0.3);
        hitStop(0.08);
        const adds = curStage().boss.adds;
        for (let i = 0; i < 10; i++) {
          const a = i / 10 * Math.PI * 2;
          spawnEnemy(adds, { x: e.x + Math.cos(a) * 70, y: e.y + Math.sin(a) * 70 });
        }
      }
      if (!e.phase3 && e.hp < e.maxhp * 0.2) {
        e.phase3 = true;
        e.spdMul = Math.max(e.spdMul || 1, 1.2);
        e.spd = e.baseSpd * Math.min(e.spdMul, 1.5);
        banner((e.name || nameOf(e.type)) + ' 进入濒死狂怒！', 1);
        const adds = curStage().boss.adds;
        for (let i = 0; i < 8; i++) {
          const a = i / 8 * Math.PI * 2;
          spawnEnemy(adds, { x: e.x + Math.cos(a) * 60, y: e.y + Math.sin(a) * 60 });
        }
      }
    }
  }
  compactEnemies();

  // 地形：敌人岩石推出 + 岩浆/传送门（敌人 AI 移动之后做位置修正与区域效果）
  if (G.terrains.length) {
    for (const e of G.enemies) {
      if (e.dead || e.gone) continue;
      pushOutTerrain(e, e.r);
      terrainHazardPass(e, dt, false);
    }
    compactEnemies();
  }

  // 精英爆炸词缀：延迟引爆（有预警圈，到期造成范围伤害）
  if (G.affixBooms && G.affixBooms.length) {
    for (const b of G.affixBooms) {
      b.t -= dt;
      if (b.t <= 0 && !b.fired) {
        b.fired = true;
        G.effects.push({ type: 'boom', x: b.x, y: b.y, t: 0.35, ttl: 0.35, r: b.r });
        G.effects.push({ type: 'enova', x: b.x, y: b.y, t: 0.3, ttl: 0.3, r: b.r + 6, col: '255,100,40' });
        if (dist2(p.x, p.y, b.x, b.y) < b.r * b.r) damagePlayer(b.dmg, null);
        G.shake = Math.max(G.shake, 0.12);
        Sfx.boom();
      }
    }
    compactTimed(G.affixBooms, -0.1);
  }

  // 宝石
  const magnetR = 55 * (1 + 0.3 * plv('magnet') + 0.3 * (G.rnBonus && G.rnBonus.magnet || 0)) * (1 + 0.15 * Save.shopLvl('magnet')) * (hasPact('pact_greed') ? 2 : 1);
  for (const g of G.gems) {
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1;
    if (d < magnetR || g.pull) {
      g.pull = true;
      g.x += dx / d * 340 * dt; g.y += dy / d * 340 * dt;
    }
    if (d < 14) {
      g.got = true;
      gainXP(g.v);
      Sfx.pickup();
    }
  }
  compactGot(G.gems);

  // 掉落物
  for (const it of G.items) {
    const dx = p.x - it.x, dy = p.y - it.y, d = Math.hypot(dx, dy) || 1;
    if (it.type === 'coin' && (d < magnetR || it.pull)) {
      it.pull = true;
      it.x += dx / d * 340 * dt; it.y += dy / d * 340 * dt;
    }
    const pickR = it.type === 'chest' ? 20 : (it.type === 'shrine' || it.type === 'cursedshrine') ? 18 : 16;
    if (d < pickR) {
      it.got = true;
      if (it.type === 'coin') {
        const g = Math.round(it.v * goldMul()) || 1;
        G.goldRun += g; Save.addGold(g);
        Sfx.coin();
      } else if (it.type === 'chicken') {
        p.hp = Math.min(p.maxhp, p.hp + 30);
        Sfx.heal();
        pushText(p.x, p.y - 14, '+30', 0.8, 0.8, '#7dff9a', 7);
      } else if (it.type === 'magnet') {
        for (const g of G.gems) g.pull = true;
        for (const o of G.items) if (o.type === 'coin') o.pull = true;
        banner('磁力爆发！全图吸取', 1);
        Sfx.chest();
      } else if (it.type === 'bomb') {
        G.effects.push({ type: 'flash', t: 0.35, ttl: 0.35 });
        G.shake = Math.max(G.shake, 0.3);
        Grid.query(p.x, p.y, 420, e => damageEnemy(e, 150 * G.dmgMulV, 0, 0, '#ffd866', 'bomb'));
        Sfx.boom();
      } else if (it.type === 'chest') {
        G.state = 'chest';
        G.chestsOpened = (G.chestsOpened || 0) + 1;
        Sfx.chest();
        UI.showChest(openChest());
      } else if (it.type === 'shrine') {
        triggerShrine(false);
      } else if (it.type === 'cursedshrine') {
        triggerShrine(true);
      }
    }
  }
  compactGot(G.items);

  // 神秘商人：靠近自动开店 + 停留时间倒计时
  if (G.merchant) {
    const mdx = p.x - G.merchant.x, mdy = p.y - G.merchant.y;
    if (Math.hypot(mdx, mdy) < MERCHANT_PROXIMITY) {
      openMerchant();
    } else {
      G.merchant.ttl -= dt;
      if (G.merchant.ttl <= 0) G.merchant = null;
    }
  }

  // 特效 & 文字
  if (G.perf && G.perf.reduceParticles) {
    if (G.effects.length > 80) G.effects.length = 80;
    if (G.flames.length > 80) G.flames.length = 80;
    if (G.trails.length > 80) G.trails.length = 80;
  }
  for (const fx of G.effects) {
    fx.t -= dt;
    if (fx.type === 'shatter') {
      for (const pt of fx.parts) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; }
    }
  }
  compactTimed(G.effects);
  for (const t of G.texts) { t.t -= dt; t.y -= 18 * dt; }
  compactTexts();
  if (G.shake > 0) G.shake -= dt;

  // 相机跟随
  G.camera.x += (p.x - G.camera.x) * Math.min(1, dt * 8);
  G.camera.y += (p.y - G.camera.y) * Math.min(1, dt * 8);

  // 升级触发
  if (G.pendingLv > 0 && G.state === 'playing') {
    G.state = 'levelup';
    Sfx.levelup();
    UI.showLevelUp(buildOptions());
  }

  // 召唤物技能二选一触发
  if (G.skillQueue.length && G.state === 'playing') {
    G.state = 'skillpick';
    UI.showSkillPick(G.skillQueue.shift());
  }

  // P2.4：进化二选一触发（排在升级和技能选择之后，避免互相吞弹窗）
  if (G.pendingEvos.length && G.state === 'playing') {
    G.state = 'evopick';
    UI.showEvoPick(G.pendingEvos.shift());
  }

  // 胜利 / 无尽模式
  if (G.time >= GAME_DURATION && G.state === 'playing') {
    if (!G.endless) {
      endRun(true);
    } else if (!G.endlessOn) {
      G.endlessOn = true;
      G.endlessEventT = ENDLESS_EVENT_INTERVAL;
      G.endlessBossT = G.bossRef ? ENDLESS_BOSS_INTERVAL : 30;
      G.mutationTimer = MUTATION_FIRST;
      banner('∞ 无尽模式：活得越久，怪越凶！');
    }
  }
  // 无尽模式变异因子：周期性叠加（永久、累计，不重复抽取）
  if (G.endlessOn && G.state === 'playing') {
    G.mutationTimer -= dt;
    if (G.mutationTimer <= 0 && G.mutations.length < MUTATION_DEFS.length) {
      G.mutationTimer = MUTATION_INTERVAL;
      addMutation();
    }
  }
}

// ===================== 渲染 =====================
const DamageTextAtlases = Object.create(null);
const FloatingTextCache = Object.create(null);
const DamageGlyphs = '0123456789+-';
function bakeDamageTextAtlas(color, size) {
  const px = Math.ceil(size + 5);
  const key = color + '|' + px;
  let atlas = DamageTextAtlases[key];
  if (atlas) return atlas;
  const cellW = Math.ceil(px * 0.75) + 2;
  const cellH = px + 4;
  const c = document.createElement('canvas');
  c.width = cellW * DamageGlyphs.length;
  c.height = cellH;
  const x = c.getContext('2d', { alpha: true });
  x.font = 'bold ' + px + 'px monospace';
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.fillStyle = color;
  for (let i = 0; i < DamageGlyphs.length; i++) {
    x.fillText(DamageGlyphs[i], i * cellW + cellW / 2, px + 1);
  }
  atlas = DamageTextAtlases[key] = { img: c, cellW, cellH, baseline: px + 1 };
  return atlas;
}
function drawDamageText(txt, x, y, color, size) {
  txt = String(txt);
  for (let i = 0; i < txt.length; i++) {
    if (DamageGlyphs.indexOf(txt.charAt(i)) < 0) return false;
  }
  const atlas = bakeDamageTextAtlas(color, size);
  const totalW = atlas.cellW * txt.length;
  let dx = ((x - totalW / 2) | 0);
  const dy = ((y - atlas.baseline) | 0);
  for (let i = 0; i < txt.length; i++) {
    const idx = DamageGlyphs.indexOf(txt.charAt(i));
    ctx.drawImage(atlas.img, idx * atlas.cellW, 0, atlas.cellW, atlas.cellH, dx, dy, atlas.cellW, atlas.cellH);
    dx += atlas.cellW;
  }
  return true;
}
function drawCachedFloatingText(txt, x, y, color, size) {
  txt = String(txt);
  const px = Math.ceil(size + 5);
  const key = txt + '|' + color + '|' + px;
  let cached = FloatingTextCache[key];
  if (!cached) {
    const c = document.createElement('canvas');
    const m = c.getContext('2d', { alpha: true });
    m.font = 'bold ' + px + 'px monospace';
    const w = Math.ceil(m.measureText(txt).width) + 4;
    const h = px + 4;
    c.width = Math.max(1, w);
    c.height = h;
    const x2 = c.getContext('2d', { alpha: true });
    x2.font = 'bold ' + px + 'px monospace';
    x2.textAlign = 'center';
    x2.textBaseline = 'alphabetic';
    x2.fillStyle = color;
    x2.fillText(txt, w / 2, px + 1);
    cached = FloatingTextCache[key] = { img: c, w, h, baseline: px + 1 };
  }
  ctx.drawImage(cached.img, (x - cached.w / 2) | 0, (y - cached.baseline) | 0, cached.w, cached.h);
}

function drawSpriteCache(cached, x, y, flip, alpha) {
  const ix = x | 0, iy = y | 0;
  if (alpha < 1) ctx.globalAlpha = alpha;
  if (flip) {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(-1, 1);
    ctx.drawImage(cached.img, cached.dx | 0, cached.dy | 0, cached.w, cached.h);
    ctx.restore();
  } else {
    ctx.drawImage(cached.img, (ix + cached.dx) | 0, (iy + cached.dy) | 0, cached.w, cached.h);
  }
  if (alpha < 1) ctx.globalAlpha = 1;
}

function drawSprite(name, x, y, scale = 1, flip = false, alpha = 1, white = false) {
  const cached = buildSpriteSizeCache(name, scale, white ? 'white' : 'normal');
  if (!cached) return;
  drawSpriteCache(cached, x, y, flip, alpha);
}
// 友方绘制：带荧绿描边，和敌人一眼区分
function drawAlly(name, x, y, scale = 1, flip = false, alpha = 1) {
  const img = buildSpriteSizeCache(name, scale, 'normal');
  if (!img) return;
  const outline = buildSpriteSizeCache(name, scale, 'outline');
  if (flip) {
    ctx.save();
    const ix = x | 0, iy = y | 0;
    ctx.translate(ix, iy);
    ctx.scale(-1, 1);
    if (outline) {
      ctx.globalAlpha = alpha * 0.8;
      ctx.drawImage(outline.img, outline.dx | 0, outline.dy | 0, outline.w, outline.h);
    }
    ctx.globalAlpha = alpha;
    ctx.drawImage(img.img, img.dx | 0, img.dy | 0, img.w, img.h);
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  if (outline) drawSpriteCache(outline, x, y, false, alpha * 0.8);
  drawSpriteCache(img, x, y, false, alpha);
}
function blob(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
// 友方脚下标记：阴影 + 绿圈
function friendMark(x, y, r) {
  shadow(x, y, r);
  ctx.strokeStyle = 'rgba(120,255,170,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x, y + 2, r + 3, (r + 3) * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
}
// 召唤物头顶战斗等级
function drawSummonLevelAt(s, x, y, max) {
  if (max) blob(x, y + 1, 9, 'rgba(255,216,102,0.10)');  // 满级金辉
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText('Lv' + s.clvl, (x + 0.5) | 0, (y - 17.5) | 0);
  ctx.fillStyle = max ? '#ffd866' : '#9fffc0';
  ctx.fillText('Lv' + s.clvl, x | 0, (y - 18) | 0);
}
function drawSummonLevel(s) {
  if (s.key === 'orbitblade') return;
  const max = s.clvl >= CLVL_MAX;
  ctx.font = 'bold 5px monospace';
  ctx.textAlign = 'center';
  if (s.units) {
    for (let i = 0; i < s.units.length; i++) drawSummonLevelAt(s, s.units[i].x, s.units[i].y, max);
    return;
  }
  if (s.key === 'butterfly') {
    const p = G.player;
    drawSummonLevelAt(s, p.x + Math.cos(s.a) * 24, p.y - 18 + Math.sin(s.a) * 10, max);
    return;
  }
  if (s.x !== undefined && s.y !== undefined) drawSummonLevelAt(s, s.x, s.y, max);
}
let ShadowTex = null;
function shadow(x, y, r) {
  if (!ShadowTex) {
    ShadowTex = document.createElement('canvas');
    ShadowTex.width = 32; ShadowTex.height = 16;
    const s = ShadowTex.getContext('2d');
    s.fillStyle = 'rgba(0,0,0,0.28)';
    s.beginPath(); s.ellipse(16, 8, 15, 7, 0, 0, Math.PI * 2); s.fill();
  }
  ctx.drawImage(ShadowTex, (x - r) | 0, (y + 3 - r * 0.45) | 0, r * 2, r * 0.9);
}

// ===================== 地形渲染 =====================
// 在地面层之上、实体之下绘制区域效果与障碍物
// 地形渲染：地面层之上、轨迹/毒池/实体之下
function renderTerrain() {
  if (!G.terrains || !G.terrains.length) return;
  // 先画非固体（岩浆/泥沼/传送门），再画固体岩石（盖在地面效果之上）
  for (const t of G.terrains) {
    if (t.def.solid) continue;
    const r = t.r, tt = G.time + t.bob;
    if (t.type === 'lava') {
      const pulse = 0.85 + Math.sin(tt * 3) * 0.15;
      blob(t.x, t.y, r, `rgba(180,50,20,${0.5 * pulse})`);
      blob(t.x, t.y, r * 0.72, `rgba(255,110,40,${0.55 * pulse})`);
      blob(t.x, t.y, r * 0.4, `rgba(255,180,60,${0.45 * pulse})`);
      ctx.strokeStyle = `rgba(255,140,50,${0.6 * pulse})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      // 翻涌火星气泡
      for (let i = 0; i < 3; i++) {
        const a = tt * 1.3 + i * 2.1, rr = r * 0.55;
        blob(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr * 0.7, 2.4, `rgba(255,210,120,${0.5 + 0.2 * Math.sin(tt * 3 + i)})`);
      }
    } else if (t.type === 'mud') {
      blob(t.x, t.y, r, 'rgba(60,42,24,0.55)');
      blob(t.x, t.y, r * 0.78, 'rgba(90,64,36,0.5)');
      // 缓慢涟漪
      const ripple = (tt * 0.12) % 1;
      ctx.strokeStyle = `rgba(120,90,50,${0.4 * (1 - ripple)})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, r * (0.4 + ripple * 0.6), 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(40,28,16,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      // 浑浊气泡
      for (let i = 0; i < 2; i++) {
        const a = tt * 0.8 + i * 2.6, rr = r * 0.5;
        blob(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr * 0.6, 1.8, `rgba(140,110,70,${0.4 + 0.2 * Math.sin(tt * 2 + i)})`);
      }
    } else if (t.type === 'portal') {
      const sp = tt * 4;
      blob(t.x, t.y, r, 'rgba(80,40,140,0.4)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const rr = r * (0.4 + i * 0.2) * (0.9 + Math.sin(sp + i) * 0.1);
        ctx.strokeStyle = `rgba(159,110,255,${0.5 - i * 0.12})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(t.x, t.y, rr, sp * (i + 1) * 0.5, sp * (i + 1) * 0.5 + Math.PI * 1.5); ctx.stroke();
      }
      blob(t.x, t.y, 3 + Math.sin(sp) * 1, 'rgba(220,180,255,0.8)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,80,200,0.4)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
    } else if (t.type === 'ice') {
      // 冰面：淡蓝半透明镜面 + 光泽高光 + 冰晶裂纹
      blob(t.x, t.y, r, 'rgba(180,225,255,0.45)');
      blob(t.x, t.y, r * 0.78, 'rgba(210,240,255,0.4)');
      const sh = 0.5 + Math.sin(tt * 1.5) * 0.12;
      blob(t.x - r * 0.25, t.y - r * 0.3, r * 0.35, `rgba(255,255,255,${0.32 * sh})`);
      ctx.strokeStyle = 'rgba(200,230,255,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = tt * 0.3 + i * 2.1, rr = r * 0.5;
        ctx.strokeStyle = `rgba(255,255,255,${0.22 + 0.1 * Math.sin(tt + i)})`; ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(t.x + Math.cos(a) * rr * 0.3, t.y + Math.sin(a) * rr * 0.3);
        ctx.lineTo(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr);
        ctx.stroke();
      }
    } else if (t.type === 'quicksand') {
      // 流沙：黄沙旋涡 + 向心凹陷
      blob(t.x, t.y, r, 'rgba(200,170,90,0.5)');
      blob(t.x, t.y, r * 0.7, 'rgba(170,140,70,0.45)');
      const sw = tt * 1.5;
      for (let i = 0; i < 3; i++) {
        const phase = sw + i * 2.1, rr = r * (0.3 + i * 0.2);
        ctx.strokeStyle = `rgba(120,95,50,${0.4 - i * 0.08})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(t.x, t.y, rr, phase, phase + Math.PI * 1.3); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(100,75,40,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      blob(t.x, t.y, r * 0.18, 'rgba(80,60,30,0.5)');
    } else if (t.type === 'voidrift') {
      // 虚空裂隙：紫色裂口 + 脉冲预警环（即将爆发时扩张）
      const ph = tt * 3;
      blob(t.x, t.y, r, 'rgba(120,50,180,0.4)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const rr = r * (0.4 + i * 0.2) * (0.9 + Math.sin(ph + i) * 0.12);
        ctx.strokeStyle = `rgba(200,110,255,${0.5 - i * 0.12})`; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(t.x, t.y, rr, ph * (i + 1) * 0.5, ph * (i + 1) * 0.5 + Math.PI * 1.5); ctx.stroke();
      }
      blob(t.x, t.y, 3 + Math.sin(ph) * 1.5, 'rgba(230,180,255,0.85)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(160,90,220,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      if (t.pulseT !== undefined && t.pulseT <= t.def.pulseWind) {
        const k = 1 - t.pulseT / t.def.pulseWind;
        const wr = t.def.pulseR * k;
        ctx.strokeStyle = `rgba(255,80,220,${0.3 + 0.5 * k})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(t.x, t.y, wr, 0, Math.PI * 2); ctx.stroke();
        blob(t.x, t.y, wr, `rgba(200,110,255,${0.08 * k})`);
      }
    }
  }
  // 固体障碍（带阴影，压在地面效果之上）：墓碑用专属精灵，其余按岩石绘制
  for (const t of G.terrains) {
    if (!t.def.solid) continue;
    const r = t.r;
    shadow(t.x, t.y, r * 0.9);
    if (t.type === 'tombstone') {
      drawSprite('tombstone', t.x, t.y, 1.8);
      ctx.strokeStyle = 'rgba(40,40,50,0.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
    } else {
      blob(t.x, t.y, r, '#6a6a78');
      blob(t.x - r * 0.25, t.y - r * 0.3, r * 0.55, '#8a8a96');
      blob(t.x + r * 0.2, t.y + r * 0.15, r * 0.35, '#5a5a68');
      ctx.strokeStyle = 'rgba(40,40,50,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

function render(alpha = 1) {
  // F-001：渲染中途抛异常也必须恢复真实坐标，否则插值坐标会永久污染逻辑状态
  beginInterpolatedRender(alpha);
  try { renderFrame(alpha); } finally { endInterpolatedRender(); }
}

function renderFrame(alpha = 1) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = GroundBg;
  ctx.fillRect(0, 0, VW, VH);
  ctx.imageSmoothingEnabled = false;

  const z = G.camera.zoom;
  let sx = 0, sy = 0;
  if (G.shake > 0) { sx = rand(-3, 3); sy = rand(-3, 3); }
  const cx = G.camera.x + sx, cy = G.camera.y + sy;
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cx * z), DPR * (VH / 2 - cy * z));

  // 地面
  if (GroundTile) {
    const T = 160;
    const hw = VW / z / 2, hh = VH / z / 2;
    const x0 = Math.floor((cx - hw) / T), x1 = Math.floor((cx + hw) / T);
    const y0 = Math.floor((cy - hh) / T), y1 = Math.floor((cy + hh) / T);
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
      ctx.drawImage(GroundTile, i * T, j * T);
    }
  }

  if (G.state === 'menu') { drawJoystick(); return; }

  const p = G.player;

  // 地形（地面层之上、实体之下）
  renderTerrain();

  // 狼王轨迹
  for (const tr of G.trails) blob(tr.x, tr.y, 9, `rgba(150,80,255,${0.30 * tr.t / tr.ttl})`);

  // 地面池（绿=毒池 / 橙=裂地带）
  for (const pl of G.pools) {
    const a = Math.min(1, pl.t / 0.6);
    const org = pl.hue === 'orange';
    blob(pl.x, pl.y, pl.r, org ? `rgba(230,130,40,${0.14 * a})` : `rgba(110,200,60,${0.14 * a})`);
    ctx.strokeStyle = org ? `rgba(255,170,80,${0.3 * a})` : `rgba(140,230,90,${0.3 * a})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2); ctx.stroke();
    const bx = pl.x + Math.sin(G.time * 3 + pl.r) * pl.r * 0.4;
    blob(bx, pl.y + Math.cos(G.time * 2.3 + pl.r) * pl.r * 0.3, 2, org ? `rgba(255,200,120,${0.5 * a})` : `rgba(180,240,120,${0.5 * a})`);
  }

  // 宝石
  for (const g of G.gems) {
    const big = g.v >= 10;
    const img = Sprites.gem;
    const s = big ? 1.5 : 1;
    ctx.drawImage(img, (g.x - img.width * s / 2) | 0, (g.y - img.height * s / 2) | 0, img.width * s, img.height * s);
  }
  // 掉落物
  for (const it of G.items) {
    const bobY = Math.sin(G.time * 4 + it.bob) * 2;
    const isShrine = it.type === 'shrine' || it.type === 'cursedshrine';
    if (it.type === 'chest') blob(it.x, it.y, 12, 'rgba(255,216,102,0.18)');
    else if (it.type === 'shrine') blob(it.x, it.y, 14 + Math.sin(G.time * 3) * 2, 'rgba(110,231,255,0.16)');
    else if (it.type === 'cursedshrine') blob(it.x, it.y, 14 + Math.sin(G.time * 3) * 2, 'rgba(255,95,160,0.18)');
    drawSprite(it.type, it.x, it.y + (isShrine ? 0 : bobY), 1);
  }

  // 神秘商人 NPC
  if (G.merchant) {
    const m = G.merchant;
    const mbob = Math.sin(G.time * 3 + m.bob) * 1.5;
    // 光晕（吸引玩家靠近）
    blob(m.x, m.y, 16 + Math.sin(G.time * 2.5) * 2, 'rgba(255,216,102,0.16)');
    shadow(m.x, m.y, 7);
    drawSprite('merchant', m.x, m.y + mbob, 1);
    // 头顶金币标记
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd866';
    ctx.fillText('◆', m.x, m.y - 14 + Math.sin(G.time * 4) * 1);
  }

  // Boss 技能预警 & 精英爆炸词缀预警（地面层，敌人之下）
  for (const e of G.enemies) {
    if (e.warns && e.warns.length) {
      for (const w of e.warns) {
        if (w.fired) continue;
        const k = Math.max(0, w.t / w.ttl);
        if (w.kind === 'radial') {
          ctx.strokeStyle = `rgba(255,80,40,${0.6 * (1 - k * 0.5)})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 8 + (1 - k) * 12, 0, Math.PI * 2); ctx.stroke();
        } else if (w.kind === 'charge') {
          const dx = w.tx - e.x, dy = w.ty - e.y, d = Math.hypot(dx, dy) || 1;
          const len = 400;
          ctx.strokeStyle = `rgba(255,80,40,${0.4 + 0.3 * (1 - k)})`;
          ctx.lineWidth = 2 + (1 - k) * 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + dx / d * len, e.y + dy / d * len);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (w.kind === 'bombard') {
          ctx.strokeStyle = `rgba(255,100,40,${0.5 * k + 0.2})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(w.x, w.y, BOSS_SKILLS.bombard.r, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = `rgba(255,80,30,${0.10 * k})`;
          ctx.fill();
        }
      }
    }
  }
  if (G.affixBooms && G.affixBooms.length) {
    for (const b of G.affixBooms) {
      if (b.fired) continue;
      const k = Math.max(0, b.t / b.ttl);
      ctx.strokeStyle = `rgba(255,100,40,${0.5 * k + 0.2})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(255,80,30,${0.10 * k})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,160,60,${0.3 + 0.2 * Math.sin(G.time * 10)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1 - k * 0.3), 0, Math.PI * 2); ctx.stroke();
    }
  }

  // 敌人（按 y 排序压个简单深度；原地排序避免每帧拷贝数组，逻辑不依赖顺序）
  G.enemies.sort((a, b) => a.y - b.y);
  for (const e of G.enemies) {
    const jx = e.jit > 0 ? rand(-1.5, 1.5) : 0;
    if (e.charmT > 0) friendMark(e.x, e.y, e.r * 0.9 + 1);
    shadow(e.x, e.y, e.r * 0.9);
    // Boss 狂暴染色
    if (e.boss && e.enraged) blob(e.x, e.y, e.r + 4, 'rgba(255,40,20,0.2)');
    const sc = e.mini ? 2.2 : e.elite ? 1.5 : 1;
    const al = e.ghost ? 0.75 : 1;
    drawSprite(e.def.sprite, e.x + jx, e.y + Math.sin(e.bob) * 1.2, sc, e.face < 0, al, e.jit > 0.05);
    // 精英词缀视觉：彩色描边 + 词缀名 + 护盾光环
    if (e.elite && e.affixes && e.affixes.length) {
      for (let i = 0; i < e.affixes.length; i++) {
        const af = ELITE_AFFIXES[e.affixes[i]];
        if (!af) continue;
        ctx.strokeStyle = af.color;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 2 + i * 2, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // 护盾词缀：护盾光环
      if (e.affixes.indexOf('shield') >= 0 && e.shieldHp > 0) {
        ctx.strokeStyle = 'rgba(125,228,255,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (e.charmT > 0) {
      // 头顶粉心，剩 3 秒开始闪烁提示快清醒
      if (!(e.charmT < 3 && ((G.time * 6) | 0) % 2 === 0)) {
        ctx.font = 'bold 6px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff9ad5';
        ctx.fillText('♥', e.x, e.y - e.r * 2 - 2 + Math.sin(G.time * 5) * 1);
      }
    }
    if (e.flee) {
      blob(e.x, e.y - e.r * 0.5, e.r + 3 + Math.sin(G.time * 6) * 1.5, 'rgba(255,216,102,0.16)');
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd866';
      ctx.fillText('◆', e.x, e.y - e.r * 2 - 3 + Math.sin(G.time * 5));
    }
    if (e.frozen > 0) blob(e.x, e.y - e.r * 0.5, e.r + 2, 'rgba(150,220,255,0.4)');
    if (e.dotT > 0) blob(e.x + Math.sin(e.bob * 1.7) * 3, e.y - e.r * 1.8, 1.4, e.dotColor);
    if (e.boss || e.elite || e.mini) {
      const w = e.boss ? 40 : e.mini ? 32 : 24;
      ctx.fillStyle = '#300';
      ctx.fillRect(e.x - w / 2, e.y - e.r * 2.4, w, 3);
      ctx.fillStyle = e.boss ? '#ff3050' : '#ffd866';
      ctx.fillRect(e.x - w / 2, e.y - e.r * 2.4, w * Math.max(0, e.hp / e.maxhp), 3);
    }
    // 精英词缀名（血条上方）
    if (e.elite && e.affixes && e.affixes.length) {
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < e.affixes.length; i++) {
        const af = ELITE_AFFIXES[e.affixes[i]];
        if (!af) continue;
        const ty = e.y - e.r * 2.4 - 3 - i * 6;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillText(af.name, e.x + 0.5, ty + 0.5);
        ctx.fillStyle = af.color;
        ctx.fillText(af.name, e.x, ty);
      }
    }
  }

  // 召唤物（脚下绿圈标记区分敌我）
  for (const s of G.summons) {
    if (s.units) for (const u of s.units) friendMark(u.x, u.y, 5);
    else if (s.key === 'turtle' || s.key === 'golem' || s.key === 'frog' || s.key === 'reaper') friendMark(s.x, s.y, 7);
    s.draw();
  }
  // 亡灵羁绊临时骷髅（无 skeleton 随从时的弱化单位）
  drawTempSkels();
  // 召唤物头顶战斗等级
  for (const s of G.summons) drawSummonLevel(s);

  // 玩家（受击时闪烁）
  if (!(p.iframes > 0 && ((G.time * 12) | 0) % 2 === 0)) {
    shadow(p.x, p.y, 6);
    drawSprite('player', p.x, p.y + (p.moving ? Math.sin(G.time * 12) * 1 : 0), 1, p.face < 0);
  }
  // 玩家血条
  ctx.fillStyle = '#300';
  ctx.fillRect(p.x - 10, p.y - 19, 20, 3);
  ctx.fillStyle = p.hp / p.maxhp > 0.35 ? '#5dde5d' : '#ff5050';
  ctx.fillRect(p.x - 10, p.y - 19, 20 * Math.max(0, p.hp / p.maxhp), 3);
  // 护盾条
  if (p.shield > 0) {
    ctx.fillStyle = '#7de4ff';
    ctx.fillRect(p.x - 10, p.y - 21.5, 20 * Math.min(1, p.shield / 25), 1.5);
  }

  // 投射物 & 火焰
  for (const pr of G.projectiles) {
    if (pr.kind === 'bee') {
      const wing = ((G.time * 20) | 0) % 2 === 0;
      blob(pr.x, pr.y - 2, wing ? 2 : 1.4, 'rgba(223,234,255,0.8)');
      blob(pr.x, pr.y, 2.4, '#ffd23f');
      blob(pr.x + 1, pr.y, 1.1, '#2a2118');
    } else if (pr.kind === 'glob') {
      blob(pr.x, pr.y, 3.5, '#6ec24a');
      blob(pr.x, pr.y, 2, '#b8e86a');
    } else if (pr.kind === 'rock') {
      blob(pr.x, pr.y, 3, '#8a8a96');
      blob(pr.x, pr.y, 1.5, '#a8a8b4');
    } else {
      blob(pr.x, pr.y, 3.5, '#ff8c1a');
      blob(pr.x, pr.y, 2, '#ffd23f');
    }
  }
  // 敌方弹丸
  for (const pr of G.eprojectiles) {
    blob(pr.x, pr.y, pr.r + 1.5, 'rgba(180,60,200,0.35)');
    blob(pr.x, pr.y, pr.r, '#c84ad0');
    blob(pr.x, pr.y, pr.r * 0.5, '#ffd0ff');
  }
  for (const f of G.flames) {
    blob(f.x, f.y, 4.5 * (f.t / f.ttl) + 1.5, `rgba(255,${120 + (135 * f.t / f.ttl) | 0},40,${0.8 * f.t / f.ttl})`);
  }

  // 特效
  for (const fx of G.effects) {
    const k = fx.t / fx.ttl;
    if (fx.type === 'lightning') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(160,220,255,${k})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx.pts[0].x, fx.pts[0].y);
      for (let i = 1; i < fx.pts.length; i++) ctx.lineTo(fx.pts[i].x, fx.pts[i].y);
      ctx.stroke();
      ctx.restore();
    } else if (fx.type === 'bolt') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(200,235,255,${k})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(fx.x + rand(-3, 3), fx.y - 200);
      ctx.lineTo(fx.x + rand(-6, 6), fx.y - 100);
      ctx.lineTo(fx.x, fx.y);
      ctx.stroke();
      blob(fx.x, fx.y, 18 * (1 - k) + 4, `rgba(180,225,255,${k * 0.6})`);
      ctx.restore();
    } else if (fx.type === 'slash') {
      ctx.strokeStyle = `rgba(255,255,255,${k})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 8, fx.a - 0.7, fx.a + 0.7);
      ctx.stroke();
    } else if (fx.type === 'boom') {
      blob(fx.x, fx.y, fx.r * (1 - k), `rgba(255,140,26,${k * 0.5})`);
    } else if (fx.type === 'freeze') {
      ctx.strokeStyle = `rgba(160,220,255,${k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k * 0.3), 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'poof') {
      blob(fx.x, fx.y, fx.r * (1.6 - k), `rgba(200,200,220,${k * 0.5})`);
    } else if (fx.type === 'spark') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const col = fx.col || '255,255,255';
      ctx.strokeStyle = `rgba(${col},${k})`;
      ctx.lineWidth = 1.4;
      const r1 = fx.r * (1 - k), r0 = r1 * 0.4;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + 0.5;
        ctx.beginPath();
        ctx.moveTo(fx.x + Math.cos(a) * r0, fx.y + Math.sin(a) * r0);
        ctx.lineTo(fx.x + Math.cos(a) * r1, fx.y + Math.sin(a) * r1);
        ctx.stroke();
      }
      blob(fx.x, fx.y, 2.5 * k + 0.5, `rgba(${col},${k})`);
      ctx.restore();
    } else if (fx.type === 'clevel') {
      // 战斗等级提升：金色光环升腾
      ctx.strokeStyle = `rgba(255,216,102,${k})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y - (1 - k) * 8, 4 + (1 - k) * 12, 0, Math.PI * 2); ctx.stroke();
      blob(fx.x, fx.y - (1 - k) * 14, 2.5 * k + 0.5, `rgba(255,233,140,${k})`);
    } else if (fx.type === 'enova') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(${fx.col || '255,233,74'},${k})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (fx.type === 'charm') {
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.globalAlpha = k;
      ctx.fillStyle = '#ff9ad5';
      ctx.fillText('♥', fx.x - 4, fx.y - (1 - k) * 14);
      ctx.fillText('♥', fx.x + 5, fx.y - (1 - k) * 10 - 3);
      ctx.globalAlpha = 1;
    } else if (fx.type === 'reapslash') {
      ctx.strokeStyle = `rgba(190,150,255,${k})`;
      ctx.lineWidth = 2;
      const sw = (1 - k) * Math.PI * 1.6;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r, sw - 0.9, sw + 0.9); ctx.stroke();
    } else if (fx.type === 'soul') {
      blob(fx.x, fx.y - (1 - k) * 16, 2.5, `rgba(190,140,255,${k * 0.8})`);
    } else if (fx.type === 'holy') {
      blob(fx.x, fx.y, 60 * (1 - k) + 10, `rgba(255,246,200,${k * 0.5})`);
    } else if (fx.type === 'quake') {
      ctx.strokeStyle = `rgba(180,150,110,${k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k * 0.6), 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + 0.4;
        ctx.beginPath();
        ctx.moveTo(fx.x + Math.cos(a) * 8, fx.y + Math.sin(a) * 8);
        ctx.lineTo(fx.x + Math.cos(a) * fx.r * (1 - k * 0.4), fx.y + Math.sin(a) * fx.r * (1 - k * 0.4));
        ctx.stroke();
      }
    } else if (fx.type === 'shatter') {
      ctx.fillStyle = fx.c;
      ctx.globalAlpha = k;
      for (const pt of fx.parts) ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      ctx.globalAlpha = 1;
    }
  }

  // 飘字
  ctx.textAlign = 'center';
  for (const t of G.texts) {
    ctx.globalAlpha = Math.min(1, t.t / t.ttl * 2);
    if (!drawDamageText(t.txt, t.x, t.y, t.color, t.size)) drawCachedFloatingText(t.txt, t.x, t.y, t.color, t.size);
  }
  ctx.globalAlpha = 1;

  // 屏幕空间 UI
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // 炸弹白闪
  for (const fx of G.effects) {
    if (fx.type === 'flash') {
      ctx.fillStyle = `rgba(255,255,240,${(fx.t / fx.ttl) * 0.55})`;
      ctx.fillRect(0, 0, VW, VH);
    }
  }
  // 低血量红晕
  if (p.hp / p.maxhp < 0.3) {
    const a = 0.25 * (1 - p.hp / p.maxhp / 0.3);
    const grad = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.3, VW / 2, VH / 2, Math.max(VW, VH) * 0.7);
    grad.addColorStop(0, 'rgba(255,0,0,0)');
    grad.addColorStop(1, `rgba(255,0,0,${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VW, VH);
  }
  // 大招电影黑边（开头快速展开，结尾平滑收起）
  if (G.cine > 0) {
    const c = G.cine;
    const k = Math.min(1, (1 - c) / 0.12, c / 0.3);
    if (k > 0) {
      const bar = VH * 0.11 * k;
      ctx.fillStyle = 'rgba(0,0,0,0.9)';
      ctx.fillRect(0, 0, VW, bar);
      ctx.fillRect(0, VH - bar, VW, bar);
    }
  }
  drawJoystick();
}

function drawJoystick() {
  if (!Input.joy.active) return;
  const j = Input.joy;
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(j.ox, j.oy, Input.RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(j.ox + j.dx, j.oy + j.dy, 22, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
