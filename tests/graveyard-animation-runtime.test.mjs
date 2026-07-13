import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const GAME_SOURCE = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

function animationStateHarness() {
  const context = { G: { time: 3 } };
  const source = sourceBetween(GAME_SOURCE, 'let artAnimId = 0;', '// 定帧：');
  vm.runInNewContext(`${source}\nthis.animationState = illustratedAnimationState; this.resetIds = () => { artAnimId = 0; };`, context);
  return context;
}

test('game presentation state is stable until action changes and its id sequence resets per run', () => {
  // Given: a fresh presentation runtime and an object that has never been drawn.
  const harness = animationStateHarness();
  const target = {};

  // When: the same action is observed twice at different game times.
  const initial = harness.animationState(target, 'idle');
  harness.G.time = 5;
  const unchanged = harness.animationState(target, 'idle');

  // Then: first draw allocates all fields and an unchanged action preserves its start.
  assert.deepEqual({ ...initial }, { animKey: 'art-1', actionStart: 3 });
  assert.deepEqual({ ...unchanged }, { animKey: 'art-1', actionStart: 3 });
  assert.deepEqual(target, { _artAnimKey: 'art-1', _actionName: 'idle', _actionStart: 3 });

  // When: the action changes, then a new run resets only the presentation id sequence.
  const changed = harness.animationState(target, 'move');
  const nextTarget = {};
  const next = harness.animationState(nextTarget, 'idle');
  harness.resetIds();
  const afterReset = harness.animationState({}, 'idle');

  // Then: actionStart tracks G.time and reset makes the next fresh object start at id one.
  assert.deepEqual({ ...changed }, { animKey: 'art-1', actionStart: 5 });
  assert.deepEqual({ ...next }, { animKey: 'art-2', actionStart: 5 });
  assert.deepEqual({ ...afterReset }, { animKey: 'art-1', actionStart: 5 });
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
  const projectiles = sourceBetween(GAME_SOURCE, '// 投射物 & 火焰', '// 特效');
  const layers = sourceBetween(GAME_SOURCE, '// Boss 技能预警', '// 敌人（按 y 排序');

  // When/Then: generated FX are wired to real events, reset per run, and keep the DESIGN danger layer above friendly FX.
  assert.match(GAME_SOURCE, /function spawnIllustratedFx\(entity, action, options\)/);
  assert.match(startRun, /IllustratedArt\.resetEffects\(\)/);
  assert.match(death, /spawnIllustratedFx\('fx:soulfire',\s*'idle'/);
  assert.match(skeleton, /spawnSmokeFx\(/);
  assert.match(skeleton, /spawnMeleeFx\(/);
  assert.match(projectiles, /'fx:spell_projectile'/);
  assert.match(projectiles, /'fx:flame'/);
  assert.ok(layers.indexOf('IllustratedArt.drawFx') < layers.indexOf('for (const e of G.enemies)'));
  assert.match(GAME_SOURCE, /if \(!spawnIllustratedFx\('fx:slash'[\s\S]*?G\.effects\.push\(\{ type: 'slash'/);
});
