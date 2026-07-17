import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

// 守护“局内字段单一出处”契约：freshRunState 是运行态默认值的唯一来源，
// startRun 只允许直接写局外流程拥有的白名单字段，其余必须进 freshRunState。
// 历史上 startRun 逐字段手动重置，与 G 字面量漂移后产生跨局状态泄漏隐患。

import { GAME_SOURCE as GAME } from './helpers/sources.mjs';

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing ${start}`);
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

function loadFreshRunState() {
  const source = between(GAME, 'function freshRunState()', '\nconst G = Object.assign(');
  const context = {
    ELITE_INTERVAL: 120,
    REROLLS_BASE: 3,
    SKIPS_BASE: 2,
    BANISH_BASE: 1,
    MERCHANT_FIRST: 70,
    MAX_SUMMON_SLOTS: 5,
    BALANCE: { p3: { souls: { shieldInterval: 7 } } },
  };
  vm.runInNewContext(`${source}\nthis.fresh = freshRunState;`, context);
  return context.fresh;
}

test('freshRunState returns independent instances on every call', () => {
  const fresh = loadFreshRunState();
  const a = fresh();
  const b = fresh();
  assert.notEqual(a, b);
  for (const key of ['enemies', 'summons', 'passives', 'comboSet', 'banned', 'camImpulse', 'camZoom', 'awBondClans', '_bondSaveSet']) {
    assert.notEqual(a[key], b[key], `${key} must not share references across runs`);
  }
  assert.equal(a.eliteTimer, 120);
  assert.equal(a.rerolls, 3);
  assert.equal(a._soulShieldT, 7);
});

test('freshRunState covers fields that historically drifted between G and startRun', () => {
  const state = loadFreshRunState()();
  for (const key of [
    'rnBonus', 'promoUps', 'tameSpirit', 'tameSpawned',
    'chestsOpened', 'elitesKilled', 'shrinesUsed', 'ults', 'ultCasts',
    '_dcInfuseUltT', '_endlessRecordDate', '_dailyMuts', 'lightHitstopCd',
  ]) {
    assert.ok(Object.prototype.hasOwnProperty.call(state, key), `freshRunState must define ${key}`);
  }
});

test('freshRunState does not own fields managed by flows outside the run', () => {
  const state = loadFreshRunState()();
  for (const key of [
    'state', 'camera', 'renderFrameId', 'perf', 'stageKey', 'endless', 'spell', 'bench',
    'presetCurse', 'presetHyper', 'adventure', 'adventureStageIdx', 'adventureStarters',
    'dailyChallenge', 'dailyChallengeData',
  ]) {
    assert.equal(Object.prototype.hasOwnProperty.call(state, key), false, `${key} belongs to outer flows, not freshRunState`);
  }
});

test('startRun resets via freshRunState and only writes whitelisted outer-flow fields directly', () => {
  const startRun = between(GAME, 'function startRun(', 'function guideInit(');
  assert.match(startRun, /Object\.assign\(G, freshRunState\(\)\)/);

  const factoryKeys = new Set(Object.keys(loadFreshRunState()()));
  // 局外流程拥有、或 startRun 内按入参/预设派生的字段，允许直接赋值
  const whitelist = new Set([
    'bench', 'stageKey', 'endless', 'state', 'player',
    'spell', 'spellMax', 'curseLevel', 'curse', 'hyper',
    '_hasLimitBreak', '_dailyMuts',
  ]);
  const assignments = startRun.matchAll(/G\.([A-Za-z_$][\w$]*)\s*=(?![=>])/g);
  const violations = [];
  for (const m of assignments) {
    const key = m[1];
    if (!factoryKeys.has(key) && !whitelist.has(key)) violations.push(key);
  }
  assert.deepEqual(violations, [],
    'startRun 直接赋值了既不在 freshRunState 也不在白名单中的字段；'
    + '局内字段请在 freshRunState 中声明默认值，否则会产生跨局状态泄漏');
});
