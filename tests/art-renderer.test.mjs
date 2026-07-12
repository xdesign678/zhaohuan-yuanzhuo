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

function loadRenderer(search, fetchImpl) {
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
