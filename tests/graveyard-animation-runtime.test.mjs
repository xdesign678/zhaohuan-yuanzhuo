import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { GAME_SOURCE } from './helpers/sources.mjs';

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

function animationStateHarness() {
  const context = {
    G: { time: 3 },
    dist2(ax, ay, bx, by) {
      const dx = ax - bx, dy = ay - by;
      return dx * dx + dy * dy;
    },
    IllustratedArt: {
      mode: 'illustrated',
      actionTiming(entity, action) {
        if (entity === 'summon:hawk' && action === 'attack') {
          return { duration: 0.42, events: { impact: 0.21 } };
        }
        return null;
      },
    },
  };
  const source = sourceBetween(GAME_SOURCE, 'let artAnimId = 0;', '// 定帧：');
  vm.runInNewContext(`${source}\nthis.animationState = illustratedAnimationState; this.triggerAction = triggerIllustratedAction; this.presentationAction = illustratedPresentationAction; this.movementAction = illustratedMovementAction; this.resetIds = () => { artAnimId = 0; };`, context);
  return context;
}

test('summon movement presentation uses fixed-step intent instead of interpolated micro-distance', () => {
  const harness = animationStateHarness();
  const movingDuringHitstop = { x: 10.01, y: 20, _px: 10, _py: 20, _artMoving: true };
  const stoppedWithStaleCoordinates = { x: 12, y: 20, _px: 10, _py: 20, _artMoving: false };

  assert.equal(harness.movementAction(movingDuringHitstop, 'idle'), 'move');
  assert.equal(harness.movementAction(stoppedWithStaleCoordinates, 'idle'), 'idle');
  assert.equal(harness.movementAction(movingDuringHitstop, 'attack'), 'attack');
});

test('game presentation state is stable until action changes and its id sequence resets per run', () => {
  // Given: a fresh presentation runtime and an object that has never been drawn.
  // 说明：illustratedAnimationState 返回模块级 scratch 对象（热路径零分配），
  // 断言前必须在捕获时展开快照，否则后续调用会覆写同一对象。
  const harness = animationStateHarness();
  const target = {};

  // When: the same action is observed twice at different game times.
  const initial = { ...harness.animationState(target, 'idle') };
  harness.G.time = 5;
  const unchanged = { ...harness.animationState(target, 'idle') };

  // Then: first draw allocates all fields and an unchanged action preserves its start.
  assert.deepEqual(initial, { animKey: 'art-1', actionStart: 3, speed: 1 });
  assert.deepEqual(unchanged, { animKey: 'art-1', actionStart: 3, speed: 1 });
  assert.deepEqual(target, { _artAnimKey: 'art-1', _actionName: 'idle', _actionStart: 3 });

  // When: the action changes, then a new run resets only the presentation id sequence.
  const changed = { ...harness.animationState(target, 'move') };
  const nextTarget = {};
  const next = { ...harness.animationState(nextTarget, 'idle') };
  harness.resetIds();
  const afterReset = { ...harness.animationState({}, 'idle') };

  // Then: actionStart tracks G.time and reset makes the next fresh object start at id one.
  assert.deepEqual(changed, { animKey: 'art-1', actionStart: 5, speed: 1 });
  assert.deepEqual(next, { animKey: 'art-2', actionStart: 5, speed: 1 });
  assert.deepEqual(afterReset, { animKey: 'art-1', actionStart: 5, speed: 1 });
});

test('same-name combat presentation retriggers and aligns its impact frame without changing gameplay time', () => {
  const harness = animationStateHarness();
  const target = {};
  // summon:hawk 的攻击节奏倍率（见 game.js ILLUSTRATED_ACTION_TEMPO）：播放加速但 impact 对齐语义不变
  const TEMPO = 1.35;

  harness.G.time = 10;
  harness.triggerAction(target, 'summon:hawk', 'attack', 'impact');
  const first = harness.animationState(target, harness.presentationAction(target, 'idle'));
  assert.equal(first.actionStart, 10 - 0.21 / TEMPO);
  assert.equal(first.speed, TEMPO);
  assert.equal(target._artActionRevision, 1);
  assert.equal(target._artActionUntil, 10 + (0.42 - 0.21) / TEMPO);

  harness.G.time = 10.05;
  harness.triggerAction(target, 'summon:hawk', 'attack', 'impact');
  const repeated = harness.animationState(target, harness.presentationAction(target, 'idle'));
  assert.equal(repeated.actionStart, 10.05 - 0.21 / TEMPO);
  assert.equal(target._artActionRevision, 2);

  harness.G.time = 10.27;
  assert.equal(harness.presentationAction(target, 'move'), 'move');
});

test('damage presentation hooks cover repeated hits, summon attacks, enemy attacks, and overflow recursion', () => {
  const damageEnemy = sourceBetween(GAME_SOURCE, 'function damageEnemy(', 'function killEnemy(');
  const damagePlayer = sourceBetween(GAME_SOURCE, 'function damagePlayer(', '// ===================== 召唤物 =====================');
  const overflow = sourceBetween(GAME_SOURCE, 'function overflowBurst(', '// ---------- 羁绊连携 ----------');
  const allyDraw = sourceBetween(GAME_SOURCE, 'function drawAlly(', 'function blob(');
  const union = sourceBetween(GAME_SOURCE, 'class UnionSummon', 'class UnionDeathGuardSummon');

  assert.match(damageEnemy, /triggerDamagePresentation\(e,\s*src\)/);
  assert.match(damagePlayer, /triggerIllustratedAction\(attacker,\s*['"]enemy:/);
  assert.match(damagePlayer, /triggerIllustratedAction\(p,\s*['"]player:default['"],\s*['"]hit['"]/);
  assert.match(allyDraw, /illustratedPresentationAction\(artTarget,\s*illustratedMovementAction\(artTarget,\s*action\)\)/);
  assert.match(union, /entity:\s*['"]summon:['"]\s*\+\s*this\.key/);
  assert.match(overflow, /damageEnemy\([\s\S]*?s\.key,\s*false\)/);
  assert.match(damageEnemy, /if\s*\(grantCxp\s*&&\s*s\s*&&\s*s\.gainCXP\)/);
});

test('new summon choices preload illustrated atlases while the level-up overlay is paused', () => {
  const uiSource = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
  const showLevelUp = sourceBetween(uiSource, 'function showLevelUp(opts)', '// ---------- 召唤物技能二选一 ----------');
  assert.match(showLevelUp, /let choosing = false/);
  assert.match(showLevelUp, /if \(choosing\) return;[\s\S]*?choosing = true/);
  assert.match(showLevelUp, /opt\.kind\s*===\s*['"]snew['"][\s\S]*?preloadIllustratedSummon\(opt\.key\)/);
});

test('startRun resets the presentation id counter without persisting animation fields', () => {
  // Given: the real startRun source and save-related source references.
  const startRun = sourceBetween(GAME_SOURCE, 'function startRun(', 'function guideInit(');

  // When/Then: run reset is in-memory, while all three presentation fields only occur in the helper/integration path.
  assert.match(startRun, /artAnimId\s*=\s*0/);
  assert.doesNotMatch(startRun, /Save\.[A-Za-z]+\([^\n]*(?:_artAnimKey|_actionName|_actionStart)/);
});

test('successful player spell cast selects the six-frame presentation action without changing gameplay timing', () => {
  // Given: the real spell and player-render integration slices.
  const castSpell = sourceBetween(GAME_SOURCE, 'function castSpell()', 'function curStage()');
  const playerRender = sourceBetween(GAME_SOURCE, '// 玩家（受击时闪烁）', '// 玩家血条');

  // When/Then: the spell records only an in-memory visual deadline and render prioritizes hit, cast, move, idle.
  assert.match(GAME_SOURCE, /const PLAYER_CAST_PRESENTATION_DURATION\s*=\s*6\s*\*\s*0\.14/);
  assert.match(castSpell, /p\._artCastUntil\s*=\s*G\.time\s*\+\s*PLAYER_CAST_PRESENTATION_DURATION/);
  assert.match(playerRender, /p\.iframes\s*>\s*0[\s\S]*?_artCastUntil[\s\S]*?p\.moving[\s\S]*?'idle'/);
  assert.doesNotMatch(castSpell, /(?:spellCd\s*=|damageEnemy\([^\n]*)[^\n]*PLAYER_CAST_PRESENTATION_DURATION/);
});

test('skeleton presentation selects attack, move, and idle from existing combat state', () => {
  // Given: the real skeleton summon implementation.
  const skeleton = sourceBetween(GAME_SOURCE, 'class SkeletonSummon', 'class FireSpriteSummon');

  // When/Then: update records movement without changing its threshold, and draw keeps attack priority.
  assert.match(skeleton, /u\.moving\s*=\s*d\s*>\s*stop/);
  assert.match(skeleton, /if\s*\(u\.moving\)\s*\{\s*u\.x\s*\+=/);
  assert.match(skeleton, /const action\s*=\s*u\.cd[\s\S]*?\?\s*'attack'\s*:\s*\(u\.moving\s*\?\s*'move'\s*:\s*'idle'\)/);
  assert.doesNotMatch(skeleton, /u\.moving\s*\?[^;]*(?:damageEnemy|u\.cd\s*=)/);
});

test('fire sprite presentation uses movement between real projectile attacks', () => {
  // Given: the real fire sprite summon implementation, whose units continuously orbit the player.
  const fireSprite = sourceBetween(GAME_SOURCE, 'class FireSpriteSummon', 'class HawkSummon');

  // When/Then: the existing cooldown window drives attack, with orbit motion shown as move otherwise.
  assert.match(fireSprite, /const action\s*=\s*u\.cd[\s\S]*?\?\s*'attack'\s*:\s*'move'/);
  assert.doesNotMatch(fireSprite, /const action\s*=\s*u\.cd[\s\S]*?\?\s*'attack'\s*:\s*'idle'/);
});

test('stage-four bitmap FX replace signature effects while preserving procedural fallback and telegraph layering', () => {
  // Given: the real game integration slices for resets, deaths, summons, projectiles, and world layering.
  const startRun = sourceBetween(GAME_SOURCE, 'function startRun(', 'function guideInit(');
  const death = sourceBetween(GAME_SOURCE, 'function killEnemy(', 'function gainXP(');
  const skeleton = sourceBetween(GAME_SOURCE, 'class SkeletonSummon', 'class FireSpriteSummon');
  const projectiles = sourceBetween(GAME_SOURCE, 'function drawFriendlyProjectiles(', 'function render(');
  const renderFrame = sourceBetween(GAME_SOURCE, 'function renderFrame(', 'function drawJoystick(');
  const layers = sourceBetween(GAME_SOURCE, '// Boss 技能预警', '// 敌人（按 y 排序');

  // When/Then: generated FX are wired to real events, reset per run, and keep the DESIGN danger layer above friendly FX.
  assert.match(GAME_SOURCE, /function spawnIllustratedFx\(entity, action, options\)/);
  assert.match(startRun, /IllustratedArt\.resetEffects\(\)/);
  assert.match(death, /spawnIllustratedFx\('fx:soulfire',\s*'idle'/);
  assert.match(skeleton, /spawnSmokeFx\(/);
  assert.match(skeleton, /spawnMeleeFx\(/);
  assert.match(GAME_SOURCE, /function illustratedProjectileEntity\([\s\S]*?return 'fx:spell_projectile'/);
  assert.match(projectiles, /illustratedProjectileEntity\(pr\)/);
  assert.match(projectiles, /'fx:flame'/);
  assert.ok(renderFrame.indexOf('drawFriendlyProjectiles(visible, denseBattle)') < renderFrame.indexOf('// Boss 技能预警'));
  assert.ok(renderFrame.indexOf('drawFriendlyFlames(visible, denseBattle)') < renderFrame.indexOf('// Boss 技能预警'));
  assert.ok(layers.indexOf('IllustratedArt.drawFx') < layers.indexOf('for (const e of G.enemies)'));
  assert.match(GAME_SOURCE, /if \(!spawnIllustratedFx\('fx:slash'[\s\S]*?G\.effects\.push\(\{ type: 'slash'/);
});
