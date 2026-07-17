import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { GAME_SOURCE } from './helpers/sources.mjs';
const UI_SOURCE = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
const MAIN_SOURCE = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const INDEX_SOURCE = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const MANIFEST = JSON.parse(fs.readFileSync(new URL('../manifest.json', import.meta.url), 'utf8'));
const SERVICE_WORKER_SOURCE = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

function fakeContext(events = []) {
  const stack = [];
  return {
    events,
    fillStyle: '',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    imageSmoothingEnabled: false,
    save() {
      stack.push({
        fillStyle: this.fillStyle,
        globalAlpha: this.globalAlpha,
        globalCompositeOperation: this.globalCompositeOperation,
        imageSmoothingEnabled: this.imageSmoothingEnabled,
      });
    },
    restore() {
      Object.assign(this, stack.pop());
    },
    clearRect() {
      events.push({ kind: 'clearRect' });
    },
    fillRect(x, y, width, height) {
      events.push({
        kind: 'fillRect', x, y, width, height,
        alpha: this.globalAlpha,
        composite: this.globalCompositeOperation,
        style: this.fillStyle,
      });
    },
    drawImage(image, ...args) {
      events.push({
        kind: 'drawImage', image, args,
        alpha: this.globalAlpha,
        composite: this.globalCompositeOperation,
      });
    },
    createRadialGradient() {
      const gradient = {
        stops: [],
        addColorStop(offset, color) {
          this.stops.push({ offset, color });
        },
      };
      events.push({ kind: 'gradient', gradient });
      return gradient;
    },
  };
}

function atmosphereHarness() {
  const canvases = [];
  const mainEvents = [];
  const status = { mode: 'illustrated', state: 'ready' };
  const context = {
    console,
    VW: 390,
    VH: 844,
    GroundTheme: { grade: '#665533', night: '#04081a', nightBase: 0.1, nightGain: 0.15 },
    BALANCE: { p6: { readability: { enemyPartThresh: 300 } } },
    G: {
      stageKey: 'graveyard',
      perf: { stage: 0 },
      enemies: [],
      time: 0,
      camera: { zoom: 1, x: 0, y: 0 },
      player: null,
      terrains: [],
      flames: [],
      projectiles: [],
      effects: [],
      items: [],
      merchant: null,
    },
    IllustratedArt: { status: () => status },
    ctx: fakeContext(mainEvents),
    document: {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        const canvas = { width: 0, height: 0, events: [] };
        canvas.context = fakeContext(canvas.events);
        canvas.getContext = type => {
          assert.equal(type, '2d');
          return canvas.context;
        };
        canvases.push(canvas);
        return canvas;
      },
    },
  };
  vm.runInNewContext([
    sourceBetween(GAME_SOURCE, 'function renderPerfStage()', 'function plv('),
    sourceBetween(GAME_SOURCE, 'let VignetteTex = null', 'function drawReaper('),
  ].join('\n'), context);
  return { canvases, context, mainEvents, status };
}

function vignetteEdgeAlphas(canvases) {
  return canvases.flatMap(canvas => canvas.events)
    .filter(event => event.kind === 'gradient')
    .flatMap(event => event.gradient.stops)
    .filter(stop => stop.offset === 1 && /^rgba\(0,0,0,/.test(stop.color))
    .map(stop => Number(stop.color.match(/,([0-9.]+)\)$/)[1]));
}

test('illustrated-ready graveyard applies the isolated atmosphere contract', () => {
  // Given: the real atmosphere implementation running against an observable Canvas harness.
  const harness = atmosphereHarness();

  // When: illustrated-ready graveyard is rendered, then the same-size fallback states are rendered.
  harness.context.renderAtmosphere();
  const illustratedEventCount = harness.mainEvents.length;
  harness.status.state = 'loading';
  harness.context.renderAtmosphere();
  harness.status.state = 'failed';
  harness.context.renderAtmosphere();
  harness.status.mode = 'pixel';
  harness.status.state = 'pixel';
  harness.context.renderAtmosphere();
  harness.status.mode = 'illustrated';
  harness.status.state = 'ready';
  harness.context.G.stageKey = 'forest';
  harness.context.renderAtmosphere();

  // Then: ready uses 0.12 / 0.72 / 0.20 with no second edge pass; all fallbacks retain 0.22 / 1 / 0.30.
  const illustratedEvents = harness.mainEvents.slice(0, illustratedEventCount);
  const grade = illustratedEvents.find(event => event.kind === 'fillRect' && event.composite === 'soft-light');
  assert.equal(grade.alpha, 0.12);
  const lightCanvas = harness.canvases.find(canvas => canvas.events.some(event => event.kind === 'clearRect'));
  const darkness = lightCanvas.events.find(event => event.kind === 'fillRect' && event.style === '#04081a');
  assert.equal(darkness.alpha, 0.1 * 0.72);
  const lightDrawIndex = illustratedEvents.findIndex(event => event.kind === 'drawImage' && event.image === lightCanvas);
  assert.equal(
    illustratedEvents.slice(lightDrawIndex + 1).filter(event => event.kind === 'fillRect').length,
    0,
    'illustrated vignette must not be compounded by another full-screen/radial fill',
  );
  assert.deepEqual(vignetteEdgeAlphas(harness.canvases), [0.2, 0.3]);

  const fallbackGrades = harness.mainEvents
    .filter(event => event.kind === 'fillRect' && event.composite === 'soft-light')
    .slice(1);
  assert.deepEqual(fallbackGrades.map(event => event.alpha), [0.22, 0.22, 0.22, 0.22]);
  const fallbackDarkness = lightCanvas.events
    .filter(event => event.kind === 'fillRect' && event.style === '#04081a')
    .slice(1);
  assert.deepEqual(fallbackDarkness.map(event => event.alpha), [0.1, 0.1, 0.1, 0.1]);
});

test('dense battle raises only the visual render stage while ordinary play follows PerfScaler', () => {
  const context = {
    BALANCE: { p6: { readability: { enemyPartThresh: 300 } } },
    G: { perf: { stage: 0 }, enemies: [] },
  };
  vm.runInNewContext(
    sourceBetween(GAME_SOURCE, 'function renderPerfStage()', 'function plv('),
    context,
  );

  assert.equal(context.renderPerfStage(), 0);
  context.G.perf.stage = 2;
  assert.equal(context.renderPerfStage(), 2);
  context.G.perf.stage = 0;
  context.G.enemies = Array.from({ length: 300 });
  assert.equal(context.renderPerfStage(), 0);
  context.G.enemies.push({});
  assert.equal(context.renderPerfStage(), 3);
  assert.equal(context.G.perf.stage, 0, 'visual LOD must not mutate the PerfScaler stage');
});

test('summon UI icons switch immediately while illustrated art loads and fall back on failure', () => {
  // Given: the real spriteURL body with one illustrated summon and a tracing pixel fallback.
  const start = UI_SOURCE.indexOf('  const pixelSpriteURL');
  const end = UI_SOURCE.indexOf('\n\n  const SUMMON_COLORS', start);
  assert.notEqual(start, -1);
  assert.notEqual(end, -1);
  const dataset = { artMode: 'illustrated', artState: 'ready' };
  const calls = [];
  const context = {
    SUMMON_DEFS: { skeleton: { icon: 'skel', evoIcon: 'skel_evo', evoBIcon: 'skel_evo_b' } },
    document: { documentElement: { dataset } },
    window: { spriteURL: (name, px) => { calls.push([name, px]); return `pixel:${name}:${px}`; } },
  };
  vm.runInNewContext(`(function () {${UI_SOURCE.slice(start, end)}\nthis.spriteURLUnderTest = spriteURL; }).call(globalThis);`, context);

  // When: the icon URL is requested across ready, loading, failed, and pixel modes.
  const results = [];
  results.push(context.spriteURLUnderTest('skel', 44));
  dataset.artState = 'loading';
  results.push(context.spriteURLUnderTest('skel', 45));
  dataset.artState = 'failed';
  results.push(context.spriteURLUnderTest('skel', 46));
  dataset.artMode = 'pixel';
  dataset.artState = 'pixel';
  results.push(context.spriteURLUnderTest('skel', 47));
  dataset.artMode = 'illustrated';
  dataset.artState = 'ready';
  results.push(context.spriteURLUnderTest('coin', 18));
  results.push(context.spriteURLUnderTest('zombie', 34));

  // Then: illustrated loading is immediately visible, while failure safely returns to pixels.
  assert.deepEqual(results, [
    'assets/illustrated-outline/runtime/graveyard/ui/summons/skeleton.webp',
    'assets/illustrated-outline/runtime/graveyard/ui/summons/skeleton.webp',
    'pixel:skel:46',
    'pixel:skel:47',
    'pixel:coin:18',
    'assets/illustrated-outline/runtime/graveyard/frames/enemy-zombie/idle-0.png',
  ]);
  assert.deepEqual(calls, [['skel', 46], ['skel', 47], ['coin', 18]]);
});

test('illustrated startup refreshes the visible menu and PWA keeps the art mode', () => {
  assert.match(INDEX_SOURCE, /id="artmodebadge"[^>]*aria-live="polite"/);
  assert.match(UI_SOURCE, /function refreshArtAssets\(\)/);
  assert.match(UI_SOURCE, /return \{ init, refreshArtAssets,/);
  assert.match(MAIN_SOURCE, /Promise\.resolve\(illustratedStart\)\.then\(\(\) => UI\.refreshArtAssets\(\)\)/);
  assert.equal(MANIFEST.start_url, './?art=illustrated');
  // 版本号由 scripts/bump-sw-version.mjs 递增，这里只锁定格式，不锁死具体数字
  assert.match(SERVICE_WORKER_SOURCE, /const CACHE = 'ss-v\d+';/);
});
