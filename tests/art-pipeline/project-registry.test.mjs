import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  loadProjectRegistry,
  parseProjectRegistry,
} from '../../scripts/art-pipeline/project-registry.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
const REGISTRY = path.join(ROOT, 'assets/illustrated-outline/pipeline/registry.v1.json');

function temporary(t) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'art-project-registry-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));
  return directory;
}

function shardConfig(shard, overrides = {}) {
  const atlasId = overrides.atlasId ?? `${shard}-units`;
  return {
    $schema: 'pipeline.v1.schema.json',
    version: 1,
    shard,
    sourceRoot: `source/${shard}`,
    outputRoot: `runtime/${shard}`,
    atlases: [{ id: atlasId, outputPath: overrides.atlasOutput ?? `atlases/${shard}.webp` }],
    frames: [{
      semanticKey: overrides.semanticKey ?? `${shard}:unit|default|idle|none|high|0`,
      atlasId,
      sourceCell: overrides.sourceCell ?? { sheet: `${shard}-sheet`, row: 0, column: 0 },
      outputPath: overrides.frameOutput ?? `frames/${shard}/idle-0.png`,
      anchor: { x: 0.5, y: 0.9375 },
      events: [],
      components: [{
        id: 'primary',
        role: 'primary',
        bounds: { x: 16, y: 16, width: 224, height: 224 },
      }],
      gameplayProfile: `${shard}.v2#${shard}:unit|illustrated-outline|idle|none|high`,
      actionStrategy: 'single-frame',
    }],
  };
}

function writeFixture(t, secondOverrides = {}) {
  const directory = temporary(t);
  fs.writeFileSync(path.join(directory, 'graveyard.json'), JSON.stringify(shardConfig('graveyard')));
  fs.writeFileSync(path.join(directory, 'enemies.json'), JSON.stringify(shardConfig('enemies', secondOverrides)));
  const registryPath = path.join(directory, 'registry.json');
  fs.writeFileSync(registryPath, JSON.stringify({
    $schema: 'project-registry.v1.schema.json',
    version: 1,
    requiredShards: ['graveyard', 'enemies'],
    shards: { graveyard: 'graveyard.json', enemies: 'enemies.json' },
  }));
  return registryPath;
}

test('Given the checked-in registry, when loaded, then the required shard resolves to its normalized config', () => {
  const loaded = loadProjectRegistry(REGISTRY);

  assert.deepEqual(loaded.registry.requiredShards, ['graveyard']);
  assert.deepEqual(loaded.registry.shards, { graveyard: 'project.v1.json' });
  assert.equal(loaded.configs.length, 1);
  assert.equal(loaded.configs[0].id, 'graveyard');
  assert.equal(loaded.configs[0].config.shard, 'graveyard');
  assert.equal(path.isAbsolute(loaded.configs[0].configPath), false);
});

test('Given duplicate JSON properties, when parsed, then no nesting level can use last-write-wins', () => {
  assert.throws(
    () => parseProjectRegistry('{"version":1,"version":2}'),
    /duplicate JSON property.*version/i,
  );
  assert.throws(
    () => parseProjectRegistry('{"shards":{"graveyard":"a.json","graveyard":"b.json"}}'),
    /duplicate JSON property.*shards\.graveyard/i,
  );
});

test('Given malformed required shards, when loaded, then missing, unknown, duplicate, and unregistered values fail stably', (t) => {
  const registryPath = writeFixture(t);
  const base = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const cases = [
    [{ ...base, requiredShards: undefined }, /required property missing: requiredShards/i],
    [{ ...base, requiredShards: ['music'] }, /unknown required shard.*music/i],
    [{ ...base, requiredShards: ['graveyard', 'ＧＲＡＶＥＹＡＲＤ'] }, /duplicate required shard.*graveyard/i],
    [{ ...base, requiredShards: ['bosses'] }, /required shard has no config.*bosses/i],
  ];

  for (const [value, pattern] of cases) {
    fs.writeFileSync(registryPath, JSON.stringify(value));
    assert.throws(() => loadProjectRegistry(registryPath), pattern);
  }
});

test('Given a registry entry whose config declares another shard, when loaded, then it fails closed', (t) => {
  const registryPath = writeFixture(t);
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  registry.shards.bosses = registry.shards.enemies;
  delete registry.shards.enemies;
  registry.requiredShards = ['graveyard', 'bosses'];
  fs.writeFileSync(registryPath, JSON.stringify(registry));

  assert.throws(() => loadProjectRegistry(registryPath), /config shard mismatch.*bosses.*enemies/i);
});

test('Given a configured shard outside requiredShards, when loaded, then the exact shard set fails closed', (t) => {
  const registryPath = writeFixture(t);
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  registry.requiredShards = ['graveyard'];
  fs.writeFileSync(registryPath, JSON.stringify(registry));

  assert.throws(() => loadProjectRegistry(registryPath), /configured shard is not required.*enemies/i);
});

for (const [label, overrides, pattern] of [
  ['semanticKey NFKC/case', { semanticKey: 'ＧＲＡＶＥＹＡＲＤ:UNIT|DEFAULT|IDLE|NONE|HIGH|0' }, /semanticKey.*global collision/i],
  ['semanticKey safeName', { semanticKey: 'graveyard-unit|default|idle|none|high|0' }, /semanticKey.*safeName collision/i],
  ['sourceCell NFKC/case', { sourceCell: { sheet: 'ＧＲＡＶＥＹＡＲＤ-SHEET', row: 0, column: 0 } }, /sourceCell.*global collision/i],
  ['sourceCell safeName', { sourceCell: { sheet: 'graveyard:sheet', row: 0, column: 0 } }, /sourceCell.*safeName collision/i],
  ['atlasId NFKC/case', { atlasId: 'ＧＲＡＶＥＹＡＲＤ-ＵＮＩＴＳ' }, /atlasId.*global collision/i],
  ['atlasId safeName', { atlasId: 'graveyard:units' }, /atlasId.*safeName collision/i],
  ['outputPath NFKC/case', { frameOutput: 'ＦＲＡＭＥＳ/ＧＲＡＶＥＹＡＲＤ/ＩＤＬＥ-0.ＰＮＧ' }, /outputPath.*global collision/i],
  ['outputPath safeName', { frameOutput: 'frames-graveyard-idle-0-png' }, /outputPath.*safeName collision/i],
]) {
  test(`Given cross-shard ${label} aliases, when loaded, then global uniqueness rejects them`, (t) => {
    const registryPath = writeFixture(t, overrides);
    assert.throws(() => loadProjectRegistry(registryPath), pattern);
  });
}
