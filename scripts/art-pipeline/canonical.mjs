import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export class CanonicalError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'CanonicalError';
    this.code = code;
  }
}

export function asciiCompare(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function invalidJson(location, reason) {
  throw new CanonicalError('INVALID_JSON', `Invalid JSON value at ${location}: ${reason}`);
}

function serializeJson(value, location, ancestors) {
  if (value === null) return 'null';
  if (typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) invalidJson(location, 'numbers must be finite');
    return JSON.stringify(value);
  }
  if (typeof value !== 'object') invalidJson(location, `${typeof value} is unsupported`);
  if (ancestors.has(value)) invalidJson(location, 'cyclic references are unsupported');

  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      const items = [];
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) invalidJson(`${location}[${index}]`, 'sparse arrays are unsupported');
        items.push(serializeJson(value[index], `${location}[${index}]`, ancestors));
      }
      return `[${items.join(',')}]`;
    }

    const prototype = Object.getPrototypeOf(value);
    if (prototype !== Object.prototype && prototype !== null) {
      invalidJson(location, 'only plain objects are supported');
    }
    const keys = Object.keys(value).sort(asciiCompare);
    const properties = keys.map((key) => {
      const serialized = serializeJson(value[key], `${location}.${key}`, ancestors);
      return `${JSON.stringify(key)}:${serialized}`;
    });
    return `{${properties.join(',')}}`;
  } finally {
    ancestors.delete(value);
  }
}

export function canonicalJson(value) {
  return serializeJson(value, '$', new Set());
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

export function resolveWithinRoot(root, relativePath) {
  if (typeof root !== 'string' || root.length === 0) {
    throw new CanonicalError('INVALID_ROOT', 'Root must be a non-empty path string');
  }
  if (typeof relativePath !== 'string' || relativePath.length === 0 || relativePath.includes('\0')) {
    throw new CanonicalError('INVALID_PATH', 'Relative path must be a non-empty string without NUL bytes');
  }
  if (path.isAbsolute(relativePath) || path.posix.isAbsolute(relativePath) || path.win32.isAbsolute(relativePath)) {
    throw new CanonicalError('PATH_ESCAPE', `Absolute path escapes root: ${relativePath}`);
  }

  const portablePath = relativePath.replaceAll('\\', '/');
  const segments = portablePath.split('/');
  if (segments.some((segment) => segment === '..')) {
    throw new CanonicalError('PATH_ESCAPE', `Path escapes root: ${relativePath}`);
  }

  const resolvedRoot = path.resolve(root);
  const candidate = path.resolve(resolvedRoot, ...segments);
  const relation = path.relative(resolvedRoot, candidate);
  if (relation === '..' || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) {
    throw new CanonicalError('PATH_ESCAPE', `Path escapes root: ${relativePath}`);
  }
  return candidate;
}

function assertInsideRealRoot(realRoot, candidate) {
  const realCandidate = fs.realpathSync(candidate);
  const relation = path.relative(realRoot, realCandidate);
  if (relation === '..' || relation.startsWith(`..${path.sep}`) || path.isAbsolute(relation)) {
    throw new CanonicalError('PATH_ESCAPE', `Resolved path escapes root: ${candidate}`);
  }
}

function readFileWithoutFollowingSymlinks(file) {
  const descriptor = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    const stat = fs.fstatSync(descriptor);
    if (!stat.isFile()) throw new CanonicalError('UNSUPPORTED_ENTRY', `Not a regular file: ${file}`);
    return fs.readFileSync(descriptor);
  } finally {
    fs.closeSync(descriptor);
  }
}

function scanDirectory(absolute, relative, realRoot, entries) {
  const children = fs.readdirSync(absolute, { withFileTypes: true })
    .sort((left, right) => asciiCompare(left.name, right.name));
  const childHashes = [];

  for (const child of children) {
    if (child.name.includes('/') || child.name.includes('\\')) {
      throw new CanonicalError('INVALID_PATH', `Non-portable entry name: ${child.name}`);
    }
    const childRelative = relative === '.' ? child.name : `${relative}/${child.name}`;
    const childAbsolute = resolveWithinRoot(realRoot, childRelative);
    const stat = fs.lstatSync(childAbsolute);
    if (stat.isSymbolicLink()) {
      throw new CanonicalError('SYMLINK', `Symlink entries are forbidden: ${childRelative}`);
    }
    if (!stat.isDirectory() && !stat.isFile()) {
      throw new CanonicalError('UNSUPPORTED_ENTRY', `Unsupported filesystem entry: ${childRelative}`);
    }
    assertInsideRealRoot(realRoot, childAbsolute);

    if (stat.isDirectory()) {
      const insertionIndex = entries.length;
      entries.push(null);
      const directoryHash = scanDirectory(childAbsolute, childRelative, realRoot, entries);
      entries[insertionIndex] = { path: childRelative, type: 'directory', sha256: directoryHash };
      childHashes.push({ name: child.name, type: 'directory', sha256: directoryHash });
    } else {
      const bytes = readFileWithoutFollowingSymlinks(childAbsolute);
      const fileHash = sha256(bytes);
      entries.push({ path: childRelative, type: 'file', bytes: bytes.length, sha256: fileHash });
      childHashes.push({ name: child.name, type: 'file', sha256: fileHash });
    }
  }

  return sha256(canonicalJson(childHashes));
}

export function buildTreeManifest(root) {
  const absoluteRoot = path.resolve(root);
  const rootStat = fs.lstatSync(absoluteRoot);
  if (rootStat.isSymbolicLink()) throw new CanonicalError('SYMLINK', `Root symlink is forbidden: ${root}`);
  if (!rootStat.isDirectory()) throw new CanonicalError('INVALID_ROOT', `Root is not a directory: ${root}`);
  const realRoot = fs.realpathSync(absoluteRoot);
  const entries = [null];
  const rootHash = scanDirectory(realRoot, '.', realRoot, entries);
  entries[0] = { path: '.', type: 'directory', sha256: rootHash };
  return entries;
}

function indexManifest(manifest, label) {
  const entries = new Map();
  for (const entry of manifest) {
    if (entries.has(entry.path)) {
      throw new CanonicalError('DUPLICATE_PATH', `Duplicate ${label} manifest path: ${entry.path}`);
    }
    entries.set(entry.path, entry);
  }
  return entries;
}

export function compareTreeManifests(freshManifest, incrementalManifest) {
  const fresh = indexManifest(freshManifest, 'fresh');
  const incremental = indexManifest(incrementalManifest, 'incremental');
  const missing = [...fresh.keys()].filter((entryPath) => !incremental.has(entryPath)).sort(asciiCompare);
  const extra = [...incremental.keys()].filter((entryPath) => !fresh.has(entryPath)).sort(asciiCompare);
  const changed = [...fresh.keys()].filter((entryPath) => {
    const incrementalEntry = incremental.get(entryPath);
    return incrementalEntry !== undefined && canonicalJson(fresh.get(entryPath)) !== canonicalJson(incrementalEntry);
  }).sort(asciiCompare);
  return {
    equal: missing.length === 0 && extra.length === 0 && changed.length === 0,
    missing,
    extra,
    changed,
  };
}

export function compareTrees(freshRoot, incrementalRoot) {
  return compareTreeManifests(buildTreeManifest(freshRoot), buildTreeManifest(incrementalRoot));
}
