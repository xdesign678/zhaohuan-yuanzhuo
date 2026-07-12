import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import { compareCandidateTrees, normalizePngMetadata, rgbaPixelDigest } from '../../scripts/art-pipeline/coordinator.mjs';
import { buildGraveyardAssets } from '../../scripts/art-pipeline/graveyard-build.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const GOLDEN_RUNTIME = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard');
const GOLDEN_PACK = path.join(ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');
const SOURCE = path.join(ROOT, 'assets/illustrated-outline/source-sheets/graveyard');

function mutatePng(file) {
  const result = spawnSync('convert', [file, '-fill', 'rgba(255,0,0,0.02)', '-draw', 'point 620,620', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}

test('Given the seven source sheets, when built fresh and incrementally, then G2 bytes and dependency invalidation are exact', { timeout: 420_000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-incremental-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const targetRoot = path.join(root, 'target');
  const cacheRoot = path.join(root, 'cache');
  const normalizedGolden = path.join(root, 'normalized-golden');
  fs.cpSync(GOLDEN_RUNTIME, normalizedGolden, { recursive: true });
  normalizePngMetadata(normalizedGolden);

  const fresh = await buildGraveyardAssets({ mode: 'fresh', targetRoot, cacheRoot });
  assert.deepEqual(fresh.built, [
    'sheet-boss-specials',
    'sheet-death-actions',
    'sheet-drops',
    'sheet-enemies-a-actions',
    'sheet-enemies-b-actions',
    'sheet-enemies-c-actions',
    'sheet-heroes-actions',
    'assemble-graveyard',
  ]);
  assert.deepEqual(compareCandidateTrees(normalizedGolden, fresh.runtimeRoot), {
    ok: true, equal: true, missing: [], extra: [], changed: [],
  });
  assert.deepEqual(fs.readFileSync(fresh.packPath), fs.readFileSync(GOLDEN_PACK));
  assert.equal(rgbaPixelDigest(fresh.runtimeRoot).sha256, rgbaPixelDigest(GOLDEN_RUNTIME).sha256);
  assert.equal(fs.existsSync(path.join(targetRoot, '.pipeline')), false);

  const unchanged = await buildGraveyardAssets({ mode: 'incremental', targetRoot, cacheRoot });
  assert.deepEqual(unchanged.built, []);
  assert.equal(unchanged.cacheHits.length, 8);
  assert.equal(unchanged.rootHash, fresh.rootHash);

  const copiedSource = path.join(root, 'source');
  fs.cpSync(SOURCE, copiedSource, { recursive: true });
  mutatePng(path.join(copiedSource, 'heroes-actions-4x4.png'));
  const changed = await buildGraveyardAssets({ mode: 'incremental', sourceRoot: copiedSource, targetRoot, cacheRoot });
  assert.deepEqual(changed.built, ['sheet-heroes-actions', 'assemble-graveyard']);
  assert.deepEqual(changed.cacheHits, [
    'sheet-boss-specials',
    'sheet-death-actions',
    'sheet-drops',
    'sheet-enemies-a-actions',
    'sheet-enemies-b-actions',
    'sheet-enemies-c-actions',
  ]);

  fs.copyFileSync(path.join(SOURCE, 'heroes-actions-4x4.png'), path.join(copiedSource, 'heroes-actions-4x4.png'));
  const restored = await buildGraveyardAssets({ mode: 'incremental', sourceRoot: copiedSource, targetRoot, cacheRoot });
  assert.deepEqual(restored.built, []);
  assert.equal(restored.rootHash, fresh.rootHash);
  assert.deepEqual(compareCandidateTrees(normalizedGolden, restored.runtimeRoot), {
    ok: true, equal: true, missing: [], extra: [], changed: [],
  });

  const reversed = await buildGraveyardAssets({
    mode: 'incremental',
    sourceRoot: copiedSource,
    targetRoot,
    cacheRoot,
    reverseJobs: true,
  });
  assert.deepEqual(reversed.built, []);
  assert.deepEqual(reversed.cacheKeys, restored.cacheKeys);
  assert.equal(reversed.rootHash, fresh.rootHash);
});
