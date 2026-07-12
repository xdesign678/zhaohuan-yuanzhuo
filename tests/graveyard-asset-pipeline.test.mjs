import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: ROOT,
    encoding: 'utf8',
    ...options,
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  return result.stdout.trim();
}

test('graveyard source sheets become isolated cells and a production pack', () => {
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-assets-'));

  run(process.execPath, [
    'scripts/process-graveyard-assets.mjs',
    '--output-root', outputRoot,
  ]);

  const report = JSON.parse(fs.readFileSync(path.join(outputRoot, 'pipeline-report.json'), 'utf8'));
  assert.equal(report.version, 1);
  assert.deepEqual(report.normalizedSheetSize, [1024, 1024]);
  assert.equal(report.chromaProcessor, 'auto-border-soft-matte-despill-edge-contract-1');
  assert.equal(report.sheets.length, 7);

  for (const sheet of report.sheets) {
    const expectedCells = ['boss-specials', 'drops'].includes(sheet.id) ? 8 : 16;
    assert.equal(sheet.cells.length, expectedCells);
    assert.equal(sheet.majorComponentCount, expectedCells);
    assert.match(sheet.sourceSha256, /^[a-f0-9]{64}$/);

    for (const cell of sheet.cells) {
      assert.deepEqual(cell.canvas, [256, 256]);
      assert.ok(cell.content.width <= 224 && cell.content.height <= 224);
      const framePath = path.join(outputRoot, cell.file);
      assert.equal(run('identify', ['-format', '%wx%h', framePath]), '256x256');

      const [offsetX, offsetY, width, height] = run('convert', [
        framePath, '-alpha', 'extract', '-trim', '-format', '%X %Y %w %h', 'info:',
      ]).split(/\s+/).map(Number);
      assert.ok(offsetX >= 12 && offsetY >= 12, `${cell.id} starts inside the safe border`);
      assert.ok(offsetX + width <= 244, `${cell.id} ends before the right safe border`);
      assert.ok(offsetY + height <= 244, `${cell.id} ends before the bottom safe border`);
    }
  }

  const packPath = path.join(outputRoot, 'graveyard.v2.json');
  run(process.execPath, [
    'scripts/build-graveyard-pack.mjs',
    '--asset-root', outputRoot,
    '--runtime-root', outputRoot,
    '--pack-out', packPath,
  ]);
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  assert.equal(pack.releaseStatus, 'production');
  assert.equal(Object.keys(pack.atlases).length, 9);
  assert.equal(pack.animations.length, 100);
  assert.ok(pack.animations.every((animation) => animation.productionReady));
  assert.equal(pack.animations.find((item) => item.entity === 'enemy:boss' && item.action === 'attack').frames.length, 2);
  assert.equal(pack.animations.find((item) => item.entity === 'enemy:boss' && item.action === 'death').frames.length, 2);
});
