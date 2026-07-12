import fs from 'node:fs';
import path from 'node:path';

import {
  loadPipelineConfig,
  parseJsonStrict,
  safeName,
} from './config.mjs';

export const PROJECT_SHARDS = Object.freeze([
  'shared',
  'graveyard',
  'characters',
  'enemies',
  'bosses',
  'environment',
  'vfx-ui',
]);

const SHARD_SET = new Set(PROJECT_SHARDS);
const REQUIRED_PROPERTIES = Object.freeze(['$schema', 'version', 'requiredShards', 'shards']);

export class ProjectRegistryError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'ProjectRegistryError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

function fail(code, message, details) {
  throw new ProjectRegistryError(code, message, details);
}

function identity(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function relativePath(value, location) {
  const normalized = path.posix.normalize(value.normalize('NFKC').trim().replaceAll('\\', '/'));
  const windowsAbsolute = /^[a-z]:\//i.test(normalized) || normalized.startsWith('//');
  if (!normalized || normalized === '.' || normalized.includes('\0') || path.posix.isAbsolute(normalized)
    || windowsAbsolute || normalized.split('/').includes('..')) {
    fail('UNSAFE_CONFIG_PATH', `${location} is an unsafe relative path: ${value}`);
  }
  return normalized;
}

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validateProjectRegistry(value) {
  if (!record(value)) fail('REGISTRY_TYPE', 'Project registry must be an object');
  for (const required of REQUIRED_PROPERTIES) {
    if (!Object.hasOwn(value, required)) fail('REGISTRY_REQUIRED', `Project registry required property missing: ${required}`);
  }
  const unknownProperties = Object.keys(value).filter((key) => !REQUIRED_PROPERTIES.includes(key)).sort();
  if (unknownProperties.length) fail('REGISTRY_UNKNOWN_PROPERTY', `Project registry unknown property: ${unknownProperties[0]}`);
  if (typeof value.$schema !== 'string' || !value.$schema.trim()) fail('REGISTRY_SCHEMA', 'Project registry $schema must be a non-empty string');
  if (value.version !== 1) fail('REGISTRY_VERSION', 'Project registry version must equal 1');
  if (!Array.isArray(value.requiredShards) || value.requiredShards.length === 0) {
    fail('REQUIRED_SHARDS_TYPE', 'Project registry requiredShards must be a non-empty array');
  }
  if (!record(value.shards)) fail('SHARDS_TYPE', 'Project registry shards must be an object');

  const requiredShards = [];
  const requiredSeen = new Set();
  for (const rawShard of value.requiredShards) {
    if (typeof rawShard !== 'string' || !rawShard.trim()) fail('REQUIRED_SHARD_TYPE', 'Every required shard must be a non-empty string');
    const shard = identity(rawShard);
    if (requiredSeen.has(shard)) fail('REQUIRED_SHARD_DUPLICATE', `Duplicate required shard after NFKC/case normalization: ${shard}`);
    if (!SHARD_SET.has(shard)) fail('REQUIRED_SHARD_UNKNOWN', `Unknown required shard: ${shard}`);
    requiredSeen.add(shard);
    requiredShards.push(shard);
  }

  const shards = {};
  const configuredSeen = new Set();
  for (const rawShard of Object.keys(value.shards).sort()) {
    const shard = identity(rawShard);
    if (!SHARD_SET.has(shard)) fail('SHARD_UNKNOWN', `Unknown configured shard: ${shard}`);
    if (configuredSeen.has(shard)) fail('SHARD_DUPLICATE', `Duplicate configured shard after NFKC/case normalization: ${shard}`);
    const configPath = value.shards[rawShard];
    if (typeof configPath !== 'string') fail('CONFIG_PATH_TYPE', `Config path for shard ${shard} must be a string`);
    configuredSeen.add(shard);
    shards[shard] = relativePath(configPath, `shards.${rawShard}`);
  }
  for (const shard of [...requiredSeen].sort()) {
    if (!configuredSeen.has(shard)) fail('REQUIRED_SHARD_MISSING', `Required shard has no config path: ${shard}`);
  }
  for (const shard of [...configuredSeen].sort()) {
    if (!requiredSeen.has(shard)) fail('UNEXPECTED_SHARD', `Configured shard is not required by this project: ${shard}`);
  }
  return Object.freeze({
    $schema: value.$schema.normalize('NFKC').trim(),
    version: 1,
    requiredShards: Object.freeze([...requiredShards].sort()),
    shards: Object.freeze(Object.fromEntries(Object.entries(shards).sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0))),
  });
}

export function parseProjectRegistry(source, sourceName = '<project-registry>') {
  return validateProjectRegistry(parseJsonStrict(source, sourceName));
}

function collision(entries, domain, canonicalValue, safeValue = canonicalValue) {
  const canonicalSeen = new Map();
  const safeSeen = new Map();
  for (const entry of entries) {
    const canonical = canonicalValue(entry);
    const previous = canonicalSeen.get(canonical);
    if (previous) fail('GLOBAL_COLLISION', `${domain} global collision between shards ${previous.shard} and ${entry.shard}: ${canonical}`);
    canonicalSeen.set(canonical, entry);
    const safe = safeName(safeValue(entry));
    const previousSafe = safeSeen.get(safe);
    if (!safe) fail('GLOBAL_SAFE_NAME_EMPTY', `${domain} has an empty safeName in shard ${entry.shard}`);
    if (previousSafe) fail('GLOBAL_SAFE_NAME_COLLISION', `${domain} safeName collision between shards ${previousSafe.shard} and ${entry.shard}: ${safe}`);
    safeSeen.set(safe, entry);
  }
}

export function validateGlobalShardUniqueness(configs) {
  const frames = configs.flatMap(({ id: shard, config }) => config.frames.map((value) => ({ shard, value })));
  const atlases = configs.flatMap(({ id: shard, config }) => config.atlases.map((value) => ({ shard, value })));
  const outputs = [...frames, ...atlases];
  collision(frames, 'semanticKey', ({ value }) => identity(value.semanticKey), ({ value }) => value.semanticKey);
  collision(frames, 'sourceCell', ({ value }) => {
    const { sheet, row, column } = value.sourceCell;
    return `${identity(sheet)}\0${row}\0${column}`;
  }, ({ value }) => `${value.sourceCell.sheet}-${value.sourceCell.row}-${value.sourceCell.column}`);
  collision(atlases, 'atlasId', ({ value }) => identity(value.id), ({ value }) => value.id);
  collision(outputs, 'outputPath', ({ value }) => relativePath(value.outputPath, 'outputPath').toLowerCase(), ({ value }) => value.outputPath);
  return configs;
}

export function loadProjectRegistry(registryPath) {
  const registry = parseProjectRegistry(fs.readFileSync(registryPath, 'utf8'), registryPath);
  const directory = path.dirname(path.resolve(registryPath));
  const configs = Object.entries(registry.shards).map(([id, configPath]) => {
    const config = loadPipelineConfig(path.resolve(directory, configPath));
    if (config.shard !== id) fail('CONFIG_SHARD_MISMATCH', `Config shard mismatch for registry shard ${id}: ${config.shard}`);
    return Object.freeze({ id, configPath, config });
  });
  validateGlobalShardUniqueness(configs);
  return Object.freeze({ registry, configs: Object.freeze(configs) });
}

export const loadRegistry = loadProjectRegistry;
export const parseRegistry = parseProjectRegistry;
