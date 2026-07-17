import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import nodeTest from 'node:test';

// 慢测门控：本文件对 282MB 运行时图集做真实字节级校验（约 2 分钟），
// 默认跳过；SLOW=1 时正常运行。
const SLOW = !!process.env.SLOW;
const test = SLOW ? nodeTest : nodeTest.skip;

import { runCli as invokeCli } from '../../scripts/build-illustrated-assets.mjs';
import {
  compareCandidateTrees,
  digestTree,
  publishCandidate,
  verifyCandidate,
  verifyConfig,
} from '../../scripts/art-pipeline/coordinator.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const CONFIG = path.join(ROOT, 'assets/illustrated-outline/pipeline/project.v1.json');
const RUNTIME = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard');
const PACK = path.join(ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');

function temporary(t, prefix) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

async function runCli(args) {
  let stdout = '';
  let stderr = '';
  const status = await invokeCli(args, {
    stdout: { write: (value) => { stdout += value; } },
    stderr: { write: (value) => { stderr += value; } },
  });
  return { status, stdout, stderr };
}

test('Given the project config, when verified, then its normalized inventory is exact', async () => {
  const report = verifyConfig(CONFIG);
  assert.equal(report.ok, true);
  assert.equal(report.shard, 'graveyard');
  assert.equal(report.atlasCount, 32);
  assert.equal(report.frameCount, 492);

  const cli = await runCli(['verify-config', '--config', CONFIG]);
  assert.equal(cli.status, 0, cli.stderr);
  assert.deepEqual(JSON.parse(cli.stdout), report);
});

test('Given the exact G2 candidate, when verified twice, then one deterministic compatibility report is emitted', () => {
  const options = { configPath: CONFIG, candidateRoot: RUNTIME, packPath: PACK };
  const first = verifyCandidate(options);
  const second = verifyCandidate(options);

  assert.deepEqual(second, first);
  assert.equal(first.ok, true);
  assert.equal(first.imageContract.ok, true);
  assert.equal(first.pixelContract.ok, true);
  assert.equal(first.budget.ok, false);
  assert.equal(first.compatibilityException?.id, 'graveyard-maturity-approved-budget-v1');
  assert.deepEqual(first.compatibilityException?.errorCodes, [
    'FRAME_CACHE_BYTES_EXCEEDED',
    'FRAME_CACHE_ENTRIES_EXCEEDED',
    'PACK_BYTES_EXCEEDED',
    'REQUEST_COUNT_EXCEEDED',
    'RESIDENT_DECODED_BYTES_EXCEEDED',
    'SHARD_BYTES_EXCEEDED',
    'SHARD_DECODED_BYTES_EXCEEDED',
    'SHARD_FRAMES_EXCEEDED',
    'TRANSITION_BYTES_EXCEEDED',
  ]);
});

test('Given valid metadata but one replaced frame image, when verified, then real atlas pixels reject it', (t) => {
  const candidate = temporary(t, 'art-candidate-pixel-mutation-');
  fs.cpSync(RUNTIME, candidate, { recursive: true });
  fs.copyFileSync(
    path.join(candidate, 'frames/enemy-bat/idle-0.png'),
    path.join(candidate, 'frames/player-default/idle-0.png'),
  );

  const report = verifyCandidate({ configPath: CONFIG, candidateRoot: candidate, packPath: PACK });

  assert.equal(report.ok, false);
  assert.equal(report.pixelContract.ok, false);
  assert.ok(report.pixelContract.errors.some(({ code }) => code === 'ATLAS_RECT_PIXEL_MISMATCH'));
});

test('Given a candidate metadata mutation, when verified through the CLI, then it fails closed', async (t) => {
  const candidate = temporary(t, 'art-candidate-mutation-');
  fs.cpSync(RUNTIME, candidate, { recursive: true });
  const packPath = path.join(candidate, 'graveyard.v2.json');
  const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
  const atlasId = Object.keys(pack.atlases).find((id) => id.startsWith('graveyard-'));
  pack.atlases[atlasId].sha256 = '0'.repeat(64);
  fs.writeFileSync(packPath, `${JSON.stringify(pack)}\n`);

  const result = await runCli(['verify-candidate', '--config', CONFIG, '--candidate', candidate, '--pack', packPath]);
  assert.notEqual(result.status, 0);
  const report = JSON.parse(result.stdout);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => error.code === 'ATLAS_HASH_MISMATCH'));
});

test('Given a stale incremental file, when trees are compared, then the extra path is rejected', async (t) => {
  const fresh = temporary(t, 'art-fresh-');
  const incremental = temporary(t, 'art-incremental-');
  fs.writeFileSync(path.join(fresh, 'frame.bin'), 'same');
  fs.writeFileSync(path.join(incremental, 'frame.bin'), 'same');
  fs.writeFileSync(path.join(incremental, 'old.bin'), 'stale');

  assert.deepEqual(digestTree(fresh), digestTree(fresh));
  const comparison = compareCandidateTrees(fresh, incremental);
  assert.equal(comparison.ok, false);
  assert.deepEqual(comparison.extra, ['old.bin']);

  const cli = await runCli(['compare', '--fresh', fresh, '--incremental', incremental]);
  assert.notEqual(cli.status, 0);
  assert.deepEqual(JSON.parse(cli.stdout).extra, ['old.bin']);
});

test('Given a verified candidate, when published, then the transaction owns the immutable copy and pointer', async (t) => {
  const store = temporary(t, 'art-publish-');
  const result = await publishCandidate({
    configPath: CONFIG,
    candidateRoot: RUNTIME,
    packPath: PACK,
    storeRoot: store,
    revision: 'g2-test',
    baseRevision: null,
  });

  assert.equal(result.revision, 'g2-test');
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(store, 'current.json'), 'utf8')), { revision: 'g2-test' });
  assert.equal(digestTree(path.join(store, 'revisions/g2-test')).rootHash, result.publishedRootHash);
  assert.equal(result.publishedRootHash, result.candidateRootHash);
  assert.equal(result.publishedVerification.ok, true);
  assert.equal(result.publishedVerification.candidate.rootHash, result.candidateRootHash);
});

test('Given duplicate pack frame identities, when verified, then last-write-wins is forbidden', (t) => {
  const packRoot = temporary(t, 'art-pack-duplicate-');
  const packPath = path.join(packRoot, 'graveyard.v2.json');
  const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
  pack.animations.push(structuredClone(pack.animations.find(({ frames }) =>
    frames.some(({ atlas }) => atlas.startsWith('graveyard-')))));
  fs.writeFileSync(packPath, `${JSON.stringify(pack)}\n`);

  const report = verifyCandidate({ configPath: CONFIG, candidateRoot: RUNTIME, packPath });

  assert.equal(report.ok, false);
  assert.ok(report.errors.some(({ code }) => code === 'PACK_FRAME_DUPLICATE'));
});

test('Given valid but false frame metadata, when verified, then the pack and real report remain authoritative', (t) => {
  const configRoot = temporary(t, 'art-config-metadata-');
  const configPath = path.join(configRoot, 'project.v1.json');
  const config = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  config.frames[0].anchor.x = 0.49;
  config.frames[0].components[0].bounds.x += 1;
  const sequenceKey = config.frames[0].semanticKey.slice(0, config.frames[0].semanticKey.lastIndexOf('|'));
  for (const frame of config.frames.filter(({ semanticKey }) => semanticKey.startsWith(`${sequenceKey}|`))) {
    frame.gameplayProfile = 'graveyard.v2#false|illustrated-outline|attack|none|high';
  }
  const eventFrame = config.frames.find(({ events }) => events.length > 0);
  eventFrame.events[0].name = 'false-event';
  fs.writeFileSync(configPath, `${JSON.stringify(config)}\n`);

  const report = verifyCandidate({ configPath, candidateRoot: RUNTIME, packPath: PACK });
  const codes = new Set(report.errors.map(({ code }) => code));

  assert.equal(report.ok, false);
  assert.ok(codes.has('FRAME_ANCHOR_MISMATCH'));
  assert.ok(codes.has('FRAME_COMPONENT_BOUNDS_MISMATCH'));
  assert.ok(codes.has('GAMEPLAY_PROFILE_MISMATCH'));
  assert.ok(codes.has('PACK_EVENT_MISMATCH'));
});

test('Given symlink or traversal candidates, when verified or published, then both escape forms fail', async (t) => {
  const candidate = temporary(t, 'art-symlink-');
  fs.cpSync(RUNTIME, candidate, { recursive: true });
  fs.rmSync(path.join(candidate, 'frames/player-default/idle-0.png'));
  fs.symlinkSync(PACK, path.join(candidate, 'frames/player-default/idle-0.png'));

  assert.throws(
    () => verifyCandidate({ configPath: CONFIG, candidateRoot: candidate, packPath: PACK }),
    (error) => error.code === 'SYMLINK',
  );
  await assert.rejects(
    publishCandidate({
      configPath: CONFIG,
      candidateRoot: candidate,
      packPath: PACK,
      storeRoot: temporary(t, 'art-symlink-store-'),
      revision: 'bad',
      baseRevision: null,
    }),
    (error) => error.code === 'SYMLINK',
  );

  const unsafe = JSON.parse(fs.readFileSync(CONFIG, 'utf8'));
  unsafe.frames[0].outputPath = '../escape.png';
  const unsafePath = path.join(temporary(t, 'art-config-escape-'), 'unsafe.json');
  fs.writeFileSync(unsafePath, JSON.stringify(unsafe));
  assert.throws(() => verifyCandidate({ configPath: unsafePath, candidateRoot: RUNTIME, packPath: PACK }), /unsafe relative path/i);
});

test('Given an unknown command, when the unique CLI is invoked, then it rejects it', async () => {
  const result = await runCli(['no-such-command']);
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /Unknown command/);
});

test('Given the project registry and build command, when routed through the CLI, then project scope is explicit and paths are required', async () => {
  const project = await runCli(['verify-project']);
  assert.equal(project.status, 0, project.stderr);
  assert.deepEqual(JSON.parse(project.stdout), {
    configs: [{ atlases: 32, frames: 492, id: 'graveyard' }],
    ok: true,
    requiredShards: ['graveyard'],
    version: 1,
  });

  const build = await runCli(['build']);
  assert.notEqual(build.status, 0);
  assert.match(build.stderr, /requires --target and --cache/);
});
