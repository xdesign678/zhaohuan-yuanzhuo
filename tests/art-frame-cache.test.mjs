import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'js/art-frame-cache.js'), 'utf8');

function loadCache() {
  let rasterizations = 0;
  class FakeOffscreenCanvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
    }

    getContext() {
      return {
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        drawImage() { rasterizations += 1; },
      };
    }
  }
  const context = {
    OffscreenCanvas: FakeOffscreenCanvas,
  };
  context.window = context;
  vm.runInNewContext(SOURCE, context);
  return {
    cache: context.IllustratedFrameCache,
    rasterizations: () => rasterizations,
  };
}

test('illustrated frame cache downsizes each atlas rect only once', () => {
  const { cache, rasterizations } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  const first = cache.get('player|idle|0', {}, rect, 44, 44);
  const second = cache.get('player|idle|0', {}, rect, 44, 44);
  assert.equal(first, second);
  assert.equal(rasterizations(), 1);
  cache.clear();
  cache.get('player|idle|0', {}, rect, 44, 44);
  assert.equal(rasterizations(), 2);
});

test('illustrated frame cache keys width and height independently', () => {
  const { cache, rasterizations } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  const square = cache.get('player|idle|0', {}, rect, 40, 40);
  const sameWidth = cache.get('player|idle|0', {}, rect, 40, 80);
  const sameHeight = cache.get('player|idle|0', {}, rect, 80, 40);

  assert.notEqual(square, sameWidth);
  assert.notEqual(square, sameHeight);
  assert.notEqual(sameWidth, sameHeight);
  assert.equal(rasterizations(), 3);
});

test('illustrated frame cache rounds dimensions upward to reusable 8px buckets', () => {
  const { cache, rasterizations } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  const first = cache.get('player|idle|0', {}, rect, 41, 43);
  const second = cache.get('player|idle|0', {}, rect, 48, 47);

  assert.equal(first.width, 48);
  assert.equal(first.height, 48);
  assert.equal(first, second);
  assert.equal(rasterizations(), 1);
});

test('illustrated frame cache caps each target dimension at its source rect', () => {
  const { cache } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 128 };
  const frame = cache.get('floor|idle|0', {}, rect, 600, 300);

  assert.equal(frame.width, 256);
  assert.equal(frame.height, 128);
});

test('illustrated frame cache refreshes hit recency before LRU eviction', () => {
  const { cache, rasterizations } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  for (let index = 0; index < 256; index += 1) {
    cache.get(`frame-${index}`, {}, rect, 8, 8);
  }
  assert.equal(rasterizations(), 256);

  cache.get('frame-0', {}, rect, 8, 8);
  cache.get('frame-256', {}, rect, 8, 8);
  assert.equal(rasterizations(), 257);

  cache.get('frame-0', {}, rect, 8, 8);
  assert.equal(rasterizations(), 257);
  cache.get('frame-1', {}, rect, 8, 8);
  assert.equal(rasterizations(), 258);
});

test('illustrated frame cache clear resets entries and diagnostics', () => {
  const { cache } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  cache.get('player|idle|0', {}, rect, 44, 44);
  cache.get('player|idle|0', {}, rect, 44, 44);
  assert.deepEqual({ ...cache.stats() }, { entries: 1, hits: 1, misses: 1, evictions: 0 });

  cache.clear();
  assert.deepEqual({ ...cache.stats() }, { entries: 0, hits: 0, misses: 0, evictions: 0 });
});

test('illustrated frame cache stats is a detached read-only snapshot', () => {
  const { cache } = loadCache();
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  cache.get('player|idle|0', {}, rect, 44, 44);
  cache.get('player|idle|0', {}, rect, 44, 44);
  const snapshot = cache.stats();

  assert.equal(Object.isFrozen(snapshot), true);
  assert.throws(() => { snapshot.hits = 999; }, TypeError);
  cache.get('player|idle|0', {}, rect, 44, 44);
  assert.deepEqual({ ...snapshot }, { entries: 1, hits: 1, misses: 1, evictions: 0 });
  assert.deepEqual({ ...cache.stats() }, { entries: 1, hits: 2, misses: 1, evictions: 0 });
});
