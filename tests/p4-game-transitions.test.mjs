import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';

import { GAME_SOURCE as GAME } from './helpers/sources.mjs';

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing ${start}`);
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

test('P4 start run resets presentation transitions and spawns illustrated smoke at the player feet', () => {
  const startRun = between(GAME, 'function startRun(', 'function guideInit(');
  // 转场状态默认值收在 freshRunState，startRun 通过 Object.assign 整体重置
  const fresh = between(GAME, 'function freshRunState()', 'const G = Object.assign(');
  assert.match(fresh, /_endTransition: null,/);
  assert.match(fresh, /_bossEntrance: null,/);
  assert.match(startRun, /Object\.assign\(G, freshRunState\(\)\)/);
  assert.match(startRun, /spawnIllustratedFx\('fx:spawn_smoke', 'idle', \{ x: G\.player\.x, y: G\.player\.y \+ 2, scale: 0\.9 \}\)/);
  assert.match(startRun, /Music\.startRun\(\)/);
  assert.ok(startRun.indexOf("spawnIllustratedFx('fx:spawn_smoke'") < startRun.indexOf('const starter = new SUMMON_CLASSES'));
});

test('P4 evolution and union ceremonies choose distinct audio without changing ceremony timing', () => {
  const ceremony = between(GAME, 'function playCeremonySound(', '// ===================== P2.5 Union 合体机制');
  assert.match(ceremony, /type === 'union'[\s\S]*?Sfx\.union\(\)/);
  assert.match(ceremony, /else Sfx\.evolve\(\)/);
  assert.match(ceremony, /playCeremonySound\(type\)/);
  assert.match(ceremony, /playCeremonySound\(cer\.type\)/);
  assert.doesNotMatch(ceremony, /Math\.random|\brand\(/);
});

test('P4 ending is guarded, wall-clock delayed, audio-faded, and does not slow gameplay update', () => {
  const endRun = between(GAME, 'function endRun(', 'function damagePlayer(');
  assert.match(endRun, /if \(G\._endTransition\) return/);
  assert.match(endRun, /G\.state = 'ending'/);
  assert.match(endRun, /slowMs: win \? 0 : 400/);
  assert.match(endRun, /durationMs: 1200/);
  assert.match(endRun, /Music\.fadeOut\(win \? 0\.8 : 0\.4\)/);
  assert.ok(endRun.indexOf('if (win) Sfx.win(); else Sfx.lose();') < endRun.indexOf('Music.fadeOut('),
    'the BGM fade must override the win/lose duck recovery envelope');
  assert.match(endRun, /setTimeout\(\(\) => \{[\s\S]*?UI\.showOver\(win\)[\s\S]*?transition\.durationMs/);
  assert.doesNotMatch(endRun, /update\(dt\s*\*\s*0\.3\)/);
});

test('P4 death slow motion advances presentation time only and restores gameplay time after render', () => {
  const render = between(GAME, 'function render(alpha = 1)', 'function enemyIllustratedPose(');
  let observedTime = null;
  const context = {
    G: {
      state: 'ending', time: 10, renderFrameId: 0,
      _endTransition: { startedAt: 1000, slowMs: 400 },
    },
    performance: { now: () => 1400 },
    beginInterpolatedRender() {},
    renderFrame() { observedTime = context.G.time; },
    endInterpolatedRender() {},
  };
  vm.runInNewContext(`${render}; this.renderUnderTest = render;`, context);
  context.renderUnderTest(1);
  assert.equal(observedTime, 10.12);
  assert.equal(context.G.time, 10);

  const failingContext = {
    G: {
      state: 'ending', time: 10, renderFrameId: 0,
      _endTransition: { startedAt: 1000, slowMs: 400 },
    },
    performance: { now: () => 1400 },
    beginInterpolatedRender() { throw new Error('begin failed'); },
    renderFrame() {},
    endInterpolatedRender() { throw new Error('must not end an interpolation that never started'); },
  };
  vm.runInNewContext(`${render}; this.renderUnderTest = render;`, failingContext);
  assert.throws(() => failingContext.renderUnderTest(1), /begin failed/);
  assert.equal(failingContext.G.time, 10, 'presentation time is restored even when interpolation setup fails');
});

test('P4 boss entrance reuses the 1.2s camera push and adds deterministic vignette, shake, and dedicated audio', () => {
  const boss = between(GAME, 'function spawnBoss()', 'function bossPhaseTransition(');
  assert.match(boss, /setCamZoom\(1, feel\?\.bossZoomDuration \|\| 1\.2\)/);
  assert.match(boss, /G\._bossEntrance = \{ startedAt: performance\.now\(\), durationMs: 1200 \}/);
  assert.match(boss, /addTrauma\(0\.16\)/);
  assert.match(boss, /Sfx\.bossIntro\(\)/);

  const overlay = between(GAME, 'function drawBossEntranceVignette(', '// P3-7/P4.1');
  assert.match(overlay, /function drawP4TransitionOverlay\(\)/);
  assert.match(overlay, /globalCompositeOperation = 'saturation'/);
  assert.match(overlay, /glowTex\('234,164,43'\)/);
  assert.doesNotMatch(overlay, /Math\.random|\brand\(/);
  const atmosphere = between(GAME, 'function renderAtmosphere()', '// P3-7/P4.1');
  assert.ok(atmosphere.indexOf('drawVignette(') < atmosphere.indexOf('drawP4TransitionOverlay()'));
  const frame = between(GAME, 'function renderFrame(', 'function drawJoystick(');
  assert.match(frame, /bossFocusX = \(G\.bossRef\.x - G\.camera\.x\) \* focusAmount/);
  assert.match(frame, /reducedMotionRequested\(\) \? 0\.18 : 0\.55/);
});
