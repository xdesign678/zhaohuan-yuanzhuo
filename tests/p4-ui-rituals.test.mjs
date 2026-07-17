import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { RENDER_SOURCE } from './helpers/sources.mjs';

const UI_SOURCE = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
const CSS_SOURCE = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

test('P4-1 exposes a reduced-motion-safe start transition and wires the menu start entry', () => {
  const transition = sourceBetween(UI_SOURCE, 'function playStartTransition(', 'const UI_ICON_ROOT');
  const startEntry = sourceBetween(UI_SOURCE, 'function refreshStarters()', 'let selSpell');

  assert.match(UI_SOURCE, /function playStartTransition\(stageName, onStart\)/);
  // reduced-motion 判定收敛在 game-render.js 的全局 reducedMotionRequested，开场过渡经它降级
  assert.match(RENDER_SOURCE, /prefers-reduced-motion: reduce/);
  assert.match(transition, /reducedMotionRequested\(\)/);
  assert.match(transition, /setTimeout[\s\S]*?300/);
  assert.match(transition, /is-title/);
  assert.match(transition, /is-revealing/);
  assert.match(UI_SOURCE, /playStartTransition\(stageName, \(\) => \{/);
  assert.match(startEntry, /startRun\(key, selStage, endlessOn, selSpell\)/);
});

test('P4-2 showOver remains a pure panel reveal after game-owned transition timing', () => {
  const showOver = sourceBetween(UI_SOURCE, 'function showOver(win)', 'function fallbackCopy(');

  assert.match(showOver, /dataset\.outcome = win \? 'win' : 'loss'/);
  assert.doesNotMatch(showOver, /G\.state\s*=/);
  assert.doesNotMatch(showOver, /setTimeout/);
});

test('P4-4 marks each ritual distinctly and keeps the requested palette and ornaments', () => {
  assert.match(UI_SOURCE, /setRitualClass\('evopick', 'ritual-evolution'\)/);
  assert.match(UI_SOURCE, /setRitualClass\('unionpick', 'ritual-union'\)/);
  assert.match(UI_SOURCE, /setRitualClass\('awakenov', 'ritual-awaken'\)/);
  assert.match(CSS_SOURCE, /\.ritual-evolution\s*\{[^}]*--ritual-color:#eaa42b/s);
  assert.match(CSS_SOURCE, /\.ritual-union\s*\{[^}]*--ritual-color:#64d7bd/s);
  assert.match(CSS_SOURCE, /\.ritual-awaken\s*\{[^}]*--ritual-color:#e4d5ab/s);
  assert.match(CSS_SOURCE, /ritual-evolution[\s\S]*?linear-gradient\(135deg/);
  assert.match(CSS_SOURCE, /ritual-union[\s\S]*?radial-gradient\(circle/);
  assert.match(CSS_SOURCE, /ritual-awaken[\s\S]*?linear-gradient\(var\(--ritual-color/);
});

test('P4 DOM contracts retain 48px controls, keyboard focus, and opacity/transform-only transition motion', () => {
  assert.match(CSS_SOURCE, /html\[data-art-mode="illustrated"\] \.overlay button \{ min-width:48px; min-height:48px; \}/);
  assert.match(CSS_SOURCE, /focus-visible[\s\S]{0,100}outline:3px solid var\(--art-crystal\)/);
  assert.match(CSS_SOURCE, /@media \(prefers-reduced-motion:reduce\)/);
  const transitionCss = sourceBetween(CSS_SOURCE, '/* ---------- P4.1', '/* ---------- HUD ---------- */');
  assert.doesNotMatch(transitionCss, /(?:animation|transition)[^\n{}]*\b(?:background|color|filter|width|height)\b/);
  assert.match(transitionCss, /opacity/);
  assert.match(transitionCss, /transform/);
});

test('P4 menu, pause, resume, and awakening UI wire the dedicated audio APIs', () => {
  const init = sourceBetween(UI_SOURCE, 'function init()', 'return { init, refreshArtAssets');
  const pause = sourceBetween(UI_SOURCE, 'function backToMenu()', 'function togglePause()');
  const awaken = sourceBetween(UI_SOURCE, 'function renderAwakenCards()', 'function updateArcanaBar(');
  assert.match(init, /Music\.unlockMenu\(\)/);
  assert.match(init, /pointerdown/);
  assert.match(init, /keydown/);
  assert.match(pause, /Music\.startMenuIdle\(\)/);
  assert.match(pause, /G\._endTransition = null/);
  assert.match(pause, /G\._bossEntrance = null/);
  assert.match(pause, /Music\.pause\(\)/);
  assert.match(pause, /Music\.resume\(\)/);
  assert.match(awaken, /Sfx\.awaken\(\)/);
});
