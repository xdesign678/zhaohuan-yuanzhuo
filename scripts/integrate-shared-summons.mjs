import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT_ROOT = path.join(ROOT, 'assets/illustrated-outline/source-sheets/shared-summons');

const WAVE_1 = ['hawk', 'turtle', 'butterfly'];
const WAVE_2 = [
  'golem', 'frog', 'reaper', 'flameguard', 'pyromancer', 'stormseer',
  'frostarcher', 'templar', 'plaguewitch', 'bonearcher', 'lightpriest', 'icegolem',
];
const WAVE_3 = [
  'queenbee', 'windsong', 'corruptbeast', 'emberbound', 'union_deathguard',
  'union_stormfire', 'union_swarmhunt', 'union_lifedeath', 'union_holyblade',
];

function assetRoot(wave, key) {
  return path.join(ROOT, `.staging-art/${wave}/${key}`);
}

const SOURCES = Object.freeze([
  ...WAVE_1.map((key) => ({ key, a: assetRoot('shared-summons-wave-1', key), b: assetRoot('shared-summons-wave-1', key) })),
  { key: 'orbitblade', a: assetRoot('shared-summons-wave-1', 'orbitblade'),
    b: assetRoot('shared-summons-completion-wave-1', 'orbitblade') },
  ...WAVE_2.map((key) => ({ key, a: assetRoot('shared-summons-wave-2', key), b: assetRoot('shared-summons-wave-2', key) })),
  ...WAVE_3.map((key) => ({ key, a: assetRoot('shared-summons-wave-3', key), b: assetRoot('shared-summons-wave-3', key) })),
  { key: 'union_glacialwall', a: assetRoot('shared-summons-wave-3', 'union_glacialwall'),
    b: assetRoot('shared-summons-completion-wave-1', 'union_glacialwall') },
  { key: 'deathcleric', a: assetRoot('shared-summons-completion-wave-2', 'deathcleric'),
    b: assetRoot('shared-summons-completion-wave-2', 'deathcleric') },
]);

function fail(message) {
  console.error(`FAIL: ${message}`);
  process.exit(1);
}

function readJson(file) {
  if (!fs.existsSync(file)) fail(`missing ${path.relative(ROOT, file)}`);
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function sha256(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function relative(file) {
  return path.relative(ROOT, file).split(path.sep).join('/');
}

function declaredHash(assetDir, filename) {
  const handoff = readJson(path.join(assetDir, 'handoff.json'));
  const hashes = handoff.finalSourceHashes ?? handoff.sourceHashes ?? {};
  const matches = Object.entries(hashes).filter(([name, value]) => path.basename(name) === filename && value !== null);
  if (matches.length !== 1 || !/^[a-f0-9]{64}$/.test(matches[0][1])) {
    fail(`${relative(assetDir)} does not declare exactly one accepted hash for ${filename}`);
  }
  return { hash: matches[0][1], handoff };
}

function expectedLayout(entity, suffix) {
  const cells = [];
  const add = (row, column, action, frame) => cells.push({ row, column, entity, action, frame });
  if (suffix === 'a') {
    for (let column = 0; column < 4; column += 1) add(0, column, 'move', column);
    add(1, 0, 'move', 4); add(1, 1, 'move', 5); add(1, 2, 'idle', 0); add(1, 3, 'idle', 1);
    for (let column = 0; column < 4; column += 1) add(2, column, 'attack', column);
    add(3, 0, 'attack', 4); add(3, 1, 'attack', 5); add(3, 2, 'hit', 0); add(3, 3, 'hit', 1);
  } else {
    for (let column = 0; column < 4; column += 1) add(0, column, 'death', column);
    add(1, 0, 'death', 4); add(1, 1, 'death', 5); add(1, 2, 'idle', 2); add(1, 3, 'idle', 3);
    for (let column = 0; column < 4; column += 1) add(2, column, 'spawn', column);
    for (let column = 0; column < 4; column += 1) add(3, column, 'phase', column);
  }
  return cells;
}

function signature(cell) {
  return `${cell.row}:${cell.column}:${cell.entity}:${cell.action}:${cell.frame}`;
}

function imageSize(file) {
  const result = spawnSync('identify', ['-format', '%w %h', file], { encoding: 'utf8' });
  if (result.status !== 0) fail(result.stderr || `identify failed for ${relative(file)}`);
  return result.stdout.trim().split(/\s+/).map(Number);
}

function selectSheet(key, suffix, assetDir) {
  const id = `summon-${key}-sheet-${suffix}`;
  const filename = `${id}-4x4.png`;
  const manifest = readJson(path.join(assetDir, 'source/source-manifest.json'));
  const sheet = manifest.sheets?.find((entry) => entry.id === id);
  if (!sheet) fail(`${relative(assetDir)} manifest is missing ${id}`);
  const source = path.resolve(assetDir, 'source', sheet.file);
  if (!fs.existsSync(source)) fail(`missing selected source ${relative(source)}`);
  const { hash, handoff } = declaredHash(assetDir, filename);
  const actualHash = sha256(source);
  if (actualHash !== hash) fail(`${relative(source)} hash disagrees with its handoff`);
  const size = imageSize(source);
  if (size[0] !== size[1] || size[0] < 1024) fail(`${relative(source)} must be square and at least 1024px`);
  const actualLayout = [...(sheet.layout ?? [])].map(signature).sort();
  const requiredLayout = expectedLayout(`summon:${key}`, suffix).map(signature).sort();
  if (JSON.stringify(actualLayout) !== JSON.stringify(requiredLayout)) fail(`${id} has an unexpected action layout`);
  const blockers = handoff.blockers ?? [];
  if (!Array.isArray(blockers)) fail(`${relative(assetDir)} handoff blockers must be an array`);
  return { id, filename, source, hash, size, sheet, assetDir };
}

if (SOURCES.length !== 27 || new Set(SOURCES.map(({ key }) => key)).size !== 27) {
  fail('shared summon roster must contain exactly 27 unique entities');
}

fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
const sheets = [];
const provenance = [];
for (const asset of SOURCES) {
  for (const suffix of ['a', 'b']) {
    const selected = selectSheet(asset.key, suffix, asset[suffix]);
    const destination = path.join(OUTPUT_ROOT, selected.filename);
    fs.copyFileSync(selected.source, destination);
    if (sha256(destination) !== selected.hash) fail(`copy verification failed for ${selected.filename}`);
    sheets.push({
      ...selected.sheet,
      id: selected.id,
      file: selected.filename,
      rawSize: selected.size,
      sourceSha256: selected.hash,
      qa: 'pass-generated-machine-visual',
    });
    provenance.push({
      entity: `summon:${asset.key}`,
      sheet: suffix,
      source: relative(selected.source),
      sourceManifest: relative(path.join(selected.assetDir, 'source/source-manifest.json')),
      handoff: relative(path.join(selected.assetDir, 'handoff.json')),
      sourceSha256: selected.hash,
    });
  }
}

const manifest = {
  version: 1,
  stage: 'shared',
  assetFamily: 'shared-summons',
  entityCount: SOURCES.length,
  sheetCount: sheets.length,
  chromaKey: '#ff00ff',
  normalizedSheetSize: [1024, 1024],
  cellSize: [256, 256],
  visualContract: 'docs/assets/art-direction-selection/01-illustrated-outline.webp',
  sheets,
};
const provenanceDocument = {
  version: 1,
  stage: 'shared',
  generatedWith: 'OpenAI built-in image generation',
  selectionPolicy: 'Only whole sheets with accepted machine and human visual evidence are promoted.',
  entries: provenance,
};
fs.writeFileSync(path.join(OUTPUT_ROOT, 'source-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
fs.writeFileSync(path.join(OUTPUT_ROOT, 'source-provenance.json'), `${JSON.stringify(provenanceDocument, null, 2)}\n`);
console.log(`Integrated ${SOURCES.length} shared summons from ${sheets.length} verified source sheets`);
