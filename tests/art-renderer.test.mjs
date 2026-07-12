import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'js/art-renderer.js'), 'utf8');

function fixturePack() {
  return {
    releaseStatus: 'production',
    pack: { stage: 'graveyard' },
    atlases: {
      'graveyard-test': { src: 'runtime/graveyard/atlases/test.webp' },
    },
    animations: [{
      entity: 'player:default', action: 'idle', productionReady: true,
      frames: [{ frame: 0, duration: 1000, anchor: { x: 0.5, y: 0.9375 }, atlas: 'graveyard-test', rect: { x: 0, y: 0, width: 256, height: 256 } }],
    }],
  };
}

function loadRenderer(search, fetchImpl, options = {}) {
  const requests = [];
  class FakeImage {
    set src(value) { this._src = value; requests.push(value); }
    get src() { return this._src; }
    decode() { return Promise.resolve(); }
  }
  const context = {
    URLSearchParams,
    performance: { now: () => 0 },
    location: { search },
    Image: FakeImage,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    dispatchEvent() {},
    document: options.document,
    IllustratedFrameCache: options.frameCache,
    fetch: async (url) => {
      requests.push(url);
      return fetchImpl(url);
    },
  };
  context.window = context;
  vm.runInNewContext(SOURCE, context);
  return { renderer: context.IllustratedArt, requests };
}

test('pixel mode performs no illustrated asset requests', async () => {
  const { renderer, requests } = loadRenderer('?art=pixel', () => { throw new Error('must not fetch'); });
  assert.equal(renderer.mode, 'pixel');
  assert.equal(await renderer.start(), false);
  assert.deepEqual(requests, []);
});

test('illustrated mode loads a ready pack and draws a production frame', async () => {
  const pack = fixturePack();
  const { renderer, requests } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }));
  assert.equal(await renderer.start(), true);
  assert.equal(renderer.status().state, 'ready');
  assert.equal(requests.length, 3);

  const calls = [];
  const ctx = {
    imageSmoothingEnabled: false,
    save() { calls.push('save'); }, restore() { calls.push('restore'); },
    translate() {}, scale() {},
    drawImage(...args) { calls.push(args); },
    globalAlpha: 1,
  };
  assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);
  assert.equal(calls.filter(Array.isArray).length, 1);
});

test('manifest failure leaves the renderer in safe pixel fallback state', async () => {
  const { renderer } = loadRenderer('?art=illustrated', async () => ({ ok: false, status: 503 }));
  assert.equal(await renderer.start(), false);
  assert.equal(renderer.status().state, 'failed');
  assert.equal(renderer.draw({}), false);
});

test('illustrated renderer requests the final physical footprint from getTransform', async () => {
  const pack = fixturePack();
  const cacheRequests = [];
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), {
    frameCache: {
      get(...args) { cacheRequests.push(args); return { width: args[3], height: args[4] }; },
      clear() {},
    },
  });
  assert.equal(await renderer.start(), true);

  const ctx = {
    imageSmoothingEnabled: false,
    save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
    getTransform() { return { a: 2.8125, b: 0, c: 0, d: 2 }; },
    globalAlpha: 1,
  };
  assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);
  assert.equal(cacheRequests.length, 1);
  assert.equal(cacheRequests[0][3], 124);
  assert.equal(cacheRequests[0][4], 88);
});

test('illustrated renderer publishes DOM loading before ready and failed after error', async () => {
  const pack = fixturePack();
  const pixelRoot = { dataset: {} };
  const readyRoot = { dataset: {} };
  const failedRoot = { dataset: {} };
  const pixel = loadRenderer('?art=pixel', () => { throw new Error('must not fetch'); }, {
    document: { documentElement: pixelRoot },
  });
  let resolveManifest;
  const ready = loadRenderer('?art=illustrated', (url) => {
    if (url.endsWith('manifest.v2.json')) {
      return new Promise((resolve) => { resolveManifest = resolve; });
    }
    return { ok: true, json: async () => pack };
  }, { document: { documentElement: readyRoot } });
  const failed = loadRenderer('?art=illustrated', async () => ({ ok: false, status: 503 }), {
    document: { documentElement: failedRoot },
  });
  const pixelStart = pixel.renderer.start();
  const readyStart = ready.renderer.start();
  const loading = { ...readyRoot.dataset };
  resolveManifest({
    ok: true,
    json: async () => ({ packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }),
  });
  await Promise.all([pixelStart, readyStart, failed.renderer.start()]);

  assert.deepEqual(
    {
      pixel: { ...pixelRoot.dataset },
      loading,
      ready: { ...readyRoot.dataset },
      failed: { ...failedRoot.dataset },
    },
    {
      pixel: { artMode: 'pixel', artState: 'pixel' },
      loading: { artMode: 'illustrated', artState: 'loading' },
      ready: { artMode: 'illustrated', artState: 'ready' },
      failed: { artMode: 'illustrated', artState: 'failed' },
    },
  );
});

test('illustrated renderer safely draws the atlas when getTransform is missing', async () => {
  const pack = fixturePack();
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), {
    frameCache: {
      get() { throw new Error('cache must be bypassed without a canvas transform'); },
      clear() {},
    },
  });
  assert.equal(await renderer.start(), true);

  const drawCalls = [];
  const ctx = {
    imageSmoothingEnabled: false,
    save() {}, restore() {}, translate() {}, scale() {},
    drawImage(...args) { drawCalls.push(args); },
    globalAlpha: 1,
  };
  assert.doesNotThrow(() => {
    assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);
  });
  assert.equal(drawCalls.length, 1);
  assert.equal(drawCalls[0].length, 9);
});
