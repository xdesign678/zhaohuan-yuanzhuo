import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const GAME_SOURCE = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
const RENDERER_SOURCE = fs.readFileSync(new URL('../js/art-renderer.js', import.meta.url), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

function declaredEntities(name) {
  const source = sourceBetween(RENDERER_SOURCE, `const ${name}`, ']);');
  return [...source.matchAll(/'prop:[^']+'/g)].map((match) => match[0].slice(1, -1));
}

test('stage-five environment library keeps the accepted 16 decals, 16 props, and four landmarks', () => {
  assert.equal(declaredEntities('decalEntities').length, 16);
  assert.equal(declaredEntities('mediumDecorEntities').length, 16);
  assert.equal(declaredEntities('landmarkEntities').length, 4);
  assert.equal(new Set([
    ...declaredEntities('decalEntities'),
    ...declaredEntities('mediumDecorEntities'),
    ...declaredEntities('landmarkEntities'),
  ]).size, 36);
});

test('generated decals use the deterministic 96px ground layer and required performance degradation', () => {
  const decals = sourceBetween(RENDERER_SOURCE, 'function drawDecals(', 'function drawDecor(');
  assert.match(decals, /const cell = 96/);
  assert.match(decals, /perfStage\s*>=\s*3/);
  assert.match(decals, /perfStage\s*>=\s*2/);
  assert.match(decals, /decorHash\(x, y\)/);

  const ground = sourceBetween(GAME_SOURCE, 'function drawGroundDecor(', '// 暗角贴图');
  assert.ok(ground.indexOf('IllustratedArt.drawDecals') < ground.indexOf('IllustratedArt.drawDecor'));
  assert.match(ground, /function drawGroundDecor\(cx, cy, hw, hh, stageKey = G\.stageKey\)/);
  assert.match(ground, /const perfStage = renderPerfStage\(\)/);
  assert.match(ground, /stage: stageKey, cx, cy, hw, hh, perfStage/);
  assert.match(ground, /stage: stageKey, cx, cy, hw, hh, layer: 'back'/);
});

test('medium props and rare landmarks remain deterministic and expose stage-five diagnostics', () => {
  const decor = sourceBetween(RENDERER_SOURCE, 'function drawDecor(', 'function topOffset(');
  assert.match(decor, /mediumDecorEntities/);
  assert.match(decor, /landmarkEntities/);
  assert.match(decor, /const landmarkCell = 960/);
  assert.match(RENDERER_SOURCE, /decalCount/);
  assert.match(RENDERER_SOURCE, /landmarkCount/);
});
