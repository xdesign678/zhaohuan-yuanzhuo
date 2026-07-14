import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const MODULE_PATH = fileURLToPath(import.meta.url);
const REQUIRED_ANIMATION_FIELDS = [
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
];
const REQUIRED_FRAME_FIELDS = ['frame', 'duration', 'anchor', 'hitbox', 'atlas', 'rect'];
const STAGES = ['shared', 'graveyard', 'lava', 'ice', 'swamp', 'desert', 'void', 'abyss'];
const DIRECTIONS = new Set(['none', 'n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw']);
const ACTIONS = new Set(['idle', 'move', 'attack', 'cast', 'hit', 'death', 'spawn', 'telegraph', 'phase']);
const QUALITY_TIERS = new Set(['high', 'balanced', 'low']);

function result(errors) {
  return { ok: errors.length === 0, errors };
}

function own(object, key) {
  return Object.prototype.hasOwnProperty.call(object, key);
}

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function safeAssetPath(assetRoot, relativePath) {
  const resolvedRoot = path.resolve(assetRoot);
  const resolved = path.resolve(resolvedRoot, relativePath);
  return resolved === resolvedRoot || resolved.startsWith(`${resolvedRoot}${path.sep}`) ? resolved : null;
}

function readWebpSize(buffer) {
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') return null;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const type = buffer.toString('ascii', offset, offset + 4);
    const size = buffer.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (type === 'VP8X' && data + 10 <= buffer.length) {
      return { width: 1 + buffer.readUIntLE(data + 4, 3), height: 1 + buffer.readUIntLE(data + 7, 3) };
    }
    if (type === 'VP8L' && data + 5 <= buffer.length && buffer[data] === 0x2f) {
      const b1 = buffer[data + 1];
      const b2 = buffer[data + 2];
      const b3 = buffer[data + 3];
      const b4 = buffer[data + 4];
      return {
        width: 1 + b1 + ((b2 & 0x3f) << 8),
        height: 1 + (b2 >> 6) + (b3 << 2) + ((b4 & 0x0f) << 10),
      };
    }
    if (type === 'VP8 ' && data + 10 <= buffer.length) {
      for (let cursor = data; cursor + 7 < Math.min(buffer.length, data + size); cursor += 1) {
        if (buffer[cursor] === 0x9d && buffer[cursor + 1] === 0x01 && buffer[cursor + 2] === 0x2a) {
          return {
            width: buffer.readUInt16LE(cursor + 3) & 0x3fff,
            height: buffer.readUInt16LE(cursor + 5) & 0x3fff,
          };
        }
      }
    }
    offset = data + size + (size % 2);
  }
  return null;
}

export function extractRuntimeCatalog(root) {
  const dataSource = fs.readFileSync(path.join(root, 'js/data.js'), 'utf8');
  const dataContext = {};
  vm.runInNewContext(`${dataSource}\n;globalThis.__catalog = {\n` +
    'summons: Object.keys(SUMMON_DEFS),\n' +
    'enemies: Object.keys(ENEMY_DEFS),\n' +
    'stages: Object.keys(STAGE_DEFS),\n' +
    'terrain: Object.keys(TERRAIN_TYPES)\n' +
    '};', dataContext);

  const spriteSource = fs.readFileSync(path.join(root, 'js/sprites.js'), 'utf8');
  const spriteContext = {};
  vm.runInNewContext(`${spriteSource}\n;globalThis.__sprites = Object.keys(SPRITE_DEFS);`, spriteContext);
  return {
    ...dataContext.__catalog,
    sprites: spriteContext.__sprites,
  };
}

export function validateSchemaContract(schema) {
  const errors = [];
  const animationRequired = schema?.$defs?.animation?.required;
  const frameRequired = schema?.$defs?.frame?.required;
  if (!Array.isArray(animationRequired)) errors.push('$defs.animation.required is missing');
  if (!Array.isArray(frameRequired)) errors.push('$defs.frame.required is missing');
  for (const field of REQUIRED_ANIMATION_FIELDS) {
    if (!animationRequired?.includes(field)) errors.push(`schema animation missing required field: ${field}`);
  }
  for (const field of REQUIRED_FRAME_FIELDS) {
    if (!frameRequired?.includes(field)) errors.push(`schema frame missing required field: ${field}`);
  }
  return result(errors);
}

export function validateIndex(index, assetRoot) {
  const errors = [];
  if (index?.kind !== 'index') errors.push('index kind must be index');
  if (index?.version !== 2) errors.push('index version must be 2');
  if (index?.defaultArtMode !== 'pixel') errors.push('index defaultArtMode must be pixel');
  if (index?.skin !== 'illustrated-outline') errors.push('index skin must be illustrated-outline');
  if (JSON.stringify(index?.packOrder) !== JSON.stringify(STAGES)) errors.push('index packOrder must be shared plus seven formal stages');
  if (!Array.isArray(index?.packs)) return result([...errors, 'index packs must be an array']);
  const seen = new Set();
  for (const [position, pack] of index.packs.entries()) {
    const label = `packs[${position}]`;
    for (const field of ['id', 'stage', 'status', 'src', 'preload']) {
      if (!own(pack, field)) errors.push(`${label} missing required field: ${field}`);
    }
    if (seen.has(pack.id)) errors.push(`${label} duplicate pack id: ${pack.id}`);
    seen.add(pack.id);
    if (!STAGES.includes(pack.stage)) errors.push(`${label} unknown stage: ${pack.stage}`);
    if (pack.status === 'planned' && pack.src !== null) errors.push(`${label} planned pack src must be null`);
    if (pack.status !== 'planned') {
      if (typeof pack.src !== 'string') errors.push(`${label} non-planned pack requires src`);
      const sourcePath = typeof pack.src === 'string' ? safeAssetPath(assetRoot, pack.src) : null;
      if (!sourcePath || !fs.existsSync(sourcePath)) errors.push(`${label} pack src does not exist`);
    }
  }
  if (JSON.stringify(index.packs.map((pack) => pack.id)) !== JSON.stringify(STAGES)) {
    errors.push('index pack ids must exactly match packOrder');
  }
  return result(errors);
}

function validateEntity(entity, runtime, label, errors) {
  if (typeof entity !== 'string' || !entity.includes(':')) {
    errors.push(`${label} invalid entity`);
    return;
  }
  const [namespace, key] = entity.split(':', 2);
  if (namespace === 'player' && key !== 'default') errors.push(`${label} unknown player entity: ${entity}`);
  if (namespace === 'summon' && !runtime.summons.includes(key)) errors.push(`${label} unknown summon entity: ${entity}`);
  if (namespace === 'enemy' && !runtime.enemies.includes(key)) errors.push(`${label} unknown enemy entity: ${entity}`);
  if (namespace === 'floor' && !runtime.stages.includes(key)) errors.push(`${label} unknown floor entity: ${entity}`);
  if (namespace === 'terrain' && !runtime.terrain.includes(key)) errors.push(`${label} unknown terrain entity: ${entity}`);
  if (!['player', 'summon', 'enemy', 'floor', 'terrain', 'pickup', 'npc', 'prop', 'projectile', 'effect', 'fx'].includes(namespace)) {
    errors.push(`${label} unknown entity namespace: ${namespace}`);
  }
}

function validateUnitBox(box, label, errors) {
  if (!box || typeof box !== 'object') {
    errors.push(`${label} must be an object`);
    return;
  }
  for (const field of ['x', 'y', 'width', 'height']) {
    if (!Number.isFinite(box[field])) errors.push(`${label}.${field} must be numeric`);
  }
  if (box.x < 0 || box.y < 0 || box.width <= 0 || box.height <= 0 || box.x + box.width > 1 || box.y + box.height > 1) {
    errors.push(`${label} must fit normalized unit bounds`);
  }
}

export function validatePack(pack, assetRoot) {
  const errors = [];
  const root = path.resolve(assetRoot, '../..');
  const runtime = extractRuntimeCatalog(root);
  if (pack?.kind !== 'pack') errors.push('pack kind must be pack');
  if (pack?.version !== 2) errors.push('pack version must be 2');
  if (!pack?.pack || !STAGES.includes(pack.pack.stage)) errors.push('pack stage is unknown');
  if (!pack?.atlases || typeof pack.atlases !== 'object') return result([...errors, 'atlases must be an object']);

  for (const [atlasId, atlas] of Object.entries(pack.atlases)) {
    const label = `atlases.${atlasId}`;
    const filePath = safeAssetPath(assetRoot, atlas.src);
    if (!filePath || !fs.existsSync(filePath)) {
      errors.push(`${label} source does not exist`);
      continue;
    }
    const bytes = fs.readFileSync(filePath);
    if (bytes.length !== atlas.bytes) errors.push(`${label} byte length mismatch`);
    if (sha256(bytes) !== atlas.sha256) errors.push(`${label} sha256 mismatch`);
    const size = readWebpSize(bytes);
    if (!size || size.width !== atlas.width || size.height !== atlas.height) errors.push(`${label} WebP dimensions mismatch`);
    if (!QUALITY_TIERS.has(atlas.qualityTier)) errors.push(`${label} invalid qualityTier`);
  }

  if (!Array.isArray(pack?.animations)) return result([...errors, 'animations must be an array']);
  const sequenceKeys = new Set();
  for (const [animationIndex, animation] of pack.animations.entries()) {
    const label = `animations[${animationIndex}]`;
    for (const field of REQUIRED_ANIMATION_FIELDS) {
      if (!own(animation, field)) errors.push(`${label} missing required field: ${field}`);
    }
    validateEntity(animation.entity, runtime, label, errors);
    if (!ACTIONS.has(animation.action)) errors.push(`${label} invalid action`);
    if (!DIRECTIONS.has(animation.direction)) errors.push(`${label} invalid direction`);
    if (!QUALITY_TIERS.has(animation.qualityTier)) errors.push(`${label} invalid qualityTier`);
    const sequenceKey = JSON.stringify([
      animation.entity,
      animation.skin,
      animation.action,
      animation.direction,
      animation.qualityTier,
    ]);
    if (sequenceKeys.has(sequenceKey)) errors.push(`${label} duplicate sequence key`);
    sequenceKeys.add(sequenceKey);

    if (!Array.isArray(animation.fallback)) {
      errors.push(`${label} fallback must be an array`);
    } else {
      for (const [fallbackIndex, fallback] of animation.fallback.entries()) {
        if (fallback?.renderer === 'pixel') {
          if (!runtime.sprites.includes(fallback.key)) errors.push(`${label}.fallback[${fallbackIndex}] unknown pixel fallback: ${fallback.key}`);
        } else if (!fallback?.renderer) {
          const target = [
            animation.entity,
            fallback.skin ?? animation.skin,
            fallback.action,
            fallback.direction,
            fallback.qualityTier,
          ];
          if (JSON.stringify(target) === sequenceKey) errors.push(`${label}.fallback[${fallbackIndex}] fallback self-loop`);
        }
      }
      const endpoint = animation.fallback.at(-1);
      if (!['pixel', 'canvas'].includes(endpoint?.renderer) || typeof endpoint?.key !== 'string' || endpoint.key.length === 0) {
        errors.push(`${label} fallback chain must end in a pixel or canvas fallback endpoint`);
      }
    }

    if (!Array.isArray(animation.frames)) continue;
    const frameNumbers = animation.frames.map((frame) => frame.frame).sort((a, b) => a - b);
    if (frameNumbers.some((frame, index) => frame !== index)) errors.push(`${label} frame numbers must be continuous from 0`);
    const availableFrames = new Set(frameNumbers);
    for (const [event, frame] of Object.entries(animation.eventFrame || {})) {
      if (!availableFrames.has(frame)) errors.push(`${label} eventFrame ${event} points to missing frame ${frame}`);
    }

    for (const [frameIndex, frame] of animation.frames.entries()) {
      const frameLabel = `${label}.frames[${frameIndex}]`;
      for (const field of REQUIRED_FRAME_FIELDS) {
        if (!own(frame, field)) errors.push(`${frameLabel} missing required field: ${field}`);
      }
      if (!Number.isInteger(frame.duration) || frame.duration <= 0) errors.push(`${frameLabel} duration must be a positive integer`);
      if (!frame.anchor || frame.anchor.x < 0 || frame.anchor.x > 1 || frame.anchor.y < 0 || frame.anchor.y > 1) {
        errors.push(`${frameLabel} anchor must fit normalized unit bounds`);
      }
      validateUnitBox(frame.hitbox, `${frameLabel}.hitbox`, errors);
      const atlas = pack.atlases[frame.atlas];
      if (!atlas) {
        errors.push(`${frameLabel} unknown atlas: ${frame.atlas}`);
      } else if (frame.rect && (
        frame.rect.x < 0 || frame.rect.y < 0 || frame.rect.width <= 0 || frame.rect.height <= 0 ||
        frame.rect.x + frame.rect.width > atlas.width || frame.rect.y + frame.rect.height > atlas.height
      )) {
        errors.push(`${frameLabel} rect exceeds atlas bounds`);
      }
    }
  }
  return result(errors);
}

export function validatePackSet(packs) {
  const errors = [];
  const atlasOwners = new Map();
  const sequenceOwners = new Map();
  for (const pack of packs) {
    const id = pack?.pack?.id ?? 'unknown';
    for (const atlas of Object.keys(pack?.atlases ?? {})) {
      if (atlasOwners.has(atlas)) errors.push(`atlas ${atlas} is duplicated in ${atlasOwners.get(atlas)} and ${id}`);
      else atlasOwners.set(atlas, id);
    }
    for (const animation of pack?.animations ?? []) {
      const key = `${animation.entity}|${animation.action}`;
      if (sequenceOwners.has(key)) errors.push(`sequence ${key} is duplicated in ${sequenceOwners.get(key)} and ${id}`);
      else sequenceOwners.set(key, id);
    }
  }
  return result(errors);
}

export function validateCatalog(catalog, runtime) {
  const errors = [];
  for (const field of ['summons', 'enemies', 'stages', 'terrain']) {
    if (JSON.stringify(catalog[field]) !== JSON.stringify(runtime[field])) errors.push(`catalog ${field} differs from runtime source of truth`);
  }
  return result(errors);
}

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function main() {
  const root = path.resolve(path.dirname(MODULE_PATH), '..');
  const assetRoot = path.join(root, 'assets/illustrated-outline');
  const sharedPack = loadJson(path.join(assetRoot, 'packs/shared.v2.json'));
  const graveyardPack = loadJson(path.join(assetRoot, 'packs/graveyard.v2.json'));
  const checks = {
    schema: validateSchemaContract(loadJson(path.join(assetRoot, 'manifest.v2.schema.json'))),
    index: validateIndex(loadJson(path.join(assetRoot, 'manifest.v2.json')), assetRoot),
    referencePack: validatePack(loadJson(path.join(assetRoot, 'packs/reference-prototype.v2.json')), assetRoot),
    sharedPack: validatePack(sharedPack, assetRoot),
    graveyardPack: validatePack(graveyardPack, assetRoot),
    productionPackSet: validatePackSet([sharedPack, graveyardPack]),
    catalog: validateCatalog(loadJson(path.join(assetRoot, 'catalog.v2.json')), extractRuntimeCatalog(root)),
  };
  const errors = Object.entries(checks).flatMap(([name, check]) => check.errors.map((error) => `${name}: ${error}`));
  console.log(JSON.stringify({ ok: errors.length === 0, checks, errors }, null, 2));
  if (errors.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === MODULE_PATH) main();
