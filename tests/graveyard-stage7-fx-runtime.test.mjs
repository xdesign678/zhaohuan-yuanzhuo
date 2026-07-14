import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const GAME_SOURCE = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
const SOURCE_MANIFEST = JSON.parse(fs.readFileSync(
  new URL('../assets/illustrated-outline/source-sheets/graveyard/source-manifest.json', import.meta.url), 'utf8'));
const GRAVEYARD_PACK = JSON.parse(fs.readFileSync(
  new URL('../assets/illustrated-outline/packs/graveyard.v2.json', import.meta.url), 'utf8'));

function sourceBetween(startMarker, endMarker) {
  const start = GAME_SOURCE.indexOf(startMarker);
  const end = GAME_SOURCE.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(start, -1, `missing start marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing end marker: ${endMarker}`);
  return GAME_SOURCE.slice(start, end);
}

function mappingHarness() {
  const source = sourceBetween('function illustratedProjectileEntity(', 'function spawnIllustratedFx(');
  const context = {};
  vm.runInNewContext(`${source}\nthis.projectileEntity = illustratedProjectileEntity; this.projectileScale = illustratedProjectileScale; this.projectileImpactEntity = illustratedProjectileImpactEntity; this.worldFxEntity = illustratedWorldFxEntity;`, context);
  return context;
}

test('every projectile archetype resolves to a dedicated illustrated FX with safe fire fallback', () => {
  const { projectileEntity } = mappingHarness();
  const cases = [
    [{ kind: 'bee' }, 'fx:bee_projectile'],
    [{ kind: 'glob' }, 'fx:poison_glob'],
    [{ kind: 'rock' }, 'fx:rock_shard'],
    [{ kind: 'rock', boneArrow: true }, 'fx:bone_projectile'],
    [{ kind: 'frost' }, 'fx:frost_shard'],
    [{ kind: 'wave' }, 'fx:blade_wave'],
    [{ kind: 'holy' }, 'fx:holy_projectile'],
    [{ kind: 'gold' }, 'fx:holy_projectile'],
    [{}, 'fx:spell_projectile'],
  ];
  for (const [projectile, expected] of cases) assert.equal(projectileEntity(projectile), expected);
});

test('projectile impacts resolve to generated elemental or physical bursts', () => {
  const { projectileImpactEntity } = mappingHarness();
  assert.equal(projectileImpactEntity({ kind: 'glob' }), 'fx:poison_burst');
  assert.equal(projectileImpactEntity({ kind: 'frost' }), 'fx:frost_burst');
  assert.equal(projectileImpactEntity({ kind: 'holy' }), 'fx:holy_burst');
  assert.equal(projectileImpactEntity({ kind: 'wave' }), 'fx:heavy_slash');
  assert.equal(projectileImpactEntity({ kind: 'rock' }), 'fx:heavy_impact');
  assert.equal(projectileImpactEntity({ kind: 'bee' }), 'fx:impact');
});

test('generated projectiles stay readable at combat scale', () => {
  const { projectileScale } = mappingHarness();
  const projectiles = [
    { kind: 'bee' }, { kind: 'glob' }, { kind: 'rock' }, { kind: 'rock', boneArrow: true },
    { kind: 'frost' }, { kind: 'wave' }, { kind: 'holy' }, {},
  ];
  for (const projectile of projectiles) assert.ok(projectileScale(projectile) >= 0.66);
  assert.equal(projectileScale({ kind: 'wave' }), 0.95);
});

test('legacy combat effects resolve to generated impact art while telegraphs remain procedural', () => {
  const { worldFxEntity } = mappingHarness();
  assert.equal(worldFxEntity({ type: 'boom' }), 'fx:explosion');
  assert.equal(worldFxEntity({ type: 'bolt' }), 'fx:lightning_hit');
  assert.equal(worldFxEntity({ type: 'freeze' }), 'fx:frost_burst');
  assert.equal(worldFxEntity({ type: 'quake' }), 'fx:heavy_impact');
  assert.equal(worldFxEntity({ type: 'reapslash' }), 'fx:heavy_slash');
  assert.equal(worldFxEntity({ type: 'soul' }), 'fx:soulfire');
  assert.equal(worldFxEntity({ type: 'holy' }), 'fx:holy_burst');
  assert.equal(worldFxEntity({ type: 'shatter' }), 'fx:death_burst');
  assert.equal(worldFxEntity({ type: 'spark', col: '122,255,90' }), 'fx:poison_burst');
  assert.equal(worldFxEntity({ type: 'spark', col: '110,231,255' }), 'fx:frost_burst');
  assert.equal(worldFxEntity({ type: 'spark' }), 'fx:impact');
  assert.equal(worldFxEntity({ type: 'enova' }), null);
  assert.equal(worldFxEntity({ type: 'lightning' }), null);
  assert.equal(worldFxEntity({ type: 'flash' }), null);
});

test('fire walls and persistent pools consume generated surfaces but retain programmatic boundaries', () => {
  const wallDraw = sourceBetween('class FlameGuardSummon', '// ---------- P3.1 新随从：焚天术士');
  const frameDraw = sourceBetween('function renderFrame(', 'function drawJoystick(');

  assert.match(wallDraw, /fx:firewall_segment/);
  assert.match(wallDraw, /strokeStyle[\s\S]*?lineTo/);
  assert.match(frameDraw, /fx:fire_pool/);
  assert.match(frameDraw, /fx:poison_pool/);
  assert.match(frameDraw, /Boss 技能预警[\s\S]*?w\.kind === 'radial'[\s\S]*?w\.kind === 'charge'[\s\S]*?w\.kind === 'bombard'/);
});

test('illustrated grounding scales shadows from actor art without changing gameplay radii', () => {
  const grounding = sourceBetween('function illustratedGroundRadius(', '// 召唤物头顶战斗等级');
  const enemyDraw = sourceBetween('// 敌人（按 y 排序', '// 召唤物（脚下绿圈标记区分敌我）');
  const playerDraw = sourceBetween('// 玩家（受击时闪烁）', '// 玩家血条');

  assert.match(grounding, /IllustratedArt\.groundRadius\(entity, scale\)/);
  assert.match(enemyDraw, /illustratedGroundRadius\(illustratedEnemyEntity, sc, e\.r \* 0\.9\)/);
  assert.match(playerDraw, /illustratedGroundRadius\('player:default', 1, 6\)/);
});

test('Stage 7 source sheets and built pack expose every generated attack sequence', () => {
  const expectedSheets = [
    'fx-stage7-contact', 'fx-stage7-projectiles-a', 'fx-stage7-projectiles-b',
    'fx-stage7-zones-a', 'fx-stage7-zones-b',
  ];
  const manifestSheets = new Map(SOURCE_MANIFEST.sheets.map((sheet) => [sheet.id, sheet]));
  for (const id of expectedSheets) {
    const sheet = manifestSheets.get(id);
    assert.ok(sheet, `missing source sheet ${id}`);
    assert.equal(sheet.layout.length, 16, `${id} must cover all 16 cells`);
    assert.match(sheet.sha256, /^[0-9a-f]{64}$/);
  }

  const expectedEntities = [
    'fx:heavy_slash', 'fx:heavy_impact', 'fx:player_hit', 'fx:death_burst',
    'fx:enemy_projectile', 'fx:bee_projectile', 'fx:poison_glob', 'fx:rock_shard',
    'fx:frost_shard', 'fx:blade_wave', 'fx:holy_projectile', 'fx:bone_projectile',
    'fx:firewall_segment', 'fx:fire_pool', 'fx:explosion', 'fx:lightning_hit',
    'fx:poison_pool', 'fx:frost_burst', 'fx:holy_burst', 'fx:poison_burst',
  ];
  const animations = new Map(GRAVEYARD_PACK.animations.map((animation) => [animation.entity, animation]));
  for (const entity of expectedEntities) {
    const animation = animations.get(entity);
    assert.ok(animation, `missing built animation ${entity}`);
    assert.equal(animation.frames.length, 4, `${entity} must have four generated frames`);
    assert.ok(animation.frames.every((frame) => frame.visualRect?.width > 0 && frame.visualRect?.height > 0));
  }
});
