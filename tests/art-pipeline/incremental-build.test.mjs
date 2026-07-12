import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { buildTreeManifest } from '../../scripts/art-pipeline/canonical.mjs';
import {
  DETERMINISTIC_BUILD_ENV,
  deterministicEnvironmentFingerprint,
  runIncrementalBuild,
} from '../../scripts/art-pipeline/incremental-build.mjs';

function temporary(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'art-incremental-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function fixture(t) {
  const root = temporary(t);
  const sourceRoot = path.join(root, 'source');
  fs.mkdirSync(sourceRoot);
  fs.writeFileSync(path.join(sourceRoot, 'a.txt'), 'A0');
  fs.writeFileSync(path.join(sourceRoot, 'b.txt'), 'B0');
  return {
    root,
    sourceRoot,
    targetRoot: path.join(root, 'target'),
    cacheRoot: path.join(root, 'cache'),
  };
}

function jobs(sourceRoot, overrides = {}) {
  const frameA = {
    id: 'frame-a',
    config: { frame: 'a', variant: overrides.configA ?? 'base', workerId: overrides.workerId ?? 1, shardCount: overrides.shardCount ?? 7, sourceRoot },
    sources: [path.join(sourceRoot, 'a.txt')],
    dependencies: [],
    outputs: [overrides.frameAOutput ?? 'frames/a.txt'],
    processorFingerprint: overrides.processorA ?? 'crop@1',
    encoderFingerprint: overrides.encoderA ?? 'raw@1',
  };
  const frameB = {
    id: 'frame-b',
    config: { frame: 'b' },
    sources: [path.join(sourceRoot, 'b.txt')],
    dependencies: [],
    outputs: ['frames/b.txt'],
    processorFingerprint: 'crop@1',
    encoderFingerprint: 'raw@1',
  };
  const atlas = {
    id: 'atlas',
    config: { kind: 'atlas' },
    sources: [],
    dependencies: ['frame-b', 'frame-a'],
    outputs: ['atlases/all.txt'],
    processorFingerprint: 'pack@1',
    encoderFingerprint: overrides.atlasEncoder ?? 'webp@1',
  };
  return overrides.withoutB ? [frameA] : [atlas, frameB, frameA];
}

function executor(calls) {
  return async (job, context) => {
    calls.push(job.id);
    for (const output of job.outputs) fs.mkdirSync(path.dirname(path.join(context.outputRoot, output)), { recursive: true });
    if (job.id === 'bundle') {
      const content = context.sources.map(({ path: sourcePath }) => fs.readFileSync(sourcePath, 'utf8')).join('|');
      fs.writeFileSync(path.join(context.outputRoot, job.outputs[0]), `${content}\n`);
      return;
    }
    if (job.id.startsWith('frame-')) {
      const content = fs.readFileSync(context.sources[0].path, 'utf8');
      fs.writeFileSync(path.join(context.outputRoot, job.outputs[0]), `${job.id}:${content}\n`);
      return;
    }
    const a = fs.readFileSync(path.join(context.dependencyRoot, 'frames/a.txt'), 'utf8');
    const b = fs.readFileSync(path.join(context.dependencyRoot, 'frames/b.txt'), 'utf8');
    fs.writeFileSync(path.join(context.outputRoot, job.outputs[0]), `${a}${b}`);
  };
}

async function build(state, declaredJobs, calls, options = {}) {
  return runIncrementalBuild({
    jobs: declaredJobs,
    sourceRoot: state.sourceRoot,
    targetRoot: state.targetRoot,
    cacheRoot: state.cacheRoot,
    toolAbi: options.toolAbi ?? 'g3-art-abi@1',
    mode: options.mode ?? 'incremental',
    execute: executor(calls),
  });
}

function tree(root) {
  return buildTreeManifest(root).map(({ path: entryPath, type, sha256 }) => ({ path: entryPath, type, sha256 }));
}

function bundleJob(sourceRoot, reverse = false) {
  const sources = [path.join(sourceRoot, 'a.txt'), path.join(sourceRoot, 'b.txt')];
  return {
    id: 'bundle',
    config: { kind: 'bundle' },
    sources: reverse ? sources.reverse() : sources,
    dependencies: [],
    outputs: ['bundle/all.txt'],
    processorFingerprint: 'bundle@1',
    encoderFingerprint: 'raw@1',
  };
}

test('Given unchanged declarations and bytes, when rebuilt, then every job is a cache hit without callback execution', async (t) => {
  const state = fixture(t);
  const firstCalls = [];
  const first = await build(state, jobs(state.sourceRoot), firstCalls);
  fs.utimesSync(path.join(state.sourceRoot, 'a.txt'), new Date(1_000), new Date(9_000));
  const secondCalls = [];
  const second = await build(state, jobs(state.sourceRoot, { workerId: 99, shardCount: 99 }), secondCalls);

  assert.deepEqual(first.built, ['frame-a', 'frame-b', 'atlas']);
  assert.deepEqual(firstCalls, first.built);
  assert.deepEqual(second.built, []);
  assert.deepEqual(second.cacheHits, ['frame-a', 'frame-b', 'atlas']);
  assert.deepEqual(secondCalls, []);
  assert.deepEqual(second.cacheKeys, first.cacheKeys);

  const incrementalTree = tree(state.targetRoot);
  const freshCalls = [];
  const fresh = await build(state, jobs(state.sourceRoot), freshCalls, { mode: 'fresh' });
  assert.deepEqual(freshCalls, ['frame-a', 'frame-b', 'atlas']);
  assert.deepEqual(fresh.cacheHits, []);
  assert.deepEqual(tree(state.targetRoot), incrementalTree);
});

test('Given one changed frame, when rebuilt and later restored, then only dependents rebuild and the old keys hit again', async (t) => {
  const state = fixture(t);
  await build(state, jobs(state.sourceRoot), []);
  const originalTree = tree(state.targetRoot);

  fs.writeFileSync(path.join(state.sourceRoot, 'a.txt'), 'A1');
  const changedCalls = [];
  const changed = await build(state, jobs(state.sourceRoot), changedCalls);
  assert.deepEqual(changedCalls, ['frame-a', 'atlas']);
  assert.deepEqual(changed.built, ['frame-a', 'atlas']);
  assert.deepEqual(changed.cacheHits, ['frame-b']);

  fs.writeFileSync(path.join(state.sourceRoot, 'a.txt'), 'A0');
  const restoredCalls = [];
  const restored = await build(state, jobs(state.sourceRoot), restoredCalls);
  assert.deepEqual(restoredCalls, []);
  assert.deepEqual(restored.cacheHits, ['frame-a', 'frame-b', 'atlas']);
  assert.deepEqual(tree(state.targetRoot), originalTree);
});

test('Given a deleted or renamed frame output, when rebuilt, then obsolete artifacts are removed from the complete tree', async (t) => {
  const state = fixture(t);
  await build(state, jobs(state.sourceRoot), []);

  await build(state, jobs(state.sourceRoot, { withoutB: true, frameAOutput: 'frames/renamed-a.txt' }), []);

  assert.equal(fs.existsSync(path.join(state.targetRoot, 'frames/a.txt')), false);
  assert.equal(fs.existsSync(path.join(state.targetRoot, 'frames/b.txt')), false);
  assert.equal(fs.existsSync(path.join(state.targetRoot, 'atlases/all.txt')), false);
  assert.equal(fs.readFileSync(path.join(state.targetRoot, 'frames/renamed-a.txt'), 'utf8'), 'frame-a:A0\n');
});

test('Given reversed job and source order, when built fresh, then the full output tree and keys remain identical', async (t) => {
  const left = fixture(t);
  const right = fixture(t);
  const leftJobs = [...jobs(left.sourceRoot), bundleJob(left.sourceRoot)];
  const rightJobs = [bundleJob(right.sourceRoot, true), ...jobs(right.sourceRoot)].reverse();
  const first = await build(left, leftJobs, [], { mode: 'fresh' });
  const second = await build(right, rightJobs, [], { mode: 'fresh' });

  assert.deepEqual(tree(right.targetRoot), tree(left.targetRoot));
  assert.deepEqual(second.cacheKeys, first.cacheKeys);
  assert.equal(second.rootHash, first.rootHash);
});

test('Given a callback failure, when rebuilding, then the visible target tree is byte-for-byte unchanged and staging is cleaned', async (t) => {
  const state = fixture(t);
  await build(state, jobs(state.sourceRoot), []);
  const before = tree(state.targetRoot);
  fs.writeFileSync(path.join(state.sourceRoot, 'a.txt'), 'broken');

  await assert.rejects(runIncrementalBuild({
    jobs: jobs(state.sourceRoot),
    sourceRoot: state.sourceRoot,
    targetRoot: state.targetRoot,
    cacheRoot: state.cacheRoot,
    toolAbi: 'g3-art-abi@1',
    execute: async () => { throw new Error('injected failure'); },
  }), /injected failure/);

  assert.deepEqual(tree(state.targetRoot), before);
  assert.equal(fs.readdirSync(state.root).some((name) => name.startsWith('.incremental-')), false);
});

test('Given ambient locale changes and fingerprint changes, when built, then fixed env is returned and every key dimension is honored', async (t) => {
  const state = fixture(t);
  const originalLcAll = process.env.LC_ALL;
  process.env.LC_ALL = 'zh_CN.UTF-8';
  t.after(() => { if (originalLcAll === undefined) delete process.env.LC_ALL; else process.env.LC_ALL = originalLcAll; });
  const base = await build(state, jobs(state.sourceRoot), []);
  const configChanged = await build(state, jobs(state.sourceRoot, { configA: 'variant-2' }), []);
  const processorChanged = await build(state, jobs(state.sourceRoot, { processorA: 'crop@2' }), []);
  const encoderChanged = await build(state, jobs(state.sourceRoot, { atlasEncoder: 'webp@2' }), []);
  const abiChanged = await build(state, jobs(state.sourceRoot), [], { toolAbi: 'g3-art-abi@2' });

  assert.deepEqual(base.environment, DETERMINISTIC_BUILD_ENV);
  assert.equal(base.environmentFingerprint, deterministicEnvironmentFingerprint());
  assert.notEqual(configChanged.cacheKeys['frame-a'], base.cacheKeys['frame-a']);
  assert.notEqual(processorChanged.cacheKeys['frame-a'], base.cacheKeys['frame-a']);
  assert.notEqual(encoderChanged.cacheKeys.atlas, base.cacheKeys.atlas);
  assert.ok(Object.keys(base.cacheKeys).every((id) => abiChanged.cacheKeys[id] !== base.cacheKeys[id]));
});

test('Given private dependency outputs, when built, then dependents can read them but the published tree omits them', async (t) => {
  const state = fixture(t);
  const declared = [{
    id: 'producer',
    config: {},
    sources: [path.join(state.sourceRoot, 'a.txt')],
    outputs: ['frames/a.txt', '.pipeline/a.json'],
    publicOutputs: ['frames/a.txt'],
    processorFingerprint: 'producer@1',
    encoderFingerprint: 'raw@1',
  }, {
    id: 'consumer',
    config: {},
    dependencies: ['producer'],
    outputs: ['report.txt'],
    processorFingerprint: 'consumer@1',
    encoderFingerprint: 'raw@1',
  }];

  await runIncrementalBuild({
    jobs: declared,
    sourceRoot: state.sourceRoot,
    targetRoot: state.targetRoot,
    cacheRoot: state.cacheRoot,
    toolAbi: 'g3-art-abi@1',
    execute: async (job, context) => {
      for (const output of job.outputs) fs.mkdirSync(path.dirname(path.join(context.outputRoot, output)), { recursive: true });
      if (job.id === 'producer') {
        fs.writeFileSync(path.join(context.outputRoot, 'frames/a.txt'), 'public');
        fs.writeFileSync(path.join(context.outputRoot, '.pipeline/a.json'), '{"private":true}\n');
      } else {
        const fragment = fs.readFileSync(path.join(context.dependencyRoot, '.pipeline/a.json'), 'utf8');
        fs.writeFileSync(path.join(context.outputRoot, 'report.txt'), fragment);
      }
    },
  });

  assert.equal(fs.readFileSync(path.join(state.targetRoot, 'frames/a.txt'), 'utf8'), 'public');
  assert.equal(fs.readFileSync(path.join(state.targetRoot, 'report.txt'), 'utf8'), '{"private":true}\n');
  assert.equal(fs.existsSync(path.join(state.targetRoot, '.pipeline')), false);
});

test('Given independent targets sharing one empty cache, when built concurrently, then identical objects settle idempotently', async (t) => {
  const state = fixture(t);
  const secondTarget = path.join(state.root, 'target-2');
  const declared = jobs(state.sourceRoot);
  const execute = executor([]);
  const common = {
    jobs: declared,
    sourceRoot: state.sourceRoot,
    cacheRoot: state.cacheRoot,
    toolAbi: 'g3-art-abi@1',
    execute,
  };

  const [first, second] = await Promise.all([
    runIncrementalBuild({ ...common, targetRoot: state.targetRoot }),
    runIncrementalBuild({ ...common, targetRoot: secondTarget }),
  ]);

  assert.equal(first.rootHash, second.rootHash);
  assert.deepEqual(tree(state.targetRoot), tree(secondTarget));
  assert.deepEqual(first.cacheKeys, second.cacheKeys);
});
