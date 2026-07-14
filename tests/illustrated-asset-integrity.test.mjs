import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

import { extractRuntimeCatalog, validatePackSet } from '../scripts/validate-illustrated-manifest.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const ASSET_ROOT = path.join(ROOT, 'assets/illustrated-outline');
const SUPERSEDED_GRAVEYARD_SHEETS = [
  'boss-specials', 'death-actions', 'enemies-a-actions', 'enemies-b-actions',
  'enemies-c-actions', 'heroes-actions',
];

function readJson(relative) {
  return JSON.parse(fs.readFileSync(path.join(ROOT, relative), 'utf8'));
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function pngSize(file) {
  const header = Buffer.alloc(24);
  const descriptor = fs.openSync(file, 'r');
  try { fs.readSync(descriptor, header, 0, header.length, 0); } finally { fs.closeSync(descriptor); }
  assert.equal(header.toString('hex', 0, 8), '89504e470d0a1a0a', file);
  return [header.readUInt32BE(16), header.readUInt32BE(20)];
}

function verifyProcessedFamily({ stage, sourceDirectory, runtimeDirectory, packFile, superseded = [] }) {
  const manifest = readJson(`${sourceDirectory}/source-manifest.json`);
  const report = readJson(`${runtimeDirectory}/pipeline-report.json`);
  const pack = readJson(packFile);
  const manifestIds = manifest.sheets.map((sheet) => sheet.id);
  const reportIds = report.sheets.map((sheet) => sheet.id);
  assert.equal(report.stage, stage);
  assert.deepEqual(reportIds, manifestIds);
  const reportById = new Map(report.sheets.map((sheet) => [sheet.id, sheet]));

  for (const sheet of manifest.sheets) {
    const source = path.join(ROOT, sourceDirectory, sheet.file);
    const processed = reportById.get(sheet.id);
    assert.ok(fs.statSync(source).size > 0, source);
    assert.equal(sha256(source), sheet.sourceSha256 ?? sheet.sha256, `${sheet.id} source hash`);
    assert.equal(processed.sourceSha256, sha256(source), `${sheet.id} processed hash`);
    assert.deepEqual(processed.grid, sheet.grid, `${sheet.id} grid`);
    assert.equal(processed.cells.length, sheet.grid[0] * sheet.grid[1], `${sheet.id} cell count`);
    assert.equal(processed.majorComponentCount, processed.cells.length, `${sheet.id} components`);
    for (const drift of processed.anchorDrift?.groups ?? []) {
      assert.ok(drift.maxDriftX <= processed.anchorDrift.tolerancePx, `${sheet.id}/${drift.action} drift x`);
      assert.ok(drift.maxDriftY <= processed.anchorDrift.tolerancePx, `${sheet.id}/${drift.action} drift y`);
    }
    for (const cell of processed.cells) {
      const runtimeFrame = path.join(ROOT, runtimeDirectory, cell.file);
      assert.ok(fs.statSync(runtimeFrame).size > 0, runtimeFrame);
      assert.deepEqual(pngSize(runtimeFrame), [256, 256], runtimeFrame);
    }
  }

  const generatedAtlasIds = new Set(Object.keys(pack.atlases)
    .filter((id) => id.startsWith(`${pack.pack.id}-`)));
  const promotedSheetIds = manifestIds.filter((id) => generatedAtlasIds.has(`${pack.pack.id}-${id}`));
  assert.deepEqual(manifestIds.filter((id) => !promotedSheetIds.includes(id)).sort(), [...superseded].sort());
  const animations = new Map(pack.animations.map((animation) => [`${animation.entity}|${animation.action}`, animation]));
  for (const sheetId of promotedSheetIds) {
    const atlas = `${pack.pack.id}-${sheetId}`;
    for (const cell of reportById.get(sheetId).cells) {
      const sequence = animations.get(`${cell.entity}|${cell.action}`);
      assert.ok(sequence, `${cell.entity}|${cell.action}`);
      const frame = sequence.frames.find((item) => item.frame === cell.frame);
      assert.equal(frame?.atlas, atlas, `${cell.id} atlas`);
      assert.deepEqual(frame?.rect, {
        x: cell.column * 256, y: cell.row * 256, width: 256, height: 256,
      }, `${cell.id} rect`);
      assert.ok(sequence.sourceFrame.includes(`${sheetId}:r${cell.row + 1}c${cell.column + 1}`), `${cell.id} provenance`);
    }
  }
  const referencedAtlases = new Set(pack.animations.flatMap((animation) => animation.frames.map((frame) => frame.atlas)));
  assert.deepEqual(Object.keys(pack.atlases).sort(), [...referencedAtlases].sort());
  return { manifest, report, pack };
}

test('every canonical source sheet matches its processed frames and promoted atlas provenance', () => {
  const shared = verifyProcessedFamily({
    stage: 'shared',
    sourceDirectory: 'assets/illustrated-outline/source-sheets/shared-summons',
    runtimeDirectory: 'assets/illustrated-outline/runtime/shared',
    packFile: 'assets/illustrated-outline/packs/shared.v2.json',
  });
  const graveyard = verifyProcessedFamily({
    stage: 'graveyard',
    sourceDirectory: 'assets/illustrated-outline/source-sheets/graveyard',
    runtimeDirectory: 'assets/illustrated-outline/runtime/graveyard',
    packFile: 'assets/illustrated-outline/packs/graveyard.v2.json',
    superseded: SUPERSEDED_GRAVEYARD_SHEETS,
  });
  assert.equal(shared.manifest.sheets.length, 54);
  assert.equal(shared.report.sheets.flatMap((sheet) => sheet.cells).length, 864);
  assert.equal(shared.pack.animations.length, 189);
  assert.equal(graveyard.manifest.sheets.length, 33);
  assert.equal(graveyard.report.sheets.flatMap((sheet) => sheet.cells).length, 500);
  assert.deepEqual(validatePackSet([shared.pack, graveyard.pack]), { ok: true, errors: [] });
});

test('all 30 runtime summons resolve to exact complete production coverage', () => {
  const shared = readJson('assets/illustrated-outline/packs/shared.v2.json');
  const graveyard = readJson('assets/illustrated-outline/packs/graveyard.v2.json');
  const catalog = Array.from(extractRuntimeCatalog(ROOT).summons);
  const sequences = new Map([...shared.animations, ...graveyard.animations]
    .map((animation) => [`${animation.entity}|${animation.action}`, animation]));
  const required = { idle: 4, move: 6, attack: 6, hit: 2, death: 6, spawn: 4, phase: 4 };
  assert.equal(catalog.length, 30);
  for (const key of catalog) {
    for (const [action, frameCount] of Object.entries(required)) {
      const sequence = sequences.get(`summon:${key}|${action}`);
      assert.equal(sequence?.frames.length, frameCount, `${key}|${action}`);
      assert.equal(sequence.productionReady, true, `${key}|${action} production`);
      assert.equal(sequence.fallback.at(-1).renderer, 'pixel', `${key}|${action} fallback`);
    }
  }
});

test('all summon sprite aliases resolve while shared atlases stay out of PWA install precache', () => {
  const source = fs.readFileSync(path.join(ROOT, 'js/art-renderer.js'), 'utf8');
  const context = {
    URLSearchParams,
    location: { search: '?art=pixel' },
    document: undefined,
  };
  context.window = context;
  vm.runInNewContext(source, context);
  for (const key of Array.from(extractRuntimeCatalog(ROOT).summons)) {
    assert.equal(context.IllustratedArt.entityForSprite(key), `summon:${key}`, key);
    assert.equal(context.IllustratedArt.entityForSprite(`${key}_a`), `summon:${key}`, `${key}_a`);
    assert.equal(context.IllustratedArt.entityForSprite(`${key}_b`), `summon:${key}`, `${key}_b`);
  }
  const serviceWorker = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  assert.doesNotMatch(serviceWorker, /runtime\/shared\/atlases|packs\/shared\.v2\.json/);
});
