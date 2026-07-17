// ===================== 核心玩法 =====================
let canvas, ctx, VW = 0, VH = 0, DPR = 1;

// 一局运行态字段默认值：单一出处。G 初始化与 startRun 都从这里取，
// 新增局内字段必须在此给默认值，否则旧值会跨局泄漏（startRun 不再逐字段手动重置）。
// state/camera/perf/stageKey/endless/spell/preset*/adventure*/dailyChallenge* 等
// 局外流程拥有的字段不在这里，由 G 字面量与 startRun 单独处理。
function freshRunState() {
  return {
    time: 0, kills: 0, goldRun: 0,
    player: null,
    enemies: [], summons: [], projectiles: [], flames: [], gems: [], items: [],
    effects: [], texts: [], trails: [], deathDecals: [],
    camImpulse: { x: 0, y: 0 },
    camZoom: { value: 1, from: 1, target: 1, t: 0, duration: 0 },
    passives: {},
    xp: 0, level: 1, pendingLv: 0, rnBonus: {},
    spawnAcc: 0, eliteTimer: ELITE_INTERVAL, bossSpawned: false, bossRef: null,
    eventIdx: 0, mileIdx: 0,
    slowZones: [], golemPos: null, golemVuln: false, pools: [],
    auraAtk: 1, dmgMulV: 1, atkMulV: 1,
    dmgStats: {}, killStats: {},
    skillQueue: [], comboSet: new Set(), charmSeen: false, masteryUps: [],
    promoUps: [],   // P3.3 晋升升级结算显示
    pendingEvos: [],
    // P2.2 系别阶梯羁绊
    clanCounts: {}, clanTier: {}, clanNewT: {}, tempSkels: [], holyShieldT: 0,
    reviveReady: false,
    shake: 0, shakeRngT: 0,
    frenzyOn: false, rageT: 0,
    endlessOn: false, endlessEventT: 0, endlessBossT: 0,
    ultCharge: 0,
    rerolls: REROLLS_BASE, skips: SKIPS_BASE, banishes: BANISH_BASE, banned: new Set(),
    hitstop: 0, lightHitstopCd: 0, levelupFreezeUntil: 0, cine: 0,
    goblinTimer: 42, shrineTimer: 26, curse: 0,
    spellCd: 0, spellMax: 0, eprojectiles: [],
    spellCasts: 0, goblinKills: 0, achUnlocked: [],
    terrains: [],
    merchant: null, merchantTimer: MERCHANT_FIRST, pacts: [], lastWaveIdx: 0,
    tameSpirit: null, tameSpawned: false,
    affixBooms: [],
    mutations: [], mutationTimer: 0,
    // P1 解锁引擎：局内事件计数
    chestsOpened: 0, elitesKilled: 0, shrinesUsed: 0,
    ults: 0, ultCasts: {},
    // P2.7 随从 AI 三档指令
    stance: 'follow', searchMul: 1, followMul: 1,
    // P2.7 标记集火
    focusTarget: null, focusT: 0,
    // P2.6 献祭
    sacBonusDmg: 0, sacBurstT: 0,
    // P2.8 数量 vs 质量取舍
    maxSlots: MAX_SUMMON_SLOTS, tradeoffPicked: null, soloMul: 0,
    _tauntSpellT: 0, _tauntSpellPos: null,
    // P3.1b 新增被动相关全局乘子
    critChance: 0, areaMulV: 1, cdrV: 1, armorV: 0, goldMulV: 1, revivaCharges: 0, revivaUsed: 0,
    _dcInfuseUltT: 0,
    // P2.9 奥义卡
    arcana: [], arcanaPickShown: 0, arcanaDropIdx: 0, _phoenixUsed: false,
    // P2.10 运气轴
    luck: 0,
    // P2.9 过载奥义卡：法术充能
    spellCharges: 1, spellMaxCharges: 1,
    // P2.5 Union 合体
    pendingUnions: [],
    // P3.1 风灵歌者：闪避光环
    dodgeChance: 0,
    // P3.1 风灵歌者：移速加成
    windSpeedBonus: 0,
    // P4.0 诅咒档（startRun 内按 presetCurse 覆盖）
    curseLevel: 0,
    // P4.1 死神机制
    winLocked: false, deathPromptShown: false, reapers: [], reaperTimer: 0,
    // P4.2 Hyper 档（startRun 内按 presetHyper 覆盖）
    hyper: false,
    // P4.3 深渊档：远古宝匣
    ancientChests: [],
    // P3.3 aw_bond 羁绊共鸣：有加成的系别集合
    awBondClans: new Set(),
    // P3.4 魂印全局状态
    _ultFrac: 0, _soulShieldT: BALANCE.p3.souls.shieldInterval, _bondKillMile: 0, _bondSaveT: 0, _bondSaveSet: new Set(),
    // P5.1 金蛋：召唤师本体属性乘子缓存（startRun 时从 Save 读取，拾取金蛋时更新）
    _eggMul: null,
    // P5.2 突破石解锁缓存（startRun 时判定，避免热路径查 localStorage）
    _hasLimitBreak: false,
    // P5.3 flux 攻速波动变异因子：sin 波乘子（每帧重算，默认 1）
    _fluxWave: 1,
    // P5.3 无尽排行榜：上局记录日期标记
    _endlessRecordDate: 0,
    // P5.6 彩蛋
    rainbowFx: false,         // 作弊码彩虹描边效果
    deathSearchKills: 0,      // 继续搜刮模式下的击杀计数
    _endlessLegendShown: false,  // 无尽20分钟传奇 banner 是否已触发
    // P6.4 音效节流状态（G 内存，不查 localStorage）
    _sfxThrottle: {},
    // P6.3 进化/合体仪式状态
    _evoCeremony: null,   // { t, summon, type:'evo'|'union' }
    // P6.6 新手引导状态
    _guide: null,         // { steps:[{id,text,done}], active:boolean }
    // P6.6 死亡建议
    _deathTip: '',
    // P5.5 每日挑战：预设变异因子（进入无尽后自动叠加）
    _dailyMuts: null,
    // P4 表现层转场；只存墙钟演出状态，不进入玩法或存档。
    _endTransition: null,
    _bossEntrance: null,
  };
}

const G = Object.assign({
  state: 'menu', // menu | playing | levelup | chest | paused | ending | over | win
  camera: { x: 0, y: 0, zoom: 1 },
  renderFrameId: 0,
  stageKey: 'graveyard', endless: false,
  spell: DEFAULT_SPELL,
  bench: null,
  perf: { stage: 0, dprScale: 1, reduceText: false, reduceParticles: false, frameSkip: false, degradeEvents: [] },
  // P4.0/P4.2 预设档：菜单与冒险/每日流程在 startRun 前写入，startRun 读取
  presetCurse: 0,
  presetHyper: false,
  // P5.4 冒险模式（startRun 前由冒险流程写入）
  adventure: null,          // 当前冒险定义（null = 非冒险）
  adventureStageIdx: 0,     // 当前冒险关卡序号
  adventureStarters: [],    // 冒险起始随从 key 数组
  // P5.5 每日挑战（startRun 前由每日挑战流程写入）
  dailyChallenge: false,    // 当前局是否为每日挑战
  dailyChallengeData: null, // 每日挑战组合 { starter, stage, curse, mutations, hyper, date }
}, freshRunState());

let artAnimId = 0;
const PLAYER_CAST_PRESENTATION_DURATION = 6 * 0.14;
const ILLUSTRATED_ACTION_FALLBACK = Object.freeze({
  attack: { duration: 0.42, impact: 0.21 },
  hit: { duration: 0.24, impact: 0.12 },
  spawn: { duration: 0.56, impact: 0 },
  phase: { duration: 1.16, impact: 0.72 },
});

let illustratedHudPaletteCache = null;
function illustratedHudPalette() {
  const root = document.documentElement;
  if (root.dataset.artMode !== 'illustrated' || root.dataset.artState !== 'ready') return null;
  if (illustratedHudPaletteCache) return illustratedHudPaletteCache;
  const styles = getComputedStyle(root);
  const token = (name, fallback) => styles.getPropertyValue(name).trim() || fallback;
  illustratedHudPaletteCache = Object.freeze({
    ink: token('--art-ink', '#151611'),
    bone: token('--art-bone-2', '#e4d5ab'),
    spirit: token('--art-spirit', '#64d7bd'),
    spiritLight: token('--art-spirit-light', '#baf5df'),
    danger: token('--art-danger', '#b43b2d'),
    crystal: token('--art-crystal', '#eaa42b'),
    shield: token('--art-summoner-3', '#74dcc4'),
  });
  return illustratedHudPaletteCache;
}

function roundedRectPath(x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawHUDPlaqueBar(x, y, width, ratio, fillColor, segments = 4) {
  const palette = illustratedHudPalette();
  if (!palette) return false;
  const height = width >= 36 ? 7 : 6;
  const inset = 2;
  const clamped = Math.max(0, Math.min(1, ratio));
  ctx.save();
  roundedRectPath(x, y, width, height, 2.5);
  ctx.fillStyle = 'rgba(66,64,50,0.92)';
  ctx.fill();
  ctx.strokeStyle = palette.ink;
  ctx.lineWidth = 2;
  ctx.stroke();
  roundedRectPath(x + inset, y + inset, width - inset * 2, height - inset * 2, 1);
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.28;
  ctx.fillStyle = palette.bone;
  ctx.fillRect(x + inset, y + inset, width - inset * 2, height - inset * 2);
  ctx.globalAlpha = 1;
  ctx.fillStyle = fillColor;
  ctx.fillRect(x + inset, y + inset, (width - inset * 2) * clamped, height - inset * 2);
  ctx.restore();
  ctx.strokeStyle = 'rgba(21,22,17,0.72)';
  ctx.lineWidth = 0.75;
  for (let i = 1; i < segments; i++) {
    const tx = x + inset + (width - inset * 2) * i / segments;
    ctx.beginPath();
    ctx.moveTo(tx, y + inset);
    ctx.lineTo(tx, y + height - inset);
    ctx.stroke();
  }
  ctx.restore();
  return true;
}

function illustratedActionTiming(entity, action, event) {
  const timing = typeof IllustratedArt !== 'undefined' && typeof IllustratedArt.actionTiming === 'function'
    ? IllustratedArt.actionTiming(entity, action)
    : null;
  const fallback = ILLUSTRATED_ACTION_FALLBACK[action] || { duration: 0.42, impact: 0 };
  return {
    duration: timing?.duration ?? fallback.duration,
    eventAt: timing?.events?.[event] ?? fallback[event] ?? 0,
  };
}

// 打击感：按实体给攻击动画不同播放速率（>1 更快更轻，<1 更慢更重）。
// 只影响画面播放节奏，不改变真实攻击、伤害、冷却或 RNG。
const ILLUSTRATED_ACTION_TEMPO = Object.freeze({
  'summon:wolf': 1.3, 'summon:hawk': 1.35, 'summon:firesprite': 1.2, 'summon:orbitblade': 1.3,
  'summon:queenbee': 1.25, 'summon:windsong': 1.25, 'summon:butterfly': 1.15, 'summon:frog': 1.2,
  'summon:skeleton': 1.1, 'summon:bonearcher': 1.1, 'summon:frostarcher': 1.1,
  'summon:golem': 0.72, 'summon:icegolem': 0.75, 'summon:turtle': 0.8, 'summon:flameguard': 0.85,
  'summon:templar': 0.9, 'summon:reaper': 0.95, 'summon:corruptbeast': 0.9,
  'summon:pyromancer': 0.9, 'summon:stormseer': 0.9, 'summon:plaguewitch': 0.9,
  'summon:lightpriest': 0.9, 'summon:deathcleric': 0.9, 'summon:emberbound': 0.95,
  'summon:union_deathguard': 0.78, 'summon:union_stormfire': 0.82, 'summon:union_glacialwall': 0.75,
  'summon:union_swarmhunt': 0.95, 'summon:union_lifedeath': 0.85, 'summon:union_holyblade': 0.8,
  'enemy:bat': 1.25, 'enemy:goblin': 1.15, 'enemy:slime': 1.1,
  'enemy:brute': 0.8, 'enemy:demon': 0.85, 'enemy:boss': 0.75,
});

function triggerIllustratedAction(target, entity, action, event = 'impact') {
  if (!target || typeof target !== 'object') return;
  if (typeof IllustratedArt === 'undefined' || IllustratedArt.mode !== 'illustrated') return;
  const timing = illustratedActionTiming(entity, action, event);
  const tempo = action === 'attack' ? (ILLUSTRATED_ACTION_TEMPO[entity] || 1) : 1;
  target._artActionName = action;
  target._artActionStart = G.time - timing.eventAt / tempo;
  target._artActionSpeed = tempo;
  target._artActionUntil = G.time + Math.max(1 / 60, (timing.duration - timing.eventAt) / tempo);
  target._artActionRevision = (target._artActionRevision || 0) + 1;
}

function illustratedPresentationAction(target, fallback) {
  if (target && target._artActionName && G.time < target._artActionUntil) return target._artActionName;
  return fallback;
}

function illustratedMovementAction(target, fallback) {
  if (fallback !== 'idle' || !target) return fallback;
  if (typeof target._artMoving === 'boolean') return target._artMoving ? 'move' : fallback;
  if (![target.x, target.y, target._px, target._py].every(Number.isFinite)) return fallback;
  return dist2(target.x, target.y, target._px, target._py) > 0.01 ? 'move' : fallback;
}

function preloadIllustratedSummon(key) {
  if (typeof IllustratedArt === 'undefined' || typeof IllustratedArt.preloadEntity !== 'function') {
    return Promise.resolve(false);
  }
  return IllustratedArt.preloadEntity(`summon:${key}`);
}

function prepareIllustratedSummon(summon) {
  if (!summon) return Promise.resolve(false);
  const pending = preloadIllustratedSummon(summon.key);
  triggerIllustratedAction(summon, `summon:${summon.key}`, 'spawn', 'impact');
  return pending;
}

// 模块级 scratch：密战中每帧数百次调用，返回值必须立即消费（展开或读字段），
// 不得跨调用持有或跨帧存储——后续调用会覆写同一对象。
const illustratedAnimScratch = { animKey: null, actionStart: null, speed: 1 };
function illustratedAnimationState(target, action) {
  if (!target || typeof target !== 'object') {
    illustratedAnimScratch.animKey = null;
    illustratedAnimScratch.actionStart = null;
    illustratedAnimScratch.speed = 1;
    return illustratedAnimScratch;
  }
  if (!target._artAnimKey) target._artAnimKey = 'art-' + (++artAnimId);
  const revision = target._artActionRevision || 0;
  if (target._actionName !== action || (target._actionRevision || 0) !== revision) {
    target._actionName = action;
    target._actionStart = target._artActionName === action && Number.isFinite(target._artActionStart)
      ? target._artActionStart
      : G.time;
    if (revision) target._actionRevision = revision;
  }
  illustratedAnimScratch.animKey = target._artAnimKey;
  illustratedAnimScratch.actionStart = target._actionStart;
  illustratedAnimScratch.speed = target._artActionName === action && target._artActionSpeed > 0 ? target._artActionSpeed : 1;
  return illustratedAnimScratch;
}

function illustratedProjectileEntity(projectile) {
  if (!projectile || typeof projectile !== 'object') return 'fx:spell_projectile';
  if (projectile.kind === 'bee') return 'fx:bee_projectile';
  if (projectile.kind === 'glob') return 'fx:poison_glob';
  if (projectile.kind === 'rock') return projectile.boneArrow ? 'fx:bone_projectile' : 'fx:rock_shard';
  if (projectile.kind === 'frost') return 'fx:frost_shard';
  if (projectile.kind === 'wave') return 'fx:blade_wave';
  if (projectile.kind === 'holy' || projectile.kind === 'gold') return 'fx:holy_projectile';
  return 'fx:spell_projectile';
}

function illustratedProjectileScale(projectile) {
  if (projectile?.kind === 'wave') return 0.95;
  if (projectile?.kind === 'holy' || projectile?.kind === 'gold') return 0.76;
  if (projectile?.kind === 'frost') return 0.7;
  if (projectile?.kind === 'bee') return 0.66;
  if (projectile?.kind === 'glob') return 0.7;
  if (projectile?.kind === 'rock') return projectile.boneArrow ? 0.76 : 0.68;
  return 0.78;
}

function illustratedProjectileImpactEntity(projectile) {
  if (projectile?.boomR) return 'fx:explosion';
  if (projectile?.kind === 'glob') return 'fx:poison_burst';
  if (projectile?.kind === 'frost') return 'fx:frost_burst';
  if (projectile?.kind === 'holy' || projectile?.kind === 'gold') return 'fx:holy_burst';
  if (projectile?.kind === 'wave') return 'fx:heavy_slash';
  if (projectile?.kind === 'rock') return 'fx:heavy_impact';
  return 'fx:impact';
}

function illustratedWorldFxEntity(effect) {
  if (!effect || typeof effect !== 'object') return null;
  if (effect.type === 'boom') return 'fx:explosion';
  if (effect.type === 'bolt') return 'fx:lightning_hit';
  if (effect.type === 'freeze') return 'fx:frost_burst';
  if (effect.type === 'quake') return 'fx:heavy_impact';
  if (effect.type === 'reapslash') return 'fx:heavy_slash';
  if (effect.type === 'soul') return 'fx:soulfire';
  if (effect.type === 'holy') return 'fx:holy_burst';
  if (effect.type === 'shatter') return 'fx:death_burst';
  if (effect.type === 'poof') return 'fx:spawn_smoke';
  if (effect.type === 'slash') return 'fx:slash';
  if (effect.type === 'spark') {
    if (effect.col === '122,255,90') return 'fx:poison_burst';
    if (effect.col === '110,231,255' || effect.col === '160,220,255') return 'fx:frost_burst';
    return 'fx:impact';
  }
  return null;
}

function spawnIllustratedFx(entity, action, options) {
  if (typeof IllustratedArt === 'undefined' || typeof IllustratedArt.spawnFx !== 'function') return false;
  return IllustratedArt.spawnFx({ entity, action, ...options, stage: G.stageKey, time: G.time });
}

function drawIllustratedWorldFx(effect, denseBattle) {
  const entity = illustratedWorldFxEntity(effect);
  if (!entity || typeof IllustratedArt === 'undefined') return false;
  if (!effect._artAnimKey) effect._artAnimKey = 'world-fx-' + (++artAnimId);
  const action = entity === 'fx:soulfire' ? 'idle'
    : entity === 'fx:spawn_smoke' ? 'spawn'
      : (entity === 'fx:slash' || entity === 'fx:heavy_slash') ? 'attack' : 'hit';
  const timing = typeof IllustratedArt.actionTiming === 'function'
    ? IllustratedArt.actionTiming(entity, action)
    : null;
  const ttl = Math.max(0.001, effect.ttl || 0.2);
  const elapsed = Math.max(0, ttl - Math.max(0, effect.t || 0));
  const duration = timing?.duration || ttl;
  const actionStart = G.time - elapsed / ttl * duration;
  let scale = Math.max(0.55, Math.min(2.8, (effect.r || 15) / 18));
  if (entity === 'fx:soulfire') scale *= 0.75;
  if (entity === 'fx:heavy_slash') scale *= 1.15;
  return IllustratedArt.draw({
    ctx, entity, action, frame: denseBattle ? 0 : undefined,
    animKey: effect._artAnimKey, actionStart, time: G.time, stage: G.stageKey,
    x: effect.x, y: effect.y, scale,
    rotation: effect.a || 0, anchor: { x: 0.5, y: 0.5 },
    flip: false, alpha: Math.min(1, ((Number.isFinite(effect.t) ? effect.t : ttl) / ttl) * 3), sy: 1,
  });
}

function spawnSmokeFx(x, y, scale = 1) {
  if (!spawnIllustratedFx('fx:spawn_smoke', 'spawn', { x, y, scale })) {
    G.effects.push({ type: 'poof', x, y, t: 0.25, ttl: 0.25, r: 8 * scale });
  }
}

function spawnMeleeFx(x, y, angle) {
  if (!spawnIllustratedFx('fx:slash', 'attack', {
    x, y, scale: 0.8, flip: Math.cos(angle) < 0, rotation: angle, anchor: { x: 0.5, y: 0.5 },
  })) {
    G.effects.push({ type: 'slash', x, y, t: 0.12, ttl: 0.12, a: angle });
  }
  if (!spawnIllustratedFx('fx:impact', 'hit', { x, y, scale: 0.7, anchor: { x: 0.5, y: 0.5 } })) {
    G.effects.push({ type: 'spark', x, y, col: '255,246,200', r: 7, t: 0.16, ttl: 0.16 });
  }
}

function spawnPickupFlash(x, y) {
  if (!spawnIllustratedFx('fx:pickup_flash', 'spawn', { x, y, scale: 0.9, anchor: { x: 0.5, y: 0.5 } })) {
    const feel = BALANCE.p6?.feel;
    const duration = feel?.pickupFlashT || 0.12;
    G.effects.push({ type: 'spark', x, y, col: '255,216,102', r: feel?.pickupFlashR || 4, t: duration, ttl: duration });
  }
}

// 定帧：轻反馈共享冷却，避免暴击、炸弹等密集事件把全局模拟持续压到 5%。
function hitStop(s) {
  const light = BALANCE.p6 && s <= BALANCE.p6.hitstop.elite;
  if (light && G.lightHitstopCd > 0) return false;
  if (light) G.lightHitstopCd = BALANCE.p6.hitstop.lightCooldown;
  if (s > G.hitstop) G.hitstop = s;
  return true;
}

function addTrauma(value) {
  const trauma = Math.max(0, Math.min(1, Number(value) || 0));
  G.shake = Math.max(G.shake, trauma);
  // 基线把 G.shake 同时当线性秒数；单独保留这条预算，确保共享 RNG 总调用数不变。
  G.shakeRngT = Math.max(G.shakeRngT || 0, trauma);
}

function triggerCritFeedback() {
  if (!BALANCE.p6) return;
  if (hitStop(BALANCE.p6.hitstop.crit)) addTrauma(BALANCE.p6.shake.crit);
}

function setCamZoom(target, duration) {
  const value = Number.isFinite(G.camZoom?.value) ? G.camZoom.value : 1;
  G.camZoom = {
    value,
    from: value,
    target: Number.isFinite(target) ? target : 1,
    t: 0,
    duration: Math.max(1 / 60, Number(duration) || 0),
  };
}

function kickCameraFrom(attacker) {
  if (!attacker || !G.player) return;
  const dx = G.player.x - attacker.x;
  const dy = G.player.y - attacker.y;
  const distance = Math.hypot(dx, dy) || 1;
  const amount = BALANCE.p6?.feel?.cameraImpulsePx || 3.5;
  let nextX = G.camImpulse.x + dx / distance * amount;
  let nextY = G.camImpulse.y + dy / distance * amount;
  const magnitude = Math.hypot(nextX, nextY);
  if (magnitude > amount) {
    nextX = nextX / magnitude * amount;
    nextY = nextY / magnitude * amount;
  }
  G.camImpulse.x = nextX;
  G.camImpulse.y = nextY;
}

function upsertScreenEffect(type, duration, extra = {}) {
  let effect = G.effects.find(item => item.type === type);
  if (!effect) {
    effect = { type, t: duration, ttl: duration, ...extra };
    G.effects.push(effect);
  } else {
    effect.t = duration;
    effect.ttl = duration;
    Object.assign(effect, extra);
  }
  return effect;
}

// 手机振动反馈（不支持或被禁用时静默跳过）
function hapticPulse(pattern) {
  try { if (navigator.vibrate) navigator.vibrate(pattern); } catch (_) { /* noop */ }
}

// P6.4：节流播放音效（同 key 在 throttleMs 内只响一次，状态走 G 内存）
function sfxThrottled(key, fn, throttleMs) {
  if (!BALANCE.p6) { if (fn) fn(); else Sfx.hit(); return; }
  const ms = throttleMs || (BALANCE.p6.sfx.hitThrottle * 1000);
  const _now = performance.now();
  if (!G._sfxThrottle[key] || _now - G._sfxThrottle[key] >= ms) {
    G._sfxThrottle[key] = _now;
    if (fn) fn(); else Sfx.hit();
  }
}

// ---------- P2.9 奥义卡辅助 ----------
function hasArcana(id) { return FEATURES.arcana && G.arcana && G.arcana.indexOf(id) >= 0; }
// P3.4 魂印辅助：是否有任意在场随从持有该魂印
function anySoulMark(id) {
  for (const s of G.summons) if (s._soulMarkSet && s._soulMarkSet.has(id)) return true;
  return false;
}
// P3.4 魂印数量统计：在场随从中持有该魂印的个数
function countSoulMark(id) {
  let n = 0;
  for (const s of G.summons) if (s._soulMarkSet && s._soulMarkSet.has(id)) n++;
  return n;
}
// P3.4 sm_evobonus 催化之印：进化所需 pair 被动等级 -1（下限 0，即持有时 pair 等级 0 也可进化）
function evoPairOk(s) {
  const reqPair = SUMMON_DEFS[s.key].pair;
  const pairLvl = plv(reqPair);
  if (s._soulMarkSet && s._soulMarkSet.has('sm_evobonus')) return pairLvl >= 0; // 持有催化之印，无需被动
  return pairLvl > 0;
}
// ---- P5.1 金蛋：召唤师本体属性乘子缓存 ----
// 从 Save.eggStat(axis) 计算各轴乘子，缓存在 G._eggMul，避免热路径查 localStorage。
// 拾取金蛋后调用 recomputeEggMul() 刷新。
function recomputeEggMul() {
  const EA = BALANCE.p5.egg.axes;
  const m = { hp: 0, spd: 1, cdr: 1, pickup: 1, armor: 0, crit: 0 };
  for (const axis in EA) {
    const cnt = Save.eggStat(axis);
    if (cnt <= 0) continue;
    const per = EA[axis].per;
    if (axis === 'hp') m.hp += per * cnt;           // 生命 +3/颗（加法）
    else if (axis === 'spd') m.spd *= Math.pow(1 + per, cnt);  // 移速 +2%/颗（乘法）
    else if (axis === 'cdr') m.cdr *= Math.pow(1 - per, cnt);  // 冷却 -1%/颗（乘法）
    else if (axis === 'pickup') m.pickup *= Math.pow(1 + per, cnt); // 拾取 +4%/颗
    else if (axis === 'armor') m.armor = Math.min(0.50, per * cnt); // 护甲 +1%/颗，上限 50%
    else if (axis === 'crit') m.crit += per * cnt;  // 暴击 +1%/颗（加法）
  }
  G._eggMul = m;
}
// P5.2 突破石解锁判定（缓存于 G._hasLimitBreak，startRun 时设置）
function hasLimitBreak() { return G._hasLimitBreak; }
// 背水一战：生命低于 30% 时全队伤害 ×2
function arcanaLastStandMul() {
  if (!hasArcana('last_stand') || !G.player) return 1;
  return G.player.hp < G.player.maxhp * 0.3 ? 2 : 1;
}
// P2.9 死亡绽放：单位消亡时范围爆炸
function deathBlossomBoom(x, y) {
  G.effects.push({ type: 'boom', x, y, t: 0.25, ttl: 0.25, r: 40 });
  Grid.query(x, y, 40, e => damageEnemy(e, 20 * G.dmgMulV, 0, 0, '#ff9040', 'death_blossom'));
  Sfx.boom();
}

// ---------- 召唤师主动技 ----------
function castSpell() {
  // P2.9 过载奥义卡：可同时持有 2 个充能
  G.spellMaxCharges = hasArcana('overcharge') ? 2 : 1;
  if (G.state !== 'playing') return;
  if (G.spellCd > 0 && G.spellCharges <= 0) return;
  const p = G.player;
  p._artCastUntil = G.time + PLAYER_CAST_PRESENTATION_DURATION;
  G.spellCharges--;
  if (G.spellCharges <= 0) {
    G.spellCd = G.spellMax * G.cdrV * (hasMutation('spell_lock') ? 2 : 1);   // P3.1b 冷却缩减被动 + P5.3 法术封印翻倍
  }
  G.spellCasts++;
  // P6.6：新手引导——完成"法术"步骤
  if (G._guide) guideCompleteStep('spell');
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
    addTrauma(0.2);
    hitStop(0.04);
    Grid.query(p.x, p.y, R, e => {
      if (e.boss) { damageEnemy(e, 30 * G.dmgMulV, 0, 0, '#c8a0ff', 'spell'); return; }
      const dd = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      e.stunT = Math.max(e.stunT || 0, 0.8);
      damageEnemy(e, 40 * G.dmgMulV, (e.x - p.x) / dd * 200, (e.y - p.y) / dd * 200, '#c8a0ff', 'spell');
    });
    banner('亡魂冲击！', 1);
    Sfx.boom();
  } else if (G.spell === 'swap') {
    // P2.7 换位术：与最近的随从瞬间交换位置，双方获得 1 秒无敌
    const SP = BALANCE.spells.swap;
    let nearest = null, nd = Infinity;
    for (const s of G.summons) {
      const a = s.anchor();
      const d = dist2(p.x, p.y, a.x, a.y);
      if (d < nd) { nd = d; nearest = s; }
    }
    if (nearest) {
      const a = nearest.anchor();
      const tx = a.x, ty = a.y;
      G.effects.push({ type: 'poof', x: p.x, y: p.y, t: 0.3, ttl: 0.3, r: 10 });
      G.effects.push({ type: 'poof', x: tx, y: ty, t: 0.3, ttl: 0.3, r: 10 });
      // 交换随从 anchor 位置
      if (nearest.units && nearest.units.length) {
        const u0 = nearest.units[0];
        const oldPx = u0.x, oldPy = u0.y;
        u0.x = p.x; u0.y = p.y;
        if (nearest.units.length > 1) {
          nearest.units.forEach((u, i) => { if (i > 0) { u.x = p.x + rand(-20, 20); u.y = p.y + rand(-20, 20); } });
        }
        p.x = oldPx; p.y = oldPy;
      } else if (nearest.x !== undefined) {
        const oldX = nearest.x, oldY = nearest.y;
        nearest.x = p.x; nearest.y = p.y;
        p.x = oldX; p.y = oldY;
      }
      p.iframes = Math.max(p.iframes, SP.iframes);
      nearest._iframes = SP.iframes; // 随从无敌标记（update 中递减）
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.4, ttl: 0.4 });
      G.effects.push({ type: 'holy', x: tx, y: ty, t: 0.4, ttl: 0.4 });
      banner('换位术！', 1);
      Sfx.zap();
    } else {
      // 无随从时退回冷却与充能（不消耗）
      G.spellCd = 0; G.spellCasts--;
      G.spellCharges = Math.min(G.spellMaxCharges, G.spellCharges + 1);
      banner('附近无随从可换位', 1);
    }
  } else if (G.spell === 'taunt') {
    // P2.7 嘲讽领域：召唤师周围大范围敌人被强制吸引 3 秒（复用 tauntT 机制）
    const TP = BALANCE.spells.taunt;
    const R = TP.radius;
    G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.5, ttl: 0.5, r: R, col: '255,200,80' });
    addTrauma(0.15);
    let cnt = 0;
    Grid.query(p.x, p.y, R, e => {
      if (!e.boss && !e.mini && !e.elite) { e.tauntT = TP.duration; cnt++; }
    });
    // 临时设 G.golemPos 为玩家位置，使嘲讽的敌人朝玩家移动
    G._tauntSpellT = TP.duration;
    G._tauntSpellPos = { x: p.x, y: p.y };
    banner('嘲讽领域！吸引 ' + cnt + ' 名敌人', 1);
    Sfx.boom();
  } else if (G.spell === 'detonate') {
    // P2.7 献祭引爆：牺牲当前 10% 生命，令全体随从下次攻击伤害 ×2.5
    const DP = BALANCE.spells.detonate;
    const cost = Math.round(p.hp * DP.hpCostPct);
    if (p.hp - cost <= 0) {
      // 生命不足以施放
      G.spellCd = 0; G.spellCasts--;
      banner('生命不足，无法献祭引爆', 1);
      return;
    }
    p.hp -= cost;
    for (const s of G.summons) {
      s._detonateMul = DP.dmgMul; // 下次攻击伤害倍率
      s._detonateT = 0.5; // 0.5 秒窗口内有效
    }
    G.effects.push({ type: 'flash', t: 0.3, ttl: 0.3 });
    G.effects.push({ type: 'enova', x: p.x, y: p.y, t: 0.4, ttl: 0.4, r: 60, col: '255,80,40' });
    addTrauma(0.2);
    hitStop(0.04);
    pushText(p.x, p.y - 18, '-' + cost, 0.8, 0.8, '#ff5050', 6);
    banner('献祭引爆！全队下次攻击 ×' + DP.dmgMul, 1);
    Sfx.boom();
  }
}
function curStage() { return STAGE_DEFS[G.stageKey] || STAGE_DEFS.graveyard; }
function illustratedReady() {
  const root = document.documentElement;
  return root.dataset.artMode === 'illustrated' && root.dataset.artState === 'ready';
}

function renderPerfStage() {
  const stage = G.perf?.stage || 0;
  const threshold = BALANCE.p6?.readability?.enemyPartThresh || 300;
  return G.enemies.length > threshold ? Math.max(stage, 3) : stage;
}

function plv(key) { return G.passives[key] || 0; }
function rand(a, b) { return a + Math.random() * (b - a); }
function dist2(ax, ay, bx, by) { const dx = ax - bx, dy = ay - by; return dx * dx + dy * dy; }

// P4.3 per-stage duration：abyss=1800，其余默认 900
function stageDuration() { const d = curStage().duration; return d || GAME_DURATION; }
function stageBossTime() { return stageDuration() - 120; }    // Boss 出现 = duration-120
function stageFrenzyTime() { return stageDuration() - 180; }   // 狂暴 = duration-180

// P4.0/P4.2：金币/XP 倍率加入诅咒与 Hyper
const GOLD_MUL_SHOP_PER_LVL = 0.1;    // 商店金币强化每级 +10%
const GOLD_MUL_PACT_GREED = 2;        // 贪婪契约金币 ×2
const GOLD_MUL_GREED_CURSE = 1.5;     // 变异因子·贪婪诅咒金币 ×1.5
const GOLD_MUL_INFLATION = 0.5;       // 变异因子·通货膨胀金币 ×0.5
function curseGoldMul() { return 1 + (G.curseLevel || 0) * BALANCE.p4.curse.goldMulPerLvl; }
function curseXpMul() { return 1 + (G.curseLevel || 0) * BALANCE.p4.curse.xpMulPerLvl; }
function hyperGoldMul() { return G.hyper ? BALANCE.p4.hyper.goldMul : 1; }
function hyperXpMul() { return G.hyper ? BALANCE.p4.hyper.xpMul : 1; }
function goldMul() { return (1 + GOLD_MUL_SHOP_PER_LVL * Save.shopLvl('gold')) * (hasPact('pact_greed') ? GOLD_MUL_PACT_GREED : 1) * (hasMutation('greed_curse') ? GOLD_MUL_GREED_CURSE : 1) * (hasMutation('inflation') ? GOLD_MUL_INFLATION : 1) * G.goldMulV * curseGoldMul() * hyperGoldMul() * (anySoulMark('sm_gold') ? (1 + BALANCE.p3.souls.goldBonus * countSoulMark('sm_gold')) : 1); }
function xpMul() { return (1 + 0.05 * Save.shopLvl('xp')) * curseXpMul() * hyperXpMul(); }
function perfTextLimit(base) {
  if (illustratedReady()) return Math.min(12, base);
  // P6.5：按敌人数量分级降飘字（叠加 PerfScaler 的帧时降级）
  const ec = G.enemies.length;
  const RD = BALANCE.p6 ? BALANCE.p6.readability : null;
  if (G.perf && G.perf.reduceText) return Math.max(8, base >> 1);
  if (RD && ec > RD.enemyDeepThresh) return Math.max(6, base >> 2);
  if (RD && ec > RD.enemyTextThresh) return Math.max(10, base >> 1);
  return base;
}

const TextPool = [];
function pushText(x, y, txt, t, ttl, color, size, kind = 'label') {
  if (G.texts.length >= perfTextLimit(50)) return null;
  const o = TextPool.pop() || {};
  const damageText = BALANCE.p6?.feel?.damageText;
  const presentation = illustratedReady() && damageText ? damageText[kind] : null;
  // P6.5：伤害数字 ±5% 视觉随机（实际伤害确定，仅飘字偏移/大小微抖）
  const RD = BALANCE.p6 ? BALANCE.p6.readability : null;
  if (RD && (typeof txt === 'number' || (typeof txt === 'string' && /^\-?\d+$/.test(txt)))) {
    o.x = x + (RD ? rand(-RD.dmgJitterY, RD.dmgJitterY) : 0);
    o.y = y + (RD ? rand(-RD.dmgJitterY, RD.dmgJitterY) : 0);
    const sizeJitter = RD ? rand(-RD.dmgJitterSz, RD.dmgJitterSz) : 0;
    // 仍消费旧的字号随机值以保持 RNG 序列；绘本分档使用固定基础字号，确保 crit 精确 1.5x。
    o.size = presentation?.size ?? (size + sizeJitter);
  } else {
    o.x = x; o.y = y; o.size = presentation?.size ?? size;
  }
  o.startY = o.y;
  o.age = 0;
  o.rise = presentation ? (damageText?.rise || 24) : 18;
  o.kind = kind;
  o.overshoot = presentation?.overshoot || 1;
  o.txt = txt; o.t = t; o.ttl = ttl; o.color = presentation?.color || color;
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
function markSummonMovement(o) {
  if (!o || ![o.x, o.y, o._px, o._py].every(Number.isFinite)) return;
  o._artMoving = dist2(o.x, o.y, o._px, o._py) > 1e-8;
}
function captureSummonMovementStates() {
  for (let i = 0; i < G.summons.length; i++) {
    const s = G.summons[i];
    markSummonMovement(s);
    if (s.units) for (let j = 0; j < s.units.length; j++) markSummonMovement(s.units[j]);
  }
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
  // P2.7：标记集火优先——全队优先攻击被标记的敌人
  if (G.focusTarget && !G.focusTarget.dead && !G.focusTarget.gone && G.focusTarget.charmT <= 0) {
    const ft = G.focusTarget;
    if (!visited || !visited.has(ft)) {
      const fd = dist2(x, y, ft.x, ft.y);
      const effR = maxR * (G.searchMul || 1) * 2; // 集火目标用 2 倍搜索半径
      if (fd < effR * effR) return ft;
    }
  }
  // P2.7：档位系数——aggressive 搜敌范围大，guard 搜敌范围小
  const r = maxR * (G.searchMul || 1);
  let best = null, bd = r * r;
  Grid.query(x, y, r, e => {
    if (e.charmT > 0) return;
    if (visited && visited.has(e)) return;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  });
  return best;
}
// 优先索敌带某标记（如 huntT 蜂针标记）的敌人（羁绊·蜂雷天罗）
function nearestEnemyMarked(x, y, maxR, visited, mark) {
  // P2.7：标记集火优先
  if (G.focusTarget && !G.focusTarget.dead && !G.focusTarget.gone && G.focusTarget.charmT <= 0) {
    const ft = G.focusTarget;
    if ((!visited || !visited.has(ft)) && (!(ft[mark] > 0))) {
      const fd = dist2(x, y, ft.x, ft.y);
      const effR = maxR * (G.searchMul || 1) * 2;
      if (fd < effR * effR) return ft;
    }
  }
  const r = maxR * (G.searchMul || 1);
  let best = null, bd = r * r;
  Grid.query(x, y, r, e => {
    if (e.charmT > 0) return;
    if (visited && visited.has(e)) return;
    if (!(e[mark] > 0)) return;
    const d = dist2(x, y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  });
  return best;
}

// ---------- 伤害与击杀 ----------
function presentationSummonForSource(src) {
  if (!src || !SUMMON_DEFS[src]) return null;
  return getSummon(src) || G.summons.find(s => s.parentA?.key === src || s.parentB?.key === src) || null;
}

function triggerSummonAttackPresentation(src, event = 'start', isFire = false) {
  const summon = presentationSummonForSource(src);
  if (!summon) return;
  // 出手瞬间从第 0 帧正放（蓄力可见）；远程已在发射时演出过的，弹丸落点不再补播
  if (isFire) summon._artFireT = G.time;
  else if (G.time - (summon._artFireT ?? -9) < 1.5) return;
  if (G.time < (summon._artAttackThrottleUntil || 0)) return;
  triggerIllustratedAction(summon, `summon:${summon.key}`, 'attack', event);
  summon._artAttackThrottleUntil = Math.max(G.time + 0.12, summon._artActionUntil || 0);
}

function triggerDamagePresentation(e, src) {
  triggerIllustratedAction(e, `enemy:${e.type}`, 'hit', 'start');
  triggerSummonAttackPresentation(src);
}

function damageEnemy(e, dmg, kx = 0, ky = 0, color = '#fff', src = null, grantCxp = true, presentationKind = 'normal') {
  if (e.dead || e.gone || e.charmT > 0) return;
  // P4.4 Boss 转阶段无敌
  if (e.boss && (e.phaseInvuln || 0) > 0) return;
  let mult = 1;
  if (e.vulnT > 0) mult += 0.15;                  // 静电烙印
  if ((e.corrodeT || 0) > 0) mult += (e.corrodeMul || 0.15);  // P3.1 瘟疫巫医腐蚀护甲
  if (e.tauntT > 0 && G.golemVuln) mult += 0.15;  // 破绽打击
  // 冰霜羁绊二档：被减速/冻结的敌人受全队伤害 +20%
  if (clanBondTier('frost') >= 2 && (e.frozen > 0 || (e.bondSlowT || 0) > 0)) mult += BALANCE.bonds.frost.dmgMul - 1;
  // P3.1b 暴击被动：按 G.critChance 概率造成暴击
  let isCrit = false;
  let _critC = G.critChance;
  // P3.3 aw_crit 会心觉醒：该随从暴击率 +8%（仅该随从，走同通道）
  if (src) { const _ss = getSummon(src); if (_ss && _ss._awakenSet.has('aw_crit')) _critC += BALANCE.p3.awaken.critBonus; }
  if (_critC > 0 && Math.random() < _critC) { mult += BALANCE.passives.crit.dmgMul - 1; isCrit = true; }
  // P3.1b 诅咒水晶被动：精英词缀敌人受到额外伤害
  if (e.elite && e.affixes && e.affixes.length) mult += BALANCE.passives.curse.eliteDmgPerLvl * plv('curse');
  // P3.4 sm_elite 猎首之印：对精英伤害 +10%（每持有该魂印的随从）
  if (e.elite && src) { const _ss = getSummon(src); if (_ss && _ss._soulMarkSet && _ss._soulMarkSet.has('sm_elite')) mult += BALANCE.p3.souls.eliteDmgBonus; }
  dmg *= mult;
  // P4.5 护甲轴：先扣护甲减免（腐蚀同时削减 armor 的 50%）
  if (e.armor > 0) {
    let effArmor = e.armor;
    if ((e.corrodeT || 0) > 0) effArmor *= (1 - BALANCE.p4.armor.corrodeReduction);
    dmg *= (1 - effArmor);
  }
  // 精英护盾词缀：吸收伤害
  if (e.shieldHp > 0) {
    const ab = Math.min(e.shieldHp, dmg);
    e.shieldHp -= ab;
    dmg -= ab;
    if (dmg <= 0.5) {
      e.jit = BALANCE.p6?.feel?.hitFlashT || 0.08;
      e._hitFlashFrame = G.renderFrameId;
      e._hitSquashFrame = (BALANCE.p6?.feel?.hitSquashT || 0) > 0 ? G.renderFrameId : -1;
      triggerDamagePresentation(e, src);
      pushText(e.x + rand(-4, 4), e.y - e.r - 4, '盾', 0.5, 0.5, '#7de4ff', 5.5);
      sfxThrottled('hit_shield');
      return;
    }
  }
  const hpBefore = e.hp;
  e.hp -= dmg;
  e.jit = BALANCE.p6?.feel?.hitFlashT || 0.08;
  e._hitFlashFrame = G.renderFrameId;
  e._hitSquashFrame = (BALANCE.p6?.feel?.hitSquashT || 0) > 0 ? G.renderFrameId : -1;
  triggerDamagePresentation(e, src);
  if (src) G.dmgStats[src] = (G.dmgStats[src] || 0) + dmg;
  if (!e.boss && !e.mini) {
    const km = (e.elite && e.affixes && e.affixes.indexOf('magnet') >= 0) ? 0.3 : 1;
    const kbMul = (BALANCE.p6 && BALANCE.p6.feel) ? BALANCE.p6.feel.kbMul : 1;
    e.kbx += kx * km * kbMul; e.kby += ky * km * kbMul;
  }
  // 受击顿挫（纯视觉偏移，不改变实体真实坐标与碰撞）
  {
    const feel = BALANCE.p6?.feel;
    const fkd = Math.hypot(kx, ky);
    if (fkd > 0.1) {
      e._flinchX = kx / fkd * (feel?.hitFlinchX || 3.5);
      e._flinchY = ky / fkd * (feel?.hitFlinchY || 2);
    } else {
      e._flinchX = rand(-(feel?.hitJitterX || 2.5), feel?.hitJitterX || 2.5);
      e._flinchY = rand(-(feel?.hitJitterY || 1.2), feel?.hitJitterY || 1.2);
    }
  }
  if (isCrit) {
    pushText(e.x + rand(-4, 4), e.y - e.r - 4, Math.round(dmg) + '!', 0.6, 0.6, '#ffd866', illustratedReady() ? 6.5 : 8, 'crit');
  } else if (!illustratedReady()) {
    pushText(e.x + rand(-4, 4), e.y - e.r - 4, Math.round(dmg), 0.6, 0.6, color, dmg >= 25 ? 7 : 5.5, presentationKind);
  } else if (!G.perf.reduceText) {
    // 绘本模式：伤害数字按敌人 0.3s 窗口合并，保住反馈又不刷屏
    e._dmgAcc = (e._dmgAcc || 0) + dmg;
    e._dmgTextKind = presentationKind;
    e._dmgTextColor = color;
    if (!(e._dmgTextCd > 0)) {
      pushText(e.x + rand(-4, 4), e.y - e.r - 4, Math.round(e._dmgAcc), 0.5, 0.5, color, 5.5, presentationKind);
      e._dmgAcc = 0;
      e._dmgTextCd = 0.3;
    }
  }
  // P6.1：高频暴击共享一次反馈窗口，避免连续顿帧把全局模拟近乎冻结。
  if (isCrit) triggerCritFeedback();
  // P6.4：打击音效节流（同种 50ms 内只响一次，状态走 G 内存）
  if (isCrit) sfxThrottled('crit', () => Sfx.hitHeavy(), 90);
  else sfxThrottled('hit');
  // P2.9 吸血光环奥义卡：随从本体伤害的 5% 转化为召唤师生命（排除羁绊/法术/宝箱等非随从来源）
  if (hasArcana('vampiric') && src && SUMMON_DEFS[src] && G.player && G.player.hp < G.player.maxhp) {
    const heal = dmg * 0.05;
    G.player.hp = Math.min(G.player.maxhp, G.player.hp + heal);
  }
  if (e.hp <= 0) killEnemy(e);
  // 战斗经验与击杀归属（团队共享一部分，辅助型随从也能成长）
  if (src) {
    if (e.dead) G.killStats[src] = (G.killStats[src] || 0) + 1;
    const s = getSummon(src);
    if (grantCxp && s && s.gainCXP) {
      const v = Math.min(hpBefore, dmg) * 0.9 + (e.dead ? 6 + e.xp * 2 : 0);
      s.gainCXP(v);
      for (const o of G.summons) if (o !== s) o.gainCXP(v * CXP_SHARE);
    }
    // P3.3 觉醒词条·击杀触发
    if (e.dead && s && s._awakenSet) {
      const AW = BALANCE.p3.awaken;
      // aw_mana 击杀回能：15% 概率给召唤师法术冷却 -1s
      if (s._awakenSet.has('aw_mana') && Math.random() < AW.manaChance) {
        G.spellCd = Math.max(0, (G.spellCd || 0) - AW.manaCdRed);
      }
      // aw_gold 拾金鼠：5% 概率掉 1 金币（用 dropItem 走正常 coin 拾取通道）
      if (s._awakenSet.has('aw_gold') && Math.random() < AW.goldChance) {
        dropItem(e.x, e.y, 'coin', 1);
      }
      // aw_heal 生命链接：10% 概率玩家回 1 HP
      if (s._awakenSet.has('aw_heal') && Math.random() < AW.healChance) {
        if (G.player && G.player.hp < G.player.maxhp) {
          G.player.hp = Math.min(G.player.maxhp, G.player.hp + AW.healAmt);
          pushText(G.player.x, G.player.y - 14, '+' + AW.healAmt, 0.6, 0.6, '#7dff9a', 6, 'heal');
        }
      }
      // aw_ult 大招蓄能：击杀给全队大招充能 +1（每 3 秒最多 1 次）
      if (s._awakenSet.has('aw_ult')) {
        if ((s._awUltCd || 0) <= 0 && G.ultCharge < ULT_KILLS) {
          G.ultCharge++;
          s._awUltCd = AW.ultCd;
        }
      }
    }
    // 亡灵羁绊一档：己方击杀有概率生成临时骷髅
    if (e.dead && clanBondTier('undead') >= 1 && Math.random() < BALANCE.bonds.undead.skelChance) {
      spawnBondSkeleton(e.x, e.y);
    }
    // P3.4 sm_splash 溅射之印：攻击 10% 概率溅射周围敌人（30% 伤害）
    if (s && s._soulMarkSet && s._soulMarkSet.has('sm_splash') && !e.dead && Math.random() < BALANCE.p3.souls.splashChance && soulSplashDepth < 2) {
      const SS = BALANCE.p3.souls;
      const sd = dmg * SS.splashDmgMul;
      soulSplashDepth++;
      Grid.query(e.x, e.y, SS.splashR, e2 => {
        if (e2 === e || e2.dead || e2.gone) return;
        damageEnemy(e2, sd, 0, 0, '#ff8c4a', src, grantCxp);
      });
      soulSplashDepth--;
    }
    // P3.4 sm_cdheal 回能之印：击杀 8% 概率法术冷却 -0.5s
    if (e.dead && s && s._soulMarkSet && s._soulMarkSet.has('sm_cdheal') && Math.random() < BALANCE.p3.souls.cdHealChance) {
      G.spellCd = Math.max(0, (G.spellCd || 0) - BALANCE.p3.souls.cdHealAmt);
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

function pullPickup(item, dx, dy, distance, dt) {
  const feel = BALANCE.p6?.feel;
  item.pullAge = (item.pullAge || 0) + dt;
  const speed = Math.min(
    feel?.pickupMaxSpeed || 840,
    (feel?.pickupBaseSpeed || 120) + (feel?.pickupAccel || 720) * item.pullAge * item.pullAge,
  );
  const step = Math.min(distance, speed * dt);
  item.x += dx / distance * step;
  item.y += dy / distance * step;
}

let infernalChainDepth = 0;
let soulSplashDepth = 0;

function deathDecalLimit() {
  const stage = renderPerfStage();
  return stage >= 3 ? 0 : stage >= 2 ? 12 : 24;
}

function queueDeathDecal(e, entity) {
  if (!illustratedReady() || G.stageKey !== 'graveyard') return;
  const limit = deathDecalLimit();
  if (limit <= 0) return;
  const timing = typeof IllustratedArt !== 'undefined' && typeof IllustratedArt.actionTiming === 'function'
    ? IllustratedArt.actionTiming(entity, 'death')
    : null;
  const hash = tileHash(Math.floor(e.x / 12), Math.floor(e.y / 12));
  const ttl = 1.5 + (hash % 150) / 100;
  G.deathDecals.push({
    x: e.x,
    y: e.y + Math.min(6, e.r * 0.35),
    delay: Math.max(0.2, timing?.duration || 0.8),
    t: ttl,
    ttl,
    scale: e.boss ? 1.35 : e.elite || e.mini ? 1.05 : 0.76 + ((hash >>> 8) & 3) * 0.08,
    flip: !!(hash & 1),
    soulfire: !!(e.boss || e.elite || e.mini),
  });
  if (G.deathDecals.length > limit) G.deathDecals.splice(0, G.deathDecals.length - limit);
}

function updateDeathDecals(dt) {
  const limit = deathDecalLimit();
  if (limit <= 0) {
    G.deathDecals.length = 0;
    return;
  }
  if (G.deathDecals.length > limit) G.deathDecals.splice(0, G.deathDecals.length - limit);
  let write = 0;
  for (const decal of G.deathDecals) {
    if (decal.delay > 0) decal.delay -= dt;
    else decal.t -= dt;
    if (decal.t > 0) G.deathDecals[write++] = decal;
  }
  G.deathDecals.length = write;
}

function drawDeathDecals(visible) {
  if (!G.deathDecals.length || !illustratedReady() || deathDecalLimit() <= 0) return;
  for (const decal of G.deathDecals) {
    if (decal.delay > 0 || !visible(decal.x, decal.y, 48)) continue;
    const alpha = Math.max(0, Math.min(1, decal.t / Math.min(0.5, decal.ttl)));
    const drewAsh = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'prop:decal_ash_ring', action: 'idle', frame: 0, stage: G.stageKey,
      x: decal.x, y: decal.y, scale: decal.scale, flip: decal.flip, alpha: 0.72 * alpha, sy: 0.62,
    });
    if (!drewAsh) {
      ctx.save();
      ctx.globalAlpha = 0.22 * alpha;
      ctx.strokeStyle = '#776f5d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(decal.x, decal.y, 13 * decal.scale, 5 * decal.scale, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (decal.soulfire && typeof IllustratedArt !== 'undefined') {
      IllustratedArt.draw({
        ctx, entity: 'fx:soulfire', action: 'idle', frame: 5, stage: G.stageKey,
        x: decal.x, y: decal.y - 2, scale: decal.scale * 0.52, flip: decal.flip,
        alpha: 0.24 * alpha, sy: 0.72,
      });
    }
  }
}

function killEnemy(e) {
  let deathEntity = 'enemy:' + e.type;
  if (typeof IllustratedArt !== 'undefined') {
    deathEntity = IllustratedArt.entityForSprite(e.def.sprite) || deathEntity;
    IllustratedArt.spawnDeath({ entity: deathEntity, stage: G.stageKey, x: e.x, y: e.y,
      scale: e.mini ? 2.2 : e.elite ? 1.5 : 1, flip: e.face < 0, time: G.time });
  }
  queueDeathDecal(e, deathEntity);
  spawnIllustratedFx('fx:soulfire', 'idle', { x: e.x, y: e.y - 2,
    scale: e.boss ? 1.4 : e.elite ? 1.1 : 0.8 });
  // 绘本模式合并中的伤害数字在死亡时结清
  if ((e._dmgAcc || 0) > 0.5 && illustratedReady() && !G.perf.reduceText) {
    pushText(e.x + rand(-4, 4), e.y - e.r - 4, Math.round(e._dmgAcc), 0.5, 0.5,
      e._dmgTextColor || '#fff', 5.5, e._dmgTextKind || 'normal');
    e._dmgAcc = 0;
  }
  e.dead = true;
  G.kills++;
  // P5.6 彩蛋5：继续搜刮模式下击杀计数
  if (G.winLocked) G.deathSearchKills++;
  // P3.4 sm_ultcharge 蓄能之印：大招充能速度 +10%（每持有该魂印的随从叠加）
  if (G.ultCharge < ULT_KILLS) {
    const ultBonus = countSoulMark('sm_ultcharge') * BALANCE.p3.souls.ultChargeBonus;
    G._ultFrac = (G._ultFrac || 0) + ultBonus;
    if (G._ultFrac >= 1) { G.ultCharge++; G._ultFrac -= 1; }
    G.ultCharge++;
  }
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
    // P6.1：Boss 击杀反馈堆叠（120ms hitstop + shake 0.4 + flash）
    hitStop(BALANCE.p6 ? BALANCE.p6.hitstop.boss : 0.12);
    addTrauma(BALANCE.p6 ? BALANCE.p6.shake.boss : 0.4);
    hapticPulse([20, 30, 70]);
    if (BALANCE.p6 && BALANCE.p6.flash.boss > 0) G.effects.push({ type: 'flash', t: BALANCE.p6.flash.boss, ttl: BALANCE.p6.flash.boss });
    for (let i = 0; i < 10; i++) G.gems.push({ x: e.x + rand(-30, 30), y: e.y + rand(-30, 30), v: 20 });
    // P4.4 进化宝箱：Boss 击杀必掉 1 chest + 30% union_token
    dropItem(e.x, e.y, 'chest');
    dropItem(e.x + 20, e.y, 'chicken');
    if (FEATURES.union && Math.random() < BALANCE.p4.boss.evoChestTokenChance) dropItem(e.x - 20, e.y, 'union_token');
    // P3.4 魂印：Boss 100% 掉 1 枚随机魂印
    if (typeof SOUL_MARK_IDS !== 'undefined') {
      const smId = SOUL_MARK_IDS[Math.floor(Math.random() * SOUL_MARK_IDS.length)];
      dropItem(e.x - 10, e.y, 'soulmark', smId);
    }
    // P5.1 金蛋：无尽模式周期 Boss（endlessOn）击杀 25% 掉 1 金蛋道具
    if (G.endlessOn && Math.random() < BALANCE.p5.egg.dropChance) {
      dropItem(e.x + 15, e.y - 10, 'goldeneggs');
    }
    banner((e.name || nameOf(e.type)) + ' 被击败！');
    G.bossRef = null;
    return;
  }
  if (e.mini) {
    // P6.1：mini-boss 击杀反馈（60ms hitstop + shake 0.2）
    hitStop(BALANCE.p6 ? BALANCE.p6.hitstop.elite : 0.06);
    addTrauma(BALANCE.p6 ? BALANCE.p6.shake.elite : 0.2);
    for (let i = 0; i < 5; i++) G.gems.push({ x: e.x + rand(-20, 20), y: e.y + rand(-20, 20), v: 8 });
    dropItem(e.x, e.y, 'chest');
    return;
  }
  if (e.elite) {
    // P6.1：精英击杀反馈堆叠（60ms hitstop + shake 0.2）
    hitStop(BALANCE.p6 ? BALANCE.p6.hitstop.elite : 0.04);
    addTrauma(BALANCE.p6 ? BALANCE.p6.shake.elite : 0.2);
    G.elitesKilled = (G.elitesKilled || 0) + 1;
    G.gems.push({ x: e.x, y: e.y, v: 35 });
    dropItem(e.x + 10, e.y, 'chest');
    // P2.5 Union：精英小概率掉落合体符
    if (FEATURES.union && Math.random() < BALANCE.union.eliteDropChance) dropItem(e.x, e.y, 'union_token');
    // P3.4 魂印：精英 5% 掉 1 枚随机魂印
    if (typeof SOUL_MARK_IDS !== 'undefined' && Math.random() < BALANCE.p3.souls.eliteDropChance) {
      const smId = SOUL_MARK_IDS[Math.floor(Math.random() * SOUL_MARK_IDS.length)];
      dropItem(e.x, e.y, 'soulmark', smId);
    }
    // P2.9 寻宝直觉奥义卡：额外掉一个宝箱
    if (hasArcana('treasure_sense')) dropItem(e.x - 10, e.y, 'chest');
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
  if (G._endTransition) return;
  const transition = {
    win: !!win,
    startedAt: performance.now(),
    slowMs: win ? 0 : 400,
    durationMs: 1200,
  };
  G._endTransition = transition;
  G.state = 'ending';
  // P6.6：死亡建议（totalRuns 由 Unlocks.onRunEnd 统一计数，此处不重复 bump）
  G._deathTip = win ? '' : computeDeathTip();
  Save.setBest(G.time, G.kills);
  if (win) Save.setStageClear(G.stageKey);
  if (G.endless && G.time >= stageDuration()) {
    Save.setStageClear(G.stageKey);
    Save.setEndlessBest(G.stageKey, G.time);
    Save.setMutationBest(G.stageKey, (G.mutations || []).length);
    // P5.3 无尽排行榜：保存本局成绩（按 time 降序，保留 top 20）
    const _endDate = Date.now();
    Save.addEndlessRecord({
      stage: G.stageKey,
      time: G.time,
      kills: G.kills,
      mutations: (G.mutations || []).length,
      date: _endDate,
    });
    G._endlessRecordDate = _endDate;
  }
  // P4.0 诅咒解锁进阶：以诅咒 c 通关任意关卡 → 解锁 c+1 级
  // curseUnlocked 记录最高已解锁级（0=只有无诅咒，1=解锁了1级，…5=全解锁）
  if (win) {
    const cur = Save.counter('curseUnlocked');
    // 通关诅咒 c → 应解锁到 c+1（上限 maxLevel）
    const target = Math.min(BALANCE.p4.curse.maxLevel, (G.curseLevel || 0) + 1);
    if (target > cur) Save.bump('curseUnlocked', target - cur);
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
  // P3.3 晋升经验结算：击杀 + 存活完局 + 前锋承伤代理
  G.promoUps = [];
  const PP = BALANCE.p3.promo;
  const survived = win || G.time >= 60;   // 存活完局（通关或至少撑 1 分钟）
  for (const s of G.summons) {
    if (!SUMMON_DEFS[s.key] || SUMMON_DEFS[s.key].union) continue;
    const key = s.key;
    const before = promoLvl(key);
    // 局内击杀数（已有 addMastery 钩子，同点位调 addPromoXp）
    const kills = G.killStats[key] || 0;
    if (kills > 0) Save.addPromoXp(key, kills);
    // 存活完局 +50
    if (survived) Save.addPromoXp(key, PP.surviveBonus);
    // 前锋类承伤代理 +30/局
    const role = SUMMON_DEFS[key].role;
    if (role === 'vanguard' && survived) Save.addPromoXp(key, PP.vanguardTank);
    const after = promoLvl(key);
    if (after > before) {
      const d = SUMMON_DEFS[key];
      G.promoUps.push(d.name + ' 晋升 ' + before + '→' + after + ' 级');
    }
    // P3.5 亲密度：出战完局 +10
    if (survived) Save.addBondXp(key, BALANCE.p3.bond.runBonus);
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
    // —— P4 新增字段 ——
    curse: G.curseLevel || 0,
    hyper: !!G.hyper,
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
    // P4 新增字段
    curse: astats.curse, hyper: astats.hyper,
    curseWin: win ? (astats.curse || 0) : 0,
    hyperWin: (win && astats.hyper) ? 1 : 0,
  });
  Save.flush();
  // P5.6 彩蛋3：图鉴集齐彩蛋——24只全部 codex 解锁时发1000金（防重复）
  if (!Save.counter('codexMasterClaimed')) {
    let allCodex = true;
    for (const key in SUMMON_DEFS) {
      const d = SUMMON_DEFS[key];
      if (d.union) continue;   // Union 超随从不计入24只
      if (!Save.hasCodex(key)) { allCodex = false; break; }
    }
    if (allCodex) {
      Save.bump('codexMasterClaimed', 1);
      Save.addGold(1000);
      Save.flush();
      G.achUnlocked.push({ id: 'codexMaster', name: '全图鉴达成！召唤师大师', icon: '📖', gold: 1000, desc: '集齐全部 24 只随从图鉴' });
      setTimeout(() => banner('★ 全图鉴达成！召唤师大师 ★  奖励 1000 金', 0), 500);
    }
  }
  // P5.6 彩蛋5：死神反向彩蛋——继续搜刮模式下击杀100个敌人后死亡
  if (!win && G.winLocked && G.deathSearchKills >= 100 && !Save.counter('reaperSlayerClaimed')) {
    Save.bump('reaperSlayerClaimed', 1);
    Save.addGold(300);
    Save.flush();
    setTimeout(() => banner('☠ 死神也畏惧你 ☠  击杀 ' + G.deathSearchKills + ' 敌  奖励 300 金', 0), 800);
  }
  // P5.5 每日挑战完成结算（仅通关发奖，防秒败刷金）
  if (win && G.dailyChallenge && G.dailyChallengeData) {
    const dateStr = G.dailyChallengeData.date;
    if (!Save.dailyDone(dateStr)) {
      const result = Save.completeDaily(dateStr, DAILY_REWARD_BASE);
      G._dailyResult = result;
    }
  }
  // P5.4 冒险模式结算
  if (G.adventure) {
    if (win && G.adventureStageIdx < G.adventure.stages.length - 1) {
      // 还有下一关：标记待进入下一关（UI.showOver 会显示"进入下一关"按钮）
      G._adventurePendingNext = true;
    } else if (win) {
      // 通关最后一关：发奖励
      completeAdventure(G.adventure);
    }
  }
  // 胜负音效会先 duck 音乐层；随后淡出必须覆盖该包络，避免 duck 恢复把 BGM 拉回全响。
  if (win) Sfx.win(); else Sfx.lose();
  if (typeof Music.fadeOut === 'function') Music.fadeOut(win ? 0.8 : 0.4);
  else Music.stop();
  setTimeout(() => {
    if (G._endTransition !== transition) return;
    G._endTransition = null;
    G.state = win ? 'win' : 'over';
    UI.showOver(win);
  }, transition.durationMs);
}

function damagePlayer(dmg, attacker) {
  const p = G.player;
  if (p.iframes > 0 || G.state !== 'playing') return;
  // P3.1 风灵歌者：闪避光环
  if (G.dodgeChance > 0 && Math.random() < G.dodgeChance) {
    pushText(p.x, p.y - 14, '闪避', 0.7, 0.7, '#9fd8ff', 6);
    Sfx.hit();
    return;
  }
  // 贪婪契约：受到伤害 +30%（P2.9 迅捷契约奥义卡：代价 -50% → +15%）
  if (hasPact('pact_greed')) dmg *= hasArcana('swift_pact') ? 1.15 : 1.3;
  // P3.1b 护甲被动：伤害减免
  dmg *= (1 - G.armorV);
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
    if (dmg <= 0.5) {
      if (attacker) triggerIllustratedAction(attacker, 'enemy:' + attacker.type, 'attack', 'start');
      triggerIllustratedAction(p, 'player:default', 'hit', 'start');
      spawnIllustratedFx('fx:player_hit', 'hit', {
        x: p.x, y: p.y - 8, scale: 0.75, anchor: { x: 0.5, y: 0.5 },
      });
      kickCameraFrom(attacker);
      p.iframes = 0.5; Sfx.hit(); return;
    }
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
  if (attacker) triggerIllustratedAction(attacker, 'enemy:' + attacker.type, 'attack', 'start');
  triggerIllustratedAction(p, 'player:default', 'hit', 'start');
  spawnIllustratedFx('fx:player_hit', 'hit', {
    x: p.x, y: p.y - 8, scale: 0.85, anchor: { x: 0.5, y: 0.5 },
  });
  kickCameraFrom(attacker);
  p.iframes = 0.6;
  addTrauma(0.26);
  hapticPulse(45);
  Sfx.hurt();
  // P3.3 aw_guard 守护本能：玩家受击后该随从 5 秒伤害 +25%
  for (const s of G.summons) {
    if (s._awakenSet.has('aw_guard')) s._guardT = BALANCE.p3.awaken.guardDur;
  }
  // P3.4 sm_freeze 冰霜之印：玩家受击时 10% 概率冰冻攻击者 1 秒
  if (attacker && !attacker.dead && !attacker.gone && anySoulMark('sm_freeze') && Math.random() < BALANCE.p3.souls.freezeChance) {
    attacker.frozen = Math.max(attacker.frozen || 0, BALANCE.p3.souls.freezeDur);
    G.effects.push({ type: 'spark', x: attacker.x, y: attacker.y, col: '110,231,255', r: 12, t: 0.3, ttl: 0.3 });
  }
  // 精英吸血词缀：攻击玩家时回复自身生命
  if (attacker && attacker.affixes && attacker.affixes.indexOf('lifesteal') >= 0 && !attacker.dead && !attacker.gone) {
    const heal = Math.min(dmg * 0.5, attacker.maxhp - attacker.hp);
    if (heal > 0) attacker.hp += heal;
  }
  if (p.hp <= 0) {
    // P2.9 不死鸟奥义卡：首次死亡必定复活并全屏灼烧
    if (hasArcana('phoenix') && !G._phoenixUsed) {
      G._phoenixUsed = true;
      p.hp = p.maxhp * 0.5; p.iframes = 3;
      banner('不死鸟复活！全屏灼烧！', 1);
      Sfx.evolve();
      G.effects.push({ type: 'flash', t: 0.5, ttl: 0.5 });
      Grid.query(p.x, p.y, 400, e => damageEnemy(e, 120 * G.dmgMulV, 0, 0, '#ff9040', 'phoenix'));
      return;
    }
    if (G.reviveReady) {
      G.reviveReady = false;
      p.hp = p.maxhp * 0.5;
      p.iframes = 2.5;
      banner('大天使的祝福！你复活了！');
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
    } else if (G.revivaCharges > 0) {
      // P3.1b 复活护符被动（一次性资源：用 revivaUsed 记账，防止每帧重算导致无限复活）
      G.revivaUsed++;
      p.hp = p.maxhp * BALANCE.passives.reviva.reviveHpPct;
      p.iframes = 2.5;
      banner('复活护符激活！你复活了！');
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
    } else {
      p.hp = 0;
      // P4.1 死神机制：继续搜刮模式下死亡仍按胜利结算
      endRun(!!G.winLocked);
    }
  }
}

// 已移至 js/game-summons.js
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
  artAnimId = 0;
  if (typeof IllustratedArt !== 'undefined' && typeof IllustratedArt.resetEffects === 'function') {
    IllustratedArt.resetEffects();
  }
  G.bench = null; // bench 模式在 startRun 之后才设置 G.bench，此处兜底清理上次残留
  // 运行态整体重置：默认值单一出处（freshRunState），防止漏重置造成跨局状态泄漏。
  // 局外流程拥有的字段（camera/perf/preset/adventure/dailyChallenge 等）不在重置范围。
  Object.assign(G, freshRunState());
  G.stageKey = STAGE_DEFS[stageKey] ? stageKey : 'graveyard';
  if (typeof IllustratedArt !== 'undefined' && typeof IllustratedArt.setStage === 'function') {
    IllustratedArt.setStage(G.stageKey);
  }
  G.endless = !!endless;
  buildGround(curStage().theme);
  generateTerrain();
  G.state = 'playing';
  if (typeof PerfScaler !== 'undefined' && typeof PerfScaler.beginRun === 'function') PerfScaler.beginRun();
  const hp = 100 + 10 * Save.shopLvl('hp');
  G.player = { x: 0, y: 0, hp, maxhp: hp, shield: 0, iframes: 0, face: 1, moving: false, vx: 0, vy: 0 };
  G.spell = SPELL_DEFS[spellKey] ? spellKey : DEFAULT_SPELL;
  G.spellMax = SPELL_DEFS[G.spell].cd;
  // P4.0 诅咒档 / P4.2 Hyper 档：从预设变量读取（诅咒与祭坛叠加）
  G.curseLevel = G.presetCurse || 0;
  G.curse = G.curseLevel;
  G.hyper = G.presetHyper || false;
  // P4.3 深渊档：远古宝匣
  if (G.stageKey === 'abyss') spawnAncientChests();
  G.camera.x = 0; G.camera.y = 0;
  spawnIllustratedFx('fx:spawn_smoke', 'idle', { x: G.player.x, y: G.player.y + 2, scale: 0.9 });
  const starter = new SUMMON_CLASSES[starterKey]();
  G.summons.push(starter);
  prepareIllustratedSummon(starter);
  if (starter.units) {
    for (const unit of starter.units) spawnSmokeFx(unit.x, unit.y, 0.8);
  } else if (starter.x !== undefined && starter.y !== undefined) {
    spawnSmokeFx(starter.x, starter.y, 0.9);
  }
  // P3.4 sm_reroll 灵活之印：开局免费 +1 重选
  if (anySoulMark('sm_reroll')) G.rerolls += BALANCE.p3.souls.rerollBonus * countSoulMark('sm_reroll');
  // P5.1 金蛋：缓存召唤师本体属性乘子（从 Save 读取，避免热路径查 localStorage）
  recomputeEggMul();
  // P5.1 金蛋生命加成叠加到玩家初始生命
  if (G._eggMul && G._eggMul.hp > 0) {
    G.player.maxhp += G._eggMul.hp;
    G.player.hp = G.player.maxhp;
  }
  // P5.2 突破石解锁判定（累计 1000 击杀解锁，首次解锁时 banner 提示一次）
  G._hasLimitBreak = Save.counter('totalKills') >= BALANCE.p5.lb.unlockKills;
  if (G._hasLimitBreak && !Save.counter('limitBreakUnlocked')) {
    Save.bump('limitBreakUnlocked', 1);
    setTimeout(() => banner('★ 突破石已解锁！满级随从可继续突破升级', 0), 800);
  }
  // P5.5 每日挑战：预设变异因子（进入无尽后自动叠加；freshRunState 已置 null）
  if (G.dailyChallenge && G.dailyChallengeData && G.dailyChallengeData.mutations) {
    G._dailyMuts = G.dailyChallengeData.mutations.slice();
  }
  Save.unlockStarter(starterKey);
  UI.updateSummonBar();
  if (typeof Music.startRun === 'function') Music.startRun();
  else Music.start();
  // P6.6 新手引导：首局（totalRuns<=0）初始化 3 步引导
  guideInit();
}

// ===================== P6.6 新手引导 =====================
// 首局内嵌 3 步引导：移动 / 升级三选一 / 法术
// 完成一步消失一步；非首局不显示
function guideInit() {
  if (!BALANCE.p6 || !BALANCE.p6.guide) { G._guide = null; return; }
  // 仅首局显示（Save.counter('totalRuns') <= 0）
  if ((Save.counter('totalRuns') || 0) > 0) { G._guide = null; return; }
  G._guide = {
    steps: BALANCE.p6.guide.steps.map(s => ({ id: s.id, text: s.text, done: false })),
    active: true,
  };
}
function guideCompleteStep(id) {
  if (!G._guide || !G._guide.active) return;
  for (const s of G._guide.steps) {
    if (s.id === id && !s.done) { s.done = true; break; }
  }
  // 全部完成则关闭
  if (G._guide.steps.every(s => s.done)) G._guide.active = false;
}
// 获取当前未完成的引导步骤（用于 UI 显示）
function guideCurrentStep() {
  if (!G._guide || !G._guide.active) return null;
  return G._guide.steps.find(s => !s.done) || null;
}

// ===================== P6.6 死亡建议 =====================
// endRun 失败时根据死因给一句建议
function computeDeathTip() {
  if (!G.player) return '';
  const p = G.player;
  // HP 不足（血量上限低且无护甲/复活保底）
  const lowMaxHp = p.maxhp < 110;
  const hasArmor = plv('armor') > 0;
  const hasRevive = G.revivaCharges > 0;
  if (lowMaxHp && !hasArmor && !hasRevive) {
    return '试试护甲/复活护符，提升生存能力';
  }
  // DPS 不足（击杀数低且时间较长）
  const kpm = G.time > 60 ? G.kills / (G.time / 60) : 0;
  if (kpm < 30 && G.time > 120) {
    return '试试进化随从，提升输出能力';
  }
  // 时间不够（死在 5 分钟内）
  if (G.time < 300) {
    return '多开宝箱拿被动，前期快速成长';
  }
  // 通用建议
  if (!G.summons.some(s => s.evolved)) {
    return '试试让随从进化，大幅提升战力';
  }
  return '调整阵容搭配，利用羁绊连携协同';
}

// ===================== P5.4 冒险模式 =====================
// 启动冒险：设置冒险预设变量，按第一关开始
function startAdventure(advId) {
  const adv = ADVENTURE_DEFS.find(a => a.id === advId);
  if (!adv) return;
  const starters = adventureStarters(adv);
  if (!starters.length) return;
  G.adventure = adv;
  G.adventureStageIdx = 0;
  G.adventureStarters = starters;
  // 冒险规则预设：诅咒/Hyper 通过 preset 通道传入
  G.presetCurse = (adv.rules && adv.rules.curse) || 0;
  G.presetHyper = (adv.rules && adv.rules.hyper) || false;
  G.dailyChallenge = false;
  G.dailyChallengeData = null;
  // 用第一个起始随从开局，其余在开局后立即加入
  startRun(starters[0], adv.stages[0], false, DEFAULT_SPELL);
  // 补充其余起始随从（冒险固定阵容）
  for (let i = 1; i < starters.length && usedSlots() < G.maxSlots; i++) {
    const summon = new SUMMON_CLASSES[starters[i]]();
    G.summons.push(summon);
    prepareIllustratedSummon(summon);
    Save.unlockStarter(starters[i]);
  }
  UI.updateSummonBar();
  banner('⚔ 冒险：' + adv.name + '  第 1/' + adv.stages.length + ' 关', 1);
}

// 冒险进入下一关：保留当前随从阵容，切换关卡
function startAdventureNextStage() {
  if (!G.adventure) return;
  G.adventureStageIdx++;
  const adv = G.adventure;
  if (G.adventureStageIdx >= adv.stages.length) return;   // 已通关最后一关
  const stageKey = adv.stages[G.adventureStageIdx];
  // 保留当前随从 key 列表（已进化的保留 key，进化状态不保留——重新开局）
  const currentKeys = G.summons.map(s => s.key).filter(k => SUMMON_DEFS[k] && !SUMMON_DEFS[k].union);
  const starters = currentKeys.length > 0 ? currentKeys.slice(0, G.maxSlots) : G.adventureStarters;
  // 预设变量保持
  G.presetCurse = (adv.rules && adv.rules.curse) || 0;
  G.presetHyper = (adv.rules && adv.rules.hyper) || false;
  startRun(starters[0], stageKey, false, DEFAULT_SPELL);
  for (let i = 1; i < starters.length && usedSlots() < G.maxSlots; i++) {
    const summon = new SUMMON_CLASSES[starters[i]]();
    G.summons.push(summon);
    prepareIllustratedSummon(summon);
  }
  UI.updateSummonBar();
  banner('⚔ 冒险：' + adv.name + '  第 ' + (G.adventureStageIdx + 1) + '/' + adv.stages.length + ' 关', 1);
}

// 冒险完成发奖励
function completeAdventure(adv) {
  const r = adv.reward;
  if (r.gold) Save.addGold(r.gold);
  if (r.egg) {
    for (let i = 0; i < r.egg; i++) Save.addEgg();
  }
  if (r.unlockCodex) {
    for (const key of r.unlockCodex) Save.unlockCodex(key);
  }
  recomputeEggMul();
  banner('★ 冒险通关！' + adv.name + '  奖励：' + (r.gold || 0) + ' 金' + (r.egg ? ' + ' + r.egg + ' 金蛋' : ''), 0);
}

// P5.5 每日挑战启动
function startDailyChallenge() {
  const dateStr = todayDateStr();
  const combo = buildDailyChallenge(dateStr);
  G.dailyChallenge = true;
  G.dailyChallengeData = combo;
  G.adventure = null;
  G.adventureStageIdx = 0;
  // 预设变量
  G.presetCurse = combo.curse || 0;
  G.presetHyper = combo.hyper || false;
  startRun(combo.starter, combo.stage, false, DEFAULT_SPELL);
  // 变异因子在无尽模式开启后自动叠加（通过 G._dailyMuts）
  banner('📅 每日挑战！' + STAGE_DEFS[combo.stage].name + ' · 诅咒' + combo.curse + ' · ' + (combo.hyper ? 'Hyper' : '普通'), 1);
}

// 已移至 js/game-director.js
// ===================== 主更新 =====================
let trailTick = 0;
function update(dt) {
  const p = G.player;
  G.time += dt;
  if (G.cine > 0) G.cine -= dt;
  // P6.3：进化/合体仪式更新
  if (G._evoCeremony) updateEvoCeremony(dt);
  if (G.spellCd > 0) {
    G.spellCd -= dt;
    if (G.spellCd <= 0) { G.spellCd = 0; G.spellMaxCharges = hasArcana('overcharge') ? 2 : 1; G.spellCharges = G.spellMaxCharges; }  // P2.9 过载：冷却结束恢复充能
  }

  // 数值
  G.auraAtk = 1;
  if (G.rageT > 0) G.rageT -= dt;
  G.dmgMulV = (1 + 0.12 * plv('banner') + 0.12 * (G.rnBonus && G.rnBonus.banner || 0) + BALANCE.passives.swarm.dmgPerLvl * plv('swarm')) * (1 + 0.05 * Save.shopLvl('dmg')) * (G.rageT > 0 ? 1.3 : 1) * (hasPact('pact_power') ? 1.4 : 1) * arcanaLastStandMul();
  G.slowZones.length = 0;
  G.golemPos = null;
  G.golemVuln = false;
  // P2.7/P2.6/P2.8 局内计时器
  if (G.focusT > 0) { G.focusT -= dt; if (G.focusT <= 0 || (G.focusTarget && (G.focusTarget.dead || G.focusTarget.gone))) { G.focusTarget = null; G.focusT = 0; } }
  if (G.sacBurstT > 0) G.sacBurstT -= dt;
  if (G._dcInfuseUltT > 0) G._dcInfuseUltT -= dt;
  for (const s of G.summons) if (s._dcInfuseT > 0) s._dcInfuseT -= dt;
  if (G._tauntSpellT > 0) {
    G._tauntSpellT -= dt;
    G._tauntSpellPos = { x: p.x, y: p.y };
    if (G._tauntSpellT <= 0) G._tauntSpellPos = null;
  } else { G._tauntSpellPos = null; }
  // 献祭引爆 & 换位无敌计时
  for (const s of G.summons) {
    if (s._detonateT > 0) { s._detonateT -= dt; if (s._detonateT <= 0) s._detonateMul = 0; }
    if (s._iframes > 0) s._iframes -= dt;
    // P6.3：进化仪式入场动画计时器衰减
    if (s._evoScaleT > 0) { s._evoScaleT -= dt; if (s._evoScaleT < 0) s._evoScaleT = 0; }
  }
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
              damageEnemy(en, t.def.dmg, 0, 0, t.def.color, 'terrain', true, 'dot');
            }
          }
        }
      }
    }
  }

  // P3.4 sm_shield 护盾之印：每 30 秒为召唤师充能护盾（每持有该魂印的随从独立计时）
  if (G._soulShieldT > 0) {
    G._soulShieldT -= dt;
    if (G._soulShieldT <= 0) {
      const n = countSoulMark('sm_shield');
      if (n > 0) {
        const amt = BALANCE.p3.souls.shieldAmt * n;
        p.shield = (p.shield || 0) + amt;
        pushText(p.x, p.y - 14, '+' + amt + '盾', 0.6, 0.6, '#6ee7ff', 6);
      }
      G._soulShieldT = BALANCE.p3.souls.shieldInterval;
    }
  }
  // P3.5 亲密度积累：每 50 杀 +1（在场所有随从）
  if (G._bondKillMile < Math.floor(G.kills / BALANCE.p3.bond.killStep)) {
    G._bondKillMile++;
    for (const s of G.summons) {
      if (!SUMMON_DEFS[s.key] || SUMMON_DEFS[s.key].union) continue;
      Save.addBondXp(s.key, BALANCE.p3.bond.killBonus);
      s._bond = Save.pet(s.key).bond;
    }
  }
  // P3.5 亲密度积累：玩家濒死时随从在场存活 10 秒 +5
  if (p.hp < p.maxhp * BALANCE.p3.bond.saveHpThresh && p.hp > 0) {
    G._bondSaveT += dt;
    if (G._bondSaveT >= BALANCE.p3.bond.saveTime && G._bondSaveSet.size === 0) {
      for (const s of G.summons) {
        if (!SUMMON_DEFS[s.key] || SUMMON_DEFS[s.key].union) continue;
        Save.addBondXp(s.key, BALANCE.p3.bond.saveBonus);
        s._bond = Save.pet(s.key).bond;
        G._bondSaveSet.add(s.key);
      }
    }
  } else if (p.hp >= p.maxhp * BALANCE.p3.bond.saveHpThresh) {
    G._bondSaveT = 0;
    G._bondSaveSet.clear();
  }

  // 大招（电脑：空格 / J）
  if (Input.keys['Space'] || Input.keys['KeyJ']) castUlt();
  if (Input.keys['ShiftLeft'] || Input.keys['ShiftRight'] || Input.keys['KeyK']) castSpell();

  // 玩家移动
  const v = Input.vec();
  const eggSpd = (G._eggMul && G._eggMul.spd) || 1;   // P5.1 金蛋移速加成
  const spd = 115 * (1 + 0.08 * plv('boots') + 0.08 * (G.rnBonus && G.rnBonus.boots || 0)) * (1 + 0.03 * Save.shopLvl('spd')) * (1 + (G.windSpeedBonus || 0)) * eggSpd * terrainSlowAt(p.x, p.y);
  p.moving = (v.x !== 0 || v.y !== 0);
  // P6.6：新手引导——完成"移动"步骤
  if (p.moving && G._guide) guideCompleteStep('move');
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
  G.auraAtk = 1;
  G.dodgeChance = 0;
  G.emberSacBonus = 0;
  G.windSpeedBonus = 0;
  for (const s of G.summons) if (s.key === 'butterfly') s.update(dt);
  G.atkMulV = (1 + 0.10 * plv('drum') + 0.10 * (G.rnBonus && G.rnBonus.drum || 0) + BALANCE.passives.swarm.atkPerLvl * plv('swarm')) * G.auraAtk * (hasPact('pact_frenzy') ? 1.35 : 1);
  // P3.1b 被动扩容：新全局乘子每帧重算
  const PB = BALANCE.passives;
  G.critChance = PB.crit.chancePerLvl * plv('crit');
  G.areaMulV = 1 + PB.area.mulPerLvl * plv('area');
  G.cdrV = Math.max(PB.cdr.cdMin, 1 - PB.cdr.cdRedPerLvl * plv('cdr'));
  G.armorV = Math.min(PB.armor.drMax, PB.armor.drPerLvl * plv('armor'));
  G.goldMulV = 1 + PB.greed.goldPerLvl * plv('greed');
  G.revivaCharges = Math.max(0, plv('reviva') - G.revivaUsed);
  // P5.1 金蛋：召唤师本体属性叠加进全局乘子（与被动并列，数值在 BALANCE.p5.egg）
  if (G._eggMul) {
    G.critChance += G._eggMul.crit;             // 暴击率加法叠加
    G.cdrV *= G._eggMul.cdr;                     // 冷却缩减乘法叠加
    G.armorV = Math.min(0.50, G.armorV + G._eggMul.armor); // 护甲加法叠加（上限 50%）
  }
  // P5.3 变异因子 flux 攻速波动：sin 波 ±25%
  if (hasMutation('flux')) {
    G._fluxWave = 1 + Math.sin(G.time * 0.6) * 0.25;
  } else {
    G._fluxWave = 1;
  }
  // P2.10 运气轴：由被动等级 + 奥义卡 + 商店累积
  G.luck = (G.level || 1) + Object.keys(G.passives).reduce((a, k) => a + plv(k), 0) + G.arcana.length * 2;
  // P3.2 luck 资质折算：在场随从 luck 资质均值折算 +0~5
  {
    let luckSum = 0, luckN = 0;
    for (const s of G.summons) {
      const ad = APTITUDE_DEFS[s.key];
      if (ad) { luckSum += ad.luck; luckN++; }
    }
    if (luckN > 0) G.luck += Math.min(BALANCE.p3.luck.max, (luckSum / luckN) * BALANCE.p3.luck.scale);
  }
  for (const s of G.summons) if (s.key !== 'butterfly') s.update(dt);
  // P3.3 觉醒词条计时器递减（aw_echo / aw_guard / aw_ult 冷却）
  for (const s of G.summons) {
    if (s._echoT > 0) s._echoT -= dt;
    if (s._guardT > 0) s._guardT -= dt;
    if (s._awUltCd > 0) s._awUltCd -= dt;
  }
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
    if (typeof IllustratedArt !== 'undefined' && IllustratedArt.mode === 'illustrated' && !pr._artPresented) {
      pr._artPresented = true;
      triggerSummonAttackPresentation(pr.src, 'start', true);
    }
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
        : pr.kind === 'holy' ? '#fff6cf' : pr.kind === 'wave' ? '#bfe6ff' : pr.kind === 'frost' ? '#bfe6ff' : '#ffc060';
      damageEnemy(e, pr.dmg, pr.vx * 0.05, pr.vy * 0.05, col, pr.src || 'firesprite');
      if (!pr.boomR) {
        const impactEntity = illustratedProjectileImpactEntity(pr);
        spawnIllustratedFx(impactEntity, impactEntity === 'fx:heavy_slash' ? 'attack' : 'hit', {
          x: e.x, y: e.y, scale: 0.62, rotation: Math.atan2(pr.vy || 0, pr.vx || 1),
          anchor: { x: 0.5, y: 0.5 },
        });
      }
      if (pr.burn) applyDot(e, pr.burn, pr.burnDur || 2, '#ff9040', pr.src, 'burn');
      if (pr.poison) applyDot(e, (pr.poisonMul || 1) * 5 * G.dmgMulV, pr.poisonDur || 2, '#9be84a', pr.src, 'poison');
      if (pr.bleed) applyDot(e, 5 * G.dmgMulV, 2, '#d8b0ff', pr.src, 'bleed');
      // P3.1 冰锥：减速/冻结
      if (pr.slow) { e.bondSlowT = Math.max(e.bondSlowT || 0, 2); e.slowAmt = Math.max(e.slowAmt || 0, pr.slow); }
      if (pr.freeze && !e.boss) e.frozen = Math.max(e.frozen || 0, pr.freeze);
      if (pr.stunAlways) { if (!e.boss) e.stunT = Math.max(e.stunT || 0, pr.stunAlwaysDur || 1.0); }
      else if (pr.stun && Math.random() < 0.15 && !e.boss) e.stunT = Math.max(e.stunT || 0, 0.5);
      if (pr.kind === 'bee') e.huntT = 4;   // 蜂针标记（羁绊·围猎本能）
      // P3.1 霜羽射手：冰锥命中标记（羁绊·冰原追猎）
      if (pr.kind === 'frost') e.huntT = Math.max(e.huntT || 0, 3);
      // P3.1 骨弓手：箭矢击杀有概率召唤临时骷髅
      if (pr.skeleton && e.dead && !e.boss && !e.mini && !e.elite && Math.random() < BALANCE.talents.n.ba_skeleton) {
        const sk = getSummon('skeleton');
        if (sk && countTmpUnits(sk.units) < 5) {
          sk.units.push({ x: e.x, y: e.y, cd: 0, face: 1, tmp: 8 });
          G.effects.push({ type: 'poof', x: e.x, y: e.y, t: 0.25, ttl: 0.25, r: 8 });
        }
      }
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
      // P2.9 毒潮涌动奥义卡：毒池缓慢移动追踪附近敌人
      if (hasArcana('toxic_tide') && !pl._moved) {
        pl._moved = true; pl.mvx = 0; pl.mvy = 0; pl.mtick = 0;
      }
      if (hasArcana('toxic_tide')) {
        pl.mtick -= dt;
        if (pl.mtick <= 0) {
          pl.mtick = 1.0;
          const tgt = nearestEnemy(pl.x, pl.y, 200);
          if (tgt) {
            const dx = tgt.x - pl.x, dy = tgt.y - pl.y, d = Math.hypot(dx, dy) || 1;
            pl.mvx = dx / d * 18; pl.mvy = dy / d * 18;
          } else { pl.mvx = 0; pl.mvy = 0; }
        }
        pl.x += pl.mvx * dt; pl.y += pl.mvy * dt;
      }
      if (pl.tick <= 0) {
        pl.tick = 0.5;
        const col = pl.hue === 'orange' ? '#ffb060' : '#9be84a';
        Grid.query(pl.x, pl.y, pl.r, e => {
          let poolDm = pl.dps * 0.5;
          // 羁绊·腐蚀毒沼：腐蚀的敌人在毒池中受伤害 ×2
          if (G.comboSet.has('corrospoison') && (e.corrodeT || 0) > 0 && pl.hue === 'green') poolDm *= 2;
          damageEnemy(e, poolDm, 0, 0, col, pl.src, true, 'dot');
          if (!pl.noDot) applyDot(e, pl.dps * 0.4, 2, '#9be84a', pl.src, 'poison');
        });
        // 羁绊·腐生之愈：站在毒池里回血
        if (bloom && pl.hue === 'green' && p.hp < p.maxhp && dist2(p.x, p.y, pl.x, pl.y) < pl.r * pl.r) {
          p.hp = Math.min(p.maxhp, p.hp + 2);
          pushText(p.x, p.y - 14, '+2', 0.5, 0.5, '#7dff9a', 5.5, 'heal');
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
      damageEnemy(e, f.dmg, f.vx * 0.04, f.vy * 0.04, '#ff9040', 'firesprite', true, 'dot');
    });
  }
  compactTimed(G.flames);

  // 狼王暗影轨迹
  if (G.trails.length) {
    trailTick -= dt;
    if (trailTick <= 0) {
      trailTick = 0.25;
      for (const tr of G.trails) {
        Grid.query(tr.x, tr.y, 18, e => damageEnemy(e, 6 * G.dmgMulV, 0, 0, '#d8b0ff', 'wolf', true, 'dot'));
      }
    }
    for (const tr of G.trails) tr.t -= dt;
    compactTimed(G.trails);
  }

  // 敌人
  for (const e of G.enemies) {
    if (e.dead || e.gone) continue;
    // 新命中的视觉计时至少跨过一次真实 render，避免同一 fixed update 内被提前消费。
    if (e.jit > 0 && e._hitFlashFrame !== G.renderFrameId) e.jit -= dt;
    if (e._dmgTextCd > 0) {
      e._dmgTextCd -= dt;
      // 合并窗口到期主动结清累计伤害，避免"最后一击后不再命中"漏字
      if (e._dmgTextCd <= 0) {
        if ((e._dmgAcc || 0) > 0.5 && illustratedReady() && !G.perf.reduceText) {
          pushText(e.x + rand(-4, 4), e.y - e.r - 4, Math.round(e._dmgAcc), 0.5, 0.5,
            e._dmgTextColor || '#fff', 5.5, e._dmgTextKind || 'normal');
        }
        e._dmgAcc = 0;
      }
    }
    if (e.bladeCd > 0) e.bladeCd -= dt;
    if (e.guardCd > 0) e.guardCd -= dt;
    if (e.tauntT > 0) e.tauntT -= dt;
    if (e.vulnT > 0) e.vulnT -= dt;
    if (e.huntT > 0) e.huntT -= dt;
    if ((e.corrodeT || 0) > 0) e.corrodeT -= dt;   // P3.1 瘟疫巫医腐蚀护甲倒计时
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
            spawnMeleeFx(tgt.x, tgt.y, Math.atan2(dy, dx));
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
        damageEnemy(e, dotDmg, 0, 0, e.dotColor, e.dotSrc, true, 'dot');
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
    // P3.1 霜羽射手自定义减速（slowAmt 由冰锥投射物设置）
    if ((e.bondSlowT || 0) > 0 && (e.slowAmt || 0) > BALANCE.bonds.frost.slowAmt) slowMul = Math.min(slowMul, 1 - e.slowAmt);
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
        triggerIllustratedAction(e, `enemy:${e.type}`, 'attack', 'start');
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
          addTrauma(0.22);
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
      // P2.7：嘲讽领域法术优先于魔像嘲讽
      const tauntPos = G._tauntSpellPos || G.golemPos;
      if (e.tauntT > 0 && tauntPos) { tx = tauntPos.x; ty = tauntPos.y; }
      const dx = tx - e.x, dy = ty - e.y, d = Math.hypot(dx, dy) || 1;
      e.face = dx > 0 ? 1 : -1;
      const stop = (e.tauntT > 0 && tauntPos) ? 14 : 0;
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
    // P4.4 Boss 阶段：66%/33% 转阶段（切换技能组 + 闪光 + 召唤 + 无敌）
    if (e.boss) {
      if (!e.phase2 && e.hp < e.maxhp * BALANCE.p4.boss.phase2HpPct) {
        e.phase2 = true;
        bossPhaseTransition(e, 2);
      }
      if (!e.phase3 && e.hp < e.maxhp * BALANCE.p4.boss.phase3HpPct) {
        e.phase3 = true;
        bossPhaseTransition(e, 3);
      }
      if (e.phaseInvuln > 0) e.phaseInvuln -= dt;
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
        addTrauma(0.12);
        Sfx.boom();
      }
    }
    compactTimed(G.affixBooms, -0.1);
  }

  // 宝石
  // P5.1 金蛋拾取范围加成 × pickup 乘子；P5.3 half_pickup 变异因子 ×0.5
  const eggPickup = (G._eggMul && G._eggMul.pickup) || 1;
  const mutPickup = hasMutation('half_pickup') ? 0.5 : 1;
  const magnetR = 55 * (1 + 0.3 * plv('magnet') + 0.3 * (G.rnBonus && G.rnBonus.magnet || 0)) * (1 + 0.15 * Save.shopLvl('magnet')) * (hasPact('pact_greed') ? 2 : 1) * eggPickup * mutPickup;
  for (const g of G.gems) {
    const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1;
    if (d < magnetR || g.pull) {
      g.pull = true;
      pullPickup(g, dx, dy, d, dt);
    }
    if (d < 14) {
      g.got = true;
      spawnPickupFlash(g.x, g.y);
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
      pullPickup(it, dx, dy, d, dt);
    }
    const pickR = it.type === 'chest' ? 20 : (it.type === 'shrine' || it.type === 'cursedshrine' || it.type === 'union_token' || it.type === 'soulmark' || it.type === 'goldeneggs') ? 18 : 16;
    if (d < pickR) {
      it.got = true;
      if (it.type === 'coin') {
        spawnPickupFlash(it.x, it.y);
        const g = Math.round(it.v * goldMul()) || 1;
        G.goldRun += g; Save.addGold(g);
        Sfx.coin();
        // P2.9 金币子弹奥义卡：每次拾取金币有概率发射范围弹幕
        if (hasArcana('golden_bullets') && Math.random() < 0.15) {
          for (let i = 0; i < 6; i++) {
            const a = i / 6 * Math.PI * 2;
            G.projectiles.push({
              x: p.x, y: p.y, vx: Math.cos(a) * 200, vy: Math.sin(a) * 200,
              dmg: 8 * G.dmgMulV, pierce: 0, life: 0.6, hit: new Set(), src: 'golden_bullets', kind: 'gold'
            });
          }
        }
      } else if (it.type === 'chicken') {
        p.hp = Math.min(p.maxhp, p.hp + 30);
        Sfx.heal();
        pushText(p.x, p.y - 14, '+30', 0.8, 0.8, '#7dff9a', 7, 'heal');
      } else if (it.type === 'magnet') {
        for (const g of G.gems) g.pull = true;
        for (const o of G.items) if (o.type === 'coin') o.pull = true;
        banner('磁力爆发！全图吸取', 1);
        Sfx.chest();
      } else if (it.type === 'bomb') {
        G.effects.push({ type: 'flash', t: 0.35, ttl: 0.35 });
        addTrauma(0.3);
        Grid.query(p.x, p.y, 420, e => damageEnemy(e, 150 * G.dmgMulV, 0, 0, '#ffd866', 'bomb'));
        Sfx.boom();
      } else if (it.type === 'chest') {
        spawnPickupFlash(p.x, p.y);
        G.state = 'chest';
        G.chestsOpened = (G.chestsOpened || 0) + 1;
        Sfx.chest();
        UI.showChest(openChest());
      } else if (it.type === 'shrine') {
        triggerShrine(false);
      } else if (it.type === 'cursedshrine') {
        triggerShrine(true);
      } else if (it.type === 'union_token') {
        tryPickupUnionToken();
      } else if (it.type === 'soulmark') {
        // P3.4 魂印拾取：加入全局魂印背包
        const smId = it.v || SOUL_MARK_IDS[0];
        Save.addSoul(smId);
        const def = (typeof SOUL_MARK_DEFS !== 'undefined') ? SOUL_MARK_DEFS.find(d => d.id === smId) : null;
        banner('获得魂印【' + (def ? def.name : smId) + '】', 1);
        Sfx.chest();
        G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.5, ttl: 0.5 });
      } else if (it.type === 'goldeneggs') {
        // P5.1 金蛋拾取：随机 +1 一项召唤师微量属性，直接生效
        const axis = Save.addEgg();
        recomputeEggMul();
        // 生命轴立即加到当前上限与当前血量
        if (axis === 'hp' && G._eggMul) { p.maxhp += BALANCE.p5.egg.axes.hp.per; p.hp += BALANCE.p5.egg.axes.hp.per; }
        const aDef = (typeof EGG_AXES !== 'undefined') ? EGG_AXES.find(a => a.key === axis) : null;
        banner('🥚 金蛋！召唤师 ' + (aDef ? aDef.name : axis) + ' 永久提升！', 0);
        Sfx.evolve();
        G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.8, ttl: 0.8 });
        pushText(p.x, p.y - 16, '金蛋 +' + (aDef ? aDef.name : axis), 1.0, 1.0, '#ffd866', 8);
      }
    }
  }
  compactGot(G.items);

  // 隐藏随从灵体：靠近即驯服
  if (G.tameSpirit) {
    const ts = G.tameSpirit;
    if (Math.hypot(p.x - ts.x, p.y - ts.y) < 26) {
      const d = SUMMON_DEFS[ts.key];
      Save.unlockStarter(ts.key);
      Save.unlockCodex(ts.key);
      Save.flush();
      if (usedSlots() < G.maxSlots && !getSummon(ts.key)) {
        const summon = new SUMMON_CLASSES[ts.key]();
        G.summons.push(summon);
        prepareIllustratedSummon(summon);
        refreshCombos(); refreshClanBonds();
        UI.updateSummonBar();
      }
      banner('驯服成功！神秘随从【' + d.name + '】永久加入图鉴！', 1);
      Sfx.evolve();
      G.effects.push({ type: 'holy', x: ts.x, y: ts.y, t: 0.8, ttl: 0.8 });
      G.tameSpirit = null;
    }
  }

  // P4.3 深渊远古宝匣：靠近即开启
  if (G.ancientChests && G.ancientChests.length) {
    for (const ch of G.ancientChests) {
      if (ch.opened) continue;
      if (Math.hypot(p.x - ch.x, p.y - ch.y) < 24) {
        openAncientChest(ch);
      }
    }
  }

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
  // P6.5：后期粒子密度按敌人数量分级降级（叠加 PerfScaler 帧时降级）
  const RD = BALANCE.p6 ? BALANCE.p6.readability : null;
  const _ec = G.enemies.length;
  if (G.perf && G.perf.reduceParticles || (RD && _ec > RD.enemyPartThresh)) {
    if (G.effects.length > 80) G.effects.length = 80;
    if (G.flames.length > 80) G.flames.length = 80;
    if (G.trails.length > 80) G.trails.length = 80;
  }
  // P6.5：>400 敌人深度降级
  if (RD && _ec > RD.enemyDeepThresh) {
    if (G.effects.length > 40) G.effects.length = 40;
    if (G.flames.length > 40) G.flames.length = 40;
  }
  for (const fx of G.effects) {
    fx.t -= dt;
    if (fx.type === 'shatter') {
      for (const pt of fx.parts) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; }
    }
  }
  compactTimed(G.effects);
  updateDeathDecals(dt);
  for (const text of G.texts) {
    text.t -= dt;
    text.age = (text.age || 0) + dt;
    const progress = Math.max(0, Math.min(1, 1 - text.t / Math.max(0.001, text.ttl)));
    const eased = 1 - Math.pow(1 - progress, 3);
    text.y = (Number.isFinite(text.startY) ? text.startY : text.y) - (text.rise || 18) * eased;
  }
  compactTexts();
  if (G.shake > 0) {
    const decay = BALANCE.p6?.feel?.traumaDecay || 3.2;
    G.shake *= Math.exp(-decay * dt);
    if (G.shake < 0.001) G.shake = 0;
  }
  if (G.shakeRngT > 0) G.shakeRngT = Math.max(0, G.shakeRngT - dt);

  // 相机跟随
  G.camera.x += (p.x - G.camera.x) * Math.min(1, dt * 8);
  G.camera.y += (p.y - G.camera.y) * Math.min(1, dt * 8);
  const cameraImpulseDecay = BALANCE.p6?.feel?.cameraImpulseDecay || 10;
  const cameraImpulseMul = Math.exp(-cameraImpulseDecay * dt);
  G.camImpulse.x *= cameraImpulseMul;
  G.camImpulse.y *= cameraImpulseMul;
  if (Math.abs(G.camImpulse.x) < 0.01) G.camImpulse.x = 0;
  if (Math.abs(G.camImpulse.y) < 0.01) G.camImpulse.y = 0;
  if (G.camZoom.duration > 0 && G.camZoom.t < G.camZoom.duration) {
    G.camZoom.t = Math.min(G.camZoom.duration, G.camZoom.t + dt);
    const progress = G.camZoom.t / G.camZoom.duration;
    const eased = 1 - Math.pow(1 - progress, 3);
    G.camZoom.value = G.camZoom.from + (G.camZoom.target - G.camZoom.from) * eased;
  }

  // 升级触发
  if (G.pendingLv > 0 && G.state === 'playing') {
    G.state = 'levelup';
    Sfx.levelup();
    // P2-5：levelup 状态本身从触发帧起暂停 fixed update；记录 80ms 仪式冻结窗口，
    // 并清掉此前 hit-stop，避免玩家选完升级后才消费残留冻结。
    const P6 = BALANCE.p6;
    if (P6) {
      G.levelupFreezeUntil = performance.now() + P6.hitstop.levelup * 1000;
      G.hitstop = 0;
      if (P6.flash.levelup > 0) {
        if (illustratedReady()) {
          upsertScreenEffect('levelup_flash', P6.flash.levelup, {
            maxAlpha: Math.min(0.18, P6.feel?.levelupFlashAlpha || 0.18),
            wallClock: true,
            startedAt: performance.now(),
          });
        } else {
          upsertScreenEffect('levelup_flash_pixel', P6.flash.levelup, {
            wallClock: true,
            startedAt: performance.now(),
          });
        }
      }
    }
    // P6.6：新手引导——完成"升级三选一"步骤
    if (G._guide) guideCompleteStep('levelup');
    UI.showLevelUp(buildOptions());
    return;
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

  // P2.5 Union 合体确认触发（排在进化弹窗之后，同样互斥）
  if (FEATURES.union && G.pendingUnions.length && G.state === 'playing') {
    G.state = 'unionpick';
    UI.showUnionPick(G.pendingUnions.shift());
  }

  // 胜利 / 无尽模式
  if (G.time >= stageDuration() && G.state === 'playing') {
    if (!G.endless) {
      // P4.1 死神机制：Boss 已被击杀 → 弹出"离开/继续"覆盖层
      if (G.bossSpawned && !G.bossRef && !G.deathPromptShown) {
        G.deathPromptShown = true;
        G.state = 'deathprompt';
        UI.showDeathPrompt();
      } else if (!G.deathPromptShown && !G.winLocked) {
        // Boss 还活着或未出现 → 正常胜利
        endRun(true);
      }
    } else if (!G.endlessOn) {
      G.endlessOn = true;
      G.endlessEventT = ENDLESS_EVENT_INTERVAL;
      G.endlessBossT = G.bossRef ? ENDLESS_BOSS_INTERVAL : 30;
      G.mutationTimer = MUTATION_FIRST;
      // P5.5 每日挑战：无尽开启时立即叠加预设变异因子
      if (G._dailyMuts && G._dailyMuts.length) {
        for (const mid of G._dailyMuts) {
          if (G.mutations.indexOf(mid) < 0) G.mutations.push(mid);
        }
        G._dailyMuts = null;
        UI.updateMutationBar();
        banner('📅 每日挑战变异因子已叠加：' + G.mutations.map(m => MUTATION_DEFS.find(d => d.id === m).name).join(' · '), 1);
      } else {
        banner('∞ 无尽模式：活得越久，怪越凶！');
      }
    }
  }
  // P4.1 死神机制：选择继续搜刮后，定时生成死神
  if (G.winLocked && G.state === 'playing') {
    G.reaperTimer -= dt;
    if (G.reaperTimer <= 0 && (G.reapers || []).length < BALANCE.p4.reaper.maxAlive) {
      G.reaperTimer = BALANCE.p4.reaper.spawnInterval;
      spawnReaper();
      banner('☠ 死神降临！ ☠');
      addTrauma(0.3);
    }
  }
  // 死神更新：追击玩家 + 碰触即死
  if (G.reapers && G.reapers.length) {
    const p = G.player;
    // 玩家基础移速约 115（不含装备/地形），死神 = 基础移速 ×1.4 ≈ 161
    // 死神不受地形减速影响，始终追击
    const rs = 115 * BALANCE.p4.reaper.speedMul;
    for (const rp of G.reapers) {
      if (rp.dead) continue;
      const dx = p.x - rp.x, dy = p.y - rp.y, d = Math.hypot(dx, dy) || 1;
      rp.x += (dx / d * rs) * dt;
      rp.y += (dy / d * rs) * dt;
      rp.bob += dt * 4;
      // 碰触玩家 → 死亡（无视护甲/闪避/减伤，蝴蝶复活可以救一次）
      if (d < rp.r + 8 && p.iframes <= 0) {
        const bf = getSummon('butterfly');
        if (bf && bf.has('bf_guard') && bf.guardCd <= 0) {
          bf.guardCd = 30;
          p.hp = Math.min(p.maxhp, p.hp + 15);
          p.iframes = 1.5;
          banner('天使守护挡下了死神的一击！', 1);
          G.effects.push({ type: 'holy', x: p.x, y: p.y, t: 0.6, ttl: 0.6 });
          Sfx.heal();
          // 把这只死神推开避免连续触发
          rp.x -= (dx / d) * 60; rp.y -= (dy / d) * 60;
        } else {
          // 死神击杀：直接清空血量，按胜利结算
          p.hp = 0;
          if (G.winLocked) endRun(true);
          else endRun(false);
        }
      }
    }
    G.reapers = G.reapers.filter(r => !r.dead);
  }
  // 无尽模式变异因子：周期性叠加（永久、累计，不重复抽取）
  if (G.endlessOn && G.state === 'playing') {
    G.mutationTimer -= dt;
    if (G.mutationTimer <= 0 && G.mutations.length < MUTATION_DEFS.length) {
      G.mutationTimer = MUTATION_INTERVAL;
      // P5.3 因子三选一：累计 5 个因子后，第 6 个起弹三选一让玩家主动选
      if (G.mutations.length >= BALANCE.p5.mutation.pickThreshold) {
        showMutationPick();
      } else {
        addMutation();
      }
    }
  }
  // P5.6 彩蛋6：无尽模式存活20分钟（1200s）→ 传奇行者 + 金光特效
  if (G.endlessOn && G.time >= 1200 && !G._endlessLegendShown && G.state === 'playing') {
    G._endlessLegendShown = true;
    banner('★ 传奇行者 ★ 无尽存活 20 分钟！', 0);
    G.effects.push({ type: 'flash', t: 1.0, ttl: 1.0 });
    for (let i = 0; i < 20; i++) {
      G.effects.push({ type: 'spark', x: p.x + rand(-200, 200), y: p.y + rand(-200, 200), col: '255,215,0', r: 8, t: 0.6, ttl: 0.6 });
    }
    Sfx.evolve();
  }
}

// 已移至 js/game-render.js
