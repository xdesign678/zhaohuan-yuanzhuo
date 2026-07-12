import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  loadPipelineConfig,
  normalizePipelineConfig,
  parseJsonStrict,
  validatePipelineConfig,
} from '../../scripts/art-pipeline/config.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const SCHEMA_PATH = path.join(ROOT, 'assets/illustrated-outline/pipeline/pipeline.v1.schema.json');

function validConfig() {
  return {
    $schema: 'pipeline.v1.schema.json',
    version: 1,
    shard: 'graveyard',
    sourceRoot: 'assets/illustrated-outline/source-sheets/graveyard',
    outputRoot: 'assets/illustrated-outline/runtime/graveyard',
    atlases: [
      { id: 'units-b', outputPath: 'atlases/units-b.webp' },
      { id: 'units-a', outputPath: 'atlases/units-a.webp' },
    ],
    frames: [
      {
        semanticKey: 'summon:wolf|default|move|none|high|0',
        atlasId: 'units-b',
        sourceCell: { sheet: 'wolves', row: 0, column: 1 },
        outputPath: 'frames/summon-wolf/move-0.png',
      },
      {
        semanticKey: 'player:default|default|idle|none|high|0',
        atlasId: 'units-a',
        sourceCell: { sheet: 'heroes', row: 0, column: 0 },
        outputPath: 'frames/player-default/idle-0.png',
      },
    ],
  };
}

function assertInvalid(config, pattern) {
  assert.throws(() => validatePipelineConfig(config), pattern);
}

test('Given raw JSON with repeated properties, when parsed, then every nesting level is rejected', () => {
  assert.throws(
    () => parseJsonStrict('{"version":1,"version":2}'),
    /duplicate JSON property.*version/i,
  );
  assert.throws(
    () => parseJsonStrict('{"outer":{"id":"a","id":"b"}}'),
    /duplicate JSON property.*outer\.id/i,
  );
  assert.deepEqual(parseJsonStrict('{"text":"property \\\"id\\\" is not syntax","id":1}'), {
    text: 'property "id" is not syntax',
    id: 1,
  });
});

test('Given malformed schema fields, when validated, then required, type, and enum violations are rejected', () => {
  const missing = validConfig();
  delete missing.frames;
  assertInvalid(missing, /required.*frames/i);

  const wrongType = validConfig();
  wrongType.frames[0].sourceCell.row = '0';
  assertInvalid(wrongType, /sourceCell\.row.*integer/i);

  const wrongEnum = validConfig();
  wrongEnum.shard = 'music';
  assertInvalid(wrongEnum, /shard.*enum/i);

  const unknown = validConfig();
  unknown.untrustedOverride = true;
  assertInvalid(unknown, /unknown property.*untrustedOverride/i);
});

test('Given values equal after normalization, when validated, then all four identity domains reject collisions', () => {
  const duplicateSemanticKey = validConfig();
  duplicateSemanticKey.frames[1].semanticKey = '  SUMMON:WOLF|default|move|none|high|0  ';
  assertInvalid(duplicateSemanticKey, /semantic key.*normalized duplicate/i);

  const duplicateAtlasId = validConfig();
  duplicateAtlasId.atlases[1].id = ' UNITS-B ';
  assertInvalid(duplicateAtlasId, /atlas id.*normalized duplicate/i);

  const duplicateSourceCell = validConfig();
  duplicateSourceCell.frames[1].sourceCell = { sheet: ' WOLVES ', row: 0, column: 1 };
  assertInvalid(duplicateSourceCell, /source cell.*normalized duplicate/i);

  const duplicateOutputPath = validConfig();
  duplicateOutputPath.frames[1].outputPath = 'frames\\summon-wolf\\MOVE-0.png';
  assertInvalid(duplicateOutputPath, /output path.*normalized duplicate/i);
});

test('Given unsafe paths or lossy safe names, when validated, then traversal and collisions are rejected', () => {
  for (const unsafePath of ['/tmp/out.png', 'C:\\tmp\\out.png', '../out.png', 'frames/../out.png']) {
    const config = validConfig();
    config.frames[0].outputPath = unsafePath;
    assertInvalid(config, /unsafe relative path/i);
  }

  const collision = validConfig();
  collision.frames[1].semanticKey = 'summon-wolf|default|move|none|high|0';
  assertInvalid(collision, /safeName collision/i);

  const atlasCollision = validConfig();
  atlasCollision.atlases[1].id = 'units:b';
  assertInvalid(atlasCollision, /atlas id safeName collision/i);
});

test('Given an unsorted valid config, when normalized, then arrays use locale-independent ASCII order', () => {
  const normalized = normalizePipelineConfig(validConfig());
  assert.deepEqual(normalized.atlases.map(({ id }) => id), ['units-a', 'units-b']);
  assert.deepEqual(normalized.frames.map(({ semanticKey }) => semanticKey), [
    'player:default|default|idle|none|high|0',
    'summon:wolf|default|move|none|high|0',
  ]);
  assert.equal(JSON.stringify(normalized), JSON.stringify(normalizePipelineConfig(normalized)));
});

test('Given a config file, when loaded, then strict parsing, schema validation, and normalization are atomic', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'art-config-'));
  const configPath = path.join(directory, 'pipeline.json');
  fs.writeFileSync(configPath, JSON.stringify(validConfig()));
  assert.deepEqual(loadPipelineConfig(configPath, SCHEMA_PATH), normalizePipelineConfig(validConfig()));

  fs.writeFileSync(configPath, '{"version":1,"version":1}');
  assert.throws(() => loadPipelineConfig(configPath, SCHEMA_PATH), /duplicate JSON property/i);
});
