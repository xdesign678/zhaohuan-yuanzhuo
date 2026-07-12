import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import * as fs from 'node:fs/promises';

const DEFAULT_POINTER = 'current.json';
const DEFAULT_REVISIONS = 'revisions';
const DEFAULT_LOCK = '.publish.lock';

export class ArtTransactionError extends Error {
  constructor(code, message, options) {
    super(message, options);
    this.name = 'ArtTransactionError';
    this.code = code;
  }
}

function transactionError(code, message, cause) {
  return new ArtTransactionError(code, message, cause ? { cause } : undefined);
}

function validateRevision(revision) {
  if (typeof revision !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(revision)) {
    throw transactionError('INVALID_REVISION', `Invalid revision: ${String(revision)}`);
  }
}

async function readPointer(pointerPath) {
  try {
    const value = JSON.parse(await fs.readFile(pointerPath, 'utf8'));
    if (!value || typeof value !== 'object' || typeof value.revision !== 'string') {
      throw transactionError('INVALID_POINTER', `Pointer has no string revision: ${pointerPath}`);
    }
    return value;
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    if (error instanceof ArtTransactionError) throw error;
    throw transactionError('INVALID_POINTER', `Cannot read pointer JSON: ${pointerPath}`, error);
  }
}

async function syncDirectory(directory) {
  let handle;
  try {
    handle = await fs.open(directory, 'r');
    await handle.sync();
  } finally {
    await handle?.close();
  }
}

async function atomicWriteJson(pointerPath, value, rename = fs.rename, onCommit = () => {}) {
  const directory = path.dirname(pointerPath);
  const temporary = path.join(directory, `.${path.basename(pointerPath)}.${process.pid}.${randomUUID()}.tmp`);
  let handle;
  try {
    handle = await fs.open(temporary, 'wx', 0o600);
    await handle.writeFile(`${JSON.stringify(value)}\n`, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    await rename(temporary, pointerPath, 'pointer');
    onCommit();
    await syncDirectory(directory);
  } finally {
    await handle?.close().catch(() => {});
    await fs.rm(temporary, { force: true }).catch(() => {});
  }
}

async function fingerprintEntry(root, relative, hash) {
  const absolute = path.join(root, relative);
  const entries = await fs.readdir(absolute, { withFileTypes: true });
  entries.sort((left, right) => Buffer.from(left.name).compare(Buffer.from(right.name)));

  for (const entry of entries) {
    const child = relative ? path.join(relative, entry.name) : entry.name;
    const normalized = child.split(path.sep).join('/');
    if (entry.isDirectory()) {
      hash.update(`D\0${normalized}\0`);
      await fingerprintEntry(root, child, hash);
    } else if (entry.isFile()) {
      const bytes = await fs.readFile(path.join(root, child));
      hash.update(`F\0${normalized}\0${bytes.length}\0`);
      hash.update(bytes);
      hash.update('\0');
    } else if (entry.isSymbolicLink()) {
      hash.update(`L\0${normalized}\0${await fs.readlink(path.join(root, child))}\0`);
    } else {
      throw transactionError('UNSUPPORTED_TREE_ENTRY', `Unsupported entry in revision tree: ${normalized}`);
    }
  }
}

export async function treeFingerprint(root) {
  const hash = createHash('sha256');
  await fingerprintEntry(root, '', hash);
  return hash.digest('hex');
}

function checkpointNames(name) {
  const aliases = {
    'after-frames': ['afterFrames'],
    'after-atlas': ['afterAtlas', 'after-atlases', 'afterAtlases'],
    'before-revision-rename': ['beforeRevisionRename', 'rename', 'rename-failure'],
    'before-pointer': ['beforePointer'],
  };
  return [name, ...(aliases[name] ?? [])];
}

async function triggerFailpoint(failpoint, name, context) {
  if (!failpoint) return;
  const names = checkpointNames(name);
  if (typeof failpoint === 'function') {
    await failpoint(name, context);
    return;
  }
  if (typeof failpoint === 'string' && names.includes(failpoint)) {
    throw transactionError('FAILPOINT', `Injected failure at ${name}`);
  }
  if (failpoint instanceof Set && names.some((candidate) => failpoint.has(candidate))) {
    throw transactionError('FAILPOINT', `Injected failure at ${name}`);
  }
  if (typeof failpoint === 'object') {
    const key = names.find((candidate) => Object.hasOwn(failpoint, candidate));
    if (!key || !failpoint[key]) return;
    const action = failpoint[key];
    if (typeof action === 'function') await action(context);
    else if (action instanceof Error) throw action;
    else throw transactionError('FAILPOINT', `Injected failure at ${name}`);
  }
}

async function acquireLock(lockPath, revision) {
  let handle;
  try {
    handle = await fs.open(lockPath, 'wx', 0o600);
    await handle.writeFile(`${JSON.stringify({ pid: process.pid, revision })}\n`, 'utf8');
    await handle.sync();
    return handle;
  } catch (error) {
    await handle?.close().catch(() => {});
    if (handle) await fs.rm(lockPath, { force: true }).catch(() => {});
    if (error?.code === 'EEXIST') {
      throw transactionError('LOCK_CONFLICT', `Art publish lock already exists: ${lockPath}`, error);
    }
    throw error;
  }
}

function assertBaseRevision(pointer, baseRevision) {
  const current = pointer?.revision ?? null;
  if (current !== baseRevision) {
    throw transactionError(
      'STALE_BASE_REVISION',
      `Base revision is stale: expected ${String(baseRevision)}, current ${String(current)}`,
    );
  }
}

/**
 * Build and atomically publish one immutable art revision.
 *
 * buildFrames/buildAtlas receive { stagingDir, revision, baseRevision, checkpoint }.
 * Generic callers may use build instead. All callbacks must write only below stagingDir.
 */
export async function publishArtRevision(options) {
  const {
    root,
    revision,
    baseRevision: requestedBase,
    buildFrames,
    buildAtlas,
    buildAtlases,
    build,
    failpoint,
    rename = fs.rename,
  } = options ?? {};
  if (typeof root !== 'string' || root.length === 0) {
    throw transactionError('INVALID_ROOT', 'A non-empty root path is required');
  }
  validateRevision(revision);

  const revisionsDir = path.resolve(root, options.revisionsDir ?? DEFAULT_REVISIONS);
  const pointerPath = path.resolve(root, options.pointerPath ?? DEFAULT_POINTER);
  const lockPath = path.resolve(root, options.lockPath ?? DEFAULT_LOCK);
  const revisionDir = path.join(revisionsDir, revision);
  await fs.mkdir(revisionsDir, { recursive: true });
  await fs.mkdir(path.dirname(pointerPath), { recursive: true });
  await fs.mkdir(path.dirname(lockPath), { recursive: true });

  const observed = await readPointer(pointerPath);
  const baseRevision = requestedBase === undefined ? (observed?.revision ?? null) : requestedBase;
  let lockHandle;
  let stagingDir;
  let movedRevision = false;
  let pointerPublished = false;

  try {
    lockHandle = await acquireLock(lockPath, revision);
    assertBaseRevision(await readPointer(pointerPath), baseRevision);

    try {
      await fs.lstat(revisionDir);
      throw transactionError('REVISION_EXISTS', `Immutable revision already exists: ${revision}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }

    // mkdtemp below revisionsDir guarantees staging and final rename share a filesystem.
    stagingDir = await fs.mkdtemp(path.join(revisionsDir, `.staging-${revision}-`));
    const context = {
      stagingDir,
      revision,
      baseRevision,
      checkpoint: (name) => triggerFailpoint(failpoint, name, { stagingDir, revision, baseRevision }),
    };

    if (buildFrames) await buildFrames(context);
    await triggerFailpoint(failpoint, 'after-frames', context);
    if (buildAtlas) await buildAtlas(context);
    if (buildAtlases) await buildAtlases(context);
    await triggerFailpoint(failpoint, 'after-atlas', context);
    if (build) await build(context);

    const beforeFingerprint = await treeFingerprint(stagingDir);
    await triggerFailpoint(failpoint, 'before-revision-rename', context);
    try {
      await rename(stagingDir, revisionDir, 'revision');
    } catch (error) {
      if (error?.code === 'EEXIST' || error?.code === 'ENOTEMPTY') {
        throw transactionError('REVISION_EXISTS', `Immutable revision already exists: ${revision}`, error);
      }
      throw transactionError('REVISION_RENAME_FAILED', `Cannot publish revision directory: ${revision}`, error);
    }
    stagingDir = undefined;
    movedRevision = true;

    const afterFingerprint = await treeFingerprint(revisionDir);
    if (beforeFingerprint !== afterFingerprint) {
      throw transactionError('TREE_FINGERPRINT_MISMATCH', 'Revision tree changed while being published');
    }
    assertBaseRevision(await readPointer(pointerPath), baseRevision);
    await triggerFailpoint(failpoint, 'before-pointer', { ...context, beforeFingerprint, afterFingerprint });
    await atomicWriteJson(pointerPath, { revision }, rename, () => {
      // rename is the visibility boundary; a later directory fsync error must
      // never make cleanup remove the now-live revision.
      pointerPublished = true;
    });

    return {
      revision,
      baseRevision,
      revisionDir,
      pointerPath,
      beforeFingerprint,
      afterFingerprint,
      fingerprint: afterFingerprint,
    };
  } finally {
    if (stagingDir) await fs.rm(stagingDir, { recursive: true, force: true }).catch(() => {});
    if (movedRevision && !pointerPublished) {
      // Also handle an injected rename implementation that commits and then
      // throws: trust the pointer on disk over the callback's control flow.
      pointerPublished = (await readPointer(pointerPath).catch(() => null))?.revision === revision;
    }
    if (movedRevision && !pointerPublished) {
      await fs.rm(revisionDir, { recursive: true, force: true }).catch(() => {});
    }
    if (lockHandle) {
      await lockHandle.close().catch(() => {});
      await fs.rm(lockPath, { force: true }).catch(() => {});
    }
  }
}

export const runArtPipelineTransaction = publishArtRevision;
export const publishRevision = publishArtRevision;
