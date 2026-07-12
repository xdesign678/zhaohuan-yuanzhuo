import assert from 'node:assert/strict';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  publishArtRevision,
  treeFingerprint,
} from '../../scripts/art-pipeline/transaction.mjs';

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'art-transaction-'));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const oldDir = path.join(root, 'revisions', 'old');
  await fs.mkdir(oldDir, { recursive: true });
  await fs.writeFile(path.join(oldDir, 'frame.txt'), 'old-frame');
  await fs.writeFile(path.join(oldDir, 'atlas.txt'), 'old-atlas');
  await fs.writeFile(path.join(root, 'current.json'), '{"revision":"old"}\n');
  return root;
}

async function pointer(root) {
  return JSON.parse(await fs.readFile(path.join(root, 'current.json'), 'utf8'));
}

async function revisions(root) {
  return (await fs.readdir(path.join(root, 'revisions'))).sort();
}

function builders(value = 'new') {
  return {
    buildFrames: ({ stagingDir }) => fs.writeFile(path.join(stagingDir, 'frame.txt'), `${value}-frame`),
    buildAtlas: ({ stagingDir }) => fs.writeFile(path.join(stagingDir, 'atlas.txt'), `${value}-atlas`),
  };
}

async function assertOldTreeOnly(root) {
  assert.deepEqual(await pointer(root), { revision: 'old' });
  assert.deepEqual(await revisions(root), ['old']);
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'old', 'frame.txt'), 'utf8'), 'old-frame');
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'old', 'atlas.txt'), 'utf8'), 'old-atlas');
  await assert.rejects(fs.access(path.join(root, '.publish.lock')), { code: 'ENOENT' });
}

for (const failpoint of ['after-frames', 'after-atlas', 'before-pointer']) {
  test(`${failpoint} failure preserves the complete old production tree and cleans staging`, async (t) => {
    const root = await fixture(t);
    await assert.rejects(
      publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders(), failpoint }),
      { code: 'FAILPOINT' },
    );
    await assertOldTreeOnly(root);
  });
}

test('revision rename failure preserves old tree and finally removes staging and lock', async (t) => {
  const root = await fixture(t);
  const rename = async (source, destination, kind) => {
    if (kind === 'revision') {
      const error = new Error('injected rename failure');
      error.code = 'EIO';
      throw error;
    }
    await fs.rename(source, destination);
  };
  await assert.rejects(
    publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders(), rename }),
    { code: 'REVISION_RENAME_FAILED' },
  );
  await assertOldTreeOnly(root);
});

test('pointer rename failure leaves the old pointer and removes the unpublished revision', async (t) => {
  const root = await fixture(t);
  const rename = async (source, destination, kind) => {
    if (kind === 'pointer') {
      const error = new Error('injected pointer rename failure');
      error.code = 'EIO';
      throw error;
    }
    await fs.rename(source, destination);
  };
  await assert.rejects(
    publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders(), rename }),
    { code: 'EIO' },
  );
  await assertOldTreeOnly(root);
  assert.deepEqual((await fs.readdir(root)).sort(), ['current.json', 'revisions']);
});

test('post-rename tree fingerprint detects a changed revision before pointer publish', async (t) => {
  const root = await fixture(t);
  const rename = async (source, destination, kind) => {
    await fs.rename(source, destination);
    if (kind === 'revision') await fs.writeFile(path.join(destination, 'frame.txt'), 'tampered');
  };
  await assert.rejects(
    publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders(), rename }),
    { code: 'TREE_FINGERPRINT_MISMATCH' },
  );
  await assertOldTreeOnly(root);
});

test('successful publish uses an immutable revision and atomically switches JSON pointer', async (t) => {
  const root = await fixture(t);
  const oldFingerprint = await treeFingerprint(path.join(root, 'revisions', 'old'));
  const result = await publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders() });

  assert.deepEqual(await pointer(root), { revision: 'new' });
  assert.deepEqual(await revisions(root), ['new', 'old']);
  assert.equal(result.beforeFingerprint, result.afterFingerprint);
  assert.notEqual(result.fingerprint, oldFingerprint);
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'new', 'frame.txt'), 'utf8'), 'new-frame');
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'new', 'atlas.txt'), 'utf8'), 'new-atlas');
  await assert.rejects(
    publishArtRevision({ root, revision: 'new', baseRevision: 'new', ...builders('overwrite') }),
    { code: 'REVISION_EXISTS' },
  );
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'new', 'frame.txt'), 'utf8'), 'new-frame');
});

test('stale base revision conflicts before any production mutation', async (t) => {
  const root = await fixture(t);
  await assert.rejects(
    publishArtRevision({ root, revision: 'new', baseRevision: 'stale', ...builders() }),
    { code: 'STALE_BASE_REVISION' },
  );
  await assertOldTreeOnly(root);
});

test('O_EXCL lock allows only one concurrent publisher for the same revision', async (t) => {
  const root = await fixture(t);
  let releaseFirst;
  let firstEntered;
  const entered = new Promise((resolve) => { firstEntered = resolve; });
  const gate = new Promise((resolve) => { releaseFirst = resolve; });

  const first = publishArtRevision({
    root,
    revision: 'new',
    baseRevision: 'old',
    ...builders('winner'),
    failpoint: async (name) => {
      if (name === 'after-frames') {
        firstEntered();
        await gate;
      }
    },
  });
  await entered;
  await assert.rejects(
    publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders('loser') }),
    { code: 'LOCK_CONFLICT' },
  );
  releaseFirst();
  await first;

  assert.deepEqual(await pointer(root), { revision: 'new' });
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'new', 'frame.txt'), 'utf8'), 'winner-frame');
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'new', 'atlas.txt'), 'utf8'), 'winner-atlas');
  assert.deepEqual(await revisions(root), ['new', 'old']);
});
