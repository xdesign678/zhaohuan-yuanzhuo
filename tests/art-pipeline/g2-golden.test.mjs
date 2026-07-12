import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';

import {
  compareCandidateTrees,
  normalizePngMetadata,
  rgbaPixelDigest,
  verifyG2,
} from '../../scripts/art-pipeline/coordinator.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const GOLDEN_RUNTIME = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard');
const GOLDEN_PACK = path.join(ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');
const GOLDEN_MANIFEST = path.join(ROOT, 'assets/illustrated-outline/manifest.v2.json');

function run([script, ...args]) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(pathToFileURL(path.join(ROOT, script)), {
      argv: args,
      stdout: true,
      stderr: true,
    });
    let stdout = '';
    let stderr = '';
    worker.stdout.on('data', (chunk) => { stdout += chunk; });
    worker.stderr.on('data', (chunk) => { stderr += chunk; });
    worker.once('error', reject);
    worker.once('exit', (status) => {
      try {
        assert.equal(status, 0, stderr || stdout);
        resolve();
      } catch (error) {
        reject(error);
      }
    });
  });
}

async function rebuild(assetRoot, runtimeRoot, packPath) {
  await run(['scripts/process-graveyard-assets.mjs', '--output-root', runtimeRoot]);
  const normalization = normalizePngMetadata(runtimeRoot);
  await run([
    'scripts/build-graveyard-pack.mjs',
    '--asset-root', assetRoot,
    '--runtime-root', runtimeRoot,
    '--pack-out', packPath,
  ]);
  return normalization;
}

test('Given an empty directory, when G2 is rebuilt fresh and incrementally, then both complete trees equal the fixed golden', { timeout: 420_000 }, async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'g2-golden-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const assetRoot = path.join(root, 'assets/illustrated-outline');
  const runtimeRoot = path.join(assetRoot, 'runtime/graveyard');
  const packPath = path.join(assetRoot, 'packs/graveyard.v2.json');
  const normalizedGolden = path.join(root, 'normalized-golden');
  const freshSnapshot = path.join(root, 'fresh-snapshot');
  fs.cpSync(GOLDEN_RUNTIME, normalizedGolden, { recursive: true });
  normalizePngMetadata(normalizedGolden);

  const freshNormalization = await rebuild(assetRoot, runtimeRoot, packPath);
  assert.deepEqual({ files: freshNormalization.files, changed: freshNormalization.changed }, { files: 96, changed: 96 });
  const freshTree = compareCandidateTrees(normalizedGolden, runtimeRoot);
  assert.deepEqual(freshTree, { ok: true, equal: true, missing: [], extra: [], changed: [] });
  assert.deepEqual(fs.readFileSync(packPath), fs.readFileSync(GOLDEN_PACK));
  assert.equal(rgbaPixelDigest(runtimeRoot).sha256, rgbaPixelDigest(GOLDEN_RUNTIME).sha256);
  fs.cpSync(runtimeRoot, freshSnapshot, { recursive: true });

  const incrementalNormalization = await rebuild(assetRoot, runtimeRoot, packPath);
  assert.deepEqual({ files: incrementalNormalization.files, changed: incrementalNormalization.changed }, { files: 96, changed: 96 });
  const incrementalTree = compareCandidateTrees(freshSnapshot, runtimeRoot);
  assert.deepEqual(incrementalTree, freshTree);
  assert.deepEqual(compareCandidateTrees(normalizedGolden, runtimeRoot), freshTree);
  assert.deepEqual(fs.readFileSync(packPath), fs.readFileSync(GOLDEN_PACK));
});

test('Given the checked-in G2 bytes, when verified, then commit, inventory, hashes, Manifest, and exception are explicit', () => {
  const report = verifyG2();
  assert.equal(report.ok, true);
  assert.equal(report.commit, '69a1ec5a47f141d83972945130444d2a55ac3996');
  assert.deepEqual(report.inventory, { frames: 96, productionAtlases: 7 });
  assert.equal(report.rgba.sha256, 'cb2a7dfa212069e780aa2031c4fa0d3f6441c3291c2ad6ffa0690b8627911ba8');
  assert.equal(report.manifest.ok, true);
  assert.equal(report.compatibilityException?.id, 'g2-approved-budget-v1');
});

test('Given one byte of G2 runtime drift, when verified, then the golden check fails', (t) => {
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'g2-byte-drift-'));
  t.after(() => fs.rmSync(runtime, { recursive: true, force: true }));
  fs.cpSync(GOLDEN_RUNTIME, runtime, { recursive: true });
  fs.appendFileSync(path.join(runtime, 'frames/player-default/idle-0.png'), Buffer.from([0]));

  assert.throws(
    () => verifyG2({ runtimeRoot: runtime, packPath: GOLDEN_PACK, manifestPath: GOLDEN_MANIFEST }),
    (error) => error.code === 'G2_BYTE_DRIFT',
  );
});
