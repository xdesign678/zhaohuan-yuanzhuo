import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'js/art-frame-cache.js'), 'utf8');

test('illustrated frame cache downsizes each atlas rect only once', () => {
  let rasterizations = 0;
  const context = {
    document: {
      createElement() {
        return {
          width: 0, height: 0,
          getContext: () => ({
            imageSmoothingEnabled: false,
            imageSmoothingQuality: 'low',
            drawImage() { rasterizations += 1; },
          }),
        };
      },
    },
  };
  context.window = context;
  vm.runInNewContext(SOURCE, context);
  const rect = { x: 0, y: 0, width: 256, height: 256 };
  const first = context.IllustratedFrameCache.get('player|idle|0', {}, rect, 44, 44);
  const second = context.IllustratedFrameCache.get('player|idle|0', {}, rect, 44, 44);
  assert.equal(first, second);
  assert.equal(rasterizations, 1);
  context.IllustratedFrameCache.clear();
  context.IllustratedFrameCache.get('player|idle|0', {}, rect, 44, 44);
  assert.equal(rasterizations, 2);
});
