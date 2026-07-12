import crypto from 'node:crypto';
import fs from 'node:fs';
import * as fsPromises from 'node:fs/promises';
import path from 'node:path';

import {
  buildTreeManifest,
  canonicalJson,
  compareTrees,
  resolveWithinRoot,
} from './canonical.mjs';

// allow: SIZE_OK — G3 constrains the generic cache engine and atomic publisher to this one production file.

export const DETERMINISTIC_BUILD_ENV = Object.freeze({
  LC_ALL: 'C',
  TZ: 'UTC',
  SOURCE_DATE_EPOCH: '0',
  MAGICK_THREAD_LIMIT: '1',
});

const VOLATILE_CONFIG_KEYS = new Set([
  'workerId', 'workerIndex', 'workerCount', 'shardIndex', 'shardCount', 'totalShards',
]);

export class IncrementalBuildError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'IncrementalBuildError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

function fail(code, message, details) {
  throw new IncrementalBuildError(code, message, details);
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function identity(value, location) {
  if (typeof value !== 'string' || !value.trim()) fail('INVALID_IDENTITY', `${location} must be a non-empty string`);
  return value.normalize('NFKC').trim().toLowerCase();
}

function fingerprint(value, location) {
  if (typeof value !== 'string' || !value.trim()) fail('INVALID_FINGERPRINT', `${location} must be a non-empty string`);
  return value.normalize('NFKC').trim();
}

function relativePath(value, location) {
  if (typeof value !== 'string') fail('INVALID_PATH', `${location} must be a string`);
  const normalized = path.posix.normalize(value.normalize('NFKC').trim().replaceAll('\\', '/'));
  const windowsAbsolute = /^[a-z]:\//i.test(normalized) || normalized.startsWith('//');
  if (!normalized || normalized === '.' || normalized.includes('\0') || path.posix.isAbsolute(normalized)
    || windowsAbsolute || normalized.split('/').includes('..')) {
    fail('UNSAFE_PATH', `${location} is an unsafe relative path: ${value}`);
  }
  return normalized;
}

function normalizeConfig(value, roots, location = 'config') {
  if (value === null || typeof value === 'boolean' || typeof value === 'string' || typeof value === 'number') {
    if (typeof value === 'number' && !Number.isFinite(value)) fail('CONFIG_VALUE', `${location} must be finite`);
    if (typeof value !== 'string') return value;
    const normalized = value.normalize('NFKC');
    if (!path.isAbsolute(normalized)) return normalized.replaceAll('\\', '/');
    for (const { root, token } of roots) {
      const relative = path.relative(root, normalized);
      if (relative === '') return token;
      if (!relative.startsWith('..') && !path.isAbsolute(relative)) return `${token}/${relative.replaceAll('\\', '/')}`;
    }
    fail('ABSOLUTE_CONFIG_PATH', `${location} contains an unregistered absolute path`);
  }
  if (Array.isArray(value)) return value.map((entry, index) => normalizeConfig(entry, roots, `${location}[${index}]`));
  if (value === null || typeof value !== 'object') fail('CONFIG_VALUE', `${location} is not JSON-compatible`);
  const entries = [];
  const normalizedKeys = new Set();
  for (const key of Object.keys(value).sort()) {
    if (VOLATILE_CONFIG_KEYS.has(key)) continue;
    const entry = value[key];
    if (entry === undefined) continue;
    const normalizedKey = key.normalize('NFKC');
    if (normalizedKeys.has(normalizedKey)) fail('CONFIG_KEY_COLLISION', `${location} has duplicate keys after NFKC normalization: ${normalizedKey}`);
    normalizedKeys.add(normalizedKey);
    entries.push([normalizedKey, normalizeConfig(entry, roots, `${location}.${key}`)]);
  }
  return Object.fromEntries(entries);
}

export function deterministicEnvironmentFingerprint() {
  return sha256(canonicalJson(DETERMINISTIC_BUILD_ENV));
}

export function computeJobCacheKey(material) {
  return sha256(canonicalJson({
    version: 1,
    toolAbi: material.toolAbi,
    jobId: material.id,
    config: material.config,
    sources: material.sources,
    upstreamKeys: material.upstreamKeys,
    processorFingerprint: material.processorFingerprint,
    encoderFingerprint: material.encoderFingerprint,
    outputs: material.outputs,
    publicOutputs: material.publicOutputs,
    environmentFingerprint: material.environmentFingerprint ?? deterministicEnvironmentFingerprint(),
  }));
}

function sourceRecord(source, sourceRoot, jobId) {
  const sourcePath = typeof source === 'string' ? source : source?.path;
  if (typeof sourcePath !== 'string') fail('SOURCE_PATH', `Job ${jobId} source path must be a string`);
  const absolutePath = path.isAbsolute(sourcePath) ? path.resolve(sourcePath) : path.resolve(sourceRoot, sourcePath);
  const explicit = typeof source === 'object' && source !== null ? source.logicalPath : undefined;
  const logicalPath = relativePath(explicit ?? path.relative(sourceRoot, absolutePath), `Job ${jobId} source`);
  if (resolveWithinRoot(sourceRoot, logicalPath) !== absolutePath) fail('SOURCE_ESCAPE', `Job ${jobId} source is outside sourceRoot`);
  const stat = fs.lstatSync(absolutePath);
  if (stat.isSymbolicLink() || !stat.isFile()) fail('SOURCE_TYPE', `Job ${jobId} source is not a regular file: ${logicalPath}`);
  return Object.freeze({ path: absolutePath, logicalPath, sha256: sha256(fs.readFileSync(absolutePath)) });
}

function prepareJobs(options) {
  if (!Array.isArray(options.jobs)) fail('JOBS_TYPE', 'jobs must be an array');
  const sourceRoot = path.resolve(options.sourceRoot);
  const roots = [
    { root: path.resolve(options.sourceRoot), token: '$SOURCE_ROOT' },
    { root: path.resolve(options.targetRoot), token: '$TARGET_ROOT' },
    { root: path.resolve(options.cacheRoot), token: '$CACHE_ROOT' },
  ].sort((left, right) => right.root.length - left.root.length);
  const ids = new Set();
  const outputs = new Map();
  const prepared = options.jobs.map((job, index) => {
    if (job === null || typeof job !== 'object' || Array.isArray(job)) fail('JOB_TYPE', `jobs[${index}] must be an object`);
    const id = identity(job.id, `jobs[${index}].id`);
    if (ids.has(id)) fail('JOB_DUPLICATE', `Duplicate job id after NFKC/case normalization: ${id}`);
    ids.add(id);
    const dependencies = (job.dependencies ?? job.upstream ?? []).map((value) => identity(value, `Job ${id} dependency`));
    if (new Set(dependencies).size !== dependencies.length) fail('DEPENDENCY_DUPLICATE', `Job ${id} has duplicate dependencies`);
    const jobOutputs = (job.outputs ?? []).map((value) => relativePath(value, `Job ${id} output`));
    if (jobOutputs.length === 0) fail('OUTPUTS_EMPTY', `Job ${id} must declare at least one output`);
    const publicOutputs = (job.publicOutputs ?? jobOutputs)
      .map((value) => relativePath(value, `Job ${id} public output`));
    const outputSet = new Set(jobOutputs);
    if (publicOutputs.some((output) => !outputSet.has(output))) {
      fail('PUBLIC_OUTPUT_UNKNOWN', `Job ${id} publicOutputs must be a subset of outputs`);
    }
    for (const output of jobOutputs) {
      const key = output.normalize('NFKC').toLowerCase();
      if (outputs.has(key)) fail('OUTPUT_COLLISION', `Output collision between jobs ${outputs.get(key)} and ${id}: ${output}`);
      outputs.set(key, id);
    }
    const sources = (job.sources ?? []).map((source) => sourceRecord(source, sourceRoot, id))
      .sort((left, right) => left.logicalPath < right.logicalPath ? -1 : left.logicalPath > right.logicalPath ? 1 : 0);
    if (new Set(sources.map(({ logicalPath }) => logicalPath.toLowerCase())).size !== sources.length) {
      fail('SOURCE_DUPLICATE', `Job ${id} has duplicate logical source paths`);
    }
    const processorFingerprint = fingerprint(job.processorFingerprint ?? options.processorFingerprint, `Job ${id} processorFingerprint`);
    const encoderFingerprint = fingerprint(job.encoderFingerprint ?? options.encoderFingerprint, `Job ${id} encoderFingerprint`);
    return Object.freeze({
      id,
      config: normalizeConfig(job.config ?? {}, roots),
      sources: Object.freeze(sources),
      dependencies: Object.freeze([...dependencies].sort()),
      outputs: Object.freeze([...jobOutputs].sort()),
      publicOutputs: Object.freeze([...publicOutputs].sort()),
      processorFingerprint,
      encoderFingerprint,
    });
  });
  for (const job of prepared) {
    for (const dependency of job.dependencies) if (!ids.has(dependency)) fail('DEPENDENCY_UNKNOWN', `Job ${job.id} has unknown dependency: ${dependency}`);
  }
  return prepared;
}

function topologicalJobs(jobs) {
  const pending = new Map(jobs.map((job) => [job.id, job]));
  const completed = new Set();
  const ordered = [];
  while (pending.size) {
    const ready = [...pending.values()].filter((job) => job.dependencies.every((id) => completed.has(id)))
      .sort((left, right) => left.id < right.id ? -1 : left.id > right.id ? 1 : 0);
    if (ready.length === 0) fail('DEPENDENCY_CYCLE', `Dependency cycle among jobs: ${[...pending.keys()].sort().join(', ')}`);
    for (const job of ready) {
      ordered.push(job);
      completed.add(job.id);
      pending.delete(job.id);
    }
  }
  return ordered;
}

function assertOutputTree(root, outputs, label) {
  const actual = buildTreeManifest(root).filter(({ type }) => type === 'file').map(({ path: entryPath }) => entryPath);
  if (canonicalJson(actual) !== canonicalJson(outputs)) fail('OUTPUT_TREE_MISMATCH', `${label} output tree does not match declarations`, { expected: outputs, actual });
}

async function copyOutputs(sourceRoot, destinationRoot, outputs) {
  for (const output of outputs) {
    const source = resolveWithinRoot(sourceRoot, output);
    const destination = resolveWithinRoot(destinationRoot, output);
    await fsPromises.mkdir(path.dirname(destination), { recursive: true });
    await fsPromises.copyFile(source, destination);
  }
}

async function exists(directory) {
  try {
    return await fsPromises.lstat(directory);
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    throw error;
  }
}

async function publishTarget(stagingRoot, targetRoot) {
  const current = await exists(targetRoot);
  if (!current) {
    await fsPromises.rename(stagingRoot, targetRoot);
    return;
  }
  if (current.isSymbolicLink() || !current.isDirectory()) fail('TARGET_TYPE', 'targetRoot must be a real directory');
  const backupRoot = `${stagingRoot}.previous`;
  await fsPromises.rename(targetRoot, backupRoot);
  try {
    await fsPromises.rename(stagingRoot, targetRoot);
  } catch (error) {
    await fsPromises.rename(backupRoot, targetRoot);
    throw error;
  }
  await fsPromises.rm(backupRoot, { recursive: true, force: true }).catch(() => {});
}

async function removePrivateOutputs(stagingRoot, jobs) {
  const publicOutputs = new Set(jobs.flatMap((job) => job.publicOutputs));
  const files = buildTreeManifest(stagingRoot).filter(({ type }) => type === 'file');
  for (const { path: entryPath } of files) {
    if (!publicOutputs.has(entryPath)) await fsPromises.rm(resolveWithinRoot(stagingRoot, entryPath));
  }
  const directories = buildTreeManifest(stagingRoot)
    .filter(({ type, path: entryPath }) => type === 'directory' && entryPath !== '.')
    .sort((left, right) => right.path.length - left.path.length);
  for (const { path: entryPath } of directories) {
    await fsPromises.rmdir(resolveWithinRoot(stagingRoot, entryPath)).catch((error) => {
      if (error?.code !== 'ENOTEMPTY') throw error;
    });
  }
  assertOutputTree(stagingRoot, [...publicOutputs].sort(), 'Published target');
}

export async function runIncrementalBuild(options) {
  if (typeof options?.execute !== 'function') fail('EXECUTE_CALLBACK', 'execute callback is required');
  const toolAbi = fingerprint(options.toolAbi, 'toolAbi');
  const mode = options.mode ?? 'incremental';
  if (mode !== 'fresh' && mode !== 'incremental') fail('MODE', `Unknown build mode: ${mode}`);
  const targetRoot = path.resolve(options.targetRoot);
  const cacheRoot = path.resolve(options.cacheRoot);
  const sourceRoot = path.resolve(options.sourceRoot);
  if (targetRoot === cacheRoot || targetRoot.startsWith(`${cacheRoot}${path.sep}`) || cacheRoot.startsWith(`${targetRoot}${path.sep}`)) {
    fail('ROOT_OVERLAP', 'targetRoot and cacheRoot must not overlap');
  }
  const ordered = topologicalJobs(prepareJobs({ ...options, sourceRoot }));
  await fsPromises.mkdir(path.dirname(targetRoot), { recursive: true });
  await fsPromises.mkdir(path.join(cacheRoot, 'objects'), { recursive: true });
  const stagingRoot = await fsPromises.mkdtemp(path.join(path.dirname(targetRoot), `.incremental-${path.basename(targetRoot)}-`));
  const cacheKeys = new Map();
  const built = [];
  const cacheHits = [];
  let published = false;
  try {
    for (const job of ordered) {
      const upstreamKeys = Object.fromEntries(job.dependencies.map((id) => [id, cacheKeys.get(id)]));
      const key = computeJobCacheKey({
        toolAbi,
        id: job.id,
        config: job.config,
        sources: job.sources.map(({ logicalPath, sha256: digest }) => ({ logicalPath, sha256: digest })),
        upstreamKeys,
        processorFingerprint: job.processorFingerprint,
        encoderFingerprint: job.encoderFingerprint,
        outputs: job.outputs,
        publicOutputs: job.publicOutputs,
      });
      cacheKeys.set(job.id, key);
      const objectRoot = path.join(cacheRoot, 'objects', key);
      const cached = await exists(objectRoot);
      if (cached) assertOutputTree(objectRoot, job.outputs, `Cache object ${key}`);
      if (mode === 'incremental' && cached) {
        cacheHits.push(job.id);
      } else {
        const temporaryRoot = await fsPromises.mkdtemp(path.join(cacheRoot, `.job-${key.slice(0, 12)}-`));
        try {
          await options.execute(job, Object.freeze({
            outputRoot: temporaryRoot,
            dependencyRoot: stagingRoot,
            sources: job.sources,
            upstreamKeys: Object.freeze(upstreamKeys),
            cacheKey: key,
            environment: DETERMINISTIC_BUILD_ENV,
          }));
          assertOutputTree(temporaryRoot, job.outputs, `Job ${job.id}`);
          if (cached) {
            if (!compareTrees(objectRoot, temporaryRoot).equal) fail('CACHE_KEY_COLLISION', `Cache key ${key} produced different bytes`);
          } else {
            try {
              await fsPromises.rename(temporaryRoot, objectRoot);
            } catch (error) {
              if (!['EEXIST', 'ENOTEMPTY'].includes(error?.code)) throw error;
              const winner = await exists(objectRoot);
              if (!winner || !compareTrees(objectRoot, temporaryRoot).equal) {
                fail('CACHE_KEY_COLLISION', `Concurrent cache key ${key} produced different bytes`);
              }
            }
          }
          built.push(job.id);
        } finally {
          await fsPromises.rm(temporaryRoot, { recursive: true, force: true }).catch(() => {});
        }
      }
      await copyOutputs(objectRoot, stagingRoot, job.outputs);
    }
    await removePrivateOutputs(stagingRoot, ordered);
    const rootHash = buildTreeManifest(stagingRoot)[0].sha256;
    await publishTarget(stagingRoot, targetRoot);
    published = true;
    return Object.freeze({
      mode,
      environment: DETERMINISTIC_BUILD_ENV,
      environmentFingerprint: deterministicEnvironmentFingerprint(),
      built: Object.freeze(built),
      cacheHits: Object.freeze(cacheHits),
      cacheKeys: Object.freeze(Object.fromEntries(cacheKeys)),
      rootHash,
    });
  } finally {
    if (!published) await fsPromises.rm(stagingRoot, { recursive: true, force: true }).catch(() => {});
  }
}

export const runContentAddressedBuild = runIncrementalBuild;
export const buildIncrementally = runIncrementalBuild;
