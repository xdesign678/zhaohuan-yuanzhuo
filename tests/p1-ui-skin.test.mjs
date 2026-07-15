import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import { UI_ICON_NAMES } from '../scripts/build-ui-icons.mjs';

const INDEX = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const STYLE = fs.readFileSync(new URL('../style.css', import.meta.url), 'utf8');
const UI = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
const GAME = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');

const MENU_ICONS = ['shop', 'codex', 'quests', 'achievements', 'adventure', 'daily', 'stats'];
const HUD_ICONS = ['kills', 'gold', 'reaper', 'hyper', 'summons', 'music-on', 'music-off', 'pause', 'endless'];

function iconNames(source) {
  return [...source.matchAll(/<img class="ui-icon" data-icon="([a-z0-9-]+)"/g)].map(match => match[1]);
}

test('P1 exposes exactly seven menu and nine optional HUD icon hooks', () => {
  const menuMarkup = INDEX.match(/<div id="menubtns">([\s\S]*?)<\/div>/)?.[1] || '';
  const allIcons = iconNames(INDEX);
  const menuIcons = iconNames(menuMarkup);
  const hudIcons = allIcons.filter(icon => !MENU_ICONS.includes(icon));

  assert.deepEqual(menuIcons, MENU_ICONS);
  assert.deepEqual(hudIcons, HUD_ICONS);
  assert.equal(allIcons.length, 16);
  assert.equal(new Set(allIcons).size, 16);
  assert.deepEqual([...allIcons].sort(), [...UI_ICON_NAMES].sort());
});

test('optional icon loader is illustrated-only and keeps missing-asset fallbacks intact', () => {
  assert.match(UI, /function loadUIIcons\(\)/);
  assert.match(UI, /dataset\.artMode !== 'illustrated'\) return/);
  assert.match(UI, /assets\/illustrated-outline\/runtime\/shared\/ui\/icons\//);
  assert.match(UI, /icon \+ '\.webp'/);
  assert.match(UI, /addEventListener\('load'[\s\S]*classList\.add\('is-loaded'\)/);
  assert.match(UI, /addEventListener\('error'[\s\S]*removeAttribute\('src'\)/);
  assert.match(STYLE, /html\[data-art-mode="illustrated"\] \.ui-icon\.is-loaded \+ \.ui-icon-fallback \{ display:none; \}/);
  assert.match(STYLE, /\.ui-icon \{ display:none;/);
  assert.match(STYLE, /html:not\(\[data-art-mode="illustrated"\]\) \.menubtn \.ui-icon-fallback \{ margin-right:\.25em; \}/);
});

test('overlay title source text drops system-character ornaments', () => {
  const expectedTitles = new Map([
    ['evotitle', '进 化 仪 式'],
    ['uniontitle', '合 体 仪 式'],
    ['chesttitle', '宝 箱'],
    ['arcanatitle', '奥 义 卡'],
    ['deathtitle', '胜 利 在 望'],
    ['awakentitle', '觉 醒'],
    ['soulmarktitle', '魂印镶嵌'],
    ['adventuretitle', '冒险模式'],
    ['dailytitle', '每日挑战'],
    ['statstitle', '生涯统计'],
  ]);

  for (const [id, title] of expectedTitles) {
    assert.match(INDEX, new RegExp(`<h2[^>]*id="${id}"[^>]*>${title}<\\/h2>|<h2[^>]*class="[^"]*"[^>]*id="${id}"[^>]*>${title}<\\/h2>`), id);
  }
  assert.doesNotMatch(UI, /(?:evotitle|uniontitle|arcanatitle|awakentitle|soulmarktitle)'\)\.textContent\s*=\s*[^;]*[★✦☠]/);
  assert.match(UI, /el\('div', 'unlocktitle', '本局解锁'\)/);
  assert.doesNotMatch(UI, /el\('div', 'unlocktitle', '[^']*[★✦☠]/);
  assert.match(STYLE, /html:not\(\[data-art-mode="illustrated"\]\) \.unlocktitle::before \{ content:"✦ "; \}/);
  assert.match(STYLE, /\.overlay h2::before/);
  assert.match(STYLE, /background:linear-gradient\(90deg,transparent,var\(--art-crystal\)\)/);
});

test('illustrated skin is scoped, tokenized, mobile-safe, and motion-safe', () => {
  for (const primitive of ['panel', 'bigbtn', 'menubtn', 'card']) {
    assert.match(STYLE, new RegExp(`html\\[data-art-mode="illustrated"\\] \\.${primitive}`), primitive);
  }
  for (const token of ['ink', 'bone-2', 'crystal', 'ground-1', 'ground-2']) {
    assert.match(STYLE, new RegExp(`--art-${token}:`), token);
  }
  assert.match(STYLE, /animation:ink-panel-enter 190ms/);
  assert.match(STYLE, /from \{ opacity:0; transform:scale\(\.96\); \}/);
  assert.match(STYLE, /to \{ opacity:1; transform:scale\(1\); \}/);
  assert.match(STYLE, /@media \(prefers-reduced-motion:reduce\)/);
  assert.match(STYLE, /html\[data-art-mode="illustrated"\] \.overlay,\s*html\[data-art-mode="illustrated"\] \.overlay \* \{\s*animation:none !important;\s*transition-duration:\.01ms !important;/);
  assert.match(STYLE, /grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(STYLE, /\.overlay button \{ min-width:48px; min-height:48px; \}/);
  assert.match(STYLE, /\.iconbtn \{[\s\S]*?min-width:48px;[\s\S]*?min-height:48px;/);
  assert.match(STYLE, /data-art-state="ready"\] \.iconbtn \{[\s\S]*?width:48px; height:48px;/);
  assert.match(STYLE, /\.panel :where\([^)]*\) \{ font-size:max\(14px,1em\); \}/);
  assert.match(STYLE, /#menu > \.panel \{[\s\S]*?rgba\(43,45,32,\.78\)/);
});

test('HUD updates preserve icon DOM instead of replacing plaque contents', () => {
  assert.match(UI, /setIconLabel\('kills', String\(G\.kills\)\)/);
  assert.match(UI, /setIconLabel\('goldhud', String\(G\.goldRun\)\)/);
  assert.match(UI, /setIconFallback\('stancebtn', def\.icon\)/);
  assert.match(UI, /setMuteButton\(Sfx\.toggleMute\(\)\)/);
  assert.doesNotMatch(UI, /\$\('kills'\)\.textContent/);
  assert.doesNotMatch(UI, /\$\('goldhud'\)\.textContent/);
  assert.doesNotMatch(UI, /btn\.textContent = endlessOn/);
});

test('canvas health and shield bars use illustrated tokens without changing pixel colors', () => {
  for (const token of ['--art-ink', '--art-spirit-light', '--art-danger', '--art-crystal', '--art-summoner-3']) {
    assert.match(GAME, new RegExp(token), token);
  }
  assert.match(GAME, /function illustratedHudPalette\(\)/);
  assert.match(GAME, /root\.dataset\.artMode !== 'illustrated' \|\| root\.dataset\.artState !== 'ready'/);
  assert.match(GAME, /function drawHUDPlaqueBar\([\s\S]*?ctx\.strokeStyle = palette\.ink/);
  assert.match(GAME, /if \(!hudPalette \|\| !drawHUDPlaqueBar\([\s\S]*?ctx\.fillStyle = '#300'/);
  assert.match(GAME, /hudPalette \? hudPalette\.shield : '#7de4ff'/);
  assert.match(GAME, /: \(playerHpRatio > 0\.35 \? '#5dde5d' : '#ff5050'\)/);
});
