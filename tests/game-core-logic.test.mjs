import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

// 核心纯逻辑行为测试：经 helpers/sources.mjs 拼出完整游戏源，between() 切片，vm 沙箱执行，
// 切片内引用的外部依赖（G / SUMMON_DEFS / FEATURES / Math）在 context 里打桩。
// 只挑真正独立的函数；切片标记漂移时 between() 会直接断言失败。

import { GAME_SOURCE as GAME } from './helpers/sources.mjs';

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing ${start}`);
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

// ---- evoPairOk（进化对判定，game.js 约 :488）----
// 依赖：plv（切自 game.js）、SUMMON_DEFS / G（打桩）。
function loadEvoPairOk() {
  const source = [
    between(GAME, 'function plv(key)', '\n'),
    between(GAME, 'function evoPairOk(s) {', '\n// ---- P5.1'),
  ].join('\n');
  const context = {
    G: { passives: {} },
    SUMMON_DEFS: { wolf: { pair: 'p_claw' } },
  };
  vm.runInNewContext(`${source}\nthis.evoPairOk = evoPairOk;`, context);
  return context;
}

test('evoPairOk requires pair passive level > 0 without the catalyst soul mark', () => {
  const ctx = loadEvoPairOk();
  const summon = { key: 'wolf' };
  ctx.G.passives = {};
  assert.equal(ctx.evoPairOk(summon), false, 'pair 被动 0 级不可进化');
  ctx.G.passives = { p_claw: 1 };
  assert.equal(ctx.evoPairOk(summon), true, 'pair 被动 1 级可进化');
  ctx.G.passives = { p_other: 3 };
  assert.equal(ctx.evoPairOk(summon), false, '无关被动不计入 pair 等级');
});

test('evoPairOk accepts pair level 0 when the summon holds sm_evobonus', () => {
  const ctx = loadEvoPairOk();
  ctx.G.passives = {};
  const marked = { key: 'wolf', _soulMarkSet: new Set(['sm_evobonus']) };
  assert.equal(ctx.evoPairOk(marked), true, '催化之印免除 pair 被动要求');
  const otherMark = { key: 'wolf', _soulMarkSet: new Set(['sm_gold']) };
  assert.equal(ctx.evoPairOk(otherMark), false, '其他魂印不免除');
});

// ---- arcanaLastStandMul（背水一战，game.js 约 :516）----
// 依赖：hasArcana（切自 game.js）、FEATURES / G（打桩）。
function loadLastStandMul() {
  const source = [
    between(GAME, 'function hasArcana(id)', '\n'),
    between(GAME, 'function arcanaLastStandMul() {', '\n// P2.9 死亡绽放'),
  ].join('\n');
  const context = {
    FEATURES: { arcana: true },
    G: { arcana: ['last_stand'], player: { hp: 100, maxhp: 100 } },
  };
  vm.runInNewContext(`${source}\nthis.mul = arcanaLastStandMul;`, context);
  return context;
}

test('arcanaLastStandMul doubles damage strictly below 30% hp', () => {
  const ctx = loadLastStandMul();
  ctx.G.player = { hp: 100, maxhp: 100 };
  assert.equal(ctx.mul(), 1, '满血无乘子');
  ctx.G.player = { hp: 29, maxhp: 100 };
  assert.equal(ctx.mul(), 2, '低于 30% 触发 ×2');
  ctx.G.player = { hp: 30, maxhp: 100 };
  assert.equal(ctx.mul(), 1, '恰 30% 不触发（严格小于）');
  ctx.G.player = { hp: 0, maxhp: 100 };
  assert.equal(ctx.mul(), 2, '濒死仍 ×2');
});

test('arcanaLastStandMul is inert without the arcana, the feature flag, or a player', () => {
  const ctx = loadLastStandMul();
  ctx.G.player = { hp: 10, maxhp: 100 };
  ctx.G.arcana = [];
  assert.equal(ctx.mul(), 1, '未持有奥义');
  ctx.G.arcana = ['last_stand'];
  ctx.FEATURES.arcana = false;
  assert.equal(ctx.mul(), 1, 'feature 关闭');
  ctx.FEATURES.arcana = true;
  ctx.G.player = null;
  assert.equal(ctx.mul(), 1, '无 player 兜底 1');
});

// ---- optSig（升级选项签名，game.js 约 :6243）----
function loadOptSig() {
  const source = between(GAME, 'function optSig(o)', '\n');
  const context = {};
  vm.runInNewContext(`${source}\nthis.optSig = optSig;`, context);
  return context.optSig;
}

test('optSig is stable for the same option and distinct across kind/key', () => {
  const optSig = loadOptSig();
  const a = { kind: 'summon', key: 'wolf' };
  assert.equal(optSig(a), optSig({ kind: 'summon', key: 'wolf' }), '同一选项签名稳定');
  assert.notEqual(optSig(a), optSig({ kind: 'summon', key: 'fox' }), 'key 不同签名不同');
  assert.notEqual(optSig(a), optSig({ kind: 'passive', key: 'wolf' }), 'kind 不同签名不同');
  assert.equal(optSig({ kind: 'reroll' }), 'reroll:', '无 key 落为空串');
});

// ---- shuffle（game.js 约 :5241）：给定 Math.random 的确定性 + 排列守恒 ----
function loadShuffle(random) {
  const source = between(GAME, 'function shuffle(arr) {', '\nfunction banner(');
  const context = { Math: { random } };
  vm.runInNewContext(`${source}\nthis.shuffle = shuffle;`, context);
  return context.shuffle;
}

test('shuffle with a fixed RNG is deterministic and boundary-exact', () => {
  // random=0 → j 恒为 0，结果可手算：[1,2,3,4] → [2,3,4,1]
  const arr = [1, 2, 3, 4];
  loadShuffle(() => 0)(arr);
  assert.deepEqual(arr, [2, 3, 4, 1]);
  // random 趋近 1 → j 恒为 i，数组不动
  const untouched = [1, 2, 3, 4];
  loadShuffle(() => 0.9999)(untouched);
  assert.deepEqual(untouched, [1, 2, 3, 4]);
});

test('shuffle permutes in place and preserves the multiset under a seeded RNG', () => {
  let seed = 42;
  const lcg = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  const input = [1, 2, 3, 4, 5, 6, 7, 8];
  const a = [...input];
  loadShuffle(lcg)(a);
  seed = 42; // 同种子重放
  const b = [...input];
  loadShuffle(lcg)(b);
  assert.deepEqual(a, b, '同种子结果一致');
  assert.deepEqual([...a].sort((x, y) => x - y), input, '元素多重集合不变');
  assert.notDeepEqual(a, input, '该种子确实打乱了顺序');
});

// ---- terrainSlowAt（泥沼减速，game.js 约 :6568）----
// 依赖：dist2（切自 game.js）、G（打桩）。
function loadTerrainSlowAt() {
  const source = [
    between(GAME, 'function dist2(ax, ay, bx, by)', '\n'),
    between(GAME, 'function terrainSlowAt(x, y) {', '\n// 把实体推出固体地形'),
  ].join('\n');
  const context = { G: { terrains: [] } };
  vm.runInNewContext(`${source}\nthis.slowAt = terrainSlowAt;`, context);
  return context;
}

test('terrainSlowAt returns 1 outside slow terrain and the slow factor inside', () => {
  const ctx = loadTerrainSlowAt();
  assert.equal(ctx.slowAt(0, 0), 1, '无地形不减速');
  ctx.G.terrains = [{ x: 0, y: 0, r: 10, def: {} }];
  assert.equal(ctx.slowAt(0, 0), 1, '非减速地形不影响');
  ctx.G.terrains = [{ x: 0, y: 0, r: 10, def: { slow: 0.4 } }];
  assert.equal(ctx.slowAt(3, 4), 0.6, '泥沼内 1-slow');
  assert.equal(ctx.slowAt(10, 0), 1, '恰在半径边界不减速（严格小于 r²）');
  assert.equal(ctx.slowAt(11, 0), 1, '泥沼外不减速');
});

test('terrainSlowAt takes the strongest slow among overlapping terrains', () => {
  const ctx = loadTerrainSlowAt();
  ctx.G.terrains = [
    { x: 0, y: 0, r: 10, def: { slow: 0.4 } },
    { x: 5, y: 0, r: 10, def: { slow: 0.2 } },
    { x: 1, y: 0, r: 10, def: { solid: true } },
  ];
  assert.equal(ctx.slowAt(2, 0), 0.6, '重叠区取 min(0.6, 0.8)');
  ctx.G.terrains = [{ x: 0, y: 0, r: 10, def: { slow: 0.2 } }];
  assert.equal(ctx.slowAt(0, 0), 0.8, '单个弱减速生效');
});
