import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_ASSET_ROOT = path.join(ROOT, 'assets/illustrated-outline');
const SOURCE_MANIFEST = path.join(DEFAULT_ASSET_ROOT, 'source-sheets/graveyard/source-manifest.json');
const REFERENCE_PACK = path.join(DEFAULT_ASSET_ROOT, 'packs/reference-prototype.v2.json');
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
  return result.stdout.trim();
}

function parseArgs(argv) {
  const options = {
    assetRoot: DEFAULT_ASSET_ROOT,
    runtimeRoot: path.join(DEFAULT_ASSET_ROOT, 'runtime/graveyard'),
    packOut: path.join(DEFAULT_ASSET_ROOT, 'packs/graveyard.v2.json'),
  };
  for (let index = 0; index < argv.length; index += 1) {
    const value = argv[++index];
    if (!value) fail(`Missing value for ${argv[index - 1]}`);
    if (argv[index - 1] === '--asset-root') options.assetRoot = path.resolve(value);
    else if (argv[index - 1] === '--runtime-root') options.runtimeRoot = path.resolve(value);
    else if (argv[index - 1] === '--pack-out') options.packOut = path.resolve(value);
    else fail(`Unknown argument: ${argv[index - 1]}`);
  }
  return options;
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function relativeAssetPath(assetRoot, file) {
  const relative = path.relative(assetRoot, file);
  if (relative.startsWith('..') || path.isAbsolute(relative)) fail(`${file} is outside asset root`);
  return relative.split(path.sep).join('/');
}

function fallbackEndpoint(entity) {
  const [namespace, key] = entity.split(':', 2);
  if (entity === 'pickup:union_token') return { renderer: 'canvas', key: 'pickup:union_token' };
  if (entity === 'pickup:soulmark') return { renderer: 'pixel', key: 'icon_banner' };
  if (entity === 'pickup:magnet') return { renderer: 'pixel', key: 'icon_magnet' };
  if (namespace === 'player') return { renderer: 'pixel', key: 'player' };
  if (entity === 'enemy:splitling') return { renderer: 'pixel', key: 'slime' };
  return { renderer: 'pixel', key };
}

function hitbox(entity) {
  if (entity === 'enemy:boss') return { x: 0.15, y: 0.08, width: 0.7, height: 0.84 };
  if (entity.startsWith('summon:')) return { x: 0.24, y: 0.18, width: 0.52, height: 0.72 };
  return { x: 0.25, y: 0.16, width: 0.5, height: 0.76 };
}

function duration(action, frame, frameCount) {
  const single = { idle: 1000, move: 160, attack: 220, hit: 180, death: 500 };
  if (frameCount === 1) return single[action] ?? 240;
  const paired = {
    telegraph: [260, 300],
    cast: [180, 180],
    phase: [300, 420],
    attack: [120, 160],
    death: [220, 500],
  };
  return paired[action]?.[frame] ?? 220;
}

function eventFrame(action, frameCount) {
  const last = frameCount - 1;
  if (action === 'attack' || action === 'hit') return { impact: last };
  if (action === 'cast') return { release: last };
  if (action === 'telegraph') return { ready: last };
  if (action === 'phase') return { change: last };
  if (action === 'death') return { complete: last };
  return {};
}

function buildAtlases(report, sourceManifest, options, tempRoot) {
  const atlasRoot = path.join(options.runtimeRoot, 'atlases');
  fs.mkdirSync(atlasRoot, { recursive: true });
  const sourceById = new Map(sourceManifest.sheets.map((sheet) => [sheet.id, sheet]));
  const atlases = {};

  for (const sheet of report.sheets) {
    const source = sourceById.get(sheet.id);
    if (!source) fail(`Missing source manifest entry for ${sheet.id}`);
    const [columns, rows] = source.grid;
    const atlasId = `graveyard-${sheet.id}`;
    const png = path.join(tempRoot, `${sheet.id}.png`);
    const webp = path.join(atlasRoot, `${sheet.id}.webp`);
    const frames = sheet.cells.map((cell) => path.join(options.runtimeRoot, cell.file));
    run('montage', [...frames, '-tile', `${columns}x${rows}`, '-geometry', '256x256+0+0',
      '-background', 'none', png]);
    run('convert', [png, '-define', 'webp:lossless=true', webp]);
    const bytes = fs.readFileSync(webp);
    atlases[atlasId] = {
      src: relativeAssetPath(options.assetRoot, webp),
      width: columns * 256,
      height: rows * 256,
      bytes: bytes.length,
      sha256: sha256(bytes),
      format: 'webp',
      qualityTier: 'high',
    };
    for (const cell of sheet.cells) {
      cell.atlas = atlasId;
      cell.rect = { x: cell.column * 256, y: cell.row * 256, width: 256, height: 256 };
      cell.sourceSheet = sheet.id;
    }
  }
  return atlases;
}

function buildAnimations(report) {
  const groups = new Map();
  for (const sheet of report.sheets) {
    for (const cell of sheet.cells) {
      const key = `${cell.entity}|${cell.action}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(cell);
    }
  }
  return [...groups.values()].map((cells) => {
    cells.sort((left, right) => left.frame - right.frame);
    const [{ entity, action }] = cells;
    for (const [index, cell] of cells.entries()) {
      if (cell.frame !== index) fail(`${entity}/${action} frames must be continuous from zero`);
    }
    return {
      entity,
      skin: 'illustrated-outline',
      action,
      direction: 'none',
      eventFrame: eventFrame(action, cells.length),
      fallback: [fallbackEndpoint(entity)],
      qualityTier: 'high',
      productionReady: true,
      sourceFrame: cells.map((cell) => `${cell.sourceSheet}:r${cell.row + 1}c${cell.column + 1}`).join(','),
      frames: cells.map((cell) => ({
        frame: cell.frame,
        duration: duration(action, cell.frame, cells.length),
        anchor: cell.anchor,
        hitbox: hitbox(entity),
        atlas: cell.atlas,
        rect: cell.rect,
      })),
    };
  }).sort((left, right) => {
    const leftKey = `${left.entity}:${left.action}`;
    const rightKey = `${right.entity}:${right.action}`;
    return leftKey < rightKey ? -1 : leftKey > rightKey ? 1 : 0;
  });
}

function addEnvironment(atlases, animations) {
  const reference = JSON.parse(fs.readFileSync(REFERENCE_PACK, 'utf8'));
  for (const id of ['reference-props-high', 'reference-floors-high']) atlases[id] = reference.atlases[id];
  const environment = reference.animations.filter((item) =>
    item.entity === 'floor:graveyard'
    || item.entity.startsWith('terrain:')
    || item.entity === 'pickup:shrine'
    || item.entity.startsWith('prop:'));
  const floors = environment.filter((item) => item.entity === 'floor:graveyard');
  const floor = {
    ...floors[0],
    skin: 'illustrated-outline',
    productionReady: true,
    sourceFrame: floors.map((item) => item.sourceFrame).join(','),
    frames: floors.map((item, frame) => ({ ...item.frames[0], frame })),
  };
  const props = environment.filter((item) => item.entity !== 'floor:graveyard').map((item) => ({
    ...item,
    skin: 'illustrated-outline',
    productionReady: true,
  }));
  return animations.concat(floor, props);
}

const options = parseArgs(process.argv.slice(2));
const reportPath = path.join(options.runtimeRoot, 'pipeline-report.json');
if (!fs.existsSync(reportPath)) fail(`Missing pipeline report: ${reportPath}`);
const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
const sourceManifest = JSON.parse(fs.readFileSync(SOURCE_MANIFEST, 'utf8'));
const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-atlases-'));
try {
  const atlases = buildAtlases(report, sourceManifest, options, tempRoot);
  const animations = addEnvironment(atlases, buildAnimations(report));
  const revision = sha256(JSON.stringify({ atlases, animations }));
  const pack = {
    $schema: '../manifest.v2.schema.json',
    kind: 'pack',
    version: 2,
    releaseStatus: 'production',
    pack: { id: 'graveyard', stage: 'graveyard', revision },
    source: {
      manifest: 'assets/illustrated-outline/source-sheets/graveyard/source-manifest.json',
      visualContract: 'docs/assets/art-direction-selection/01-illustrated-outline.webp',
      note: 'G2 graveyard production entity pack; gameplay timing remains owned by the pixel-era simulation.',
    },
    atlases,
    animations,
  };
  fs.mkdirSync(path.dirname(options.packOut), { recursive: true });
  fs.writeFileSync(options.packOut, `${JSON.stringify(pack, null, 2)}\n`);
  console.log(`Built ${Object.keys(atlases).length} atlases and ${animations.length} animations`);
} finally {
  fs.rmSync(tempRoot, { recursive: true, force: true });
}
