import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

const ROOT = path.resolve(import.meta.dirname, '..');
const PROCESSOR = path.join(ROOT, 'scripts/process-graveyard-assets.mjs');
const BUILDER = path.join(ROOT, 'scripts/build-graveyard-pack.mjs');

function invoke(command, args) {
  return spawnSync(command, args, { cwd: ROOT, encoding: 'utf8' });
}

function expectSuccess(result) {
  assert.equal(result.status, 0, result.stderr || result.stdout);
}

function createSheet(file, bounds) {
  const draws = bounds.map(({ row, column, x = 140, y = 120, bottom = 380 }) => {
    const left = column * 512 + x;
    const top = row * 512 + y;
    return `rectangle ${left},${top} ${left + 220},${row * 512 + bottom}`;
  });
  expectSuccess(invoke('convert', [
    '-size', '1024x1024', 'xc:#ff00ff', '-fill', '#00aa66', '-draw', draws.join(' '), file,
  ]));
}

function createFixture(sheet, bounds) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-pipeline-test-'));
  const sourceRoot = path.join(root, 'source');
  const runtimeRoot = path.join(root, 'runtime');
  fs.mkdirSync(sourceRoot, { recursive: true });
  fs.writeFileSync(path.join(sourceRoot, 'source-manifest.json'), `${JSON.stringify({ sheets: [sheet] }, null, 2)}\n`);
  createSheet(path.join(sourceRoot, sheet.file), bounds);
  return { root, sourceRoot, runtimeRoot };
}

function processFixture(fixture, sheetId = 'layout-2x2') {
  return invoke(process.execPath, [
    PROCESSOR,
    '--source-root', fixture.sourceRoot,
    '--output-root', fixture.runtimeRoot,
    '--sheet', sheetId,
  ]);
}

const explicitLayout = [
  { row: 1, column: 1, entity: 'fx:soulfire', action: 'idle', frame: 0 },
  { row: 0, column: 0, entity: 'fx:soulfire', action: 'idle', frame: 1 },
  { row: 1, column: 0, entity: 'fx:soulfire', action: 'idle', frame: 2 },
  { row: 0, column: 1, entity: 'fx:soulfire', action: 'idle', frame: 3 },
];

test('explicit layout drives 2x2 processing, multi-frame atlas rects, and fx canvas fallback', () => {
  // Given: a shuffled explicit layout over four original 512px source cells.
  const sheet = { id: 'layout-2x2', file: 'layout-2x2.png', grid: [2, 2], layout: explicitLayout };
  const bounds = explicitLayout.map((cell, index) => ({ ...cell, bottom: 380 + [8, 0, 4, 6][index] }));
  const fixture = createFixture(sheet, bounds);

  // When: the real processor and pack builder CLIs consume the fixture.
  expectSuccess(processFixture(fixture));
  const packPath = path.join(fixture.root, 'graveyard.v2.json');
  expectSuccess(invoke(process.execPath, [
    BUILDER,
    '--asset-root', fixture.root,
    '--runtime-root', fixture.runtimeRoot,
    '--pack-out', packPath,
  ]));

  // Then: runtime cells stay 256px, atlas placement follows coordinates, and drift is auditable.
  const report = JSON.parse(fs.readFileSync(path.join(fixture.runtimeRoot, 'pipeline-report.json'), 'utf8'));
  assert.deepEqual(report.sheets[0].grid, [2, 2]);
  assert.deepEqual(report.sheets[0].anchorDrift, {
    enabled: true,
    tolerancePx: 4,
    coordinateSpace: 'runtime-cell',
    groups: [{ entity: 'fx:soulfire', action: 'idle', maxDriftX: 0, maxDriftY: 4 }],
  });
  assert.equal(report.sheets[0].cells.length, 4);
  for (const cell of report.sheets[0].cells) {
    assert.deepEqual(cell.canvas, [256, 256]);
    assert.equal(invoke('identify', ['-format', '%wx%h', path.join(fixture.runtimeRoot, cell.file)]).stdout, '256x256');
  }

  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const atlas = pack.atlases['graveyard-layout-2x2'];
  assert.equal(atlas.width, 512);
  assert.equal(atlas.height, 512);
  assert.equal(invoke('identify', ['-format', '%wx%h', path.join(fixture.root, atlas.src)]).stdout, '512x512');
  const animation = pack.animations.find((item) => item.entity === 'fx:soulfire');
  assert.deepEqual(animation.frames.map((frame) => frame.rect), [
    { x: 256, y: 256, width: 256, height: 256 },
    { x: 0, y: 0, width: 256, height: 256 },
    { x: 0, y: 256, width: 256, height: 256 },
    { x: 256, y: 0, width: 256, height: 256 },
  ]);
  assert.deepEqual(animation.fallback, [{ renderer: 'canvas', key: 'fx:soulfire' }]);
  assert.equal(pack.pack.stage, 'graveyard');
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/illustrated-outline/manifest.v2.schema.json'), 'utf8'));
  const endpoint = schema.$defs.fallback.oneOf.find((item) => item.properties?.renderer);
  assert.ok(endpoint.properties.renderer.enum.includes('canvas'));
});

test('explicit layout rejects anchor drift above four runtime pixels', () => {
  // Given: two frames of one action whose observable footpoints differ by five runtime pixels.
  const layout = [
    { row: 0, column: 0, entity: 'enemy:bat', action: 'move', frame: 0 },
    { row: 0, column: 1, entity: 'enemy:bat', action: 'move', frame: 1 },
    { row: 1, column: 0, entity: 'prop:stone', action: 'idle', frame: 0 },
    { row: 1, column: 1, entity: 'prop:urn', action: 'idle', frame: 0 },
  ];
  const fixture = createFixture(
    { id: 'drift-sheet', file: 'drift-sheet.png', grid: [2, 2], layout },
    layout.map((cell, index) => ({ ...cell, x: index === 1 ? 150 : 140 })),
  );

  // When: the real processor checks the explicit animation group.
  const result = processFixture(fixture, 'drift-sheet');

  // Then: the CLI fails closed and identifies the sheet, group, drift, and tolerance.
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}\n${result.stdout}`, /drift-sheet.*enemy:bat.*move.*drift.*tolerance.*4/i);
});

test('explicit layout rejects malformed or incomplete cell mappings', async (t) => {
  const valid = [
    { row: 0, column: 0, entity: 'enemy:bat', action: 'idle', frame: 0 },
    { row: 0, column: 1, entity: 'enemy:bat', action: 'idle', frame: 1 },
    { row: 1, column: 0, entity: 'enemy:bat', action: 'idle', frame: 2 },
    { row: 1, column: 1, entity: 'enemy:bat', action: 'idle', frame: 3 },
  ];
  const cases = [
    ['length and grid coverage', valid.slice(0, 3), /layout.*length.*4|grid.*coverage/i],
    ['integer row', valid.map((cell, index) => index === 0 ? { ...cell, row: 0.5 } : cell), /row.*integer/i],
    ['row range', valid.map((cell, index) => index === 0 ? { ...cell, row: 2 } : cell), /row.*range/i],
    ['integer column', valid.map((cell, index) => index === 0 ? { ...cell, column: 0.5 } : cell), /column.*integer/i],
    ['column range', valid.map((cell, index) => index === 0 ? { ...cell, column: 2 } : cell), /column.*range/i],
    ['duplicate cell', valid.map((cell, index) => index === 3 ? { ...cell, row: 1, column: 0 } : cell), /duplicate.*cell/i],
    ['non-empty entity', valid.map((cell, index) => index === 0 ? { ...cell, entity: '' } : cell), /entity.*non-empty/i],
    ['non-empty action', valid.map((cell, index) => index === 0 ? { ...cell, action: '' } : cell), /action.*non-empty/i],
    ['non-negative integer frame', valid.map((cell, index) => index === 0 ? { ...cell, frame: -1 } : cell), /frame.*non-negative integer/i],
  ];

  for (const [name, layout, pattern] of cases) {
    await t.test(name, () => {
      // Given: one invalid explicit layout boundary case.
      const fixture = createFixture(
        { id: 'invalid-layout', file: 'invalid-layout.png', grid: [2, 2], layout },
        valid,
      );

      // When: the processor parses the source manifest.
      const result = processFixture(fixture, 'invalid-layout');

      // Then: it exits non-zero with a specific validation error.
      assert.notEqual(result.status, 0);
      assert.match(`${result.stderr}\n${result.stdout}`, pattern);
    });
  }
});

test('legacy 4x4 and 4x2 source-manifest layouts retain runtime cell and safe-border behavior', () => {
  // Given: the repository's unchanged columns/rows and cellsRowMajor source manifest.
  const outputRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-legacy-test-'));

  // When: the processor runs only one legacy sheet.
  const result = invoke(process.execPath, [
    PROCESSOR,
    '--output-root', outputRoot,
    '--sheet', 'heroes-actions',
    '--sheet', 'boss-specials',
  ]);

  // Then: both legacy grid shapes retain 256px cells, safe borders, and no drift enforcement.
  expectSuccess(result);
  const report = JSON.parse(fs.readFileSync(path.join(outputRoot, 'pipeline-report.json'), 'utf8'));
  assert.deepEqual(report.sheets.map((sheet) => sheet.cells.length), [16, 8]);
  for (const sheet of report.sheets) {
    assert.equal(sheet.anchorDrift?.enabled ?? false, false);
    for (const cell of sheet.cells) {
      const framePath = path.join(outputRoot, cell.file);
      assert.equal(invoke('identify', ['-format', '%wx%h', framePath]).stdout, '256x256');
      const [offsetX, offsetY, width, height] = invoke('convert', [
        framePath, '-alpha', 'extract', '-trim', '-format', '%X %Y %w %h', 'info:',
      ]).stdout.split(/\s+/).map(Number);
      assert.ok(offsetX >= 12 && offsetY >= 12, `${cell.id} starts inside the safe border`);
      assert.ok(offsetX + width <= 244, `${cell.id} ends before the right safe border`);
      assert.ok(offsetY + height <= 244, `${cell.id} ends before the bottom safe border`);
    }
  }
});
