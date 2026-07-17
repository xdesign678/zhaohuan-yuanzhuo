import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import nodeTest from 'node:test';

// 慢测门控：本文件全量重建 282MB 墓地图集（fresh + incremental，timeout 3600000），
// 默认跳过；SLOW=1 时正常运行。
const SLOW = !!process.env.SLOW;
const test = SLOW ? nodeTest : nodeTest.skip;

import { compareCandidateTrees } from '../../scripts/art-pipeline/coordinator.mjs';
import { buildGraveyardAssets } from '../../scripts/art-pipeline/graveyard-build.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const SOURCE = path.join(ROOT, 'assets/illustrated-outline/source-sheets/graveyard');
const SOURCE_MANIFEST = JSON.parse(fs.readFileSync(path.join(SOURCE, 'source-manifest.json'), 'utf8'));
const SHEET_JOB_IDS = SOURCE_MANIFEST.sheets.map(({ id }) => `sheet-${id}`).sort();

function mutatePng(file) {
  const result = spawnSync('convert', [file, '-fill', 'rgba(255,0,0,0.02)', '-draw', 'point 620,620', file], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}

test(`Given the ${SHEET_JOB_IDS.length} source sheets, when built fresh and incrementally, then source-build bytes and dependency invalidation are exact`, { timeout: 3_600_000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-incremental-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const targetRoot = path.join(root, 'target');
  const cacheRoot = path.join(root, 'cache');
  const freshSnapshot = path.join(root, 'fresh-runtime');
  const freshPack = path.join(root, 'fresh-pack.json');

  const fresh = await buildGraveyardAssets({ mode: 'fresh', targetRoot, cacheRoot });
  assert.deepEqual(fresh.built, [...SHEET_JOB_IDS, 'assemble-graveyard']);
  fs.cpSync(fresh.runtimeRoot, freshSnapshot, { recursive: true });
  fs.copyFileSync(fresh.packPath, freshPack);
  const freshReport = JSON.parse(fs.readFileSync(path.join(fresh.runtimeRoot, 'pipeline-report.json'), 'utf8'));
  const freshPackJson = JSON.parse(fs.readFileSync(fresh.packPath, 'utf8'));
  assert.equal(freshReport.sheets.length, SOURCE_MANIFEST.sheets.length);
  assert.equal(freshPackJson.animations.reduce((sum, animation) => sum
    + animation.frames.filter(({ atlas }) => atlas.startsWith('graveyard-')).length, 0), 492);
  assert.equal(fs.existsSync(path.join(targetRoot, '.pipeline')), false);

  const unchanged = await buildGraveyardAssets({ mode: 'incremental', targetRoot, cacheRoot });
  assert.deepEqual(unchanged.built, []);
  assert.equal(unchanged.cacheHits.length, SHEET_JOB_IDS.length + 1);
  assert.equal(unchanged.rootHash, fresh.rootHash);

  const copiedSource = path.join(root, 'source');
  fs.cpSync(SOURCE, copiedSource, { recursive: true });
  mutatePng(path.join(copiedSource, 'heroes-actions-4x4.png'));
  const changed = await buildGraveyardAssets({ mode: 'incremental', sourceRoot: copiedSource, targetRoot, cacheRoot });
  assert.deepEqual(changed.built, ['sheet-heroes-actions', 'assemble-graveyard']);
  assert.deepEqual(changed.cacheHits, SHEET_JOB_IDS.filter((id) => id !== 'sheet-heroes-actions'));

  fs.copyFileSync(path.join(SOURCE, 'heroes-actions-4x4.png'), path.join(copiedSource, 'heroes-actions-4x4.png'));
  const restored = await buildGraveyardAssets({ mode: 'incremental', sourceRoot: copiedSource, targetRoot, cacheRoot });
  assert.deepEqual(restored.built, []);
  assert.equal(restored.rootHash, fresh.rootHash);
  assert.deepEqual(compareCandidateTrees(freshSnapshot, restored.runtimeRoot), {
    ok: true, equal: true, missing: [], extra: [], changed: [],
  });
  assert.deepEqual(fs.readFileSync(restored.packPath), fs.readFileSync(freshPack));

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
