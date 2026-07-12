import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_SOURCE_ROOT = path.join(ROOT, 'assets/illustrated-outline/source-sheets/graveyard');
const DEFAULT_CHROMA_PROCESSOR = path.join(process.env.HOME || '/root', '.codex/skills/.system/imagegen/scripts/remove_chroma_key.py');
const SAFE_CONTENT = 224;
const CELL_SIZE = 256;
const COMPONENT_MIN_AREA = 1_000;
const ANCHOR_DRIFT_TOLERANCE = 4;
const BUILD_ENV = Object.freeze({
  ...process.env,
  LC_ALL: 'C',
  TZ: 'UTC',
  SOURCE_DATE_EPOCH: '0',
  MAGICK_THREAD_LIMIT: '1',
});

function fail(message) {
  console.error(message);
  process.exit(1);
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', env: BUILD_ENV });
  if (result.status !== 0) fail(result.stderr || result.stdout || `${command} failed`);
  return result.stdout;
}

function parseArgs(argv) {
  const options = {
    sourceRoot: DEFAULT_SOURCE_ROOT,
    chromaProcessor: DEFAULT_CHROMA_PROCESSOR,
    outputRoot: path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard'),
    sheets: [],
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--source-root') options.sourceRoot = path.resolve(argv[++index] ?? '');
    else if (argument === '--chroma-processor') options.chromaProcessor = path.resolve(argv[++index] ?? '');
    else if (argument === '--output-root') options.outputRoot = path.resolve(argv[++index] ?? '');
    else if (argument === '--sheet') options.sheets.push(argv[++index] ?? '');
    else fail(`Unknown argument: ${argument}`);
  }
  return options;
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function parseComponents(output) {
  const components = [];
  const pattern = /^\s+(\d+): (\d+)x(\d+)\+(\d+)\+(\d+) ([\d.]+),([\d.]+) (\d+) gray\((\d+)\)$/;
  for (const line of output.split('\n')) {
    const match = line.match(pattern);
    if (!match) continue;
    const [, id, width, height, x, y, centroidX, centroidY, area, color] = match.map(Number);
    components.push({ id, width, height, x, y, centroidX, centroidY, area, color });
  }
  return components;
}

function cellDescriptors(sheet) {
  if (Object.hasOwn(sheet, 'layout')) {
    if (!Array.isArray(sheet.layout)) fail(`${sheet.id} layout must be an array`);
    const [columns, rows] = sheet.grid ?? [];
    if (!Number.isInteger(columns) || columns <= 0 || !Number.isInteger(rows) || rows <= 0) {
      fail(`${sheet.id} grid must contain two positive integers`);
    }
    const expectedLength = columns * rows;
    if (sheet.layout.length !== expectedLength) {
      fail(`${sheet.id} layout length must be ${expectedLength} for complete grid coverage`);
    }
    const occupied = new Set();
    const descriptors = sheet.layout.map((cell, index) => {
      const label = `${sheet.id} layout[${index}]`;
      if (!Number.isInteger(cell?.row)) fail(`${label} row must be an integer`);
      if (cell.row < 0 || cell.row >= rows) fail(`${label} row is outside grid range 0-${rows - 1}`);
      if (!Number.isInteger(cell?.column)) fail(`${label} column must be an integer`);
      if (cell.column < 0 || cell.column >= columns) {
        fail(`${label} column is outside grid range 0-${columns - 1}`);
      }
      const position = `${cell.row}:${cell.column}`;
      if (occupied.has(position)) fail(`${label} is a duplicate cell at row ${cell.row}, column ${cell.column}`);
      occupied.add(position);
      if (typeof cell.entity !== 'string' || cell.entity.trim().length === 0) {
        fail(`${label} entity must be non-empty`);
      }
      if (typeof cell.action !== 'string' || cell.action.trim().length === 0) {
        fail(`${label} action must be non-empty`);
      }
      if (!Number.isInteger(cell.frame) || cell.frame < 0) fail(`${label} frame must be a non-negative integer`);
      return { id: `${cell.entity}:${cell.action}:${cell.frame}`, entity: cell.entity, action: cell.action,
        frame: cell.frame, row: cell.row, column: cell.column };
    });
    if (occupied.size !== expectedLength) fail(`${sheet.id} layout must provide complete grid coverage`);
    return descriptors;
  }
  if (sheet.columns && sheet.rows) {
    return sheet.rows.flatMap((action, row) => sheet.columns.map((entity, column) => (
      { id: `${entity}:${action}`, entity, action, frame: 0, row, column })));
  }
  if (sheet.cellsRowMajor && sheet.action) {
    return sheet.cellsRowMajor.map((entity, index) => ({ id: `${entity}:${sheet.action}`, entity,
      action: sheet.action, frame: 0, row: Math.floor(index / sheet.grid[0]), column: index % sheet.grid[0] }));
  }
  if (sheet.cellsRowMajor && sheet.entity) {
    return sheet.cellsRowMajor.map((label, index) => {
      const match = label.match(/^(.*)-(\d+)$/);
      if (!match) fail(`Invalid action-frame label in ${sheet.id}: ${label}`);
      return { id: `${sheet.entity}:${match[1]}:${match[2]}`, entity: sheet.entity, action: match[1],
        frame: Number(match[2]), row: Math.floor(index / sheet.grid[0]), column: index % sheet.grid[0] };
    });
  }
  fail(`Unsupported source sheet layout: ${sheet.id}`);
}

function safeName(value) {
  return value.replaceAll(':', '-').replaceAll(/[^a-z0-9_-]/gi, '-');
}

function imageSize(file) {
  return run('identify', ['-format', '%w %h', file]).trim().split(/\s+/).map(Number);
}

function processSheet(sheet, options, tempRoot) {
  const source = path.join(options.sourceRoot, sheet.file);
  if (!fs.existsSync(source)) fail(`Missing source sheet: ${source}`);
  const [rawWidth, rawHeight] = imageSize(source);
  if (rawWidth !== rawHeight || rawWidth < 1024) fail(`${sheet.id} must be a square image at least 1024px`);

  const normalized = path.join(tempRoot, `${sheet.id}-normalized.png`);
  const normalizedOpaque = path.join(tempRoot, `${sheet.id}-normalized-opaque.png`);
  const alpha = path.join(tempRoot, `${sheet.id}-alpha.png`);
  const binary = path.join(tempRoot, `${sheet.id}-binary.png`);
  run('convert', [source, '-filter', 'Lanczos', '-resize', '1024x1024!', normalizedOpaque]);
  run('python3', [options.chromaProcessor, '--input', normalizedOpaque, '--out', normalized,
    '--auto-key', 'border', '--soft-matte', '--transparent-threshold', '10',
    '--opaque-threshold', '120', '--despill', '--edge-contract', '1', '--force']);
  run('convert', [normalized, '-alpha', 'extract', alpha]);
  run('convert', [alpha, '-threshold', '1', binary]);

  const verbose = run('convert', [binary, '-define', 'connected-components:verbose=true',
    '-connected-components', '8', 'null:']);
  const foreground = parseComponents(verbose).filter((component) => component.color > 0);
  const major = foreground.filter((component) => component.area >= COMPONENT_MIN_AREA);
  const descriptors = cellDescriptors(sheet);
  const sourceCellWidth = 1024 / sheet.grid[0];
  const sourceCellHeight = 1024 / sheet.grid[1];
  if (major.length !== descriptors.length) {
    fail(`${sheet.id} expected ${descriptors.length} major components, found ${major.length}`);
  }

  const cells = descriptors.map((descriptor) => {
    const matches = major.filter((component) =>
      Math.floor(component.centroidX / sourceCellWidth) === descriptor.column
      && Math.floor(component.centroidY / sourceCellHeight) === descriptor.row);
    if (matches.length !== 1) fail(`${sheet.id}/${descriptor.id} expected one major component, found ${matches.length}`);
    const component = matches[0];
    const footpoint = {
      x: (component.x + component.width / 2 - descriptor.column * sourceCellWidth) * CELL_SIZE / sourceCellWidth,
      y: (component.y + component.height - descriptor.row * sourceCellHeight) * CELL_SIZE / sourceCellHeight,
    };
    const mask = path.join(tempRoot, `${sheet.id}-${component.id}-mask.png`);
    const selectedAlpha = path.join(tempRoot, `${sheet.id}-${component.id}-alpha.png`);
    const isolated = path.join(tempRoot, `${sheet.id}-${component.id}-isolated.png`);
    const trimmed = path.join(tempRoot, `${sheet.id}-${component.id}-trimmed.png`);
    run('convert', [binary, '-define', `connected-components:keep=${component.id}`,
      '-connected-components', '8', '-threshold', '0', mask]);
    run('convert', [alpha, mask, '-compose', 'Multiply', '-composite', selectedAlpha]);
    run('convert', [normalized, selectedAlpha, '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', isolated]);
    run('convert', [isolated, '-trim', '+repage', '-resize', `${SAFE_CONTENT}x${SAFE_CONTENT}`, trimmed]);
    const [contentWidth, contentHeight] = imageSize(trimmed);

    const relativeFile = path.join('frames', safeName(descriptor.entity), `${descriptor.action}-${descriptor.frame}.png`);
    const destination = path.join(options.outputRoot, relativeFile);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    run('convert', ['-size', `${CELL_SIZE}x${CELL_SIZE}`, 'xc:none', trimmed,
      '-gravity', 'South', '-geometry', '+0+16', '-composite', destination]);
    return {
      ...descriptor,
      file: relativeFile.split(path.sep).join('/'),
      canvas: [CELL_SIZE, CELL_SIZE],
      content: { width: contentWidth, height: contentHeight },
      anchor: { x: 0.5, y: 0.9375 },
      sourceFootpoint: { ...footpoint, coordinateSpace: 'runtime-cell' },
      sourceComponent: component.id,
      sourceBounds: { x: component.x, y: component.y, width: component.width, height: component.height },
    };
  });

  let anchorDrift;
  if (Object.hasOwn(sheet, 'layout')) {
    const grouped = new Map();
    for (const cell of cells) {
      const key = `${cell.entity}\0${cell.action}`;
      const group = grouped.get(key) ?? [];
      group.push(cell);
      grouped.set(key, group);
    }
    const groups = [];
    for (const group of grouped.values()) {
      if (group.length < 2) continue;
      const x = group.map((cell) => cell.sourceFootpoint.x);
      const y = group.map((cell) => cell.sourceFootpoint.y);
      const maxDriftX = Math.max(...x) - Math.min(...x);
      const maxDriftY = Math.max(...y) - Math.min(...y);
      const [{ entity, action }] = group;
      groups.push({ entity, action, maxDriftX, maxDriftY });
      if (maxDriftX > ANCHOR_DRIFT_TOLERANCE || maxDriftY > ANCHOR_DRIFT_TOLERANCE) {
        fail(`${sheet.id}/${entity}/${action} anchor drift x=${maxDriftX}px y=${maxDriftY}px exceeds tolerance ${ANCHOR_DRIFT_TOLERANCE}px`);
      }
    }
    anchorDrift = { enabled: true, tolerancePx: ANCHOR_DRIFT_TOLERANCE,
      coordinateSpace: 'runtime-cell', groups };
  }

  return {
    id: sheet.id,
    grid: sheet.grid,
    source: path.posix.join('assets/illustrated-outline/source-sheets/graveyard', sheet.file),
    sourceSha256: sha256(source),
    rawSize: [rawWidth, rawHeight],
    majorComponentCount: major.length,
    ignoredSmallComponentCount: foreground.length - major.length,
    ...(anchorDrift ? { anchorDrift } : {}),
    cells,
  };
}

const options = parseArgs(process.argv.slice(2));
if (!fs.existsSync(options.chromaProcessor)) fail(`Missing chroma processor: ${options.chromaProcessor}`);
const sourceManifest = path.join(options.sourceRoot, 'source-manifest.json');
const manifest = JSON.parse(fs.readFileSync(sourceManifest, 'utf8'));
const selected = options.sheets.length
  ? manifest.sheets.filter((sheet) => options.sheets.includes(sheet.id))
  : manifest.sheets.filter((sheet) => fs.existsSync(path.join(options.sourceRoot, sheet.file)));
if (selected.length !== (options.sheets.length || selected.length)) fail('One or more requested sheet ids are unknown');
for (const sheet of selected) cellDescriptors(sheet);
fs.mkdirSync(options.outputRoot, { recursive: true });
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-pipeline-'));
try {
  const report = {
    version: 1,
    stage: 'graveyard',
    normalizedSheetSize: [1024, 1024],
    cellSize: [CELL_SIZE, CELL_SIZE],
    chromaProcessor: 'auto-border-soft-matte-despill-edge-contract-1',
    sheets: selected.map((sheet) => processSheet(sheet, options, tempRoot)),
  };
  fs.writeFileSync(path.join(options.outputRoot, 'pipeline-report.json'), `${JSON.stringify(report, null, 2)}\n`);
  console.log(`Processed ${report.sheets.length} graveyard source sheet(s) into ${options.outputRoot}`);
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
