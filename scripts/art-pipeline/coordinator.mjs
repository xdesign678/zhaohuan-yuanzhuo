import crypto from 'node:crypto';
import fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { validateBudget } from './budget.mjs';
import {
  asciiCompare,
  buildTreeManifest,
  canonicalJson,
  compareTrees,
  resolveWithinRoot,
} from './canonical.mjs';
import { loadPipelineConfig, parseJsonStrict } from './config.mjs';
import { validateImageContract } from './image-contract.mjs';
import { validatePixelFiles } from './pixel-validator.mjs';
import { publishArtRevision } from './transaction.mjs';

const REPOSITORY_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_CONFIG = path.join(REPOSITORY_ROOT, 'assets/illustrated-outline/pipeline/project.v1.json');
const DEFAULT_RUNTIME = path.join(REPOSITORY_ROOT, 'assets/illustrated-outline/runtime/graveyard');
const DEFAULT_PACK = path.join(REPOSITORY_ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');
const DEFAULT_MANIFEST = path.join(REPOSITORY_ROOT, 'assets/illustrated-outline/manifest.v2.json');

export const G2_GOLDEN = Object.freeze({
  commit: 'ead43df3aad011d95a9e7bcf08e8d5a07cf0b103',
  runtimeRootHash: '5362f064ff8840db958023d13be7fd71460388667600df093cb3781edae95875',
  packSha256: 'fecf06e4e96ac7312ac216df11019ac7c70752df66d27d63d7906e3140ba9df5',
  reportSha256: 'dc010d04f032736d7a0494cf2ea14bb5ac58a2c94b6a8689dc38302dc2202967',
  manifestSha256: 'fe721975c07aac09045220fb26a26582f242e1bf23b2ff25bf55689c572ee3dc',
  rgbaSha256: 'ed1798a20c497c8fe9b8b90958594e9ce90fa2fb087dbc5cc4da0fd1fd216905',
  configSha256: 'cc1f5228db38efc3659a6abbea1d88ec9884028f8818f75b8661c0b213be0ae8',
  configuredFrames: 492,
  runtimeFrames: 501,
  productionAtlases: 32,
});

const G2_BUDGET_ERRORS = Object.freeze([
  'FRAME_CACHE_BYTES_EXCEEDED',
  'FRAME_CACHE_ENTRIES_EXCEEDED',
  'PACK_BYTES_EXCEEDED',
  'REQUEST_COUNT_EXCEEDED',
  'RESIDENT_DECODED_BYTES_EXCEEDED',
  'SHARD_BYTES_EXCEEDED',
  'SHARD_DECODED_BYTES_EXCEEDED',
  'SHARD_FRAMES_EXCEEDED',
  'TRANSITION_BYTES_EXCEEDED',
]);

export const G2_LEGACY_RUNTIME_FRAMES = Object.freeze([
  'frames/player-default/attack-0.png',
  'frames/player-default/reserve-0.png',
  'frames/player-default/reserve-1.png',
  'frames/player-default/reserve-2.png',
  'frames/player-default/reserve-3.png',
  'frames/player-default/victory-0.png',
  'frames/player-default/victory-1.png',
  'frames/player-default/victory-2.png',
  'frames/player-default/victory-3.png',
]);

export class CoordinatorError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'CoordinatorError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashFile(file) {
  return sha256(fs.readFileSync(file));
}

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

function normalizePngBytes(bytes, label) {
  if (bytes.length < PNG_SIGNATURE.length || !bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new CoordinatorError('PNG_INVALID', `Invalid PNG signature: ${label}`);
  }
  const chunks = [bytes.subarray(0, 8)];
  let offset = 8;
  let ended = false;
  while (offset < bytes.length) {
    if (offset + 12 > bytes.length) throw new CoordinatorError('PNG_INVALID', `Truncated PNG chunk: ${label}`);
    const length = bytes.readUInt32BE(offset);
    const end = offset + 12 + length;
    if (end > bytes.length) throw new CoordinatorError('PNG_INVALID', `PNG chunk exceeds file: ${label}`);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) throw new CoordinatorError('PNG_INVALID', `Invalid PNG chunk type in ${label}`);
    if (type === 'tIME' && length !== 7) throw new CoordinatorError('PNG_INVALID', `Invalid tIME chunk in ${label}`);
    if (type !== 'tIME') chunks.push(bytes.subarray(offset, end));
    offset = end;
    if (type === 'IEND') {
      ended = true;
      break;
    }
  }
  if (!ended || offset !== bytes.length) throw new CoordinatorError('PNG_INVALID', `Invalid PNG terminator: ${label}`);
  return Buffer.concat(chunks);
}

function readJson(file) {
  return parseJsonStrict(fs.readFileSync(file, 'utf8'), file);
}

function regularFile(root, relative) {
  const file = resolveWithinRoot(root, relative);
  const stat = fs.lstatSync(file);
  if (stat.isSymbolicLink()) throw new CoordinatorError('SYMLINK', `Symlink candidate entry is forbidden: ${relative}`);
  if (!stat.isFile()) throw new CoordinatorError('CANDIDATE_ENTRY_INVALID', `Candidate entry is not a regular file: ${relative}`);
  return file;
}

function dimensions(file) {
  const result = spawnSync('identify', ['-format', '%w %h', file], { encoding: 'utf8' });
  if (result.status !== 0) {
    throw new CoordinatorError('IMAGE_UNREADABLE', `Cannot identify image: ${file}`, result.stderr.trim());
  }
  const [width, height] = result.stdout.trim().split(/\s+/).map(Number);
  return { width, height };
}

function semanticKey(cell) {
  return `${cell.entity}|default|${cell.action}|none|high|${cell.frame}`;
}

function sortedCodes(errors) {
  return [...new Set(errors.map(({ code }) => code))].sort(asciiCompare);
}

function issue(code, subject, actual, expected) {
  return { code, subject, actual, expected };
}

function frameSequenceKey(frameKey) {
  return frameKey.slice(0, frameKey.lastIndexOf('|'));
}

function componentUnion(components) {
  const minX = Math.min(...components.map(({ bounds }) => bounds.x));
  const minY = Math.min(...components.map(({ bounds }) => bounds.y));
  const maxX = Math.max(...components.map(({ bounds }) => bounds.x + bounds.width));
  const maxY = Math.max(...components.map(({ bounds }) => bounds.y + bounds.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export function verifyConfig(configPath = DEFAULT_CONFIG) {
  const config = loadPipelineConfig(configPath);
  return {
    ok: true,
    version: 1,
    shard: config.shard,
    atlasCount: config.atlases.length,
    frameCount: config.frames.length,
    configSha256: sha256(canonicalJson(config)),
  };
}

export function digestTree(root) {
  const manifest = buildTreeManifest(root);
  return {
    ok: true,
    version: 1,
    rootHash: manifest[0].sha256,
    manifestSha256: sha256(canonicalJson(manifest)),
    entries: manifest.length,
    files: manifest.filter(({ type }) => type === 'file').length,
  };
}

export function normalizePngMetadata(root) {
  const absoluteRoot = path.resolve(root);
  const pngEntries = buildTreeManifest(absoluteRoot)
    .filter(({ path: entryPath, type }) => type === 'file' && entryPath.endsWith('.png'));
  let changed = 0;
  for (const [index, entry] of pngEntries.entries()) {
    const file = resolveWithinRoot(absoluteRoot, entry.path);
    const bytes = fs.readFileSync(file);
    const normalized = normalizePngBytes(bytes, entry.path);
    if (normalized.equals(bytes)) continue;
    const temporary = `${file}.art-build-normalize-${process.pid}-${index}`;
    try {
      fs.writeFileSync(temporary, normalized, { flag: 'wx', mode: fs.statSync(file).mode });
      fs.renameSync(temporary, file);
      changed += 1;
    } finally {
      fs.rmSync(temporary, { force: true });
    }
  }
  return { ok: true, files: pngEntries.length, changed, rootHash: digestTree(absoluteRoot).rootHash };
}

export function rgbaPixelDigest(root) {
  const absoluteRoot = path.resolve(root);
  const relativePaths = buildTreeManifest(absoluteRoot)
    .filter(({ path: entryPath, type }) => type === 'file' && entryPath.startsWith('frames/') && entryPath.endsWith('.png'))
    .map(({ path: entryPath }) => entryPath);
  const digest = crypto.createHash('sha256').update(canonicalJson(relativePaths));
  let bytes = 0;
  for (let offset = 0; offset < relativePaths.length; offset += 64) {
    const files = relativePaths.slice(offset, offset + 64).map((entryPath) => resolveWithinRoot(absoluteRoot, entryPath));
    const expectedBytes = files.length * 256 * 256 * 4;
    const result = spawnSync('convert', [...files, '-depth', '8', 'RGBA:-'], { maxBuffer: expectedBytes + 1024 * 1024 });
    if (result.status !== 0 || result.stdout.length !== expectedBytes) {
      throw new CoordinatorError('RGBA_DIGEST_FAILED', `Cannot decode complete RGBA frame inventory: ${absoluteRoot}`, String(result.stderr));
    }
    digest.update(result.stdout);
    bytes += result.stdout.length;
  }
  return {
    ok: true,
    frames: relativePaths.length,
    bytes,
    sha256: digest.digest('hex'),
  };
}

export function compareCandidateTrees(freshRoot, incrementalRoot) {
  const comparison = compareTrees(freshRoot, incrementalRoot);
  return { ok: comparison.equal, ...comparison };
}

function candidateModel(config, candidateRoot, packPath, errors, options = {}) {
  const pipelineReportPath = regularFile(candidateRoot, 'pipeline-report.json');
  const pipelineReport = readJson(pipelineReportPath);
  const pack = readJson(packPath);
  const allReportFrames = pipelineReport.sheets.flatMap((sheet) => sheet.cells.map((cell) => ({ ...cell, sheet: sheet.id })));
  const reportBySourceCell = new Map();
  for (const cell of allReportFrames) {
    const sourceKey = `${cell.sheet}\0${cell.row}\0${cell.column}`;
    if (reportBySourceCell.has(sourceKey)) errors.push(issue('REPORT_SOURCE_CELL_DUPLICATE', sourceKey, 'duplicate', 'unique'));
    reportBySourceCell.set(sourceKey, cell);
  }
  const configuredFrames = new Map(config.frames.map((frame) => [frame.semanticKey, frame]));
  const configuredSourceCells = new Set(config.frames.map(({ sourceCell }) => `${sourceCell.sheet}\0${sourceCell.row}\0${sourceCell.column}`));
  const configuredOutputPaths = new Set(config.frames.map(({ outputPath }) => outputPath));
  const configuredAtlases = new Map(config.atlases.map((atlas) => [atlas.id, atlas]));
  const productionAtlases = Object.entries(pack.atlases)
    .filter(([id]) => id.startsWith(`${config.shard}-`))
    .sort(([left], [right]) => asciiCompare(left, right));

  const animationFrames = new Map();
  const animationSequences = new Map();
  for (const animation of pack.animations) {
    const shardFrames = animation.frames.filter(({ atlas }) => atlas.startsWith(`${config.shard}-`));
    if (shardFrames.length === 0) continue;
    const sequenceKey = `${animation.entity}|default|${animation.action}|none|${animation.qualityTier}`;
    if (animationSequences.has(sequenceKey)) {
      errors.push(issue('PACK_SEQUENCE_DUPLICATE', sequenceKey, 'duplicate', 'unique'));
    } else {
      animationSequences.set(sequenceKey, animation);
    }
    for (const frame of shardFrames) {
      const key = `${animation.entity}|default|${animation.action}|none|${animation.qualityTier}|${frame.frame}`;
      if (animationFrames.has(key)) {
        errors.push(issue('PACK_FRAME_DUPLICATE', key, 'duplicate', 'unique'));
        continue;
      }
      animationFrames.set(key, frame);
    }
  }

  if (animationFrames.size !== config.frames.length) errors.push(issue('FRAME_COUNT_MISMATCH', 'frames', animationFrames.size, config.frames.length));
  if (productionAtlases.length !== config.atlases.length) errors.push(issue('ATLAS_COUNT_MISMATCH', 'atlases', productionAtlases.length, config.atlases.length));
  const productionAtlasIds = new Set(productionAtlases.map(([id]) => id));
  for (const atlas of config.atlases) {
    if (!productionAtlasIds.has(atlas.id)) errors.push(issue('PACK_ATLAS_MISSING', atlas.id, null, atlas.outputPath));
  }
  for (const key of animationFrames.keys()) {
    if (!configuredFrames.has(key)) errors.push(issue('UNCONFIGURED_FRAME', key, 'pack frame', null));
  }
  const allowedLegacyReportPaths = options.allowedLegacyReportPaths ?? new Set();
  for (const cell of allReportFrames) {
    const sourceKey = `${cell.sheet}\0${cell.row}\0${cell.column}`;
    if (configuredSourceCells.has(sourceKey) || configuredOutputPaths.has(cell.file)
      || allowedLegacyReportPaths.has(cell.file)) continue;
    errors.push(issue('UNCONFIGURED_REPORT_FRAME', sourceKey, cell.file, 'pack frame, superseded output, or approved exact-golden legacy frame'));
  }

  const cellsByAtlas = new Map();
  const validatedSequences = new Set();
  const reportFrames = [];
  for (const configured of config.frames) {
    const key = configured.semanticKey;
    const sourceKey = `${configured.sourceCell.sheet}\0${configured.sourceCell.row}\0${configured.sourceCell.column}`;
    const cell = reportBySourceCell.get(sourceKey);
    if (!cell) {
      errors.push(issue('REPORT_SOURCE_CELL_MISSING', key, null, configured.sourceCell));
      continue;
    }
    reportFrames.push(cell);
    const reportKey = semanticKey(cell);
    if (reportKey !== key) errors.push(issue('REPORT_FRAME_IDENTITY_MISMATCH', key, reportKey, key));
    if (configured.outputPath !== cell.file) errors.push(issue('FRAME_PATH_MISMATCH', key, cell.file, configured.outputPath));
    const file = regularFile(candidateRoot, configured.outputPath);
    const canvas = dimensions(file);
    if (canvas.width !== cell.canvas[0] || canvas.height !== cell.canvas[1]) {
      errors.push(issue('FRAME_DIMENSIONS_MISMATCH', key, `${canvas.width}x${canvas.height}`, cell.canvas.join('x')));
    }
    const packed = animationFrames.get(key);
    if (!packed || packed.atlas !== configured.atlasId) errors.push(issue('PACK_FRAME_MISMATCH', key, packed?.atlas ?? null, configured.atlasId));
    const sequenceKey = frameSequenceKey(key);
    const animation = animationSequences.get(sequenceKey);
    if (!animation) errors.push(issue('PACK_SEQUENCE_MISSING', sequenceKey, null, 'one sequence'));
    if (animation && !validatedSequences.has(sequenceKey)) {
      validatedSequences.add(sequenceKey);
      const entries = config.frames.filter((candidate) => frameSequenceKey(candidate.semanticKey) === sequenceKey);
      const configuredEvents = Object.fromEntries(entries.flatMap(({ events }) => events.map(({ name, frame }) => [name, frame])));
      if (canonicalJson(configuredEvents) !== canonicalJson(animation.eventFrame ?? {})) {
        errors.push(issue('PACK_EVENT_MISMATCH', sequenceKey, animation.eventFrame ?? {}, configuredEvents));
      }
      const expectedProfile = `${pack.pack.id}.v${pack.version}#${animation.entity}|${animation.skin}|${animation.action}|${animation.direction}|${animation.qualityTier}`;
      if (configured.gameplayProfile !== expectedProfile) {
        errors.push(issue('GAMEPLAY_PROFILE_MISMATCH', sequenceKey, configured.gameplayProfile, expectedProfile));
      }
    }
    if (canonicalJson(configured.anchor) !== canonicalJson(cell.anchor)) {
      errors.push(issue('FRAME_ANCHOR_MISMATCH', key, cell.anchor, configured.anchor));
    }
    const content = packed?.visualRect
      ? {
          x: packed.visualRect.x - packed.rect.x,
          y: packed.visualRect.y - packed.rect.y,
          width: packed.visualRect.width,
          height: packed.visualRect.height,
        }
      : {
          x: Math.floor((canvas.width - cell.content.width) / 2),
          y: canvas.height - 16 - cell.content.height,
          width: cell.content.width,
          height: cell.content.height,
        };
    const declaredUnion = componentUnion(configured.components);
    if (canonicalJson(declaredUnion) !== canonicalJson(content)) {
      errors.push(issue('FRAME_COMPONENT_BOUNDS_MISMATCH', key, declaredUnion, content));
    }
    const frame = {
      id: key,
      file,
      sourceCell: configured.sourceCell,
      canvas,
      content,
      anchor: configured.anchor,
      components: configured.components,
      declaredSatelliteComponents: configured.components
        .filter(({ role }) => role === 'satellite')
        .map(({ id }) => id),
    };
    frame.transparentGutter = {
      top: frame.content.y,
      right: canvas.width - frame.content.x - frame.content.width,
      bottom: canvas.height - frame.content.y - frame.content.height,
      left: frame.content.x,
    };
    const list = cellsByAtlas.get(configured.atlasId) ?? [];
    list.push({ frame, packed, configured });
    cellsByAtlas.set(configured.atlasId, list);
  }

  const contracts = [];
  const pixelContracts = [];
  const budgetAtlases = [];
  for (const [atlasId, atlas] of productionAtlases) {
    const configured = configuredAtlases.get(atlasId);
    if (!configured) {
      errors.push(issue('UNCONFIGURED_ATLAS', atlasId, atlas.src, null));
      continue;
    }
    const file = regularFile(candidateRoot, configured.outputPath);
    const actualHash = hashFile(file);
    const actualBytes = fs.statSync(file).size;
    const actualDimensions = dimensions(file);
    if (actualHash !== atlas.sha256) errors.push(issue('ATLAS_HASH_MISMATCH', atlasId, actualHash, atlas.sha256));
    if (actualBytes !== atlas.bytes) errors.push(issue('ATLAS_BYTES_MISMATCH', atlasId, actualBytes, atlas.bytes));
    if (actualDimensions.width !== atlas.width || actualDimensions.height !== atlas.height) {
      errors.push(issue('ATLAS_DIMENSIONS_MISMATCH', atlasId, `${actualDimensions.width}x${actualDimensions.height}`, `${atlas.width}x${atlas.height}`));
    }
    const members = cellsByAtlas.get(atlasId) ?? [];
    const rects = members.map(({ frame, packed }) => ({
      ...packed?.rect,
      identity: { frameId: frame.id, sourceCell: frame.sourceCell },
    }));
    const contract = validateImageContract({
      frames: members.map(({ frame }) => frame),
      atlas: { width: atlas.width, height: atlas.height, rects },
    });
    contracts.push(...contract.errors.map((error) => ({ ...error, atlasId })));
    const pixelContract = validatePixelFiles({
      frames: members.map(({ frame }) => frame),
      atlas: { file, rects },
    }, { gutter: 4, componentAlphaThreshold: 4 });
    pixelContracts.push(...pixelContract.errors.map((error) => ({ ...error, atlasId })));
    budgetAtlases.push({ id: atlasId, width: atlas.width, height: atlas.height, bytes: actualBytes, rects });
  }

  return { pipelineReportPath, pipelineReport, pack, reportFrames, productionAtlases, contracts, pixelContracts, budgetAtlases };
}

export function verifyCandidate(options = {}) {
  const configPath = options.configPath ?? DEFAULT_CONFIG;
  const candidateRoot = path.resolve(options.candidateRoot ?? DEFAULT_RUNTIME);
  const packPath = path.resolve(options.packPath ?? DEFAULT_PACK);
  const config = loadPipelineConfig(configPath);
  const tree = digestTree(candidateRoot);
  const configReport = verifyConfig(configPath);
  const packSha256 = hashFile(packPath);
  const reportPath = path.join(candidateRoot, 'pipeline-report.json');
  const reportSha256 = hashFile(reportPath);
  const exactG2Bytes = tree.rootHash === G2_GOLDEN.runtimeRootHash
    && packSha256 === G2_GOLDEN.packSha256
    && reportSha256 === G2_GOLDEN.reportSha256
    && configReport.configSha256 === G2_GOLDEN.configSha256;
  const errors = [];
  const model = candidateModel(config, candidateRoot, packPath, errors, {
    allowedLegacyReportPaths: exactG2Bytes ? new Set(G2_LEGACY_RUNTIME_FRAMES) : new Set(),
  });
  const budget = validateBudget({
    tier: 'high',
    packJsonBytes: fs.statSync(packPath).size,
    atlases: model.budgetAtlases,
    shards: [{ id: config.shard, atlasIds: model.budgetAtlases.map(({ id }) => id) }],
    cache: { frames: model.reportFrames.map(() => ({ width: 256, height: 256 })), serviceWorkerBytes: 0 },
  });
  const exactG2 = exactG2Bytes
    && config.frames.length === G2_GOLDEN.configuredFrames
    && config.atlases.length === G2_GOLDEN.productionAtlases;
  const budgetCodes = sortedCodes(budget.errors);
  const compatibilityException = exactG2 && canonicalJson(budgetCodes) === canonicalJson(G2_BUDGET_ERRORS)
    ? {
        id: 'graveyard-maturity-approved-budget-v1',
        scope: 'exact-golden-only',
        approvedCommit: G2_GOLDEN.commit,
        errorCodes: budgetCodes,
        reason: 'The complete graveyard maturity pack predates this single-shard budget; any byte or inventory drift invalidates the exception.',
      }
    : null;
  const imageContract = { ok: model.contracts.length === 0, errors: model.contracts };
  const pixelContract = { ok: model.pixelContracts.length === 0, errors: model.pixelContracts };
  return {
    ok: errors.length === 0 && imageContract.ok && pixelContract.ok && (budget.ok || compatibilityException !== null),
    version: 1,
    config: configReport,
    candidate: {
      rootHash: tree.rootHash,
      manifestSha256: tree.manifestSha256,
      files: tree.files,
      frameCount: model.reportFrames.length,
      productionAtlasCount: model.productionAtlases.length,
      packSha256,
      pipelineReportSha256: reportSha256,
    },
    imageContract,
    pixelContract,
    budget,
    compatibilityException,
    errors,
  };
}

async function copyVerifiedTree(sourceRoot, destinationRoot, expectedRootHash) {
  const manifest = buildTreeManifest(sourceRoot);
  for (const entry of manifest.slice(1)) {
    const destination = resolveWithinRoot(destinationRoot, entry.path);
    if (entry.type === 'directory') await fsPromises.mkdir(destination, { recursive: true });
    else {
      await fsPromises.mkdir(path.dirname(destination), { recursive: true });
      await fsPromises.copyFile(resolveWithinRoot(sourceRoot, entry.path), destination, fs.constants.COPYFILE_EXCL);
    }
  }
  const actual = digestTree(destinationRoot).rootHash;
  if (actual !== expectedRootHash) throw new CoordinatorError('CANDIDATE_CHANGED', 'Candidate changed while it was being published');
}

export async function publishCandidate(options = {}) {
  const candidateRoot = path.resolve(options.candidateRoot ?? DEFAULT_RUNTIME);
  const verification = verifyCandidate({ ...options, candidateRoot });
  if (!verification.ok) throw new CoordinatorError('CANDIDATE_REJECTED', 'Candidate verification failed', verification);
  const published = await publishArtRevision({
    root: path.resolve(options.storeRoot),
    revision: options.revision,
    baseRevision: options.baseRevision,
    build: ({ stagingDir }) => copyVerifiedTree(candidateRoot, stagingDir, verification.candidate.rootHash),
  });
  const publishedRootHash = digestTree(published.revisionDir).rootHash;
  if (publishedRootHash !== verification.candidate.rootHash) {
    throw new CoordinatorError('PUBLISHED_TREE_CHANGED', 'Published revision differs from the verified candidate', {
      candidateRootHash: verification.candidate.rootHash,
      publishedRootHash,
    });
  }
  const publishedVerification = verifyCandidate({
    ...options,
    candidateRoot: published.revisionDir,
  });
  if (!publishedVerification.ok) {
    throw new CoordinatorError('PUBLISHED_CANDIDATE_REJECTED', 'Published revision does not pass candidate verification', publishedVerification);
  }
  return {
    ok: true,
    revision: published.revision,
    baseRevision: published.baseRevision,
    fingerprint: published.fingerprint,
    candidateRootHash: verification.candidate.rootHash,
    publishedRootHash,
    publishedVerification,
  };
}

function git(args) {
  const result = spawnSync('git', args, { cwd: REPOSITORY_ROOT, encoding: 'utf8' });
  if (result.status !== 0) throw new CoordinatorError('G2_COMMIT_MISMATCH', result.stderr.trim() || 'git verification failed');
  return result.stdout.trim();
}

export function verifyG2(options = {}) {
  const runtimeRoot = path.resolve(options.runtimeRoot ?? DEFAULT_RUNTIME);
  const packPath = path.resolve(options.packPath ?? DEFAULT_PACK);
  const manifestPath = path.resolve(options.manifestPath ?? DEFAULT_MANIFEST);
  const configPath = path.resolve(options.configPath ?? DEFAULT_CONFIG);
  if (git(['rev-parse', `${G2_GOLDEN.commit}^{commit}`]) !== G2_GOLDEN.commit) {
    throw new CoordinatorError('G2_COMMIT_MISMATCH', 'G2 fixed commit does not resolve to the approved commit');
  }

  const tree = digestTree(runtimeRoot);
  const hashes = {
    runtimeRoot: tree.rootHash,
    pack: hashFile(packPath),
    report: hashFile(path.join(runtimeRoot, 'pipeline-report.json')),
    manifest: hashFile(manifestPath),
    config: verifyConfig(configPath).configSha256,
  };
  const expected = {
    runtimeRoot: G2_GOLDEN.runtimeRootHash,
    pack: G2_GOLDEN.packSha256,
    report: G2_GOLDEN.reportSha256,
    manifest: G2_GOLDEN.manifestSha256,
    config: G2_GOLDEN.configSha256,
  };
  if (canonicalJson(hashes) !== canonicalJson(expected)) {
    throw new CoordinatorError('G2_BYTE_DRIFT', 'G2 golden bytes have drifted', { hashes, expected });
  }
  const frameCount = buildTreeManifest(runtimeRoot).filter(({ path: entryPath, type }) => type === 'file' && entryPath.startsWith('frames/')).length;
  const pack = readJson(packPath);
  const productionAtlasCount = Object.keys(pack.atlases).filter((id) => id.startsWith('graveyard-')).length;
  if (frameCount !== G2_GOLDEN.runtimeFrames || productionAtlasCount !== G2_GOLDEN.productionAtlases) {
    throw new CoordinatorError('G2_INVENTORY_DRIFT', 'G2 frame or production atlas inventory has drifted');
  }
  const manifest = readJson(manifestPath);
  const graveyard = manifest.packs.find(({ id }) => id === 'graveyard');
  const manifestOk = graveyard?.status === 'ready' && graveyard.src === 'packs/graveyard.v2.json';
  if (!manifestOk) throw new CoordinatorError('G2_MANIFEST_MISMATCH', 'Manifest no longer exposes the approved G2 pack');
  const candidate = verifyCandidate({ configPath, candidateRoot: runtimeRoot, packPath });
  if (!candidate.ok || candidate.compatibilityException === null) {
    throw new CoordinatorError('G2_CANDIDATE_REJECTED', 'G2 candidate or compatibility exception verification failed', candidate);
  }
  const rgba = rgbaPixelDigest(runtimeRoot);
  if (rgba.frames !== G2_GOLDEN.runtimeFrames || rgba.sha256 !== G2_GOLDEN.rgbaSha256) {
    throw new CoordinatorError('G2_RGBA_DRIFT', 'G2 RGBA pixel golden has drifted', { rgba, expected: G2_GOLDEN.rgbaSha256 });
  }
  return {
    ok: true,
    version: 1,
    commit: G2_GOLDEN.commit,
    inventory: {
      configuredFrames: candidate.config.frameCount,
      runtimeFrames: frameCount,
      productionAtlases: productionAtlasCount,
    },
    hashes,
    rgba,
    manifest: { ok: true, graveyard },
    compatibilityException: candidate.compatibilityException,
  };
}

export const defaults = Object.freeze({
  configPath: DEFAULT_CONFIG,
  runtimeRoot: DEFAULT_RUNTIME,
  packPath: DEFAULT_PACK,
  manifestPath: DEFAULT_MANIFEST,
});
