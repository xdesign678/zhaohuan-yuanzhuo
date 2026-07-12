import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  publishArtRevision,
  recoverArtTransaction,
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

async function relativeTree(root, relative = '') {
  const directory = path.join(root, relative);
  const entries = await fs.readdir(directory, { withFileTypes: true });
  entries.sort((left, right) => left.name.localeCompare(right.name));
  const result = [];
  for (const entry of entries) {
    const child = relative ? path.join(relative, entry.name) : entry.name;
    result.push(entry.isDirectory() ? `${child}/` : child);
    if (entry.isDirectory()) result.push(...await relativeTree(root, child));
  }
  return result;
}

async function assertNoTransactionResidue(root) {
  await assert.rejects(fs.access(path.join(root, '.publish.lock')), { code: 'ENOENT' });
  await assert.rejects(fs.access(path.join(root, '.publish.journal')), { code: 'ENOENT' });
  const tree = await relativeTree(root);
  assert.equal(tree.some((entry) => entry.includes('.staging-') || entry.endsWith('.tmp')), false);
}

async function waitForFile(file, timeoutMs = 5_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      await fs.access(file);
      return;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }
  throw new Error(`Timed out waiting for child checkpoint: ${file}`);
}

async function killPublishAt(root, revision, checkpoint) {
  const readyPath = path.join(root, `${checkpoint}.ready`);
  const childPath = fileURLToPath(new URL('./fixtures/transaction-kill-child.mjs', import.meta.url));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const child = spawn(process.execPath, [childPath, root, revision, checkpoint, readyPath], {
    env,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  try {
    await waitForFile(readyPath);
  } catch (error) {
    child.kill('SIGKILL');
    throw error;
  }
  const exited = new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', (code, signal) => resolve({ code, signal }));
  });
  child.kill('SIGKILL');
  const result = await exited;
  assert.deepEqual(result, { code: null, signal: 'SIGKILL' });
  await fs.rm(readyPath);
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
  await assertNoTransactionResidue(root);
  assert.deepEqual(await relativeTree(root), [
    'current.json',
    'revisions/',
    'revisions/old/',
    'revisions/old/atlas.txt',
    'revisions/old/frame.txt',
  ]);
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

test('process start token makes a reused live PID recoverable as a stale owner', async (t) => {
  const root = await fixture(t);
  await fs.writeFile(path.join(root, '.publish.lock'), `${JSON.stringify({
    operationId: '00000000-0000-4000-8000-000000000000',
    pid: process.pid,
    processStartToken: 'linux:stale-boot:0',
    revision: 'abandoned',
  })}\n`);

  await publishArtRevision({ root, revision: 'new', baseRevision: 'old', ...builders() });

  assert.deepEqual(await pointer(root), { revision: 'new' });
  assert.deepEqual(await revisions(root), ['new', 'old']);
  await assertNoTransactionResidue(root);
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
        const lock = JSON.parse(await fs.readFile(path.join(root, '.publish.lock'), 'utf8'));
        assert.match(lock.operationId, /^[0-9a-f-]{36}$/i);
        assert.equal(lock.pid, process.pid);
        assert.equal(typeof lock.processStartToken, 'string');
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

test('next publish recovers a SIGKILL after revision rename and before pointer publish', async (t) => {
  const root = await fixture(t);

  await killPublishAt(root, 'orphan', 'before-pointer');
  assert.deepEqual(await pointer(root), { revision: 'old' });
  assert.deepEqual(await revisions(root), ['old', 'orphan']);
  await fs.access(path.join(root, '.publish.lock'));

  await publishArtRevision({ root, revision: 'recovered', baseRevision: 'old', ...builders('recovered') });

  assert.deepEqual(await pointer(root), { revision: 'recovered' });
  assert.deepEqual(await revisions(root), ['old', 'recovered']);
  assert.deepEqual(await relativeTree(root), [
    'current.json',
    'revisions/',
    'revisions/old/',
    'revisions/old/atlas.txt',
    'revisions/old/frame.txt',
    'revisions/recovered/',
    'revisions/recovered/atlas.txt',
    'revisions/recovered/frame.txt',
  ]);
  await assertNoTransactionResidue(root);
});

test('explicit recovery removes staging left by SIGKILL during build', async (t) => {
  const root = await fixture(t);

  await killPublishAt(root, 'interrupted', 'after-frames');
  assert.equal((await relativeTree(root)).some((entry) => entry.includes('.staging-interrupted-')), true);

  await recoverArtTransaction({ root });

  await assertOldTreeOnly(root);
  await publishArtRevision({ root, revision: 'after-staging', baseRevision: 'old', ...builders('after') });
  assert.deepEqual(await pointer(root), { revision: 'after-staging' });
});

test('explicit recovery removes pointer temp and orphan revision after SIGKILL', async (t) => {
  const root = await fixture(t);

  await killPublishAt(root, 'orphan', 'before-pointer-rename');
  assert.deepEqual(await pointer(root), { revision: 'old' });
  assert.deepEqual(await revisions(root), ['old', 'orphan']);
  assert.equal((await relativeTree(root)).some((entry) => entry.endsWith('.tmp')), true);

  await recoverArtTransaction({ root });

  await assertOldTreeOnly(root);
  await publishArtRevision({ root, revision: 'after-recover', baseRevision: 'old', ...builders('after') });
  assert.deepEqual(await pointer(root), { revision: 'after-recover' });
  assert.deepEqual(await revisions(root), ['after-recover', 'old']);
  await assertNoTransactionResidue(root);
});

test('recovery preserves committed revision after SIGKILL and removes transaction residue', async (t) => {
  const root = await fixture(t);

  await killPublishAt(root, 'committed', 'after-pointer');
  assert.deepEqual(await pointer(root), { revision: 'committed' });
  assert.deepEqual(await revisions(root), ['committed', 'old']);

  await recoverArtTransaction({ root });

  assert.deepEqual(await pointer(root), { revision: 'committed' });
  assert.deepEqual(await revisions(root), ['committed', 'old']);
  assert.equal(await fs.readFile(path.join(root, 'revisions', 'committed', 'frame.txt'), 'utf8'), 'committed-frame');
  await assertNoTransactionResidue(root);
  await publishArtRevision({ root, revision: 'next', baseRevision: 'committed', ...builders('next') });
  assert.deepEqual(await pointer(root), { revision: 'next' });
  assert.deepEqual(await revisions(root), ['committed', 'next', 'old']);
});

test('custom transaction paths reject lexical and symlink escape from root', async (t) => {
  const root = await fixture(t);
  const escaped = path.join(root, '..', `escaped-${path.basename(root)}`);
  t.after(() => fs.rm(escaped, { recursive: true, force: true }));

  for (const custom of [
    { revisionsDir: escaped },
    { pointerPath: escaped },
    { lockPath: escaped },
    { journalPath: escaped },
  ]) {
    await assert.rejects(
      publishArtRevision({ root, revision: 'escape', baseRevision: 'old', ...builders(), ...custom }),
      { code: 'PATH_ESCAPE' },
    );
  }
  await assert.rejects(fs.access(escaped), { code: 'ENOENT' });

  await fs.mkdir(escaped);
  await fs.symlink(escaped, path.join(root, 'escape-link'));
  for (const custom of [
    { revisionsDir: 'escape-link/revisions' },
    { pointerPath: 'escape-link/pointer.json' },
    { lockPath: 'escape-link/publish.lock' },
    { journalPath: 'escape-link/publish.journal' },
  ]) {
    await assert.rejects(
      publishArtRevision({ root, revision: 'escape', baseRevision: 'old', ...builders(), ...custom }),
      { code: 'PATH_ESCAPE' },
    );
  }
});
