import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import nodeTest from 'node:test';

// 慢测门控：本文件逐帧处理多张 1024x1024 图源并构建图集（约 2 分钟），
// 默认跳过；SLOW=1 时正常运行。
const SLOW = !!process.env.SLOW;
const test = SLOW ? nodeTest : nodeTest.skip;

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
  const draws = bounds.flatMap(({ row, column, x = 140, y = 120, bottom = 380, asymmetric = false }) => {
    const left = column * 512 + x;
    const top = row * 512 + y;
    if (asymmetric) {
      return [
        `rectangle ${left},${top} ${left + 220},${top + 140}`,
        `rectangle ${left},${top + 140} ${left + 28},${row * 512 + bottom}`,
      ];
    }
    return [`rectangle ${left},${top} ${left + 220},${row * 512 + bottom}`];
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
  assert.equal(report.sheets[0].layoutMode, 'explicit');
  const [drift] = report.sheets[0].anchorDrift.groups;
  assert.deepEqual({ entity: drift.entity, action: drift.action },
    { entity: 'fx:soulfire', action: 'idle' });
  assert.ok(drift.maxDriftX <= 1);
  assert.equal(drift.maxDriftY, 0);
  assert.equal(drift.sourceMaxDriftX, 0);
  assert.equal(drift.sourceMaxDriftY, 4);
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
  assert.ok(animation.frames.every((frame) => frame.visualRect.x > frame.rect.x));
  assert.ok(animation.frames.every((frame) => frame.visualRect.y > frame.rect.y));
  assert.deepEqual(animation.fallback, [{ renderer: 'canvas', key: 'fx:soulfire' }]);
  assert.equal(pack.pack.stage, 'graveyard');
  const schema = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/illustrated-outline/manifest.v2.schema.json'), 'utf8'));
  const endpoint = schema.$defs.fallback.oneOf.find((item) => item.properties?.renderer);
  assert.ok(endpoint.properties.renderer.enum.includes('canvas'));
});

test('explicit animation frames replace matching legacy single-frame actions', () => {
  // Given: one legacy sheet and one explicit sheet both provide enemy:bat/move frame zero.
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-precedence-test-'));
  const sourceRoot = path.join(root, 'source');
  const runtimeRoot = path.join(root, 'runtime');
  fs.mkdirSync(sourceRoot, { recursive: true });
  const legacy = {
    id: 'legacy', file: 'legacy.png', grid: [2, 2],
    columns: ['enemy:bat', 'player:default'], rows: ['move', 'attack'],
  };
  const explicit = {
    id: 'explicit', file: 'explicit.png', grid: [2, 2], layout: [
      { row: 0, column: 0, entity: 'enemy:bat', action: 'move', frame: 0 },
      { row: 0, column: 1, entity: 'enemy:bat', action: 'move', frame: 1 },
      { row: 1, column: 0, entity: 'player:default', action: 'cast', frame: 0 },
      { row: 1, column: 1, entity: 'player:default', action: 'cast', frame: 1 },
    ],
  };
  fs.writeFileSync(path.join(sourceRoot, 'source-manifest.json'),
    `${JSON.stringify({ sheets: [legacy, explicit] }, null, 2)}\n`);
  const bounds = [
    { row: 0, column: 0 }, { row: 0, column: 1 },
    { row: 1, column: 0 }, { row: 1, column: 1 },
  ];
  createSheet(path.join(sourceRoot, legacy.file), bounds);
  createSheet(path.join(sourceRoot, explicit.file), bounds);
  expectSuccess(invoke(process.execPath, [
    PROCESSOR, '--source-root', sourceRoot, '--output-root', runtimeRoot, '--sheet', 'legacy',
  ]));
  expectSuccess(invoke(process.execPath, [
    PROCESSOR, '--source-root', sourceRoot, '--output-root', runtimeRoot, '--sheet', 'explicit',
  ]));
  const mergedReport = JSON.parse(fs.readFileSync(path.join(runtimeRoot, 'pipeline-report.json'), 'utf8'));
  assert.deepEqual(mergedReport.sheets.map((sheet) => sheet.id), ['legacy', 'explicit']);
  const packPath = path.join(root, 'graveyard.v2.json');
  expectSuccess(invoke(process.execPath, [
    BUILDER, '--asset-root', root, '--runtime-root', runtimeRoot, '--pack-out', packPath,
  ]));

  // When: the pack builder groups the matching animation key.
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const move = pack.animations.find((animation) =>
    animation.entity === 'enemy:bat' && animation.action === 'move');

  // Then: only the two explicit frames remain; the legacy frame zero is not duplicated.
  assert.equal(move.frames.length, 2);
  assert.deepEqual(move.frames.map((frame) => frame.duration), [100, 100]);
  assert.match(move.sourceFrame, /^explicit:/);
  assert.doesNotMatch(move.sourceFrame, /legacy:/);
  assert.equal(pack.animations.some((animation) =>
    animation.entity === 'player:default' && animation.action === 'attack'), false);
  const cast = pack.animations.find((animation) =>
    animation.entity === 'player:default' && animation.action === 'cast');
  assert.deepEqual(cast.frames.map((frame) => frame.duration), [140, 140]);
  assert.deepEqual(cast.eventFrame, { release: 1 });
});

test('explicit layout safely aligns source anchor drift above four runtime pixels', () => {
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

  // When: the real processor detects the lower foot band and aligns the explicit animation group.
  const result = processFixture(fixture, 'drift-sheet');

  // Then: source drift remains auditable while aligned runtime drift satisfies the four-pixel contract.
  expectSuccess(result);
  const report = JSON.parse(fs.readFileSync(path.join(fixture.runtimeRoot, 'pipeline-report.json'), 'utf8'));
  const [drift] = report.sheets[0].anchorDrift.groups;
  assert.equal(drift.sourceMaxDriftX, 5);
  assert.ok(drift.maxDriftX <= 1);
  assert.equal(drift.maxDriftY, 0);
  for (const cell of report.sheets[0].cells.filter((item) => item.entity === 'enemy:bat')) {
    assert.equal(cell.alignment.enabled, true);
    assert.ok(Math.abs(cell.alignment.translation.x) <= 32);
    assert.ok(Math.abs(cell.alignment.translation.y) <= 32);
  }
});

test('explicit layout rejects alignment that exceeds the safe translation limit', () => {
  // Given: one generated frame whose foot mass is far from its connected silhouette center.
  const layout = [
    { row: 0, column: 0, entity: 'enemy:bat', action: 'move', frame: 0 },
    { row: 0, column: 1, entity: 'enemy:bat', action: 'move', frame: 1 },
    { row: 1, column: 0, entity: 'prop:stone', action: 'idle', frame: 0 },
    { row: 1, column: 1, entity: 'prop:urn', action: 'idle', frame: 0 },
  ];
  const fixture = createFixture(
    { id: 'unsafe-alignment', file: 'unsafe-alignment.png', grid: [2, 2], layout },
    layout.map((cell, index) => ({ ...cell, asymmetric: index === 0 })),
  );

  // When: the real processor attempts to register the frame.
  const result = processFixture(fixture, 'unsafe-alignment');

  // Then: it fails closed instead of hiding a bad generated cell with a large translation.
  assert.notEqual(result.status, 0);
  assert.match(`${result.stderr}\n${result.stdout}`, /unsafe-alignment.*translation.*safe limit 32/i);
});

test('explicit death frames use collapsed-silhouette alignment instead of standing foot detection', () => {
  // Given: two highly asymmetric collapsed death silhouettes that have no stable standing foot region.
  const layout = [
    { row: 0, column: 0, entity: 'player:default', action: 'death', frame: 0 },
    { row: 0, column: 1, entity: 'player:default', action: 'death', frame: 1 },
    { row: 1, column: 0, entity: 'prop:stone', action: 'idle', frame: 0 },
    { row: 1, column: 1, entity: 'prop:urn', action: 'idle', frame: 0 },
  ];
  const fixture = createFixture(
    { id: 'collapsed-death', file: 'collapsed-death.png', grid: [2, 2], layout },
    layout.map((cell, index) => ({ ...cell, asymmetric: index < 2 })),
  );

  // When: the real processor aligns the generated death frames.
  expectSuccess(processFixture(fixture, 'collapsed-death'));
  const report = JSON.parse(fs.readFileSync(path.join(fixture.runtimeRoot, 'pipeline-report.json'), 'utf8'));

  // Then: death uses its compact silhouette root while ordinary props remain generic bottom-center assets.
  const death = report.sheets[0].cells.filter((cell) => cell.action === 'death');
  assert.ok(death.every((cell) => cell.alignment.method === 'collapsed-silhouette-bottom-center'));
  assert.ok(death.every((cell) => cell.alignment.scaleMode === 'sheet-cell-preserving'));
  assert.ok(death.every((cell) => Math.max(cell.content.width, cell.content.height) < 160));
  assert.ok(death.every((cell) => Math.abs(cell.alignment.translation.x) <= 1));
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

test('processor and builder support an environment-free shared production pack', () => {
  const sheet = { id: 'shared-sheet', file: 'shared-sheet.png', grid: [2, 2], layout: explicitLayout };
  const fixture = createFixture(sheet, explicitLayout);
  expectSuccess(invoke(process.execPath, [
    PROCESSOR,
    '--stage', 'shared',
    '--source-root', fixture.sourceRoot,
    '--output-root', fixture.runtimeRoot,
    '--sheet', sheet.id,
  ]));
  const packPath = path.join(fixture.root, 'shared.v2.json');
  expectSuccess(invoke(process.execPath, [
    BUILDER,
    '--asset-root', fixture.root,
    '--pack-id', 'shared',
    '--stage', 'shared',
    '--source-manifest', path.join(fixture.sourceRoot, 'source-manifest.json'),
    '--runtime-root', fixture.runtimeRoot,
    '--pack-out', packPath,
  ]));

  const report = JSON.parse(fs.readFileSync(path.join(fixture.runtimeRoot, 'pipeline-report.json'), 'utf8'));
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  assert.equal(report.stage, 'shared');
  assert.deepEqual(pack.pack, { id: 'shared', stage: 'shared', revision: pack.pack.revision });
  assert.deepEqual(Object.keys(pack.atlases), ['shared-shared-sheet']);
  assert.equal(pack.animations.length, 1);
  assert.equal(pack.animations[0].entity, 'fx:soulfire');
  assert.equal(pack.source.manifest, 'source/source-manifest.json');
  assert.ok(pack.animations.every((animation) => !animation.entity.startsWith('floor:')));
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
