import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const GAME = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');

function between(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

const PERF_SOURCE = between(GAME, 'function renderPerfStage()', 'function plv(');
const FOG_SOURCE = between(GAME, 'const ATMOSPHERE_FOG_SCALE', '// 光洞贴图');
const ATMOSPHERE_SOURCE = between(GAME, 'let VignetteTex = null', '// P3-7/P4.1');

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
        globalAlpha: this.globalAlpha,
        globalCompositeOperation: this.globalCompositeOperation,
        imageSmoothingEnabled: this.imageSmoothingEnabled,
      });
    },
    restore() {
      Object.assign(this, stack.pop());
    },
    setTransform(...args) {
      events.push({ kind: 'setTransform', args });
    },
    drawImage(image, ...args) {
      events.push({
        kind: 'drawImage', image, args,
        alpha: this.globalAlpha,
        composite: this.globalCompositeOperation,
      });
    },
    clearRect() {
      events.push({ kind: 'clearRect' });
    },
    fillRect() {
      events.push({ kind: 'fillRect', composite: this.globalCompositeOperation });
    },
    createRadialGradient() {
      return { addColorStop() {} };
    },
  };
}

function lightHoleCount(perfStage) {
  const canvases = [];
  const context = {
    console,
    VW: 390,
    VH: 844,
    DPR: 1,
    GroundTheme: { grade: '#665533', night: '#04081a', nightBase: 0.1, nightGain: 0.15 },
    BALANCE: { p6: { readability: { enemyPartThresh: 300 } } },
    G: {
      stageKey: 'graveyard', time: 120, perf: { stage: perfStage }, enemies: [],
      camera: { zoom: 1, x: 0, y: 0 }, player: null, terrains: [],
      flames: Array.from({ length: 80 }, (_, index) => ({ x: index, y: index })),
      projectiles: [], effects: [], items: [], merchant: null,
    },
    IllustratedArt: { status: () => ({ mode: 'illustrated', state: 'ready' }) },
    ctx: fakeContext(),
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
  vm.runInNewContext(`${PERF_SOURCE}\n${ATMOSPHERE_SOURCE}`, context);
  context.renderAtmosphere();
  const lightCanvas = canvases.find(canvas => canvas.events.some(event => event.kind === 'clearRect'));
  return lightCanvas.events.filter(event => event.kind === 'drawImage'
    && event.composite === 'destination-out').length;
}

function fogHarness({ mode = 'illustrated', state = 'ready', stageKey = 'graveyard', perfStage = 0 } = {}) {
  const canvases = [];
  const events = [];
  const status = { mode, state };
  const context = {
    console,
    VW: 390,
    VH: 844,
    DPR: 2,
    BALANCE: { p6: { readability: { enemyPartThresh: 300 } } },
    G: { stageKey, time: 120, perf: { stage: perfStage }, enemies: [] },
    IllustratedArt: { status: () => status },
    ctx: fakeContext(events),
    document: {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        const canvas = { width: 0, height: 0 };
        canvas.context = fakeContext();
        canvas.getContext = type => {
          assert.equal(type, '2d');
          return canvas.context;
        };
        canvases.push(canvas);
        return canvas;
      },
    },
  };
  vm.runInNewContext(`${PERF_SOURCE}\n${FOG_SOURCE}`, context);
  return { canvases, context, events, status };
}

test('P5 fog is isolated to illustrated-ready graveyard and disabled at render stage 2+', () => {
  for (const setup of [
    { state: 'loading' },
    { state: 'failed' },
    { mode: 'pixel', state: 'pixel' },
    { stageKey: 'forest' },
    { perfStage: 2 },
    { perfStage: 3 },
  ]) {
    const harness = fogHarness(setup);
    harness.context.renderAtmosphereFog();
    assert.equal(harness.canvases.length, 0, `must not allocate fog cache for ${JSON.stringify(setup)}`);
    assert.equal(harness.events.filter(event => event.kind === 'drawImage').length, 0);
  }

  const ready = fogHarness();
  ready.context.renderAtmosphereFog();
  const draws = ready.events.filter(event => event.kind === 'drawImage');
  assert.equal(ready.canvases.length, 2);
  assert.equal(draws.length, 2);
  assert.deepEqual(draws.map(draw => draw.alpha), [0.045, 0.032]);
  assert.deepEqual(draws.map(draw => draw.composite), ['multiply', 'soft-light']);
});

test('P5 fog uses deterministic low-resolution caches and rebuilds safely on resize', () => {
  const harness = fogHarness();
  harness.context.renderAtmosphereFog();
  assert.deepEqual(harness.canvases.map(canvas => [canvas.width, canvas.height]), [[49, 106], [49, 106]]);

  harness.context.renderAtmosphereFog();
  assert.equal(harness.canvases.length, 2, 'same viewport reuses both cached layers');

  harness.context.VW = 768;
  harness.context.VH = 900;
  harness.context.renderAtmosphereFog();
  assert.deepEqual(harness.canvases.slice(2).map(canvas => [canvas.width, canvas.height]), [[96, 113], [96, 113]]);

  harness.context.renderAtmosphereFog();
  assert.equal(harness.canvases.length, 4, 'resized viewport cache is reused after one rebuild');
  const lastDraw = harness.events.filter(event => event.kind === 'drawImage').at(-1);
  assert.equal(lastDraw.args[2], 832);
  assert.equal(lastDraw.args[3], 964);
});

test('P5 atmosphere keeps DESIGN values, light-hole limits, RNG isolation, and danger ordering', () => {
  const atmosphere = between(GAME, 'function renderAtmosphere()', '// P3-7/P4.1');
  assert.match(atmosphere, /ctx\.globalAlpha = illustratedGraveyard \? 0\.12 : 0\.22/);
  assert.match(atmosphere, /atmosphereDarkness\(\) \* \(illustratedGraveyard \? 0\.72 : 1\)/);
  assert.match(atmosphere, /drawVignette\(illustratedGraveyard \? 0\.20 : 0\.30\)/);
  assert.match(atmosphere, /const maxSmall = stage >= 2 \? 12 : 48/);
  assert.equal(lightHoleCount(0), 48);
  assert.equal(lightHoleCount(1), 48);
  assert.equal(lightHoleCount(2), 12);
  assert.doesNotMatch(atmosphere, /renderAtmosphereFog\(/, 'screen post-processing must not cover danger warnings with fog');
  assert.doesNotMatch(FOG_SOURCE, /Math\.random|\brand\s*\(/);
  assert.doesNotMatch(FOG_SOURCE, /G\.[A-Za-z_$][\w$]*\s*=(?!=)/);

  const frame = between(GAME, 'function renderFrame(alpha = 1)', 'function drawJoystick(');
  const fogIndex = frame.indexOf('renderAtmosphereFog();');
  const dangerIndex = frame.indexOf('// Boss 技能预警 & 精英爆炸词缀预警');
  assert.notEqual(fogIndex, -1);
  assert.notEqual(dangerIndex, -1);
  assert.ok(fogIndex < dangerIndex, 'fog must render below danger telegraphs');
});
