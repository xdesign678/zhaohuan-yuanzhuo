import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import {
  extractRuntimeCatalog,
  validateCatalog,
  validateIndex,
  validatePack,
  validatePackSet,
  validateSchemaContract,
} from '../scripts/validate-illustrated-manifest.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSET_ROOT = path.join(ROOT, 'assets/illustrated-outline');

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), 'utf8'));
}

function clone(value) {
  return structuredClone(value);
}

function assertRejected(result, pattern) {
  assert.equal(result.ok, false);
  assert.match(result.errors.join('\n'), pattern);
}

test('Manifest v2 schema declares every required visual-contract field', () => {
  const schema = readJson('assets/illustrated-outline/manifest.v2.schema.json');
  assert.deepEqual(validateSchemaContract(schema), { ok: true, errors: [] });
});

test('in-production index, reference pack, shared pack, and graveyard pack pass deterministic validation', () => {
  const index = readJson('assets/illustrated-outline/manifest.v2.json');
  const referencePack = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');
  const sharedPack = readJson('assets/illustrated-outline/packs/shared.v2.json');
  const graveyardPack = readJson('assets/illustrated-outline/packs/graveyard.v2.json');
  assert.deepEqual(validateIndex(index, ASSET_ROOT), { ok: true, errors: [] });
  assert.deepEqual(validatePack(referencePack, ASSET_ROOT), { ok: true, errors: [] });
  assert.deepEqual(validatePack(sharedPack, ASSET_ROOT), { ok: true, errors: [] });
  assert.deepEqual(validatePack(graveyardPack, ASSET_ROOT), { ok: true, errors: [] });
  assert.deepEqual(validatePackSet([sharedPack, graveyardPack]), { ok: true, errors: [] });
});

test('Manifest v2 rejects every missing required field', () => {
  const source = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');
  for (const field of [
    'entity',
    'skin',
    'action',
    'direction',
    'eventFrame',
    'fallback',
    'qualityTier',
    'productionReady',
    'sourceFrame',
    'frames',
  ]) {
    const pack = clone(source);
    delete pack.animations[0][field];
    assertRejected(validatePack(pack, ASSET_ROOT), new RegExp(`animations\\[0\\].*${field}`));
  }
  for (const field of ['frame', 'duration', 'anchor', 'hitbox', 'atlas', 'rect']) {
    const pack = clone(source);
    delete pack.animations[0].frames[0][field];
    assertRejected(validatePack(pack, ASSET_ROOT), new RegExp(`frames\\[0\\].*${field}`));
  }
});

test('Manifest v2 rejects duplicate sequence keys and discontinuous frames', () => {
  const source = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');
  const duplicate = clone(source);
  duplicate.animations.push(clone(duplicate.animations[0]));
  assertRejected(validatePack(duplicate, ASSET_ROOT), /duplicate sequence key/);

  const discontinuous = clone(source);
  discontinuous.animations[0].frames.push({
    ...clone(discontinuous.animations[0].frames[0]),
    frame: 2,
  });
  assertRejected(validatePack(discontinuous, ASSET_ROOT), /continuous from 0/);
});

test('Manifest v2 accepts graveyard-local fx entities with canvas fallback', () => {
  // Given: a valid production animation expressed in the planned fx namespace.
  const pack = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');
  pack.animations[0].entity = 'fx:soulfire';
  pack.animations[0].fallback = [{ renderer: 'canvas', key: 'fx:soulfire' }];

  // When: the formal pack validator checks the animation.
  const validation = validatePack(pack, ASSET_ROOT);

  // Then: fx is a first-class namespace rather than an unknown alias.
  assert.deepEqual(validation, { ok: true, errors: [] });
});

test('Manifest v2 rejects unknown atlases, atlas overflow, and bad event frames', () => {
  const source = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');

  const unknownAtlas = clone(source);
  unknownAtlas.animations[0].frames[0].atlas = 'missing-atlas';
  assertRejected(validatePack(unknownAtlas, ASSET_ROOT), /unknown atlas/);

  const overflow = clone(source);
  overflow.animations[0].frames[0].rect.x = 999999;
  assertRejected(validatePack(overflow, ASSET_ROOT), /atlas bounds/);

  const badEvent = clone(source);
  badEvent.animations[0].eventFrame = { attack: 9 };
  assertRejected(validatePack(badEvent, ASSET_ROOT), /eventFrame.*missing frame/);
});

test('Manifest v2 rejects fallback chains without a valid pixel or canvas endpoint', () => {
  const source = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');
  const noEndpoint = clone(source);
  noEndpoint.animations[0].fallback = [{ action: 'idle', direction: 'none', qualityTier: 'low' }];
  assertRejected(validatePack(noEndpoint, ASSET_ROOT), /fallback endpoint/);

  const badPixel = clone(source);
  badPixel.animations[0].fallback = [{ renderer: 'pixel', key: 'not-a-real-pixel-sprite' }];
  assertRejected(validatePack(badPixel, ASSET_ROOT), /unknown pixel fallback/);

  const endpointNotLast = clone(source);
  endpointNotLast.animations[0].fallback = [
    { renderer: 'pixel', key: 'player' },
    { action: 'idle', direction: 'none', qualityTier: 'low' },
  ];
  assertRejected(validatePack(endpointNotLast, ASSET_ROOT), /fallback chain must end/);

  const selfLoop = clone(source);
  selfLoop.animations[0].fallback = [
    { skin: 'reference', action: 'idle', direction: 'none', qualityTier: 'high' },
    { renderer: 'pixel', key: 'player' },
  ];
  assertRejected(validatePack(selfLoop, ASSET_ROOT), /fallback self-loop/);
});

test('catalog remains synchronized with formal runtime entity keys', () => {
  const catalog = readJson('assets/illustrated-outline/catalog.v2.json');
  const runtime = extractRuntimeCatalog(ROOT);
  assert.equal(runtime.summons.length, 30);
  assert.equal(runtime.enemies.length, 43);
  assert.equal(runtime.stages.length, 7);
  assert.deepEqual(validateCatalog(catalog, runtime), { ok: true, errors: [] });
});

test('reference pack stays non-production while shared and graveyard are marked ready', () => {
  const index = readJson('assets/illustrated-outline/manifest.v2.json');
  const pack = readJson('assets/illustrated-outline/packs/reference-prototype.v2.json');
  assert.equal(index.releaseStatus, 'in-production');
  assert.equal(pack.releaseStatus, 'reference-prototype');
  assert.ok(pack.animations.every((animation) => animation.action === 'idle'));
  assert.ok(pack.animations.every((animation) => animation.productionReady === false));
  assert.equal(index.packs.find((entry) => entry.id === 'shared').status, 'ready');
  assert.equal(index.packs.find((entry) => entry.id === 'graveyard').status, 'ready');
  assert.ok(index.packs.filter((entry) => !['shared', 'graveyard'].includes(entry.id)).every((entry) => entry.status === 'planned'));
});

test('shared and graveyard production packs provide disjoint full summon coverage with safe fallbacks', () => {
  const shared = readJson('assets/illustrated-outline/packs/shared.v2.json');
  const graveyard = readJson('assets/illustrated-outline/packs/graveyard.v2.json');
  const sourceManifest = readJson('assets/illustrated-outline/source-sheets/shared-summons/source-manifest.json');
  const provenance = readJson('assets/illustrated-outline/source-sheets/shared-summons/source-provenance.json');
  const runtime = extractRuntimeCatalog(ROOT);
  const baseSummons = new Set(['skeleton', 'firesprite', 'wolf']);
  const expectedShared = Array.from(runtime.summons).filter((key) => !baseSummons.has(key)).sort();
  const sharedEntities = [...new Set(shared.animations.map((animation) => animation.entity.slice('summon:'.length)))].sort();
  const graveyardSummons = [...new Set(graveyard.animations.filter((animation) => animation.entity.startsWith('summon:'))
    .map((animation) => animation.entity.slice('summon:'.length)))].sort();

  assert.equal(shared.releaseStatus, 'production');
  assert.equal(graveyard.releaseStatus, 'production');
  assert.deepEqual(sharedEntities, expectedShared);
  assert.deepEqual(graveyardSummons, [...baseSummons].sort());
  assert.equal(shared.animations.length, 27 * 7);
  assert.equal(sourceManifest.entityCount, 27);
  assert.equal(sourceManifest.sheetCount, 54);
  assert.equal(sourceManifest.sheets.length, 54);
  assert.ok(sourceManifest.sheets.every((sheet) => sheet.qa === 'pass-generated-machine-visual'));
  assert.equal(provenance.entries.length, 54);
  assert.deepEqual(validatePackSet([shared, graveyard]), { ok: true, errors: [] });
  for (const pack of [shared, graveyard]) {
    const referencedAtlases = new Set(pack.animations.flatMap((animation) => animation.frames.map((frame) => frame.atlas)));
    assert.deepEqual(Object.keys(pack.atlases).sort(), [...referencedAtlases].sort());
    assert.ok(pack.animations.every((animation) => animation.productionReady));
    assert.ok(pack.animations.every((animation) => ['pixel', 'canvas'].includes(animation.fallback.at(-1).renderer)));
    assert.ok(pack.animations.filter((animation) => /^(player|summon|enemy):/.test(animation.entity))
      .every((animation) => animation.fallback.at(-1).renderer === 'pixel'));
  }

  const requiredFrames = { idle: 4, move: 6, attack: 6, hit: 2, death: 6, spawn: 4, phase: 4 };
  for (const key of expectedShared) {
    for (const [action, count] of Object.entries(requiredFrames)) {
      const sequence = shared.animations.find((animation) => animation.entity === `summon:${key}` && animation.action === action);
      assert.equal(sequence?.frames.length, count, `${key}|${action}`);
    }
  }
});

test('graveyard pack gives every stage-three enemy complete generated animation coverage', () => {
  // Given: the eleven ordinary enemy types required by maturity-plan stage 3.
  const pack = readJson('assets/illustrated-outline/packs/graveyard.v2.json');
  const enemyTypes = [
    'bat', 'zombie', 'slime', 'ghost', 'brute', 'demon',
    'goblin', 'archer', 'bomber', 'splitter', 'splitling',
  ];
  const requiredFrames = { idle: 2, hit: 1, phase: 1, move: 4, attack: 4, death: 4 };

  // When: each required sequence is read from the production pack.
  const coverage = enemyTypes.map((type) => {
    const entity = `enemy:${type}`;
    return Object.fromEntries(Object.keys(requiredFrames).map((action) => {
      const sequence = pack.animations.find((animation) => animation.entity === entity && animation.action === action);
      return [action, sequence?.frames.length ?? 0];
    }));
  });

  // Then: no enemy can silently regress to a missing or single-frame core action.
  assert.deepEqual(coverage, enemyTypes.map(() => requiredFrames));
});

test('graveyard pack gives the boss and signature FX complete stage-four coverage', () => {
  // Given: the exact action counts accepted for the two boss sheets and two FX sheets.
  const pack = readJson('assets/illustrated-outline/packs/graveyard.v2.json');
  const sourceManifest = readJson('assets/illustrated-outline/source-sheets/graveyard/source-manifest.json');
  const required = {
    'enemy:boss': { idle: 4, move: 4, attack: 6, hit: 2, telegraph: 4, cast: 4, death: 6, phase: 2 },
    'fx:soulfire': { idle: 6 },
    'fx:spawn_smoke': { spawn: 4 },
    'fx:impact': { hit: 4 },
    'fx:slash': { attack: 4 },
    'fx:flame': { idle: 6 },
    'fx:spell_projectile': { move: 4 },
    'fx:pickup_flash': { spawn: 4 },
  };

  // When/Then: every action resolves to the accepted generated frame count.
  for (const [entity, actions] of Object.entries(required)) {
    for (const [action, frameCount] of Object.entries(actions)) {
      const sequence = pack.animations.find((animation) => animation.entity === entity && animation.action === action);
      assert.equal(sequence?.frames.length, frameCount, `${entity}|${action}`);
    }
  }

  // And: provenance lives on each whole generated source sheet, not on derived pack sequences.
  const stageFourSheetIds = ['enemy-boss-sheet-a', 'enemy-boss-sheet-b', 'fx-a-sheet', 'fx-b-sheet'];
  assert.deepEqual(sourceManifest.sheets.filter((sheet) => stageFourSheetIds.includes(sheet.id))
    .map((sheet) => [sheet.id, sheet.qa]), stageFourSheetIds.map((id) => [id, 'pass-generated-machine-visual']));
});

test('graveyard pack gives all 36 accepted stage-five environment assets generated coverage', () => {
  const pack = readJson('assets/illustrated-outline/packs/graveyard.v2.json');
  const sourceManifest = readJson('assets/illustrated-outline/source-sheets/graveyard/source-manifest.json');
  const sheets = sourceManifest.sheets.filter((sheet) => [
    'environment-decals', 'environment-landmarks', 'environment-props',
  ].includes(sheet.id));
  const entities = sheets.flatMap((sheet) => sheet.layout.map((cell) => cell.entity));

  assert.deepEqual(sheets.map((sheet) => [sheet.id, sheet.qa]), [
    ['environment-decals', 'pass-generated-machine-visual'],
    ['environment-landmarks', 'pass-generated-machine-visual'],
    ['environment-props', 'pass-generated-machine-visual'],
  ]);
  assert.equal(entities.length, 36);
  assert.equal(new Set(entities).size, 36);
  for (const entity of entities) {
    const animation = pack.animations.find((item) => item.entity === entity && item.action === 'idle');
    assert.equal(animation?.frames.length, 1, entity);
    assert.equal(animation?.fallback.at(-1).renderer, 'canvas', `${entity} fallback`);
  }
});
