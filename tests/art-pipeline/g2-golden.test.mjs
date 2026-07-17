import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import nodeTest from 'node:test';

// 慢测门控：本文件校验整份墓地成熟期字节并复制完整运行时目录（约 30s），
// 默认跳过；SLOW=1 时正常运行。
const SLOW = !!process.env.SLOW;
const test = SLOW ? nodeTest : nodeTest.skip;

import {
  G2_GOLDEN,
  verifyG2,
} from '../../scripts/art-pipeline/coordinator.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const GOLDEN_RUNTIME = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard');
const GOLDEN_PACK = path.join(ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');
const GOLDEN_MANIFEST = path.join(ROOT, 'assets/illustrated-outline/manifest.v2.json');

test('Given the checked-in graveyard maturity bytes, when verified, then commit, inventory, hashes, Manifest, and exception are explicit', () => {
  const report = verifyG2();
  assert.equal(report.ok, true);
  assert.equal(report.commit, G2_GOLDEN.commit);
  assert.deepEqual(report.inventory, { configuredFrames: 492, runtimeFrames: 501, productionAtlases: 32 });
  assert.equal(report.rgba.sha256, G2_GOLDEN.rgbaSha256);
  assert.equal(report.manifest.ok, true);
  assert.equal(report.compatibilityException?.id, 'graveyard-maturity-approved-budget-v1');
});

test('Given one byte of graveyard runtime drift, when verified, then the maturity golden check fails', (t) => {
  const runtime = fs.mkdtempSync(path.join(os.tmpdir(), 'g2-byte-drift-'));
  t.after(() => fs.rmSync(runtime, { recursive: true, force: true }));
  fs.cpSync(GOLDEN_RUNTIME, runtime, { recursive: true });
  fs.appendFileSync(path.join(runtime, 'frames/player-default/idle-0.png'), Buffer.from([0]));

  assert.throws(
    () => verifyG2({ runtimeRoot: runtime, packPath: GOLDEN_PACK, manifestPath: GOLDEN_MANIFEST }),
    (error) => error.code === 'G2_BYTE_DRIFT',
  );
});
