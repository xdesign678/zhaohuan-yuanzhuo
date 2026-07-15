import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const GAME = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');
const MAIN = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');

test('illustrated menu background is graveyard-only, animated, and reduced-motion safe', () => {
  const dustLayers = GAME.match(/const MENU_DUST_LAYERS = Object\.freeze\((\[[\s\S]*?\])\);/)?.[1] ?? '';
  assert.equal((dustLayers.match(/\{ count:/g) ?? []).length, 3);
  assert.match(GAME, /matchMedia\('\(prefers-reduced-motion: reduce\)'\)/);
  assert.match(GAME, /root\.dataset\.artState === 'ready'[\s\S]*&& !reducedMotionRequested\(\)/);
  assert.match(GAME, /const renderStage = menuIllustrated \? 'graveyard' : G\.stageKey/);
  assert.match(GAME, /menuIllustrated && !reducedMotionRequested\(\) \? performance\.now\(\) \/ 1000 : 0/);
  assert.match(GAME, /function cacheMenuBackdrop\(\)/);
  assert.match(GAME, /function drawCachedMenuBackdrop\(time\)/);
  assert.match(GAME, /function drawMenuGrade\(\)/);
  assert.match(GAME, /function drawMenuDust\(time\)/);
  assert.match(GAME, /MenuBackdropCache\.width !== canvas\.width/);
  assert.match(GAME, /G\.state === 'menu' && menuIllustrated && drawCachedMenuBackdrop\(menuTime\)/);
  assert.match(MAIN, /!FrameLoop\.menuDrawn \|\| animatedMenu/);
});

test('menu drift stays render-local instead of mutating gameplay camera or time', () => {
  const frame = GAME.slice(GAME.indexOf('function renderFrame('), GAME.indexOf('// 地形（地面层之上、实体之下）'));
  assert.doesNotMatch(frame, /G\.camera\.(?:x|y|zoom)\s*=/);
  assert.doesNotMatch(frame, /G\.time\s*[+\-]?=/);
});
