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
const PROJECT_PATH = path.join(ROOT, 'assets/illustrated-outline/pipeline/project.v1.json');
const REPORT_PATH = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard/pipeline-report.json');
const PACK_PATH = path.join(ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');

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
        anchor: { x: 0.5, y: 0.9375 },
        events: [],
        components: [
          { id: 'primary', role: 'primary', bounds: { x: 16, y: 24, width: 224, height: 216 } },
        ],
        gameplayProfile: 'graveyard.v2#summon:wolf|illustrated-outline|move|none|high',
        actionStrategy: 'single-frame',
      },
      {
        semanticKey: 'player:default|default|idle|none|high|0',
        atlasId: 'units-a',
        sourceCell: { sheet: 'heroes', row: 0, column: 0 },
        outputPath: 'frames/player-default/idle-0.png',
        anchor: { x: 0.5, y: 0.9375 },
        events: [],
        components: [
          { id: 'primary', role: 'primary', bounds: { x: 38, y: 16, width: 180, height: 224 } },
        ],
        gameplayProfile: 'graveyard.v2#player:default|illustrated-outline|idle|none|high',
        actionStrategy: 'single-frame',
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

test('Given non-finite or out-of-range anchors, when validated, then the metadata contract rejects them', () => {
  for (const [coordinate, value] of [['x', Number.NaN], ['x', Number.POSITIVE_INFINITY], ['x', -0.01], ['y', 1.01]]) {
    const config = validConfig();
    config.frames[0].anchor[coordinate] = value;
    assertInvalid(config, /anchor.*(number|>= 0|<= 1)/i);
  }
});

test('Given duplicate or dangling sequence events, when validated, then normalized names and frame references are rejected', () => {
  const duplicate = validConfig();
  duplicate.frames[0].events = [{ name: 'Impact', frame: 0 }, { name: ' impact ', frame: 0 }];
  assertInvalid(duplicate, /event name.*normalized duplicate/i);

  const dangling = validConfig();
  dangling.frames[0].events = [{ name: 'impact', frame: 1 }];
  assertInvalid(dangling, /event.*missing frame 1/i);
});

test('Given invalid components, when validated, then roles, bounds, and normalized ids are rejected', () => {
  const twoPrimary = validConfig();
  twoPrimary.frames[0].components.push({
    id: 'weapon',
    role: 'primary',
    bounds: { x: 200, y: 100, width: 20, height: 20 },
  });
  assertInvalid(twoPrimary, /exactly one primary/i);

  const duplicateId = validConfig();
  duplicateId.frames[0].components.push({
    id: ' PRIMARY ',
    role: 'satellite',
    bounds: { x: 200, y: 100, width: 20, height: 20 },
  });
  assertInvalid(duplicateId, /component id.*normalized duplicate/i);

  const invalidBounds = validConfig();
  invalidBounds.frames[0].components[0].bounds.width = 0;
  assertInvalid(invalidBounds, /bounds\.width.*>= 1/i);
});

test('Given a multi-frame action, when validated, then strategy and frame-index uniqueness match the sequence', () => {
  const sequence = validConfig();
  sequence.frames[0].semanticKey = 'enemy:boss|default|attack|none|high|0';
  sequence.frames[0].gameplayProfile = 'graveyard.v2#enemy:boss|illustrated-outline|attack|none|high';
  sequence.frames[0].actionStrategy = 'sequence';
  sequence.frames = [sequence.frames[0]];
  sequence.frames.push({
    ...structuredClone(sequence.frames[0]),
    semanticKey: 'enemy:boss|default|attack|none|high|1',
    sourceCell: { sheet: 'boss', row: 0, column: 1 },
    outputPath: 'frames/enemy-boss/attack-1.png',
    events: [{ name: 'impact', frame: 1 }],
  });
  validatePipelineConfig(sequence);

  sequence.frames.push({
    ...structuredClone(sequence.frames[1]),
    semanticKey: 'enemy:boss|default|attack|none|high|01',
    sourceCell: { sheet: 'boss', row: 0, column: 2 },
    outputPath: 'frames/enemy-boss/attack-01.png',
  });
  assertInvalid(sequence, /sequence frame.*normalized duplicate/i);

  sequence.frames.pop();
  sequence.frames[1].actionStrategy = 'single-frame';
  assertInvalid(sequence, /actionStrategy.*sequence/i);
});

test('Given a config file, when loaded, then strict parsing, schema validation, and normalization are atomic', () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'art-config-'));
  const configPath = path.join(directory, 'pipeline.json');
  fs.writeFileSync(configPath, JSON.stringify(validConfig()));
  assert.deepEqual(loadPipelineConfig(configPath, SCHEMA_PATH), normalizePipelineConfig(validConfig()));

  fs.writeFileSync(configPath, '{"version":1,"version":1}');
  assert.throws(() => loadPipelineConfig(configPath, SCHEMA_PATH), /duplicate JSON property/i);
});

test('Given the formal graveyard project, when loaded, then every final pack frame carries report geometry and pack-owned action metadata', () => {
  const project = loadPipelineConfig(PROJECT_PATH, SCHEMA_PATH);
  const report = JSON.parse(fs.readFileSync(REPORT_PATH, 'utf8'));
  const pack = JSON.parse(fs.readFileSync(PACK_PATH, 'utf8'));
  const cells = new Map(report.sheets.flatMap((sheet) => sheet.cells.map((cell) => [
    `${sheet.id}\0${cell.row}\0${cell.column}`,
    cell,
  ])));
  const animations = new Map(pack.animations.map((animation) => [`${animation.entity}|${animation.action}`, animation]));
  assert.equal(project.frames.length, 492);

  for (const frame of project.frames) {
    const [entity, , action, , , frameText] = frame.semanticKey.split('|');
    const cell = cells.get(`${frame.sourceCell.sheet}\0${frame.sourceCell.row}\0${frame.sourceCell.column}`);
    const animation = animations.get(`${entity}|${action}`);
    const frameIndex = Number(frameText);
    const packed = animation.frames.find((entry) => entry.frame === frameIndex && entry.atlas === frame.atlasId);
    assert.deepEqual(frame.anchor, cell.anchor);
    assert.deepEqual(frame.components[0], { id: 'primary', role: 'primary', bounds: {
      x: packed.visualRect.x - packed.rect.x,
      y: packed.visualRect.y - packed.rect.y,
      width: packed.visualRect.width,
      height: packed.visualRect.height,
    } });
    assert.equal(frame.components.filter(({ role }) => role === 'primary').length, 1);
    assert.ok(frame.components.slice(1).every(({ role }) => role === 'satellite'));
    assert.deepEqual(frame.events, Object.entries(animation.eventFrame)
      .filter(([, eventFrame]) => eventFrame === frameIndex)
      .map(([name, eventFrame]) => ({ frame: eventFrame, name })));
    assert.equal(frame.actionStrategy, animation.frames.length === 1 ? 'single-frame' : 'sequence');
    assert.equal(frame.gameplayProfile, `graveyard.v2#${animation.entity}|${animation.skin}|${animation.action}|${animation.direction}|${animation.qualityTier}`);
    assert.equal(Object.hasOwn(frame, 'hitbox'), false);
  }
});
