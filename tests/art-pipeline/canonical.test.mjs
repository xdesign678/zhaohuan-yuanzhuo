import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { pathToFileURL } from 'node:url';

import {
  asciiCompare,
  buildTreeManifest,
  canonicalJson,
  compareTreeManifests,
  compareTrees,
  resolveWithinRoot,
} from '../../scripts/art-pipeline/canonical.mjs';

function temporaryDirectory(t, prefix) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

test('canonical JSON sorts every object by stable ASCII key order', () => {
  // Given: nested JSON data whose insertion order differs from ASCII order.
  const value = {
    z: 1,
    A: { b: 2, a: 1 },
    array: [{ z: false, a: true }],
    10: 'ten',
    2: 'two',
  };

  // When: the value is serialized canonically.
  const serialized = canonicalJson(value);

  // Then: keys use byte-stable ASCII order at every object depth.
  assert.equal(serialized, '{"10":"ten","2":"two","A":{"a":1,"b":2},"array":[{"a":true,"z":false}],"z":1}');
  assert.deepEqual(['z', 'a', 'A', '10', '2'].sort(asciiCompare), ['10', '2', 'A', 'a', 'z']);
});

test('canonical JSON output is unchanged across TZ and LANG environments', () => {
  // Given: two processes with deliberately different locale and timezone settings.
  const moduleUrl = pathToFileURL(path.resolve(import.meta.dirname, '../../scripts/art-pipeline/canonical.mjs')).href;
  const source = `import { canonicalJson } from ${JSON.stringify(moduleUrl)}; process.stdout.write(canonicalJson({ z: 1, A: { b: 2, a: 1 }, 10: 'ten', 2: 'two' }));`;
  const environments = [
    { TZ: 'Pacific/Honolulu', LANG: 'en_US.UTF-8' },
    { TZ: 'Asia/Shanghai', LANG: 'zh_CN.UTF-8' },
  ];
  const childEnvironment = { ...process.env };
  delete childEnvironment.NODE_TEST_CONTEXT;

  // When: both processes serialize the same value.
  const outputs = environments.map((environment) => spawnSync(process.execPath, ['--input-type=module', '--eval', source], {
    encoding: 'utf8',
    env: { ...childEnvironment, ...environment },
  }));

  // Then: both commands succeed and emit identical bytes.
  for (const result of outputs) assert.equal(result.status, 0, result.stderr);
  assert.equal(outputs[0].stdout, outputs[1].stdout);
});

test('tree manifest traversal is complete and ASCII ordered regardless of creation order', (t) => {
  // Given: files and directories created in intentionally non-sorted order.
  const root = temporaryDirectory(t, 'canonical-tree-');
  fs.writeFileSync(path.join(root, 'z.txt'), 'z');
  fs.mkdirSync(path.join(root, 'b-dir'));
  fs.writeFileSync(path.join(root, 'b-dir', '2.txt'), 'two');
  fs.writeFileSync(path.join(root, 'A.txt'), 'A');
  fs.mkdirSync(path.join(root, 'a-dir'));
  fs.writeFileSync(path.join(root, 'a-dir', '10.txt'), 'ten');

  // When: the complete tree manifest is built.
  const manifest = buildTreeManifest(root);

  // Then: root, directories, and files all appear in deterministic preorder with hashes.
  assert.deepEqual(manifest.map((entry) => entry.path), [
    '.',
    'A.txt',
    'a-dir',
    'a-dir/10.txt',
    'b-dir',
    'b-dir/2.txt',
    'z.txt',
  ]);
  assert.deepEqual(manifest.map((entry) => entry.type), [
    'directory', 'file', 'directory', 'file', 'directory', 'file', 'file',
  ]);
  assert.ok(manifest.every((entry) => /^[a-f0-9]{64}$/.test(entry.sha256)));
});

test('tree comparison detects a same-length byte change', (t) => {
  // Given: fresh and incremental trees with one same-size file containing different bytes.
  const fresh = temporaryDirectory(t, 'canonical-fresh-');
  const incremental = temporaryDirectory(t, 'canonical-incremental-');
  fs.writeFileSync(path.join(fresh, 'sprite.bin'), Buffer.from([0, 1, 2]));
  fs.writeFileSync(path.join(incremental, 'sprite.bin'), Buffer.from([0, 1, 3]));

  // When: their manifests and trees are compared.
  const freshManifest = buildTreeManifest(fresh);
  const incrementalManifest = buildTreeManifest(incremental);
  const manifestDifference = compareTreeManifests(freshManifest, incrementalManifest);
  const treeDifference = compareTrees(fresh, incremental);

  // Then: raw-byte SHA256 differences mark both the file and containing root as changed.
  assert.notEqual(
    freshManifest.find((entry) => entry.path === 'sprite.bin').sha256,
    incrementalManifest.find((entry) => entry.path === 'sprite.bin').sha256,
  );
  assert.deepEqual(manifestDifference.changed, ['.', 'sprite.bin']);
  assert.deepEqual(treeDifference, manifestDifference);
  assert.equal(treeDifference.equal, false);
});

test('tree comparison reports an obsolete incremental file as extra', (t) => {
  // Given: an incremental output retaining a file absent from the fresh output.
  const fresh = temporaryDirectory(t, 'canonical-fresh-');
  const incremental = temporaryDirectory(t, 'canonical-incremental-');
  fs.writeFileSync(path.join(fresh, 'current.webp'), 'current');
  fs.writeFileSync(path.join(incremental, 'current.webp'), 'current');
  fs.writeFileSync(path.join(incremental, 'obsolete.webp'), 'old');

  // When: fresh is treated as expected and incremental as actual.
  const difference = compareTrees(fresh, incremental);

  // Then: the stale file is not ignored.
  assert.equal(difference.equal, false);
  assert.deepEqual(difference.missing, []);
  assert.deepEqual(difference.extra, ['obsolete.webp']);
  assert.deepEqual(difference.changed, ['.']);
});

test('tree manifest rejects symlinks and path resolution rejects escape attempts', (t) => {
  // Given: a tree containing a symlink plus untrusted relative paths.
  const root = temporaryDirectory(t, 'canonical-symlink-');
  const outside = temporaryDirectory(t, 'canonical-outside-');
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'secret');
  fs.symlinkSync(path.join(outside, 'secret.txt'), path.join(root, 'linked.txt'));

  // When/Then: neither symlink traversal nor lexical path escape is accepted.
  assert.throws(() => buildTreeManifest(root), /symlink/i);
  assert.throws(() => resolveWithinRoot(root, '../secret.txt'), /escape/i);
  assert.throws(() => resolveWithinRoot(root, '/tmp/secret.txt'), /absolute|escape/i);
  assert.equal(resolveWithinRoot(root, 'nested/file.txt'), path.join(root, 'nested', 'file.txt'));
});
