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
const ALIGNMENT_TRANSLATION_LIMIT = 32;
const ALIGNMENT_SAFE_BORDER = 4;
const FOOT_BAND_START = 0.72;
const FOOT_X_INSET = 0.15;
const FOOT_ALIGNED_ACTIONS = new Set(['idle', 'move', 'attack', 'hit', 'cast', 'spawn', 'telegraph', 'phase']);
const BUILD_ENV = Object.freeze({
  ...process.env,
  LC_ALL: 'C',
  TZ: 'UTC',
  SOURCE_DATE_EPOCH: '0',
  MAGICK_THREAD_LIMIT: '1',
});

export class GraveyardAssetError extends Error {
  constructor(message) {
    super(message);
    this.name = 'GraveyardAssetError';
  }
}

function fail(message) {
  throw new GraveyardAssetError(message);
}

function run(command, args) {
  const result = spawnSync(command, args, { encoding: 'utf8', env: BUILD_ENV });
  if (result.status !== 0) fail(result.stderr || result.stdout || `${command} failed`);
  return result.stdout;
}

function parseArgs(argv) {
  const options = {
    stage: 'graveyard',
    sourceRoot: DEFAULT_SOURCE_ROOT,
    chromaProcessor: DEFAULT_CHROMA_PROCESSOR,
    outputRoot: path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard'),
    sheets: [],
  };
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === '--stage') options.stage = argv[++index] ?? '';
    else if (argument === '--source-root') options.sourceRoot = path.resolve(argv[++index] ?? '');
    else if (argument === '--chroma-processor') options.chromaProcessor = path.resolve(argv[++index] ?? '');
    else if (argument === '--output-root') options.outputRoot = path.resolve(argv[++index] ?? '');
    else if (argument === '--sheet') options.sheets.push(argv[++index] ?? '');
    else fail(`Unknown argument: ${argument}`);
  }
  if (!/^[a-z][a-z0-9_-]*$/.test(options.stage)) fail('Stage must be a non-empty lowercase identifier');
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

function measureFootpoint(mask, component, descriptor, sheet, tempRoot) {
  const sourceCellWidth = 1024 / sheet.grid[0];
  const sourceCellHeight = 1024 / sheet.grid[1];
  const cellLeft = descriptor.column * sourceCellWidth;
  const cellTop = descriptor.row * sourceCellHeight;
  const cropX = Math.floor(cellLeft + sourceCellWidth * FOOT_X_INSET);
  const cropRight = Math.ceil(cellLeft + sourceCellWidth * (1 - FOOT_X_INSET));
  const cropY = Math.floor(component.y + component.height * FOOT_BAND_START);
  const cropBottom = Math.ceil(component.y + component.height);
  const width = Math.max(1, cropRight - cropX);
  const height = Math.max(1, cropBottom - cropY);
  const footMask = path.join(tempRoot, `${sheet.id}-${component.id}-foot.png`);
  run('convert', [mask, '-crop', `${width}x${height}+${cropX}+${cropY}`, '+repage', footMask]);
  const verbose = run('convert', [footMask, '-define', 'connected-components:verbose=true',
    '-connected-components', '8', 'null:']);
  const foreground = parseComponents(verbose).filter((item) => item.color > 0 && item.area >= 4);
  if (foreground.length === 0) fail(`${sheet.id}/${descriptor.id} has no measurable foot pixels`);
  const area = foreground.reduce((sum, item) => sum + item.area, 0);
  const centroidX = foreground.reduce((sum, item) => sum + item.centroidX * item.area, 0) / area;
  return {
    x: (cropX + centroidX - cellLeft) * CELL_SIZE / sourceCellWidth,
    y: (component.y + component.height - cellTop) * CELL_SIZE / sourceCellHeight,
    method: 'lower-central-28pct-area-centroid',
  };
}

export function cellDescriptors(sheet) {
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

export function runtimeFramePath(descriptor) {
  return path.join('frames', safeName(descriptor.entity), `${descriptor.action}-${descriptor.frame}.png`)
    .split(path.sep).join('/');
}

function imageSize(file) {
  return run('identify', ['-format', '%w %h', file]).trim().split(/\s+/).map(Number);
}

function projectRelative(file) {
  const relative = path.relative(ROOT, file);
  return relative.startsWith('..') || path.isAbsolute(relative)
    ? file.split(path.sep).join('/')
    : relative.split(path.sep).join('/');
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
    const mask = path.join(tempRoot, `${sheet.id}-${component.id}-mask.png`);
    const selectedAlpha = path.join(tempRoot, `${sheet.id}-${component.id}-alpha.png`);
    const isolated = path.join(tempRoot, `${sheet.id}-${component.id}-isolated.png`);
    const trimmed = path.join(tempRoot, `${sheet.id}-${component.id}-trimmed.png`);
    run('convert', [binary, '-define', `connected-components:keep=${component.id}`,
      '-connected-components', '8', '-threshold', '0', mask]);
    const layoutAlignment = Object.hasOwn(sheet, 'layout');
    const standingCharacter = /^(player|summon|enemy):/.test(descriptor.entity)
      && FOOT_ALIGNED_ACTIONS.has(descriptor.action);
    const footpoint = layoutAlignment && standingCharacter
      ? measureFootpoint(mask, component, descriptor, sheet, tempRoot)
      : {
          x: (component.x + component.width / 2 - descriptor.column * sourceCellWidth)
            * CELL_SIZE / sourceCellWidth,
          y: (component.y + component.height - descriptor.row * sourceCellHeight)
            * CELL_SIZE / sourceCellHeight,
          method: descriptor.action === 'death'
            ? 'collapsed-silhouette-bottom-center'
            : 'component-bottom-center',
        };
    run('convert', [alpha, mask, '-compose', 'Multiply', '-composite', selectedAlpha]);
    run('convert', [normalized, selectedAlpha, '-alpha', 'off', '-compose', 'CopyOpacity', '-composite', isolated]);
    if (layoutAlignment) {
      const scale = Math.min(CELL_SIZE / sourceCellWidth, CELL_SIZE / sourceCellHeight);
      const width = Math.max(1, Math.round(component.width * scale));
      const height = Math.max(1, Math.round(component.height * scale));
      run('convert', [isolated, '-trim', '+repage', '-resize', `${width}x${height}!`, trimmed]);
    } else {
      run('convert', [isolated, '-trim', '+repage', '-resize', `${SAFE_CONTENT}x${SAFE_CONTENT}`, trimmed]);
    }
    const [contentWidth, contentHeight] = imageSize(trimmed);

    const relativeFile = runtimeFramePath(descriptor);
    const destination = path.join(options.outputRoot, relativeFile);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    let alignment;
    if (layoutAlignment) {
      const componentLeft = (component.x - descriptor.column * sourceCellWidth)
        * CELL_SIZE / sourceCellWidth;
      const componentTop = (component.y - descriptor.row * sourceCellHeight)
        * CELL_SIZE / sourceCellHeight;
      const componentWidth = component.width * CELL_SIZE / sourceCellWidth;
      const componentHeight = component.height * CELL_SIZE / sourceCellHeight;
      const normalizedFootX = (footpoint.x - componentLeft) / componentWidth;
      const normalizedFootY = (footpoint.y - componentTop) / componentHeight;
      const baseX = Math.round((CELL_SIZE - contentWidth) / 2);
      const baseY = CELL_SIZE - 16 - contentHeight;
      const preAlignmentFootpoint = {
        x: baseX + normalizedFootX * contentWidth,
        y: baseY + normalizedFootY * contentHeight,
      };
      const translation = {
        x: Math.round(CELL_SIZE / 2 - preAlignmentFootpoint.x),
        y: Math.round(CELL_SIZE - 16 - preAlignmentFootpoint.y),
      };
      if (Math.abs(translation.x) > ALIGNMENT_TRANSLATION_LIMIT
        || Math.abs(translation.y) > ALIGNMENT_TRANSLATION_LIMIT) {
        fail(`${sheet.id}/${descriptor.id} alignment translation x=${translation.x}px y=${translation.y}px exceeds safe limit ${ALIGNMENT_TRANSLATION_LIMIT}px`);
      }
      const placement = { x: baseX + translation.x, y: baseY + translation.y };
      if (placement.x < ALIGNMENT_SAFE_BORDER || placement.y < ALIGNMENT_SAFE_BORDER
        || placement.x + contentWidth > CELL_SIZE - ALIGNMENT_SAFE_BORDER
        || placement.y + contentHeight > CELL_SIZE - ALIGNMENT_SAFE_BORDER) {
        fail(`${sheet.id}/${descriptor.id} aligned content would cross the ${ALIGNMENT_SAFE_BORDER}px safe border`);
      }
      run('convert', ['-size', `${CELL_SIZE}x${CELL_SIZE}`, 'xc:none', trimmed,
        '-geometry', `+${placement.x}+${placement.y}`, '-composite', destination]);
      alignment = {
        enabled: true,
        method: footpoint.method,
        scaleMode: 'sheet-cell-preserving',
        translationLimitPx: ALIGNMENT_TRANSLATION_LIMIT,
        safeBorderPx: ALIGNMENT_SAFE_BORDER,
        preAlignmentFootpoint,
        translation,
        alignedFootpoint: {
          x: preAlignmentFootpoint.x + translation.x,
          y: preAlignmentFootpoint.y + translation.y,
        },
      };
    } else {
      run('convert', ['-size', `${CELL_SIZE}x${CELL_SIZE}`, 'xc:none', trimmed,
        '-gravity', 'South', '-geometry', '+0+16', '-composite', destination]);
    }
    return {
      ...descriptor,
      file: relativeFile.split(path.sep).join('/'),
      canvas: [CELL_SIZE, CELL_SIZE],
      content: { width: contentWidth, height: contentHeight },
      anchor: { x: 0.5, y: 0.9375 },
      sourceFootpoint: { ...footpoint, coordinateSpace: 'runtime-cell' },
      ...(alignment ? { alignment } : {}),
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
      const x = group.map((cell) => cell.alignment.alignedFootpoint.x);
      const y = group.map((cell) => cell.alignment.alignedFootpoint.y);
      const sourceX = group.map((cell) => cell.sourceFootpoint.x);
      const sourceY = group.map((cell) => cell.sourceFootpoint.y);
      const maxDriftX = Math.max(...x) - Math.min(...x);
      const maxDriftY = Math.max(...y) - Math.min(...y);
      const [{ entity, action }] = group;
      groups.push({ entity, action, maxDriftX, maxDriftY,
        sourceMaxDriftX: Math.max(...sourceX) - Math.min(...sourceX),
        sourceMaxDriftY: Math.max(...sourceY) - Math.min(...sourceY) });
      if (maxDriftX > ANCHOR_DRIFT_TOLERANCE || maxDriftY > ANCHOR_DRIFT_TOLERANCE) {
        fail(`${sheet.id}/${entity}/${action} anchor drift x=${maxDriftX}px y=${maxDriftY}px exceeds tolerance ${ANCHOR_DRIFT_TOLERANCE}px`);
      }
    }
    anchorDrift = { enabled: true, tolerancePx: ANCHOR_DRIFT_TOLERANCE,
      coordinateSpace: 'runtime-cell', groups };
  }

  return {
    id: sheet.id,
    layoutMode: Object.hasOwn(sheet, 'layout') ? 'explicit' : 'legacy',
    grid: sheet.grid,
    source: projectRelative(source),
    sourceSha256: sha256(source),
    rawSize: [rawWidth, rawHeight],
    majorComponentCount: major.length,
    ignoredSmallComponentCount: foreground.length - major.length,
    ...(anchorDrift ? { anchorDrift } : {}),
    cells,
  };
}

function main() {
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
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), `${options.stage}-pipeline-`));
  try {
    const reportPath = path.join(options.outputRoot, 'pipeline-report.json');
    const processedSheets = selected.map((sheet) => processSheet(sheet, options, tempRoot));
    let reportSheets = processedSheets;
    if (options.sheets.length && fs.existsSync(reportPath)) {
      const previous = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
      const processedById = new Map(processedSheets.map((sheet) => [sheet.id, sheet]));
      const previousById = new Map((previous.sheets ?? []).map((sheet) => [sheet.id, sheet]));
      reportSheets = manifest.sheets.flatMap((sheet) => {
        const entry = processedById.get(sheet.id) ?? previousById.get(sheet.id);
        return entry ? [{
          ...entry,
          grid: entry.grid ?? sheet.grid,
          layoutMode: entry.layoutMode ?? (Object.hasOwn(sheet, 'layout') ? 'explicit' : 'legacy'),
        }] : [];
      });
    }
    const report = {
      version: 1,
      stage: options.stage,
      normalizedSheetSize: [1024, 1024],
      cellSize: [CELL_SIZE, CELL_SIZE],
      chromaProcessor: 'auto-border-soft-matte-despill-edge-contract-1',
      sheets: reportSheets,
    };
    fs.writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`);
    console.log(`Processed ${processedSheets.length} ${options.stage} source sheet(s); report contains ${report.sheets.length} sheet(s)`);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
