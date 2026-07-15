import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const GAME = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
const DATA = fs.readFileSync(new URL('../js/data.js', import.meta.url), 'utf8');
const RENDERER = fs.readFileSync(new URL('../js/art-renderer.js', import.meta.url), 'utf8');
const PACK = JSON.parse(fs.readFileSync(
  new URL('../assets/illustrated-outline/packs/graveyard.v2.json', import.meta.url), 'utf8'));

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from + start.length);
  assert.notEqual(from, -1, `missing ${start}`);
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

function objectAfter(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `missing ${marker}`);
  const start = source.indexOf('{', markerIndex);
  let depth = 0;
  for (let index = start; index < source.length; index += 1) {
    if (source[index] === '{') depth += 1;
    if (source[index] === '}' && --depth === 0) {
      return vm.runInNewContext(`(${source.slice(start, index + 1)})`);
    }
  }
  assert.fail(`unterminated object after ${marker}`);
}

function mappingHarness() {
  const source = between(GAME, 'function illustratedProjectileEntity(', 'function spawnIllustratedFx(');
  const context = {};
  vm.runInNewContext(`${source}
    this.projectileEntity = illustratedProjectileEntity;
    this.projectileImpactEntity = illustratedProjectileImpactEntity;
    this.worldFxEntity = illustratedWorldFxEntity;`, context);
  return context;
}

test('P3-1 melee uses illustrated slash and keeps the procedural Canvas fallback', () => {
  const source = `${between(GAME, 'function spawnIllustratedFx(', 'function spawnSmokeFx(')}
    ${between(GAME, 'function spawnMeleeFx(', 'function spawnPickupFlash(')}`;
  const calls = [];
  const context = {
    G: { stageKey: 'graveyard', time: 2, effects: [] },
    BALANCE: { p6: { feel: {} } },
    IllustratedArt: { spawnFx: options => { calls.push(options); return context.illustrated; } },
    illustrated: true,
  };
  vm.runInNewContext(`${source}
    this.spawnMeleeFxUnderTest = spawnMeleeFx;`, context);

  context.spawnMeleeFxUnderTest(10, 12, Math.PI / 2);
  assert.deepEqual(calls.map(call => [call.entity, call.action]), [
    ['fx:slash', 'attack'], ['fx:impact', 'hit'],
  ]);
  assert.equal(context.G.effects.length, 0, 'atlas path must not add fallback effects');

  calls.length = 0;
  context.illustrated = false;
  context.spawnMeleeFxUnderTest(10, 12, 0);
  assert.deepEqual(context.G.effects.map(effect => effect.type), ['slash', 'spark']);
  assert.match(GAME, /effect\.type === 'reapslash'[\s\S]*?fx:heavy_slash/);
});

test('P3-2 five projectile classes and enemy shots use centered, velocity-oriented atlas draws with fallback', () => {
  const { projectileEntity } = mappingHarness();
  const cases = [
    [{ kind: 'bee' }, 'fx:bee_projectile'],
    [{ kind: 'glob' }, 'fx:poison_glob'],
    [{ kind: 'rock' }, 'fx:rock_shard'],
    [{ kind: 'frost' }, 'fx:frost_shard'],
    [{ kind: 'unknown' }, 'fx:spell_projectile'],
  ];
  for (const [projectile, expected] of cases) assert.equal(projectileEntity(projectile), expected);

  const projectileDraw = between(GAME, 'function drawFriendlyProjectiles(', 'function drawFriendlyFlames(');
  assert.match(projectileDraw, /IllustratedArt\.draw\(\{[\s\S]*?entity: projectileEntity/);
  assert.match(projectileDraw, /rotation: Math\.atan2\(pr\.vy \|\| 0, pr\.vx \|\| 1\)/);
  assert.match(projectileDraw, /anchor: \{ x: 0\.5, y: 0\.5 \}/);
  assert.match(projectileDraw, /if \(drewProjectile\) continue/);
  assert.match(projectileDraw, /pr\.kind === 'bee'[\s\S]*?pr\.kind === 'glob'[\s\S]*?pr\.kind === 'rock'[\s\S]*?pr\.kind === 'frost'/);
  const frame = between(GAME, 'function renderFrame(', 'function drawJoystick(');
  assert.match(frame, /entity: 'fx:enemy_projectile'[\s\S]*?rotation: Math\.atan2[\s\S]*?if \(drewEnemyProjectile\) continue/);
  assert.ok(frame.indexOf('drawFriendlyProjectiles(visible, denseBattle)') < frame.indexOf('// Boss 技能预警'));
  assert.ok(frame.indexOf('// Boss 技能预警') < frame.indexOf("entity: 'fx:enemy_projectile'"));
});

test('P3-3 impact mapping draws atlas FX, falls back procedurally, and leaves danger telegraphs on top', () => {
  const { projectileImpactEntity, worldFxEntity } = mappingHarness();
  assert.equal(projectileImpactEntity({ boomR: 30 }), 'fx:explosion');
  assert.equal(projectileImpactEntity({ kind: 'glob' }), 'fx:poison_burst');
  assert.equal(projectileImpactEntity({ kind: 'frost' }), 'fx:frost_burst');
  assert.equal(projectileImpactEntity({ kind: 'holy' }), 'fx:holy_burst');
  assert.equal(worldFxEntity({ type: 'bolt' }), 'fx:lightning_hit');
  assert.equal(worldFxEntity({ type: 'poof' }), 'fx:spawn_smoke');
  assert.equal(worldFxEntity({ type: 'holy' }), 'fx:holy_burst');

  const expected = new Set([
    'fx:slash', 'fx:heavy_slash', 'fx:explosion', 'fx:lightning_hit',
    'fx:frost_burst', 'fx:poison_burst', 'fx:holy_burst', 'fx:spawn_smoke',
  ]);
  const available = new Set(PACK.animations.map(animation => animation.entity));
  for (const entity of expected) assert.ok(available.has(entity), `pack missing ${entity}`);

  const frame = between(GAME, 'function renderFrame(', 'function drawJoystick(');
  const effects = frame.slice(frame.indexOf('// 特效'));
  assert.match(effects, /drewWorldFx/);
  assert.match(effects, /if \(!drewWorldFx\)/);
  assert.match(effects, /ctx\.beginPath\(\); ctx\.arc\(fx\.x, fx\.y/);

  const warningStart = frame.indexOf('// Boss 技能预警');
  const warningEnd = frame.indexOf('// 敌人（按 y 排序', warningStart);
  assert.ok(warningStart >= 0 && warningEnd > warningStart);
  const warningLayer = frame.slice(warningStart, warningEnd);
  assert.ok(warningLayer.indexOf('IllustratedArt.drawFx') < warningLayer.indexOf('for (const e of G.enemies)'));
  assert.match(warningLayer, /w\.kind === 'radial'/);
  assert.match(warningLayer, /w\.kind === 'charge'/);
  assert.match(warningLayer, /w\.kind === 'bombard'/);
  assert.match(warningLayer, /ctx\.lineWidth = 2/);
});

test('P3-4 flame and fire/poison pools use ground-scaled atlas surfaces while preserving readable boundaries', () => {
  const frame = between(GAME, 'function renderFrame(', 'function drawJoystick(');
  const pool = between(frame, '// 地面池', '// 宝石');
  assert.match(pool, /poolEntity = org \? 'fx:fire_pool' : 'fx:poison_pool'/);
  assert.match(pool, /IllustratedArt\.draw\(\{/);
  assert.match(pool, /anchor: \{ x: 0\.5, y: 0\.5 \}/);
  assert.match(pool, /sy: 0\.58/);
  assert.match(pool, /if \(!drewPoolArt\)/);
  assert.match(pool, /ctx\.beginPath\(\); ctx\.arc\(pl\.x, pl\.y, pl\.r/);

  const flames = between(GAME, 'function drawFriendlyFlames(', 'function render(');
  assert.match(flames, /entity: 'fx:flame'/);
  assert.match(flames, /if \(!drewFlame\)/);
  assert.match(flames, /blob\(f\.x, f\.y/);
  assert.match(GAME, /fx:firewall_segment/);
  const warningStart = frame.indexOf('// Boss 技能预警');
  assert.ok(frame.indexOf('drawFriendlyFlames(visible, denseBattle)') < warningStart);
  assert.ok(frame.indexOf('flameGuard.drawGround()') < warningStart);

  const terrain = between(GAME, 'function renderTerrain(', 'function drawFriendlyProjectiles(');
  assert.match(terrain, /t\.type === 'lava'[\s\S]*?entity: 'fx:fire_pool'/);
  assert.match(terrain, /illustratedReady\(\) && G\.stageKey === 'graveyard'/);
  assert.match(terrain, /if \(!drewLavaArt\)[\s\S]*?glow\(t\.x, t\.y/);
  assert.match(terrain, /ctx\.beginPath\(\); ctx\.arc\(t\.x, t\.y, r/);
});

test('P3-5 illustrated HUD palette is token-backed and health bars have the HUDPlaque contract', () => {
  const source = between(GAME, 'function illustratedHudPalette(', 'function illustratedActionTiming(');
  const context = {
    illustratedHudPaletteCache: null,
    document: { documentElement: { dataset: { artMode: 'illustrated', artState: 'ready' } } },
    getComputedStyle: () => ({ getPropertyValue: name => ({
      '--art-ink': '#111', '--art-bone-2': '#eee', '--art-spirit': '#1a2',
      '--art-spirit-light': '#3c5', '--art-danger': '#a22', '--art-crystal': '#eaa',
      '--art-summoner-3': '#7dc',
    }[name] || '') }),
  };
  vm.runInNewContext(`${source}
    this.palette = illustratedHudPalette;`, context);
  assert.deepEqual({ ...context.palette() }, {
    ink: '#111', bone: '#eee', spirit: '#1a2', spiritLight: '#3c5',
    danger: '#a22', crystal: '#eaa', shield: '#7dc',
  });

  const frame = between(GAME, 'function renderFrame(', 'function drawJoystick(');
  const enemyBarsStart = frame.indexOf('// 敌人（按 y 排序');
  const summonStart = frame.indexOf('// 召唤物（脚下绿圈标记区分敌我）');
  const playerBarsStart = frame.indexOf('// 玩家血条');
  const bars = frame.slice(enemyBarsStart, summonStart) + frame.slice(playerBarsStart);
  assert.match(bars, /drawHUDPlaqueBar/);
  assert.match(source, /function drawHUDPlaqueBar/);
  assert.match(source, /lineWidth\s*=\s*2/);
  assert.match(source, /palette\.bone/);
  assert.match(source, /for \(let i = 1; i < segments; i\+\+\)/);
});

test('P3-6 death aftermath has a bounded, degraded ash/decal lifecycle', () => {
  const kill = between(GAME, 'function killEnemy(', '  // 绘本模式合并中的伤害数字');
  assert.match(kill, /IllustratedArt\.spawnDeath/);
  assert.match(kill, /fx:soulfire/);

  assert.match(kill, /queueDeathDecal/);
  const lifecycle = between(GAME, 'function deathDecalLimit(', 'function killEnemy(');
  assert.match(lifecycle, /stage >= 3 \? 0 : stage >= 2 \? 12 : 24/);
  assert.match(lifecycle, /G\.deathDecals\.length > limit/);
  assert.match(lifecycle, /prop:decal_ash_ring/);
  assert.match(lifecycle, /entity: 'fx:soulfire'[\s\S]*?frame: 5/);
  assert.match(lifecycle, /1\.5 \+ \(hash % 150\) \/ 100/);
  assert.match(GAME, /updateDeathDecals\(dt\)/);
  assert.match(GAME, /drawDeathDecals\(visible\)/);
});

test('P3-7 reaper stays a procedural multi-layer drawing with outline, haze, and scythe details', () => {
  const drawReaper = between(GAME, 'function drawReaper(', '// ===================== 地形渲染');
  assert.doesNotMatch(drawReaper, /drawSprite\(/);
  assert.match(drawReaper, /glow\(x, y - r \* 0\.1/);
  assert.match(drawReaper, /ctx\.ellipse\(/);
  assert.match(drawReaper, /ctx\.bezierCurveTo\(/);
  assert.match(drawReaper, /ctx\.quadraticCurveTo\(/);
  assert.match(drawReaper, /#b8ad91/);
  assert.match(drawReaper, /#7d2338/);
  assert.match(drawReaper, /rgba\(150,102,167/);
  assert.match(drawReaper, /ctx\.stroke\(\)/);
});

test('P3-8 graveyard terrain is tombstone-only and renders its illustrated terrain sprite', () => {
  const terrain = objectAfter(DATA, 'const STAGE_TERRAIN =');
  assert.deepEqual(Object.keys(terrain.graveyard), ['tombstone']);
  assert.equal(terrain.graveyard.tombstone, 12);
  for (const offTheme of ['lava', 'ice', 'mud', 'quicksand', 'voidrift', 'rock']) {
    assert.equal(terrain.graveyard[offTheme], undefined, `graveyard must not spawn ${offTheme}`);
  }

  const renderTerrain = between(GAME, 'function renderTerrain(', 'function render(');
  assert.match(renderTerrain, /t\.type === 'tombstone'[\s\S]*?drawSprite\('tombstone'/);
  assert.match(renderTerrain, /if \(t\.type === 'tombstone'\)[\s\S]*?else \{/);
});
