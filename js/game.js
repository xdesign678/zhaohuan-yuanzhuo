// ===================== 核心玩法 =====================
let canvas, ctx, VW = 0, VH = 0, DPR = 1;

const G = {
  state: 'menu', // menu | playing | levelup | chest | paused | ending | over | win
  time: 0, kills: 0, goldRun: 0,
  player: null,
  enemies: [], summons: [], projectiles: [], flames: [], gems: [], items: [],
  effects: [], texts: [], trails: [], deathDecals: [],
  camera: { x: 0, y: 0, zoom: 1 },
  renderFrameId: 0,
  camImpulse: { x: 0, y: 0 },
  camZoom: { value: 1, from: 1, target: 1, t: 0, duration: 0 },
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
  shake: 0, shakeRngT: 0,
  stageKey: 'graveyard', endless: false,
  frenzyOn: false, rageT: 0,
  endlessOn: false, endlessEventT: 0, endlessBossT: 0,
  ultCharge: 0,
  rerolls: 0, skips: 0, banishes: 0, banned: null,
  hitstop: 0, levelupFreezeUntil: 0, cine: 0,
  goblinTimer: 0, shrineTimer: 0, curse: 0,
  spell: DEFAULT_SPELL, spellCd: 0, spellMax: 0, eprojectiles: [],
  spellCasts: 0, goblinKills: 0, achUnlocked: [],
  terrains: [],
  merchant: null, merchantTimer: 0, pacts: [], lastWaveIdx: 0,
  affixBooms: [],
  mutations: [], mutationTimer: 0,
  bench: null,
  perf: { stage: 0, dprScale: 1, reduceText: false, reduceParticles: false, frameSkip: false, degradeEvents: [] },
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
  // P4.0 诅咒档
  curseLevel: 0, presetCurse: 0,
  // P4.1 死神机制
  winLocked: false, deathPromptShown: false, reapers: [], reaperTimer: 0,
  // P4.2 Hyper 档
  hyper: false, presetHyper: false,
  // P4.3 深渊档：远古宝匣
  ancientChests: [],
  // P3.3 aw_bond 羁绊共鸣：有加成的系别集合
  awBondClans: new Set(),
  // P3.4 魂印全局状态
  _ultFrac: 0, _soulShieldT: 0, _bondKillMile: 0, _bondSaveT: 0, _bondSaveSet: null,
  // P5.1 金蛋：召唤师本体属性缓存（startRun 时从 Save 读取，拾取金蛋时更新）
  _eggMul: null,
  // P5.2 突破石解锁缓存（startRun 时判定，避免热路径查 localStorage）
  _hasLimitBreak: false,
  // P5.3 flux 攻速波动变异因子：sin 波乘子（每帧重算，默认 1）
  _fluxWave: 1,
  // P5.4 冒险模式
  adventure: null,          // 当前冒险定义（null = 非冒险）
  adventureStageIdx: 0,     // 当前冒险关卡序号
  adventureStarters: [],    // 冒险起始随从 key 数组
  // P5.5 每日挑战
  dailyChallenge: false,    // 当前局是否为每日挑战
  dailyChallengeData: null, // 每日挑战组合 { starter, stage, curse, mutations, hyper, date }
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
  // P4 表现层转场；只存墙钟演出状态，不进入玩法或存档。
  _endTransition: null,
  _bossEntrance: null,
};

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

function illustratedAnimationState(target, action) {
  if (!target || typeof target !== 'object') return { animKey: null, actionStart: null, speed: 1 };
  if (!target._artAnimKey) target._artAnimKey = 'art-' + (++artAnimId);
  const revision = target._artActionRevision || 0;
  if (target._actionName !== action || (target._actionRevision || 0) !== revision) {
    target._actionName = action;
    target._actionStart = target._artActionName === action && Number.isFinite(target._artActionStart)
      ? target._artActionStart
      : G.time;
    if (revision) target._actionRevision = revision;
  }
  const speed = target._artActionName === action && target._artActionSpeed > 0 ? target._artActionSpeed : 1;
  return { animKey: target._artAnimKey, actionStart: target._actionStart, speed };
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

// 定帧：短暂冻结时间，强化打击感（主循环按此缩放 dt）
function hitStop(s) { if (s > G.hitstop) G.hitstop = s; }

function addTrauma(value) {
  const trauma = Math.max(0, Math.min(1, Number(value) || 0));
  G.shake = Math.max(G.shake, trauma);
  // 基线把 G.shake 同时当线性秒数；单独保留这条预算，确保共享 RNG 总调用数不变。
  G.shakeRngT = Math.max(G.shakeRngT || 0, trauma);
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
function curseGoldMul() { return 1 + (G.curseLevel || 0) * BALANCE.p4.curse.goldMulPerLvl; }
function curseXpMul() { return 1 + (G.curseLevel || 0) * BALANCE.p4.curse.xpMulPerLvl; }
function hyperGoldMul() { return G.hyper ? BALANCE.p4.hyper.goldMul : 1; }
function hyperXpMul() { return G.hyper ? BALANCE.p4.hyper.xpMul : 1; }
function goldMul() { return (1 + 0.1 * Save.shopLvl('gold')) * (hasPact('pact_greed') ? 2 : 1) * (hasMutation('greed_curse') ? 1.5 : 1) * (hasMutation('inflation') ? 0.5 : 1) * G.goldMulV * curseGoldMul() * hyperGoldMul() * (anySoulMark('sm_gold') ? (1 + BALANCE.p3.souls.goldBonus * countSoulMark('sm_gold')) : 1); }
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
  // P6.1：暴击反馈堆叠（hitstop 30ms + shake 0.08）
  if (isCrit && BALANCE.p6) {
    hitStop(BALANCE.p6.hitstop.crit);
    addTrauma(BALANCE.p6.shake.crit);
  }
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

class SkeletonSummon extends BaseSummon {
  constructor() { super('skeleton'); this.units = []; this.chargeCd = 7; this.chargeT = 0; }
  count() {
    let base = [1, 2, 3, 3][this.lvl - 1] + plv('horn') + (this.isA() ? 2 : 0) + (this.has('sk_reinforce') ? BALANCE.talents.n.sk_reinforce : 0) + plv('scount');
    if (this.isB()) { const eb = BALANCE.evoB.skeleton; base = Math.max(eb.countFloor, Math.ceil(base * eb.countMul)); }
    return base;
  }
  dmg() { return (this.isB() ? 30 * BALANCE.evoB.skeleton.dmgMul : (this.isA() ? 30 : [8, 8, 12, 16][this.lvl - 1])) * G.dmgMulV * this.cMul() * (this.chargeT > 0 ? 1.5 : 1) * (this.has('sk_giant') ? 1.35 : 1); }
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
        if (this.has('sk_crit') && Math.random() < 0.2) dm *= 2;
        if (this.has('sk_stun') && Math.random() < 0.2 && !tgt.boss) tgt.stunT = Math.max(tgt.stunT || 0, 0.6);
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
        if (tgt.dead && this.has('sk_revive') && Math.random() < 0.25 && countTmpUnits(this.units) < 5) {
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
  G.stageKey = STAGE_DEFS[stageKey] ? stageKey : 'graveyard';
  if (typeof IllustratedArt !== 'undefined' && typeof IllustratedArt.setStage === 'function') {
    IllustratedArt.setStage(G.stageKey);
  }
  G.endless = !!endless;
  G.frenzyOn = false; G.rageT = 0; G.ultCharge = 0;
  G.endlessOn = false; G.endlessEventT = 0; G.endlessBossT = 0;
  buildGround(curStage().theme);
  generateTerrain();
  G.state = 'playing';
  if (typeof PerfScaler !== 'undefined' && typeof PerfScaler.beginRun === 'function') PerfScaler.beginRun();
  G.time = 0; G.kills = 0; G.goldRun = 0;
  const hp = 100 + 10 * Save.shopLvl('hp');
  G.player = { x: 0, y: 0, hp, maxhp: hp, shield: 0, iframes: 0, face: 1, moving: false, vx: 0, vy: 0 };
  G.enemies = []; G.summons = []; G.projectiles = []; G.flames = []; G.pools = [];
  G.gems = []; G.items = []; G.effects = []; G.texts = []; G.trails = []; G.deathDecals = [];
  G.passives = {}; G.xp = 0; G.level = 1; G.pendingLv = 0; G.rnBonus = {};
  G.spawnAcc = 0; G.eliteTimer = ELITE_INTERVAL; G.bossSpawned = false; G.bossRef = null;
  G.eventIdx = 0; G.mileIdx = 0; G.dmgStats = {}; G.killStats = {};
  G.skillQueue = []; G.comboSet = new Set(); G.charmSeen = false; G.masteryUps = [];
  G.promoUps = [];   // P3.3 晋升升级结算显示
  G.awBondClans = new Set();   // P3.3 aw_bond 羁绊共鸣
  G.pendingEvos = [];
  // P2.2 系别阶梯羁绊
  G.clanCounts = {}; G.clanTier = {}; G.clanNewT = {}; G.tempSkels = []; G.holyShieldT = 0;
  G.reviveReady = false; G.shake = 0; G.shakeRngT = 0; G.golemPos = null; G.golemVuln = false;
  G.camImpulse.x = 0; G.camImpulse.y = 0;
  G.camZoom = { value: 1, from: 1, target: 1, t: 0, duration: 0 };
  G.rerolls = REROLLS_BASE; G.skips = SKIPS_BASE; G.banishes = BANISH_BASE; G.banned = new Set();
  G.hitstop = 0; G.levelupFreezeUntil = 0; G.cine = 0;
  G._evoCeremony = null; G._sfxThrottle = {}; G._deathTip = '';
  G._endTransition = null; G._bossEntrance = null;
  G.goblinTimer = 42; G.shrineTimer = 26; G.curse = 0;
  G.merchant = null; G.merchantTimer = MERCHANT_FIRST; G.pacts = []; G.lastWaveIdx = 0;
  G.tameSpirit = null; G.tameSpawned = false;
  G.affixBooms = [];
  G.mutations = []; G.mutationTimer = 0;
  G.spell = SPELL_DEFS[spellKey] ? spellKey : DEFAULT_SPELL;
  G.spellMax = SPELL_DEFS[G.spell].cd; G.spellCd = 0; G.eprojectiles = [];
  G.spellCasts = 0; G.goblinKills = 0; G.achUnlocked = [];
  // P1 解锁引擎：局内事件计数
  G.chestsOpened = 0; G.elitesKilled = 0; G.shrinesUsed = 0;
  G.ults = 0; G.ultCasts = {};
  // P2.7/P2.6/P2.8 局内变量初始化
  G.stance = 'follow'; G.searchMul = 1; G.followMul = 1;
  G.focusTarget = null; G.focusT = 0;
  G.sacBonusDmg = 0; G.sacBurstT = 0;
  G.maxSlots = MAX_SUMMON_SLOTS; G.tradeoffPicked = null; G.soloMul = 0;
  G._tauntSpellT = 0; G._tauntSpellPos = null;
  // P3.1b 被动扩容：新全局乘子初始化
  G.critChance = 0; G.areaMulV = 1; G.cdrV = 1; G.armorV = 0; G.goldMulV = 1; G.revivaCharges = 0; G.revivaUsed = 0;
  G._dcInfuseUltT = 0;
  // P2.9 奥义卡：开局发放由 main loop 检测触发
  G.arcana = []; G.arcanaPickShown = 0; G.arcanaDropIdx = 0; G._phoenixUsed = false;
  // P2.10 运气轴
  G.luck = 0;
  // P2.9 过载奥义卡：法术充能初始化
  G.spellMaxCharges = 1; G.spellCharges = 1;
  // P2.5 Union 合体：队列初始化
  G.pendingUnions = [];
  // P3.1 风灵歌者：闪避初始化
  G.dodgeChance = 0;
  G.windSpeedBonus = 0;
  // P4.0 诅咒档：从预设变量读取诅咒等级，写入 G.curse（与祭坛叠加）
  G.curseLevel = G.presetCurse || 0;
  G.curse = G.curseLevel;
  // P4.1 死神机制
  G.winLocked = false; G.deathPromptShown = false; G.reapers = []; G.reaperTimer = 0;
  // P4.2 Hyper 档：从预设变量读取
  G.hyper = G.presetHyper || false;
  // P4.3 深渊档：远古宝匣
  G.ancientChests = [];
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
  // P3.4/P3.5 魂印与亲密度局内状态初始化
  G._ultFrac = 0; G._soulShieldT = BALANCE.p3.souls.shieldInterval;
  G._bondKillMile = 0; G._bondSaveT = 0; G._bondSaveSet = new Set();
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
  // P5.3 无尽排行榜：清空上局记录标记
  G._endlessRecordDate = 0;
  // P5.4/P5.5/P5.6 彩蛋变量清理
  G.rainbowFx = false;
  G.deathSearchKills = 0;
  G._endlessLegendShown = false;
  // P5.5 每日挑战：预设变异因子（进入无尽后自动叠加）
  if (G.dailyChallenge && G.dailyChallengeData && G.dailyChallengeData.mutations) {
    G._dailyMuts = G.dailyChallengeData.mutations.slice();
  } else {
    G._dailyMuts = null;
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

// ===================== 渲染 =====================
const DamageTextAtlases = Object.create(null);
const FloatingTextCache = Object.create(null);
const DamageGlyphs = '0123456789+-!';
function bakeDamageTextAtlas(color, size) {
  // 绘本档位把配置字号映射为 2x 字体像素，使 5.5→11、8.25→16.5，
  // 暴击稳定态严格为普通的 1.5x；像素模式沿用旧映射，保持旧观感。
  const px = illustratedReady() ? size * 2 : Math.ceil(size + 5);
  const key = color + '|' + px;
  let atlas = DamageTextAtlases[key];
  if (atlas) return atlas;
  const cellW = Math.ceil(px * 0.75) + 2;
  const cellH = Math.ceil(px + 4);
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
  // 像素模式的暴击整串沿用旧 FloatingTextCache，避免新增 ! 图元改变字距与宽度。
  if (!illustratedReady() && txt.includes('!')) return false;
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
function damageTextPopScale(text) {
  if (!(text.overshoot > 1)) return 1;
  const damageText = BALANCE.p6?.feel?.damageText;
  const popStart = damageText?.popStart || 0.72;
  const popPeakAt = damageText?.popPeakAt || 0.35;
  const progress = Math.max(0, Math.min(1, 1 - text.t / Math.max(0.001, text.ttl)));
  if (progress < popPeakAt) {
    const phase = progress / popPeakAt;
    return popStart + (text.overshoot - popStart) * (1 - Math.pow(1 - phase, 3));
  }
  const settle = (progress - popPeakAt) / (1 - popPeakAt);
  return text.overshoot + (1 - text.overshoot) * (1 - Math.pow(1 - settle, 2));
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

// sy：纵向挤压拉伸（脚底锚定），用于走路弹跳/受击压扁/呼吸感
function drawSpriteCache(cached, x, y, flip, alpha, sy = 1) {
  const ix = x | 0, iy = y | 0;
  if (alpha < 1) ctx.globalAlpha = alpha;
  const h = sy === 1 ? cached.h : cached.h * sy;
  const dy = sy === 1 ? (cached.dy | 0) : ((cached.dy + cached.h - h) | 0);
  if (flip) {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(-1, 1);
    ctx.drawImage(cached.img, cached.dx | 0, dy, cached.w, h);
    ctx.restore();
  } else {
    ctx.drawImage(cached.img, (ix + cached.dx) | 0, iy + dy, cached.w, h);
  }
  if (alpha < 1) ctx.globalAlpha = 1;
}

function drawSprite(name, x, y, scale = 1, flip = false, alpha = 1, white = false, sy = 1, artEntity = null, artAction = null, artFrame = null, artTarget = null) {
  if (typeof IllustratedArt !== 'undefined') {
    const entity = artEntity || IllustratedArt.entityForSprite(name);
    const action = illustratedPresentationAction(artTarget, artAction || (white ? 'hit' : 'idle'));
    const animation = illustratedAnimationState(artTarget, action);
    const rasterScale = entity?.startsWith('enemy:') && G.enemies.length > 300 && !artTarget?.boss && !artTarget?.elite && !artTarget?.mini
      ? 0.5
      : 1;
    if (entity && IllustratedArt.draw({ ctx, entity, action, frame: artFrame, animKey: animation.animKey, actionStart: animation.actionStart, speed: animation.speed, time: G.time, stage: G.stageKey, x, y, scale, flip, alpha, sy, rasterScale, flash: white ? 1 : 0 })) return;
  }
  const cached = buildSpriteSizeCache(name, scale, white ? 'white' : 'normal');
  if (!cached) return;
  drawSpriteCache(cached, x, y, flip, alpha, sy);
}
// 友方绘制：带荧绿描边，和敌人一眼区分
function drawRainbowAllyMark(x, y, r) {
  if (!G.rainbowFx) return;
  const hue = (G.time * 120 + (x + y) * 0.5) % 360;
  ctx.strokeStyle = 'hsl(' + hue + ',90%,60%)';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(x | 0, y | 0, r | 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
let illustratedSummonAliases = null;
function illustratedSummonEntity(name) {
  if (!illustratedSummonAliases) {
    illustratedSummonAliases = new Map();
    for (const [key, definition] of Object.entries(SUMMON_DEFS)) {
      illustratedSummonAliases.set(key, key);
      if (definition.evoIcon) illustratedSummonAliases.set(definition.evoIcon, key);
      if (definition.evoBIcon) illustratedSummonAliases.set(definition.evoBIcon, key);
    }
  }
  const key = illustratedSummonAliases.get(name);
  return key ? `summon:${key}` : null;
}
function drawAlly(name, x, y, scale = 1, flip = false, alpha = 1, action = 'idle', artFrame = null, artTarget = null) {
  scale *= (G._curSoloMul || 1); // P2.8 独宠体型放大
  if (typeof IllustratedArt !== 'undefined') {
    action = illustratedPresentationAction(artTarget, illustratedMovementAction(artTarget, action));
    const entity = illustratedSummonEntity(name) || IllustratedArt.entityForSprite(name);
    const animation = illustratedAnimationState(artTarget, action);
    if (entity && IllustratedArt.draw({ ctx, entity, action, frame: artFrame, animKey: animation.animKey, actionStart: animation.actionStart, speed: animation.speed, time: G.time, stage: G.stageKey, x, y, scale, flip, alpha, sy: 1 })) {
      drawRainbowAllyMark(x, y, 17 * scale);
      return;
    }
  }
  const img = buildSpriteSizeCache(name, scale, 'normal');
  if (!img) return;
  const outline = buildSpriteSizeCache(name, scale, 'outline');
  // 轻微呼吸（相位取 x 坐标，避免全场同步呼吸）
  const sy = 1 + Math.sin(G.time * 3 + x * 0.08) * 0.035;
  if (flip) {
    ctx.save();
    const ix = x | 0, iy = y | 0;
    ctx.translate(ix, iy);
    ctx.scale(-1, 1);
    if (outline) {
      const oh = outline.h * sy;
      ctx.globalAlpha = alpha * 0.8;
      ctx.drawImage(outline.img, outline.dx | 0, (outline.dy + outline.h - oh) | 0, outline.w, oh);
    }
    const ih = img.h * sy;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img.img, img.dx | 0, (img.dy + img.h - ih) | 0, img.w, ih);
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  if (outline) drawSpriteCache(outline, x, y, false, alpha * 0.8, sy);
  drawSpriteCache(img, x, y, false, alpha, sy);
  // P5.6 彩蛋2：彩虹描边效果（作弊码激活后一局生效）
  drawRainbowAllyMark(x, y, img.h * 0.5);
}
function blob(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
// 友方脚下标记：阴影 + 绿圈
function illustratedGroundRadius(entity, scale, fallback) {
  if (!illustratedReady() || !entity || typeof IllustratedArt.groundRadius !== 'function') return fallback;
  return IllustratedArt.groundRadius(entity, scale) || fallback;
}
function friendMark(x, y, r, entity = null, scale = 1) {
  const groundR = illustratedGroundRadius(entity, scale, r);
  shadow(x, y, groundR);
  const markR = illustratedReady() ? Math.max(r, groundR * 0.72) : r;
  ctx.strokeStyle = 'rgba(120,255,170,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x, y + 2, markR + 3, (markR + 3) * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
}
// 召唤物头顶战斗等级
function drawSummonLevelAt(s, x, y, max) {
  if (illustratedReady()) return;
  const artTop = typeof IllustratedArt !== 'undefined'
    ? IllustratedArt.topOffset('summon:' + s.key, s._soloSizeMul || 1, G.stageKey)
    : 0;
  const labelY = artTop ? y - artTop - 3 : y - 18;
  if (max) blob(x, y + 1, 9, 'rgba(255,216,102,0.10)');  // 满级金辉
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText('Lv' + s.clvl, (x + 0.5) | 0, (labelY + 0.5) | 0);
  ctx.fillStyle = max ? '#ffd866' : '#9fffc0';
  ctx.fillText('Lv' + s.clvl, x | 0, labelY | 0);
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
    ShadowTex.width = 64; ShadowTex.height = 32;
    const s = ShadowTex.getContext('2d');
    s.save();
    s.translate(32, 16);
    s.scale(1, 0.35);
    const gradient = s.createRadialGradient(0, 0, 0, 0, 0, 30);
    gradient.addColorStop(0, 'rgba(0,0,0,0.34)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = gradient;
    s.beginPath(); s.arc(0, 0, 30, 0, Math.PI * 2); s.fill();
    s.restore();
  }
  ctx.drawImage(ShadowTex, x - r, y - r * 0.4, r * 2, r);
}

// ===================== 画质增强：柔光/装饰/光照/暗角 =====================
// 坐标确定性哈希（地面变体与装饰物摆放，不随帧变化）
function tileHash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// 预烘焙径向柔光贴图（按颜色缓存），代替实心圆光晕，观感更柔性能更好
const GlowTexCache = Object.create(null);
function glowTex(rgb) {
  let t = GlowTexCache[rgb];
  if (t) return t;
  const S = 96;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, `rgba(${rgb},0.85)`);
  g.addColorStop(0.35, `rgba(${rgb},0.38)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  t = GlowTexCache[rgb] = c;
  return t;
}
// 柔光绘制：rgb 形如 '255,216,102'，alpha 控制整体强度
function glow(x, y, r, rgb, alpha = 1) {
  const t = glowTex(rgb);
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(t, (x - r) | 0, (y - r) | 0, r * 2, r * 2);
  if (alpha < 1) ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prev;
}

// 地面装饰物层：按 64px 网格哈希摆放主题小物件（草/花/石/蘑菇/骨/水晶）
function drawGroundDecor(cx, cy, hw, hh, stageKey = G.stageKey) {
  const perfStage = renderPerfStage();
  if (typeof IllustratedArt !== 'undefined') {
    IllustratedArt.drawDecals({
      ctx, stage: stageKey, cx, cy, hw, hh, perfStage,
    });
    if (IllustratedArt.drawDecor({
      ctx, stage: stageKey, cx, cy, hw, hh, layer: 'back',
    })) return;
  }
  if (!DecorSprites || !DecorSprites.length) return;
  if (perfStage >= 3) return;
  const C = 64;
  const x0 = Math.floor((cx - hw) / C), x1 = Math.floor((cx + hw) / C);
  const y0 = Math.floor((cy - hh) / C), y1 = Math.floor((cy + hh) / C);
  const n = DecorSprites.length;
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
    const h = tileHash(i * 3 + 17, j * 5 + 31);
    if ((h & 7) > 2) continue;
    const spr = DecorSprites[(h >>> 4) % n];
    const ox = 8 + ((h >>> 8) % 48), oy = 8 + ((h >>> 16) % 48);
    ctx.drawImage(spr, i * C + ox, j * C + oy);
  }
}

const MENU_DUST_LAYERS = Object.freeze([
  { count: 7, speed: 2.2, radius: 0.7, alpha: 0.08, drift: 5 },
  { count: 6, speed: 4.0, radius: 1.0, alpha: 0.11, drift: 8 },
  { count: 5, speed: 6.4, radius: 1.3, alpha: 0.14, drift: 12 },
]);
let MenuBackdropCache = null;

function menuBackgroundAnimated() {
  if (G.state !== 'menu') return false;
  const root = document.documentElement;
  return root.dataset.artMode === 'illustrated'
    && root.dataset.artState === 'ready'
    && !reducedMotionRequested();
}

function reducedMotionRequested() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cacheMenuBackdrop() {
  const cached = document.createElement('canvas');
  cached.width = canvas.width;
  cached.height = canvas.height;
  const cachedContext = cached.getContext('2d');
  if (!cachedContext) return;
  cachedContext.drawImage(canvas, 0, 0);
  MenuBackdropCache = cached;
}

function drawCachedMenuBackdrop(time) {
  if (!MenuBackdropCache
    || MenuBackdropCache.width !== canvas.width
    || MenuBackdropCache.height !== canvas.height) return false;
  const scale = 1.035 + Math.sin(time * 0.11) * 0.006;
  const width = VW * scale;
  const height = VH * scale;
  const driftX = Math.sin(time * 0.09) * 9;
  const driftY = Math.cos(time * 0.075) * 6;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(MenuBackdropCache,
    (VW - width) / 2 + driftX,
    (VH - height) / 2 + driftY,
    width,
    height);
  return true;
}

function drawMenuGrade() {
  const T = GroundTheme || {};
  if (T.grade) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = T.grade;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
}

function drawMenuDust(time) {
  ctx.save();
  ctx.fillStyle = '#e8dfc7';
  for (let layerIndex = 0; layerIndex < MENU_DUST_LAYERS.length; layerIndex++) {
    const layer = MENU_DUST_LAYERS[layerIndex];
    ctx.globalAlpha = layer.alpha;
    for (let index = 0; index < layer.count; index++) {
      const seed = tileHash(index + layerIndex * 29, layerIndex * 47 + 11);
      const x0 = (seed & 0xffff) / 0xffff * VW;
      const y0 = ((seed >>> 16) & 0xffff) / 0xffff * VH;
      const x = (x0 + Math.sin(time * 0.18 + index * 1.7) * layer.drift + VW) % VW;
      const y = (y0 - time * layer.speed % (VH + 24) + VH + 24) % (VH + 24) - 12;
      ctx.beginPath();
      ctx.arc(x, y, layer.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// 暗角贴图（随尺寸重建）
let VignetteTex = null, VignetteW = 0, VignetteH = 0, VignetteEdgeAlpha = 0;
let BossVignetteTex = null, BossVignetteW = 0, BossVignetteH = 0;
function drawVignette(edgeAlpha = 0.30) {
  if (!VignetteTex || VignetteW !== VW || VignetteH !== VH || VignetteEdgeAlpha !== edgeAlpha) {
    VignetteW = VW; VignetteH = VH; VignetteEdgeAlpha = edgeAlpha;
    const c = document.createElement('canvas');
    const s = 0.25;
    c.width = Math.max(2, (VW * s) | 0); c.height = Math.max(2, (VH * s) | 0);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.50,
      c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.74);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${edgeAlpha})`);
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    VignetteTex = c;
  }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(VignetteTex, 0, 0, VW, VH);
  ctx.imageSmoothingEnabled = smooth;
}

function drawBossEntranceVignette(alpha) {
  if (!BossVignetteTex || BossVignetteW !== VW || BossVignetteH !== VH) {
    BossVignetteW = VW; BossVignetteH = VH;
    const c = document.createElement('canvas');
    c.width = Math.max(2, (VW * 0.25) | 0); c.height = Math.max(2, (VH * 0.25) | 0);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.54,
      c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.76);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.32)');
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    BossVignetteTex = c;
  }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(BossVignetteTex, 0, 0, VW, VH);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}

function drawP4TransitionOverlay() {
  if (G._bossEntrance) {
    const elapsed = performance.now() - G._bossEntrance.startedAt;
    const progress = Math.min(1, elapsed / G._bossEntrance.durationMs);
    if (progress >= 1) G._bossEntrance = null;
    else drawBossEntranceVignette(1 - progress);
  }
  const transition = G._endTransition;
  if (!transition) return;
  const elapsed = Math.max(0, performance.now() - transition.startedAt);
  const progress = Math.min(1, elapsed / transition.durationMs);
  ctx.save();
  if (transition.win) {
    const pulse = Math.sin(progress * Math.PI);
    const radius = Math.max(VW, VH) * (0.35 + progress * 0.32);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28 * pulse;
    ctx.drawImage(glowTex('234,164,43'), VW / 2 - radius, VH / 2 - radius, radius * 2, radius * 2);
  } else {
    const slowProgress = Math.min(1, elapsed / Math.max(1, transition.slowMs));
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = `rgba(128,128,128,${0.72 * slowProgress})`;
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(12,13,11,${0.30 * progress})`;
    ctx.fillRect(0, 0, VW, VH);
  }
  ctx.restore();
}

// P5-2 墓园墨雾：低分辨率缓存，只参与渲染，不消费玩法 RNG。
const ATMOSPHERE_FOG_SCALE = 0.125;
const ATMOSPHERE_FOG_LAYERS = Object.freeze([
  Object.freeze({
    alpha: 0.045, composite: 'multiply', speedX: 0.019, speedY: 0.014, phase: 0.4,
    blobs: Object.freeze([
      Object.freeze({ x: 0.18, y: 0.38, radius: 0.56, strength: 0.78 }),
      Object.freeze({ x: 0.72, y: 0.64, radius: 0.62, strength: 0.64 }),
    ]),
  }),
  Object.freeze({
    alpha: 0.032, composite: 'soft-light', speedX: -0.013, speedY: 0.011, phase: 2.1,
    blobs: Object.freeze([
      Object.freeze({ x: 0.78, y: 0.28, radius: 0.52, strength: 0.68 }),
      Object.freeze({ x: 0.32, y: 0.76, radius: 0.58, strength: 0.58 }),
    ]),
  }),
]);
let AtmosphereFogCache = null;

function illustratedGraveyardAtmosphereReady() {
  const artStatus = typeof IllustratedArt !== 'undefined' ? IllustratedArt.status() : null;
  return G.stageKey === 'graveyard' && artStatus?.mode === 'illustrated' && artStatus.state === 'ready';
}

function atmosphereFogLayers() {
  if (AtmosphereFogCache?.viewportWidth === VW && AtmosphereFogCache.viewportHeight === VH) {
    return AtmosphereFogCache.layers;
  }
  const width = Math.max(8, Math.ceil(VW * ATMOSPHERE_FOG_SCALE));
  const height = Math.max(8, Math.ceil(VH * ATMOSPHERE_FOG_SCALE));
  const layers = [];
  for (const definition of ATMOSPHERE_FOG_LAYERS) {
    const layer = document.createElement('canvas');
    layer.width = width; layer.height = height;
    const layerCtx = layer.getContext('2d');
    if (!layerCtx) return null;
    for (const blob of definition.blobs) {
      const radius = Math.max(width, height) * blob.radius;
      const x = width * blob.x, y = height * blob.y;
      const gradient = layerCtx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(21,22,17,${blob.strength})`);
      gradient.addColorStop(0.56, `rgba(21,22,17,${blob.strength * 0.34})`);
      gradient.addColorStop(1, 'rgba(21,22,17,0)');
      layerCtx.fillStyle = gradient;
      layerCtx.fillRect(0, 0, width, height);
    }
    layers.push(layer);
  }
  AtmosphereFogCache = { viewportWidth: VW, viewportHeight: VH, layers };
  return layers;
}

function renderAtmosphereFog() {
  if (renderPerfStage() >= 2 || !illustratedGraveyardAtmosphereReady()) return;
  const layers = atmosphereFogLayers();
  if (!layers) return;
  const time = G.time || 0;
  const pad = 32;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  for (let i = 0; i < layers.length; i++) {
    const definition = ATMOSPHERE_FOG_LAYERS[i];
    const driftX = Math.sin(time * definition.speedX + definition.phase) * 14;
    const driftY = Math.cos(time * definition.speedY + definition.phase) * 10;
    ctx.globalCompositeOperation = definition.composite;
    ctx.globalAlpha = definition.alpha;
    ctx.drawImage(layers[i], -pad + driftX, -pad + driftY, VW + pad * 2, VH + pad * 2);
  }
  ctx.restore();
}

// 光洞贴图：径向白->透明，配合 destination-out 在黑暗层上挖光圈
let LightHoleTex = null;
function lightHoleTex() {
  if (LightHoleTex) return LightHoleTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  LightHoleTex = c;
  return c;
}

// 动态光照层：全场压暗 + 光源处挖洞，局内随时间渐进入夜
let LightCanvas = null, LightCtx = null;
const LIGHT_SCALE = 0.25; // 低分辨率光照层，放大绘制自然形成柔边
function atmosphereDarkness() {
  const T = GroundTheme || {};
  const base = T.nightBase || 0.10, gain = T.nightGain || 0.15;
  const k = Math.min(1, (G.time || 0) / 720); // 12 分钟渐进入夜
  return Math.min(0.4, base + gain * k);
}
function renderAtmosphere() {
  const T = GroundTheme || {};
  const stage = renderPerfStage();
  const illustratedGraveyard = illustratedGraveyardAtmosphereReady();
  // 主题色调层（soft-light 全屏一笔，低端档跳过）
  if (stage < 2 && T.grade) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = illustratedGraveyard ? 0.12 : 0.22;
    ctx.fillStyle = T.grade;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
  // 光照层（最低档只保留暗角）
  if (stage < 3) {
    const lw = Math.max(2, (VW * LIGHT_SCALE) | 0), lh = Math.max(2, (VH * LIGHT_SCALE) | 0);
    if (!LightCanvas || LightCanvas.width !== lw || LightCanvas.height !== lh) {
      LightCanvas = document.createElement('canvas');
      LightCanvas.width = lw; LightCanvas.height = lh;
      LightCtx = LightCanvas.getContext('2d');
    }
    const lx = LightCtx;
    const dark = atmosphereDarkness() * (illustratedGraveyard ? 0.72 : 1);
    lx.globalCompositeOperation = 'source-over';
    lx.globalAlpha = 1;
    lx.clearRect(0, 0, lw, lh);
    lx.fillStyle = T.night || '#04081a';
    lx.globalAlpha = dark;
    lx.fillRect(0, 0, lw, lh);
    lx.globalAlpha = 1;
    // 挖光洞：世界坐标 -> 光照层坐标
    lx.globalCompositeOperation = 'destination-out';
    const z = G.camera.zoom, ccx = G.camera.x, ccy = G.camera.y;
    const hole = lightHoleTex();
    const s = LIGHT_SCALE;
    const punch = (wx, wy, wr, strength) => {
      const px = ((wx - ccx) * z + VW / 2) * s, py = ((wy - ccy) * z + VH / 2) * s;
      const pr = wr * z * s;
      if (px < -pr || px > lw + pr || py < -pr || py > lh + pr) return;
      if (strength !== undefined && strength < 1) lx.globalAlpha = strength;
      lx.drawImage(hole, px - pr, py - pr, pr * 2, pr * 2);
      if (strength !== undefined && strength < 1) lx.globalAlpha = 1;
    };
    const p = G.player;
    if (p) punch(p.x, p.y, 130 + Math.sin(G.time * 1.7) * 4);
    if (G.terrains) for (const t of G.terrains) {
      if (t.type === 'lava') punch(t.x, t.y, t.r * 2.0, 0.9);
      else if (t.type === 'portal' || t.type === 'voidrift') punch(t.x, t.y, t.r * 1.8, 0.7);
    }
    const maxSmall = stage >= 2 ? 12 : 48;
    let n = 0;
    if (G.flames) for (const f of G.flames) {
      if (n >= maxSmall) break;
      n++; punch(f.x, f.y, 26, 0.55);
    }
    if (n < maxSmall && G.projectiles) for (const pr of G.projectiles) {
      if (pr.kind === 'frost' || pr.kind === 'rock') continue;
      if (n >= maxSmall) break;
      n++; punch(pr.x, pr.y, 20, 0.45);
    }
    if (G.effects) for (const fx of G.effects) {
      if (n >= maxSmall) break;
      if (fx.type === 'boom') { n++; punch(fx.x, fx.y, fx.r * 1.6, 0.9); }
      else if (fx.type === 'bolt' || fx.type === 'holy' || fx.type === 'pillar') { n++; punch(fx.x, fx.y, 60, 0.8); }
    }
    if (G.items) for (const it of G.items) {
      if (it.type === 'chest' || it.type === 'shrine' || it.type === 'cursedshrine') punch(it.x, it.y, 34, 0.5);
    }
    if (G.merchant) punch(G.merchant.x, G.merchant.y, 44, 0.6);
    lx.globalCompositeOperation = 'source-over';
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(LightCanvas, 0, 0, VW, VH);
    // 玩家暖色光池：低透明度加色，营造"提灯赶路"氛围（随入夜渐强）
    if (p) {
      const px = (p.x - ccx) * z + VW / 2, py = (p.y - ccy) * z + VH / 2;
      const pr = 150 * z;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.05 + dark * 0.18;
      ctx.drawImage(glowTex('255,190,110'), px - pr, py - pr, pr * 2, pr * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.imageSmoothingEnabled = smooth;
  }
  drawVignette(illustratedGraveyard ? 0.20 : 0.30);
  drawP4TransitionOverlay();
}

// P3-7/P4.1 死神程序化绘制：多层墨色斗篷、骨面、镰刀与雾化边缘。
function drawReaper(rp) {
  const x = rp.x, y = rp.y + Math.sin(rp.bob) * 2;
  const r = rp.r;
  const pulse = 0.5 + Math.sin(G.time * 3.2 + rp.bob) * 0.12;
  glow(x, y - r * 0.1, r + 14, '126,78,150', 0.34 + pulse * 0.16);
  shadow(x, y, r * 0.9);

  ctx.save();
  // 边缘亡雾：固定曲线，不消费玩法 RNG。
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const side = i === 1 ? 1 : -1;
    const drift = Math.sin(G.time * (1.3 + i * 0.2) + i * 2.1) * 3;
    ctx.strokeStyle = `rgba(118,83,137,${0.18 - i * 0.025})`;
    ctx.lineWidth = 4 - i * 0.7;
    ctx.beginPath();
    ctx.moveTo(x + side * r * (0.45 + i * 0.1), y + r * 0.55);
    ctx.bezierCurveTo(
      x + side * (r + 8), y + r * 0.3 + drift,
      x + side * (r + 13), y - r * 0.5 - drift,
      x + side * (r + 5), y - r * 0.85,
    );
    ctx.stroke();
  }

  // 外斗篷：宽肩窄头、破碎下摆，暖黑粗描边。
  ctx.fillStyle = '#30243a';
  ctx.strokeStyle = '#151611';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.05);
  ctx.bezierCurveTo(x - r * 0.78, y - r * 0.72, x - r * 0.9, y + r * 0.35, x - r * 0.78, y + r * 0.82);
  for (let i = 0; i <= 5; i++) {
    const px = x - r * 0.78 + i / 5 * r * 1.56;
    const py = y + r * (0.78 + (i % 2 ? 0.18 : 0.02)) + Math.sin(G.time * 3.5 + i) * 1.2;
    ctx.lineTo(px, py);
  }
  ctx.bezierCurveTo(x + r * 0.9, y + r * 0.35, x + r * 0.78, y - r * 0.72, x, y - r * 1.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 内斗篷与布褶，避免单块色斑。
  ctx.fillStyle = '#1f1a27';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.45);
  ctx.bezierCurveTo(x - r * 0.34, y + r * 0.05, x - r * 0.38, y + r * 0.7, x - r * 0.16, y + r * 0.86);
  ctx.lineTo(x + r * 0.1, y + r * 0.83);
  ctx.bezierCurveTo(x + r * 0.32, y + r * 0.25, x + r * 0.24, y - r * 0.18, x, y - r * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(111,89,125,0.55)';
  ctx.lineWidth = 1.1;
  for (const offset of [-0.3, 0.32]) {
    ctx.beginPath();
    ctx.moveTo(x + r * offset, y - r * 0.2);
    ctx.quadraticCurveTo(x + r * offset * 1.4, y + r * 0.35, x + r * offset * 0.8, y + r * 0.72);
    ctx.stroke();
  }

  // 深兜帽包裹骨面。
  ctx.fillStyle = '#15131a';
  ctx.strokeStyle = '#151611';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.48, r * 0.5, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b8ad91';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.23, y - r * 0.58);
  ctx.quadraticCurveTo(x, y - r * 0.78, x + r * 0.23, y - r * 0.58);
  ctx.lineTo(x + r * 0.17, y - r * 0.27);
  ctx.quadraticCurveTo(x, y - r * 0.15, x - r * 0.17, y - r * 0.27);
  ctx.closePath();
  ctx.fill();
  blob(x - r * 0.1, y - r * 0.5, 1.35, '#7d2338');
  blob(x + r * 0.1, y - r * 0.5, 1.35, '#7d2338');

  // 镰柄和实体刀刃。
  ctx.strokeStyle = '#6f5736';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.34, y + r * 0.68);
  ctx.lineTo(x + r * 0.92, y - r * 0.72);
  ctx.stroke();
  ctx.fillStyle = '#c9c4b5';
  ctx.strokeStyle = '#151611';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.86, y - r * 0.75);
  ctx.quadraticCurveTo(x + r * 1.5, y - r * 0.92, x + r * 1.45, y - r * 0.28);
  ctx.quadraticCurveTo(x + r * 1.18, y - r * 0.62, x + r * 0.83, y - r * 0.57);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = `rgba(150,102,167,${0.38 + pulse * 0.22})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.04, r * 0.86, r * 1.04, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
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
      const drewLavaArt = illustratedReady() && G.stageKey === 'graveyard'
        && typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
          ctx, entity: 'fx:fire_pool', action: 'idle',
          ...(renderPerfStage() >= 2 ? { frame: 0 } : illustratedAnimationState(t, 'idle')),
          stage: G.stageKey, x: t.x, y: t.y, scale: r * 2 / 30,
          anchor: { x: 0.5, y: 0.5 }, flip: false, alpha: 0.9, sy: 0.58,
        });
      if (!drewLavaArt) {
        glow(t.x, t.y, r * 1.5, '255,110,30', 0.35 * pulse);
        blob(t.x, t.y, r, `rgba(180,50,20,${0.5 * pulse})`);
        blob(t.x, t.y, r * 0.72, `rgba(255,110,40,${0.55 * pulse})`);
        blob(t.x, t.y, r * 0.4, `rgba(255,180,60,${0.45 * pulse})`);
      }
      // Canvas 仅保留玩法边界与轻量翻涌提示。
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

function drawFriendlyProjectiles(visible, denseBattle) {
  for (const pr of G.projectiles) {
    if (!visible(pr.x, pr.y, 24)) continue;
    const projectileEntity = illustratedProjectileEntity(pr);
    const drewProjectile = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: projectileEntity, action: 'move', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(pr, 'move'), stage: G.stageKey,
      x: pr.x, y: pr.y, scale: illustratedProjectileScale(pr),
      rotation: Math.atan2(pr.vy || 0, pr.vx || 1), anchor: { x: 0.5, y: 0.5 },
      flip: false, alpha: 1, sy: 1,
    });
    if (drewProjectile) continue;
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
    } else if (pr.kind === 'frost') {
      blob(pr.x, pr.y, 4, '#bfe6ff');
      blob(pr.x, pr.y, 2.5, '#dff5ff');
    } else {
      if (!G.perf.reduceParticles && !denseBattle) glow(pr.x, pr.y, 9, '255,140,26', 0.5);
      blob(pr.x, pr.y, 3.5, '#ff8c1a');
      blob(pr.x, pr.y, 2, '#ffd23f');
    }
  }
}

function drawFriendlyFlames(visible, denseBattle) {
  for (const f of G.flames) {
    if (!visible(f.x, f.y, 24)) continue;
    const fk = f.t / f.ttl;
    if (!G.perf.reduceParticles && !denseBattle) glow(f.x, f.y, 10 * fk + 3, '255,120,30', 0.45 * fk);
    const drewFlame = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'fx:flame', action: 'idle', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(f, 'idle'), stage: G.stageKey,
      x: f.x, y: f.y + 8, scale: 0.45 + fk * 0.25, flip: false, alpha: fk, sy: 1,
    });
    if (!drewFlame) {
      blob(f.x, f.y, 4.5 * fk + 1.5, `rgba(255,${120 + (135 * fk) | 0},40,${0.8 * fk})`);
    }
  }
}

function render(alpha = 1) {
  // F-001：渲染中途抛异常也必须恢复真实坐标，否则插值坐标会永久污染逻辑状态
  const gameplayTime = G.time;
  let interpolationStarted = false;
  if (G.state === 'ending' && G._endTransition && G._endTransition.slowMs > 0) {
    const elapsed = Math.min(G._endTransition.slowMs, Math.max(0, performance.now() - G._endTransition.startedAt));
    G.time = gameplayTime + elapsed / 1000 * 0.3;
  }
  try {
    beginInterpolatedRender(alpha);
    interpolationStarted = true;
    renderFrame(alpha);
  } finally {
    if (interpolationStarted) endInterpolatedRender();
    G.time = gameplayTime;
    G.renderFrameId = (G.renderFrameId + 1) >>> 0;
  }
}

function enemyIllustratedPose(e, player) {
  if (e.jit > 0) return 'hit';
  if (e.boss && e.phaseInvuln > 0) return 'phase';
  if (e.boss && e.warns) {
    const warning = e.warns.find(w => !w.fired);
    if (warning) return 'telegraph';
  }
  if (e.boss && e.skCd && Number.isFinite(e.skCd.summon)) {
    if (e.skCd.summon > 0 && e.skCd.summon <= 0.18) return 'cast';
    if (e.skCd.summon > BOSS_SKILLS.summon.cd - 0.18) return 'cast';
  }
  if (e.boss && e.charging > 0) return 'attack';
  if (e.def.bomber && e.fuse > 0) return 'attack';
  const contact = e.r + 9;
  if (!e.flee && dist2(e.x, e.y, player.x, player.y) < contact * contact) return 'idle';
  if (e.def.ranged) return 'idle';
  return 'move';
}

function renderFrame(alpha = 1) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = GroundBg;
  ctx.fillRect(0, 0, VW, VH);
  ctx.imageSmoothingEnabled = false;

  const menuIllustrated = menuBackgroundAnimated();
  const menuTime = menuIllustrated && !reducedMotionRequested() ? performance.now() / 1000 : 0;
  if (G.state === 'menu' && menuIllustrated && drawCachedMenuBackdrop(menuTime)) {
    drawMenuDust(menuTime);
    drawJoystick();
    return;
  }
  const z = menuIllustrated ? 1.035 : G.camera.zoom * (G.camZoom?.value || 1);
  let sx = 0, sy = 0;
  if (G.shake > 0) {
    const feel = BALANCE.p6?.feel;
    const trauma = Math.min(1, G.shake);
    const motionMul = reducedMotionRequested() ? (feel?.reducedMotionShakeMul || 0.5) : 1;
    const amp = trauma * trauma * (feel?.shakeMaxAmp || 14) * motionMul;
    if (G.shakeRngT > 0) {
      // 旧线性预算内仍恰好两次 rand()；总帧数与 dc11f0c 一致。
      sx = rand(-amp, amp);
      sy = rand(-amp, amp);
    } else {
      // 指数视觉尾部不再触碰共享玩法 RNG。
      const shakeTime = performance.now() / 1000;
      sx = Math.sin(shakeTime * (feel?.shakeTailFreqX || 173)) * amp;
      sy = Math.cos(shakeTime * (feel?.shakeTailFreqY || 137)) * amp;
    }
  }
  let bossFocusX = 0, bossFocusY = 0;
  if (G.state !== 'menu' && G._bossEntrance && G.bossRef) {
    const introProgress = Math.min(1, Math.max(0,
      (performance.now() - G._bossEntrance.startedAt) / G._bossEntrance.durationMs));
    const focusAmount = Math.sin(introProgress * Math.PI) * (reducedMotionRequested() ? 0.18 : 0.55);
    bossFocusX = (G.bossRef.x - G.camera.x) * focusAmount;
    bossFocusY = (G.bossRef.y - G.camera.y) * focusAmount;
  }
  const cx = menuIllustrated ? 0 : G.camera.x + sx + (G.camImpulse?.x || 0) + bossFocusX;
  const cy = menuIllustrated ? 0 : G.camera.y + sy + (G.camImpulse?.y || 0) + bossFocusY;
  const renderStage = menuIllustrated ? 'graveyard' : G.stageKey;
  const worldHalfWidth = VW / z / 2, worldHalfHeight = VH / z / 2;
  const viewLeft = cx - worldHalfWidth;
  const viewRight = cx + worldHalfWidth;
  const viewTop = cy - worldHalfHeight;
  const viewBottom = cy + worldHalfHeight;
  const visible = (x, y, margin = 32) => x >= viewLeft - margin && x <= viewRight + margin
    && y >= viewTop - margin && y <= viewBottom + margin;
  const denseBattle = G.enemies.length > (BALANCE.p6?.readability?.enemyPartThresh || 300);
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cx * z), DPR * (VH / 2 - cy * z));

  // 地面（坐标哈希挑选变体贴图，打破平铺重复感）
  if (GroundTile) {
    const T = 160;
    const hw = worldHalfWidth, hh = worldHalfHeight;
    const x0 = Math.floor((cx - hw) / T), x1 = Math.floor((cx + hw) / T);
    const y0 = Math.floor((cy - hh) / T), y1 = Math.floor((cy + hh) / T);
    const nv = GroundTiles.length || 1;
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
      const variant = tileHash(i, j) % nv;
      const drewIllustrated = typeof IllustratedArt !== 'undefined' && IllustratedArt.drawFloor({
        ctx, stage: renderStage, variant, x: i * T, y: j * T, size: T,
      });
      if (!drewIllustrated) ctx.drawImage(GroundTiles[variant] || GroundTile, i * T, j * T);
    }
    drawGroundDecor(cx, cy, hw, hh, renderStage);
  }

  if (G.state === 'menu') {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (menuIllustrated) {
      drawMenuGrade();
      drawVignette(0.20);
      cacheMenuBackdrop();
      drawMenuDust(menuTime);
    }
    if (!menuIllustrated) drawVignette(0.30);
    drawJoystick();
    return;
  }

  const p = G.player;

  // 敌人死亡余韵贴花：地面装饰之上、危险预警与实体之下。
  drawDeathDecals(visible);

  // 地形（地面层之上、实体之下）
  renderTerrain();

  // 狼王轨迹
  for (const tr of G.trails) {
    if (visible(tr.x, tr.y, 12)) blob(tr.x, tr.y, 9, `rgba(150,80,255,${0.30 * tr.t / tr.ttl})`);
  }

  // 地面池（绿=毒池 / 橙=裂地带）
  for (const pl of G.pools) {
    if (!visible(pl.x, pl.y, pl.r + 8)) continue;
    const a = Math.min(1, pl.t / 0.6);
    const org = pl.hue === 'orange';
    const poolEntity = org ? 'fx:fire_pool' : 'fx:poison_pool';
    const drewPoolArt = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: poolEntity, action: 'idle', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(pl, 'idle'), stage: G.stageKey,
      x: pl.x, y: pl.y, scale: pl.r * 2 / 30,
      anchor: { x: 0.5, y: 0.5 }, flip: false, alpha: 0.78 * a, sy: 0.58,
    });
    if (!drewPoolArt) {
      blob(pl.x, pl.y, pl.r, org ? `rgba(230,130,40,${0.14 * a})` : `rgba(110,200,60,${0.14 * a})`);
    }
    // 保留一圈轻量边界提示，确保伤害范围始终可读。
    ctx.strokeStyle = org ? `rgba(255,170,80,${0.34 * a})` : `rgba(140,230,90,${0.34 * a})`;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2); ctx.stroke();
    const bx = pl.x + Math.sin(G.time * 3 + pl.r) * pl.r * 0.4;
    blob(bx, pl.y + Math.cos(G.time * 2.3 + pl.r) * pl.r * 0.3, 2, org ? `rgba(255,200,120,${0.5 * a})` : `rgba(180,240,120,${0.5 * a})`);
  }

  // 宝石
  for (const g of G.gems) {
    if (!visible(g.x, g.y, 16)) continue;
    const big = g.v >= 10;
    const img = Sprites.gem;
    const s = big ? 1.5 : 1;
    const drewIllustrated = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'pickup:gem', action: 'idle', frame: 0, stage: G.stageKey,
      x: g.x, y: g.y + 5, scale: big ? 1.25 : 0.75, flip: false, alpha: 1, sy: 1,
    });
    if (!drewIllustrated) ctx.drawImage(img, (g.x - img.width * s / 2) | 0, (g.y - img.height * s / 2) | 0, img.width * s, img.height * s);
  }
  // 掉落物
  for (const it of G.items) {
    if (!visible(it.x, it.y, 36)) continue;
    const bobY = Math.sin(G.time * 4 + it.bob) * 2;
    const isShrine = it.type === 'shrine' || it.type === 'cursedshrine';
    if (it.type === 'chest') glow(it.x, it.y, 16, '255,216,102', 0.4);
    else if (it.type === 'shrine') glow(it.x, it.y, 18 + Math.sin(G.time * 3) * 2, '110,231,255', 0.4);
    else if (it.type === 'cursedshrine') glow(it.x, it.y, 18 + Math.sin(G.time * 3) * 2, '255,95,160', 0.4);
    else if (it.type === 'union_token') {
      // 合体符：金色发光宝石
      glow(it.x, it.y, 18 + Math.sin(G.time * 4) * 2, '255,216,102', 0.45);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(it.x, it.y, 6, 'rgba(255,216,102,0.4)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,216,102,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(it.x, it.y, 8 + Math.sin(G.time * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    else if (it.type === 'soulmark') {
      // 魂印：紫色发光印记
      glow(it.x, it.y, 18 + Math.sin(G.time * 4) * 2, '176,138,255', 0.45);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(it.x, it.y, 6, 'rgba(176,138,255,0.4)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(176,138,255,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(it.x, it.y, 8 + Math.sin(G.time * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    else if (it.type === 'goldeneggs') {
      // P5.1 金蛋：金色发光蛋形
      glow(it.x, it.y, 20 + Math.sin(G.time * 5) * 3, '255,216,102', 0.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(it.x, it.y, 8, 'rgba(255,200,80,0.5)');
      ctx.restore();
      // 蛋形主体
      ctx.fillStyle = '#ffd866';
      ctx.beginPath();
      ctx.ellipse(it.x, it.y + bobY, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff4c0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(it.x, it.y + bobY, 7, 9, 0, 0, Math.PI * 2); ctx.stroke();
      // 高光
      ctx.fillStyle = 'rgba(255,255,220,0.7)';
      ctx.beginPath(); ctx.ellipse(it.x - 2, it.y + bobY - 3, 2, 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (it.type !== 'union_token' && it.type !== 'soulmark' && it.type !== 'goldeneggs') drawSprite(it.type, it.x, it.y + (isShrine ? 0 : bobY), 1);
    if (it.type === 'union_token' && typeof IllustratedArt !== 'undefined') {
      IllustratedArt.draw({ ctx, entity: 'pickup:union_token', action: 'idle', frame: 0, stage: G.stageKey, x: it.x, y: it.y + bobY, scale: 1, flip: false, alpha: 1, sy: 1 });
    }
    // 魂印用 icon_banner 精灵渲染（紫色描边已由 blob 处理）
    if (it.type === 'soulmark') drawSprite('icon_banner', it.x, it.y + bobY, 1, false, 1, false, 1, 'pickup:soulmark', 'idle', 0);
  }

  // 隐藏随从神秘灵体（半透明幽灵态 + 柔光）
  if (G.tameSpirit) {
    const ts = G.tameSpirit;
    const tbob = Math.sin(G.time * 2.5 + ts.bob) * 2.5;
    glow(ts.x, ts.y, 20 + Math.sin(G.time * 2) * 3, '180,160,255', 0.4);
    ctx.save();
    ctx.globalAlpha = 0.55 + Math.sin(G.time * 3) * 0.15;
    drawAlly(ts.key, ts.x, ts.y + tbob, 1, false, 1, 'idle', null, ts);
    ctx.restore();
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(200,180,255,0.8)';
    ctx.fillText('?', ts.x, ts.y - 16 + Math.sin(G.time * 4) * 1.5);
  }

  // P4.3 深渊远古宝匣（未开启时绘制：金色发光宝箱 + ? 标记）
  if (G.ancientChests && G.ancientChests.length) {
    for (const ch of G.ancientChests) {
      if (ch.opened) continue;
      const cbob = Math.sin(G.time * 3 + ch.bob) * 2;
      glow(ch.x, ch.y, 24 + Math.sin(G.time * 2) * 3, '180,140,255', 0.4);
      shadow(ch.x, ch.y, 10);
      drawSprite('chest', ch.x, ch.y + cbob, 1.3);
      ctx.strokeStyle = 'rgba(200,160,255,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ch.x, ch.y, 14 + Math.sin(G.time * 3) * 1.5, 0, Math.PI * 2); ctx.stroke();
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d8b0ff';
      ctx.fillText('远古', ch.x, ch.y - 18 + Math.sin(G.time * 4) * 1.5);
    }
  }

  // 神秘商人 NPC
  if (G.merchant) {
    const m = G.merchant;
    const mbob = Math.sin(G.time * 3 + m.bob) * 1.5;
    // 光晕（吸引玩家靠近）
    glow(m.x, m.y, 22 + Math.sin(G.time * 2.5) * 2, '255,216,102', 0.4);
    shadow(m.x, m.y, 7);
    drawSprite('merchant', m.x, m.y + mbob, 1);
    // 头顶金币标记
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd866';
    ctx.fillText('◆', m.x, m.y - 14 + Math.sin(G.time * 4) * 1);
  }

  // 友方飞行物与持续火域属于低层战斗表现，不得覆盖危险预警或角色轮廓。
  drawFriendlyProjectiles(visible, denseBattle);
  drawFriendlyFlames(visible, denseBattle);
  const flameGuard = getSummon('flameguard');
  if (flameGuard?.drawGround) flameGuard.drawGround();

  // P5-2 atmosphere world layer：危险预警在其后绘制，始终保持清晰。
  renderAtmosphereFog();

  // Boss 技能预警 & 精英爆炸词缀预警（地面层，敌人之下）
  const artViewport = { cx, cy, hw: worldHalfWidth, hh: worldHalfHeight, margin: 64 };
  if (typeof IllustratedArt !== 'undefined') IllustratedArt.drawDeaths(ctx, G.stageKey, G.time, artViewport);
  if (typeof IllustratedArt !== 'undefined') IllustratedArt.drawFx(ctx, G.stageKey, G.time, artViewport);
  const illustratedWorldFxDrawn = new Set();
  for (const fx of G.effects) {
    if (!Number.isFinite(fx.x) || !Number.isFinite(fx.y)) continue;
    if (!visible(fx.x, fx.y, Math.max(48, fx.r || 0))) continue;
    if (drawIllustratedWorldFx(fx, denseBattle)) illustratedWorldFxDrawn.add(fx);
  }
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
    if (!visible(e.x, e.y, 32)) continue;
    const hitFlashT = BALANCE.p6?.feel?.hitFlashT || 0.08;
    const jk = e.jit > 0 ? Math.min(1, e.jit / hitFlashT) : 0;
    const jx = jk ? rand(-1.5, 1.5) + (e._flinchX || 0) * jk : 0;
    const jy = jk ? (e._flinchY || 0) * jk : 0;
    const sc = e.mini ? 2.2 : e.elite ? 1.5 : 1;
    const illustratedEnemyEntity = typeof IllustratedArt !== 'undefined'
      ? (IllustratedArt.entityForSprite(e.def.sprite) || ('enemy:' + e.type))
      : ('enemy:' + e.type);
    const enemyShadowR = illustratedGroundRadius(illustratedEnemyEntity, sc, e.r * 0.9);
    if (e.charmT > 0) friendMark(e.x, e.y, e.r * 0.9 + 1, illustratedEnemyEntity, sc);
    else if (!denseBattle || e.boss || e.elite || e.mini) shadow(e.x, e.y, enemyShadowR);
    // Boss 狂暴染色
    if (e.boss && e.enraged) blob(e.x, e.y, e.r + 4, 'rgba(255,40,20,0.2)');
    const al = e.ghost ? 0.75 : 1;
    // 程序化动画：受击压扁 / Boss呼吸 / 小怪走路弹跳
    const esy = e._hitSquashFrame === G.renderFrameId ? (BALANCE.p6?.feel?.hitSquashY || 0.92)
      : (e.boss || e.mini) ? 1 + Math.sin(G.time * 2.2 + e.bob) * 0.035
      : 1 + Math.sin(e.bob * 2) * 0.05;
    const artAction = enemyIllustratedPose(e, p);
    const denseFrame = denseBattle && !e.boss && !e.elite && !e.mini ? 0 : null;
    drawSprite(e.def.sprite, e.x + jx, e.y + Math.sin(e.bob) * 1.2 + jy, sc, e.face < 0, al, e.jit > 0, esy, illustratedEnemyEntity, artAction, denseFrame, e);
    const illustratedTop = typeof IllustratedArt !== 'undefined'
      ? IllustratedArt.topOffset(illustratedEnemyEntity, sc, G.stageKey)
      : 0;
    const overhead = Math.max(e.r * 2.4, illustratedTop ? illustratedTop + 3 : 0);
    // P4.5 护甲轴：有护甲的敌人画淡蓝描边示意
    if (e.armor > 0) {
      ctx.strokeStyle = `rgba(150,200,255,${0.4 + e.armor * 0.8})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    // P4.4 Boss 转阶段无敌：闪烁金色光环
    if (e.boss && (e.phaseInvuln || 0) > 0) {
      ctx.strokeStyle = `rgba(255,216,102,${0.5 + Math.sin(G.time * 20) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2); ctx.stroke();
    }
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
        ctx.fillText('♥', e.x, e.y - Math.max(e.r * 2 + 2, overhead) + Math.sin(G.time * 5) * 1);
      }
    }
    if (e.flee) {
      blob(e.x, e.y - e.r * 0.5, e.r + 3 + Math.sin(G.time * 6) * 1.5, 'rgba(255,216,102,0.16)');
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd866';
      ctx.fillText('◆', e.x, e.y - Math.max(e.r * 2 + 3, overhead) + Math.sin(G.time * 5));
    }
    if (e.frozen > 0) blob(e.x, e.y - e.r * 0.5, e.r + 2, 'rgba(150,220,255,0.4)');
    if (e.dotT > 0) blob(e.x + Math.sin(e.bob * 1.7) * 3, e.y - e.r * 1.8, 1.4, e.dotColor);
    if (e.boss || e.elite || e.mini) {
      const w = e.boss ? 40 : e.mini ? 32 : 24;
      const hudPalette = illustratedHudPalette();
      const hpRatio = Math.max(0, e.hp / e.maxhp);
      const fill = hudPalette
        ? (e.boss ? hudPalette.danger : e.mini ? hudPalette.spirit : hudPalette.crystal)
        : (e.boss ? '#ff3050' : '#ffd866');
      if (!hudPalette || !drawHUDPlaqueBar(e.x - w / 2, e.y - overhead, w, hpRatio, fill, e.boss ? 5 : 3)) {
        ctx.fillStyle = '#300';
        ctx.fillRect(e.x - w / 2, e.y - overhead, w, 3);
        ctx.fillStyle = fill;
        ctx.fillRect(e.x - w / 2, e.y - overhead, w * hpRatio, 3);
      }
    }
    // 精英词缀名（血条上方）
    if (e.elite && e.affixes && e.affixes.length) {
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < e.affixes.length; i++) {
        const af = ELITE_AFFIXES[e.affixes[i]];
        if (!af) continue;
        const ty = e.y - overhead - 3 - i * 6;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillText(af.name, e.x + 0.5, ty + 0.5);
        ctx.fillStyle = af.color;
        ctx.fillText(af.name, e.x, ty);
      }
    }
    // P2.7：集火标记（头顶红色靶心图标）
    if (G.focusTarget === e && G.focusT > 0) {
      const fy = e.y - overhead - 8 + Math.sin(G.time * 6) * 1.5;
      const blink = G.focusT < 1.5 && ((G.time * 6) | 0) % 2 === 0;
      if (!blink) {
        ctx.strokeStyle = '#ff4040';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(e.x, fy, 4, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e.x - 6, fy); ctx.lineTo(e.x + 6, fy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e.x, fy - 6); ctx.lineTo(e.x, fy + 6); ctx.stroke();
        blob(e.x, fy, 1.5, '#ff6060');
      }
    }
  }

  // 召唤物（脚下绿圈标记区分敌我）
  for (const s of G.summons) {
    G._curSoloMul = s._soloSizeMul || 1; // P2.8 独宠体型放大
    // P6.3：进化仪式入场动画（放大 1.5x → 回弹 1.0x），t 由 update 推进
    if (s._evoScaleT > 0 && BALANCE.p6 && BALANCE.p6.evo) {
      const EC = BALANCE.p6.evo;
      const k = Math.max(0, s._evoScaleT / EC.bounceT);
      G._curSoloMul *= 1 + (EC.scaleMul - 1) * k;
    }
    if (s.units) for (const u of s.units) friendMark(u.x, u.y, 5 * G._curSoloMul, 'summon:' + s.key, G._curSoloMul);
    else if (s.x !== undefined && s.y !== undefined) friendMark(s.x, s.y, 7 * G._curSoloMul, 'summon:' + s.key, G._curSoloMul);
    s.draw();
  }
  G._curSoloMul = 1;
  // 亡灵羁绊临时骷髅（无 skeleton 随从时的弱化单位）
  drawTempSkels();
  // 召唤物头顶战斗等级
  for (const s of G.summons) drawSummonLevel(s);

  // P4.1 死神渲染（程序化：镰刀+斗篷剪影 + 发光描边）
  if (G.reapers && G.reapers.length) {
    for (const rp of G.reapers) {
      if (rp.dead) continue;
      drawReaper(rp);
    }
  }

  // 玩家（受击时闪烁）
  if (!(p.iframes > 0 && ((G.time * 12) | 0) % 2 === 0)) {
    shadow(p.x, p.y, illustratedGroundRadius('player:default', 1, 6));
    // 移动时步伐弹跳，静止时轻微呼吸
    const psy = p.moving ? 1 + Math.sin(G.time * 12) * 0.06 : 1 + Math.sin(G.time * 2) * 0.02;
    const playerAction = p.iframes > 0
      ? 'hit'
      : (G.time < (p._artCastUntil || 0) ? 'cast' : (p.moving ? 'move' : 'idle'));
    drawSprite('player', p.x, p.y + (p.moving ? Math.sin(G.time * 12) * 1 : 0), 1, p.face < 0, 1, false, psy, 'player:default', playerAction, null, p);
  }
  // 玩家血条
  const playerTop = typeof IllustratedArt !== 'undefined'
    ? IllustratedArt.topOffset('player:default', 1, G.stageKey)
    : 0;
  const playerBarY = p.y - (playerTop ? playerTop + 3 : 19);
  const hudPalette = illustratedHudPalette();
  const playerHpRatio = Math.max(0, p.hp / p.maxhp);
  const playerHpColor = hudPalette
    ? (playerHpRatio > 0.35 ? hudPalette.spiritLight : hudPalette.danger)
    : (playerHpRatio > 0.35 ? '#5dde5d' : '#ff5050');
  if (!hudPalette || !drawHUDPlaqueBar(p.x - 11, playerBarY, 22, playerHpRatio, playerHpColor, 4)) {
    ctx.fillStyle = '#300';
    ctx.fillRect(p.x - 10, playerBarY, 20, 3);
    ctx.fillStyle = playerHpColor;
    ctx.fillRect(p.x - 10, playerBarY, 20 * playerHpRatio, 3);
  }
  // 护盾条
  if (p.shield > 0) {
    ctx.fillStyle = hudPalette ? hudPalette.shield : '#7de4ff';
    ctx.fillRect(p.x - 10, playerBarY - 2.5, 20 * Math.min(1, p.shield / 25), 1.5);
  }

  if (typeof IllustratedArt !== 'undefined') IllustratedArt.drawDecor({
    ctx, stage: G.stageKey, cx, cy, hw: worldHalfWidth, hh: worldHalfHeight, layer: 'front',
  });

  // 敌方弹丸
  for (const pr of G.eprojectiles) {
    if (!visible(pr.x, pr.y, 24)) continue;
    const drewEnemyProjectile = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'fx:enemy_projectile', action: 'move', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(pr, 'move'), stage: G.stageKey,
      x: pr.x, y: pr.y, scale: 0.7,
      rotation: Math.atan2(pr.vy || 0, pr.vx || 1), anchor: { x: 0.5, y: 0.5 },
      flip: false, alpha: 1, sy: 1,
    });
    if (drewEnemyProjectile) continue;
    if (!G.perf.reduceParticles && !denseBattle) glow(pr.x, pr.y, pr.r + 6, '200,80,220', 0.5);
    else blob(pr.x, pr.y, pr.r + 1.5, 'rgba(180,60,200,0.35)');
    blob(pr.x, pr.y, pr.r, '#c84ad0');
    blob(pr.x, pr.y, pr.r * 0.5, '#ffd0ff');
  }
  // 特效
  for (const fx of G.effects) {
    if (Number.isFinite(fx.x) && Number.isFinite(fx.y) && !visible(fx.x, fx.y, Math.max(48, fx.r || 0))) continue;
    const k = fx.t / fx.ttl;
    const drewWorldFx = illustratedWorldFxDrawn.has(fx);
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
      if (!drewWorldFx) blob(fx.x, fx.y, 18 * (1 - k) + 4, `rgba(180,225,255,${k * 0.6})`);
      ctx.restore();
    } else if (fx.type === 'slash' && !drewWorldFx) {
      ctx.strokeStyle = `rgba(255,255,255,${k})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 8, fx.a - 0.7, fx.a + 0.7);
      ctx.stroke();
    } else if (fx.type === 'boom') {
      // 正式爆炸素材承担主体，细环继续提示实际作用范围。
      const er = fx.r * (1 - k);
      if (!drewWorldFx) {
        glow(fx.x, fx.y, fx.r * 0.9 * (0.6 + k * 0.4), '255,140,40', k * 0.8);
        blob(fx.x, fx.y, er * 0.55, `rgba(255,220,140,${k * 0.7})`);
        blob(fx.x, fx.y - (1 - k) * fx.r * 0.5, fx.r * 0.3 * (1.2 - k), `rgba(70,60,58,${k * 0.35})`);
      }
      ctx.strokeStyle = `rgba(255,190,90,${k * 0.8})`;
      ctx.lineWidth = 1.5 + k * 1.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, er, 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'freeze') {
      ctx.strokeStyle = `rgba(160,220,255,${k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k * 0.3), 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'poof' && !drewWorldFx) {
      blob(fx.x, fx.y, fx.r * (1.6 - k), `rgba(200,200,220,${k * 0.5})`);
    } else if (fx.type === 'spark' && !drewWorldFx) {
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
    } else if (fx.type === 'reapslash' && !drewWorldFx) {
      ctx.strokeStyle = `rgba(190,150,255,${k})`;
      ctx.lineWidth = 2;
      const sw = (1 - k) * Math.PI * 1.6;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r, sw - 0.9, sw + 0.9); ctx.stroke();
    } else if (fx.type === 'soul' && !drewWorldFx) {
      blob(fx.x, fx.y - (1 - k) * 16, 2.5, `rgba(190,140,255,${k * 0.8})`);
    } else if (fx.type === 'holy' && !drewWorldFx) {
      glow(fx.x, fx.y, 60 * (1 - k) + 10, '255,240,180', k * 0.7);
      ctx.strokeStyle = `rgba(255,246,200,${k * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, (60 * (1 - k) + 10) * 0.8, 0, Math.PI * 2); ctx.stroke();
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
    } else if (fx.type === 'shatter' && !drewWorldFx) {
      ctx.fillStyle = fx.c;
      ctx.globalAlpha = k;
      for (const pt of fx.parts) ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      ctx.globalAlpha = 1;
    } else if (fx.type === 'pillar') {
      // P2.6 献祭告别光柱
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pw = 12 * (1 - k * 0.3);
      const ph = 80 * k + 20;
      const grad = ctx.createLinearGradient(fx.x, fx.y - ph, fx.x, fx.y);
      grad.addColorStop(0, `rgba(255,240,200,0)`);
      grad.addColorStop(0.5, `rgba(255,230,160,${k * 0.6})`);
      grad.addColorStop(1, `rgba(255,216,102,${k * 0.8})`);
      ctx.fillStyle = grad;
      ctx.fillRect(fx.x - pw / 2, fx.y - ph, pw, ph);
      blob(fx.x, fx.y - ph * 0.3, pw * 0.6 * k, `rgba(255,240,180,${k * 0.5})`);
      ctx.restore();
    }
  }

  // 飘字
  ctx.textAlign = 'center';
  const textStart = illustratedReady() ? Math.max(0, G.texts.length - 2) : 0;
  for (let textIndex = textStart; textIndex < G.texts.length; textIndex++) {
    const t = G.texts[textIndex];
    ctx.globalAlpha = Math.min(1, t.t / t.ttl * 2);
    const popScale = damageTextPopScale(t);
    if (popScale !== 1) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(popScale, popScale);
      if (!drawDamageText(t.txt, 0, 0, t.color, t.size)) drawCachedFloatingText(t.txt, 0, 0, t.color, t.size);
      ctx.restore();
    } else if (!drawDamageText(t.txt, t.x, t.y, t.color, t.size)) {
      drawCachedFloatingText(t.txt, t.x, t.y, t.color, t.size);
    }
  }
  ctx.globalAlpha = 1;

  // 屏幕空间 UI
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // 氛围后处理：主题色调 + 动态光照层 + 暗角（在世界层之上、HUD 指示之下）
  renderAtmosphere();
  // P4.3 深渊远古宝匣：屏幕边缘箭头指向最近的未开宝匣
  if (G.ancientChests && G.ancientChests.length) {
    const unopened = G.ancientChests.filter(ch => !ch.opened);
    if (unopened.length && G.player) {
      // 找最近的未开宝匣
      let nearest = unopened[0], minD = Infinity;
      for (const ch of unopened) {
        const d = dist2(G.player.x, G.player.y, ch.x, ch.y);
        if (d < minD) { minD = d; nearest = ch; }
      }
      // 判断是否在屏幕外
      const z = G.camera.zoom;
      const hw = VW / z / 2 - 30, hh = VH / z / 2 - 30;
      const dx = nearest.x - G.camera.x, dy = nearest.y - G.camera.y;
      const sx = dx * z + VW / 2, sy = dy * z + VH / 2;
      if (sx < 20 || sx > VW - 20 || sy < 20 || sy > VH - 20) {
        // 屏幕外：在边缘画箭头
        const ang = Math.atan2(dy, dx);
        const margin = 28;
        let ax = Math.max(margin, Math.min(VW - margin, sx));
        let ay = Math.max(margin, Math.min(VH - margin, sy));
        // 钳制到边缘
        if (Math.abs(dx) > Math.abs(dy)) {
          ax = dx > 0 ? VW - margin : margin;
        } else {
          ay = dy > 0 ? VH - margin : margin;
        }
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(200,160,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  // 炸弹白闪
  for (const fx of G.effects) {
    if (fx.type === 'flash') {
      const remaining = fx.wallClock
        ? Math.max(0, 1 - (performance.now() - fx.startedAt) / (fx.ttl * 1000))
        : fx.t / fx.ttl;
      const flashAlpha = remaining * (illustratedReady() ? 0.12 : 0.55);
      ctx.fillStyle = `rgba(255,255,240,${flashAlpha})`;
      ctx.fillRect(0, 0, VW, VH);
    } else if (fx.type === 'levelup_flash' || fx.type === 'levelup_flash_pixel') {
      const remaining = fx.wallClock
        ? Math.max(0, 1 - (performance.now() - fx.startedAt) / (fx.ttl * 1000))
        : Math.max(0, fx.t / fx.ttl);
      if (fx.type === 'levelup_flash_pixel') {
        ctx.fillStyle = `rgba(255,255,240,${remaining * 0.55})`;
        ctx.fillRect(0, 0, VW, VH);
        continue;
      }
      const flashAlpha = Math.min(0.18, fx.maxAlpha || 0.18) * remaining;
      const radius = Math.max(VW, VH) * 0.72;
      const gradient = ctx.createRadialGradient(VW / 2, VH / 2, 0, VW / 2, VH / 2, radius);
      gradient.addColorStop(0, `rgba(255,221,150,${flashAlpha})`);
      gradient.addColorStop(0.55, `rgba(234,164,43,${flashAlpha * 0.5})`);
      gradient.addColorStop(1, 'rgba(234,164,43,0)');
      ctx.fillStyle = gradient;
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
