import { createHash, randomUUID } from 'node:crypto';
import path from 'node:path';
import * as fs from 'node:fs/promises';

const DEFAULT_POINTER = 'current.json';
const DEFAULT_REVISIONS = 'revisions';
const DEFAULT_LOCK = '.publish.lock';
const DEFAULT_JOURNAL = '.publish.journal';
const JOURNAL_VERSION = 1;
const JOURNAL_STATES = new Set([
  'prepared',
  'staging',
  'revision-moving',
  'revision-moved',
  'pointer-writing',
  'pointer-committed',
]);
const REVISION_OWNING_STATES = new Set([
  'revision-moving',
  'revision-moved',
  'pointer-writing',
  'pointer-committed',
]);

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

function assertContained(root, target, label) {
  const relative = path.relative(root, target);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    throw transactionError('PATH_ESCAPE', `${label} escapes transaction root: ${target}`);
  }
}

function resolveContained(root, candidate, label) {
  if (typeof candidate !== 'string' || candidate.length === 0) {
    throw transactionError('INVALID_PATH', `${label} must be a non-empty path`);
  }
  const resolved = path.resolve(root, candidate);
  assertContained(root, resolved, label);
  return resolved;
}

function resolveTransactionPaths(options) {
  const rootOption = options?.root;
  if (typeof rootOption !== 'string' || rootOption.length === 0) {
    throw transactionError('INVALID_ROOT', 'A non-empty root path is required');
  }
  const root = path.resolve(rootOption);
  const revisionsDir = resolveContained(root, options.revisionsDir ?? DEFAULT_REVISIONS, 'revisionsDir');
  const pointerPath = resolveContained(root, options.pointerPath ?? DEFAULT_POINTER, 'pointerPath');
  const lockPath = resolveContained(root, options.lockPath ?? DEFAULT_LOCK, 'lockPath');
  const journalPath = resolveContained(root, options.journalPath ?? DEFAULT_JOURNAL, 'journalPath');
  if (new Set([pointerPath, lockPath, journalPath]).size !== 3) {
    throw transactionError('INVALID_PATH', 'pointerPath, lockPath, and journalPath must be distinct');
  }
  return { root, revisionsDir, pointerPath, lockPath, journalPath };
}

async function nearestExistingPath(candidate) {
  let current = candidate;
  while (true) {
    try {
      await fs.lstat(current);
      return current;
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
      const parent = path.dirname(current);
      if (parent === current) throw error;
      current = parent;
    }
  }
}

async function assertFilesystemContainment(rootReal, candidate, label) {
  const existing = await nearestExistingPath(candidate);
  const existingReal = await fs.realpath(existing);
  assertContained(rootReal, existingReal, label);
}

async function prepareTransactionPaths(options) {
  const paths = resolveTransactionPaths(options);
  await fs.mkdir(paths.root, { recursive: true });
  const rootReal = await fs.realpath(paths.root);
  for (const [label, candidate] of [
    ['revisionsDir', paths.revisionsDir],
    ['pointerPath', paths.pointerPath],
    ['lockPath', paths.lockPath],
    ['journalPath', paths.journalPath],
  ]) {
    await assertFilesystemContainment(rootReal, candidate, label);
  }
  await fs.mkdir(paths.revisionsDir, { recursive: true });
  await fs.mkdir(path.dirname(paths.pointerPath), { recursive: true });
  await fs.mkdir(path.dirname(paths.lockPath), { recursive: true });
  await fs.mkdir(path.dirname(paths.journalPath), { recursive: true });
  for (const [label, candidate] of [
    ['revisionsDir', paths.revisionsDir],
    ['pointer directory', path.dirname(paths.pointerPath)],
    ['lock directory', path.dirname(paths.lockPath)],
    ['journal directory', path.dirname(paths.journalPath)],
  ]) {
    await assertFilesystemContainment(rootReal, candidate, label);
  }
  return paths;
}

async function readJsonFile(file, code, label) {
  try {
    const value = JSON.parse(await fs.readFile(file, 'utf8'));
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      throw transactionError(code, `${label} is not a JSON object: ${file}`);
    }
    return value;
  } catch (error) {
    if (error?.code === 'ENOENT') return null;
    if (error instanceof ArtTransactionError) throw error;
    throw transactionError(code, `Cannot read ${label} JSON: ${file}`, error);
  }
}

async function readPointer(pointerPath) {
  const value = await readJsonFile(pointerPath, 'INVALID_POINTER', 'pointer');
  if (value === null) return null;
  if (typeof value.revision !== 'string') {
    throw transactionError('INVALID_POINTER', `Pointer has no string revision: ${pointerPath}`);
  }
  validateRevision(value.revision);
  return value;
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

async function durableWriteJson({ targetPath, temporaryPath, value, rename = fs.rename, kind, beforeRename, onCommit }) {
  let handle;
  try {
    handle = await fs.open(temporaryPath, 'wx', 0o600);
    await handle.writeFile(`${JSON.stringify(value)}\n`, 'utf8');
    await handle.sync();
    await handle.close();
    handle = undefined;
    if (beforeRename) await beforeRename();
    await rename(temporaryPath, targetPath, kind);
    onCommit?.();
    await syncDirectory(path.dirname(targetPath));
  } finally {
    await handle?.close().catch(() => {});
    await fs.rm(temporaryPath, { force: true }).catch(() => {});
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
    'before-pointer-rename': ['beforePointerRename'],
    'after-pointer': ['afterPointer'],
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

function parseProcStartTime(stat) {
  const commandEnd = stat.lastIndexOf(')');
  const fields = stat.slice(commandEnd + 1).trim().split(/\s+/);
  if (commandEnd < 0 || typeof fields[19] !== 'string') {
    throw transactionError('LOCK_OWNER_UNVERIFIABLE', 'Cannot parse Linux process start time');
  }
  return fields[19];
}

async function linuxProcessStartToken(pid) {
  const [bootId, stat] = await Promise.all([
    fs.readFile('/proc/sys/kernel/random/boot_id', 'utf8'),
    fs.readFile(`/proc/${pid}/stat`, 'utf8'),
  ]);
  return `linux:${bootId.trim()}:${parseProcStartTime(stat)}`;
}

async function createProcessStartToken() {
  try {
    return await linuxProcessStartToken(process.pid);
  } catch {
    return `unverifiable:${process.pid}:${Date.now()}:${randomUUID()}`;
  }
}

function parseOwner(value, code, label) {
  if (
    typeof value.operationId !== 'string'
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value.operationId)
    || !Number.isSafeInteger(value.pid)
    || value.pid <= 0
    || typeof value.processStartToken !== 'string'
    || value.processStartToken.length === 0
  ) {
    throw transactionError(code, `${label} has no valid operation owner`);
  }
  return value;
}

async function ownerStatus(owner) {
  try {
    const observed = await linuxProcessStartToken(owner.pid);
    return observed === owner.processStartToken ? 'active' : 'stale';
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ESRCH') return 'stale';
    try {
      process.kill(owner.pid, 0);
      return 'unverifiable';
    } catch (killError) {
      if (killError?.code === 'ESRCH') return 'stale';
      return 'unverifiable';
    }
  }
}

async function assertStaleOwner(owner, source) {
  const status = await ownerStatus(owner);
  if (status === 'active') {
    throw transactionError('LOCK_CONFLICT', `Art publish operation is still active: ${source}`);
  }
  if (status === 'unverifiable') {
    throw transactionError('LOCK_OWNER_UNVERIFIABLE', `Cannot safely verify art publish owner: ${source}`);
  }
}

function transactionLocations(paths, operationId, revision) {
  validateRevision(revision);
  const revisionDir = path.join(paths.revisionsDir, revision);
  const stagingDir = path.join(paths.revisionsDir, `.staging-${revision}-${operationId}`);
  const pointerTemporary = path.join(
    path.dirname(paths.pointerPath),
    `.${path.basename(paths.pointerPath)}.${operationId}.tmp`,
  );
  const journalTemporary = path.join(
    path.dirname(paths.journalPath),
    `.${path.basename(paths.journalPath)}.${operationId}.tmp`,
  );
  for (const [label, candidate] of [
    ['revision path', revisionDir],
    ['staging path', stagingDir],
    ['pointer temporary path', pointerTemporary],
    ['journal temporary path', journalTemporary],
  ]) {
    assertContained(paths.root, candidate, label);
  }
  assertContained(paths.revisionsDir, revisionDir, 'revision path');
  assertContained(paths.revisionsDir, stagingDir, 'staging path');
  return { revisionDir, stagingDir, pointerTemporary, journalTemporary };
}

function relativeToRoot(paths, target) {
  return path.relative(paths.root, target);
}

function createJournal(paths, owner, revision, baseRevision) {
  const locations = transactionLocations(paths, owner.operationId, revision);
  return {
    version: JOURNAL_VERSION,
    ...owner,
    revision,
    baseRevision,
    state: 'prepared',
    revisionPath: relativeToRoot(paths, locations.revisionDir),
    stagingPath: relativeToRoot(paths, locations.stagingDir),
    pointerTemporaryPath: relativeToRoot(paths, locations.pointerTemporary),
    journalTemporaryPath: relativeToRoot(paths, locations.journalTemporary),
  };
}

function parseJournal(paths, value) {
  parseOwner(value, 'INVALID_JOURNAL', 'Transaction journal');
  validateRevision(value.revision);
  if (value.version !== JOURNAL_VERSION || !JOURNAL_STATES.has(value.state)) {
    throw transactionError('INVALID_JOURNAL', 'Transaction journal has an unsupported version or state');
  }
  const locations = transactionLocations(paths, value.operationId, value.revision);
  const expected = {
    revisionPath: relativeToRoot(paths, locations.revisionDir),
    stagingPath: relativeToRoot(paths, locations.stagingDir),
    pointerTemporaryPath: relativeToRoot(paths, locations.pointerTemporary),
    journalTemporaryPath: relativeToRoot(paths, locations.journalTemporary),
  };
  for (const [key, expectedPath] of Object.entries(expected)) {
    if (value[key] !== expectedPath) {
      throw transactionError('INVALID_JOURNAL', `Transaction journal ${key} escapes or mismatches its operation`);
    }
  }
  return value;
}

async function writeJournal(paths, journal) {
  const locations = transactionLocations(paths, journal.operationId, journal.revision);
  await durableWriteJson({
    targetPath: paths.journalPath,
    temporaryPath: locations.journalTemporary,
    value: journal,
  });
}

async function acquireLock(lockPath, owner, revision) {
  let handle;
  try {
    handle = await fs.open(lockPath, 'wx', 0o600);
    await handle.writeFile(`${JSON.stringify({ ...owner, revision })}\n`, 'utf8');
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

async function removeOwnedJson(file, operationId, code, label) {
  const value = await readJsonFile(file, code, label);
  if (value?.operationId === operationId) await fs.rm(file, { force: true });
}

async function cleanupTransaction(paths, journal) {
  const locations = transactionLocations(paths, journal.operationId, journal.revision);
  const pointer = await readPointer(paths.pointerPath);
  const committed = pointer?.revision === journal.revision;
  await fs.rm(locations.stagingDir, { recursive: true, force: true });
  await fs.rm(locations.pointerTemporary, { force: true });
  await fs.rm(locations.journalTemporary, { force: true });
  if (REVISION_OWNING_STATES.has(journal.state) && !committed) {
    await fs.rm(locations.revisionDir, { recursive: true, force: true });
  }
  await removeOwnedJson(paths.journalPath, journal.operationId, 'INVALID_JOURNAL', 'transaction journal');
}

async function recoverResolvedTransaction(paths) {
  const lockValue = await readJsonFile(paths.lockPath, 'INVALID_LOCK', 'publish lock');
  const lock = lockValue === null ? null : parseOwner(lockValue, 'INVALID_LOCK', 'Publish lock');
  let journalValue = await readJsonFile(paths.journalPath, 'INVALID_JOURNAL', 'transaction journal');
  let invalidJournalTemporary;

  if (journalValue === null && lock) {
    const locations = transactionLocations(paths, lock.operationId, lock.revision);
    try {
      journalValue = await readJsonFile(locations.journalTemporary, 'INVALID_JOURNAL', 'journal temporary');
    } catch (error) {
      if (error?.code !== 'INVALID_JOURNAL') throw error;
      invalidJournalTemporary = locations.journalTemporary;
    }
  }
  const journal = journalValue === null ? null : parseJournal(paths, journalValue);
  if (!lock && !journal) return { recovered: false };

  if (lock) await assertStaleOwner(lock, paths.lockPath);
  if (journal) await assertStaleOwner(journal, paths.journalPath);
  if (invalidJournalTemporary) await fs.rm(invalidJournalTemporary, { force: true });
  if (lock && journal && lock.operationId !== journal.operationId) {
    throw transactionError('TRANSACTION_MISMATCH', 'Publish lock and journal belong to different operations');
  }

  const operationId = journal?.operationId ?? lock.operationId;
  if (journal) {
    await cleanupTransaction(paths, journal);
  } else if (lock) {
    const locations = transactionLocations(paths, lock.operationId, lock.revision);
    await fs.rm(locations.pointerTemporary, { force: true });
    await fs.rm(locations.journalTemporary, { force: true });
  }
  await removeOwnedJson(paths.lockPath, operationId, 'INVALID_LOCK', 'publish lock');
  return { recovered: true, operationId, revision: journal?.revision ?? lock?.revision };
}

export async function recoverArtTransaction(options) {
  const paths = await prepareTransactionPaths(options ?? {});
  return recoverResolvedTransaction(paths);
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
    revision,
    baseRevision: requestedBase,
    buildFrames,
    buildAtlas,
    buildAtlases,
    build,
    failpoint,
    rename = fs.rename,
  } = options ?? {};
  validateRevision(revision);
  const paths = await prepareTransactionPaths(options ?? {});
  await recoverResolvedTransaction(paths);

  const observed = await readPointer(paths.pointerPath);
  const baseRevision = requestedBase === undefined ? (observed?.revision ?? null) : requestedBase;
  const owner = {
    operationId: randomUUID(),
    pid: process.pid,
    processStartToken: await createProcessStartToken(),
  };
  let lockHandle;
  let journal;

  try {
    lockHandle = await acquireLock(paths.lockPath, owner, revision);
    assertBaseRevision(await readPointer(paths.pointerPath), baseRevision);

    const locations = transactionLocations(paths, owner.operationId, revision);
    try {
      await fs.lstat(locations.revisionDir);
      throw transactionError('REVISION_EXISTS', `Immutable revision already exists: ${revision}`);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }

    journal = createJournal(paths, owner, revision, baseRevision);
    await writeJournal(paths, journal);
    journal = { ...journal, state: 'staging' };
    await writeJournal(paths, journal);
    await fs.mkdir(locations.stagingDir, { mode: 0o700 });

    const context = {
      stagingDir: locations.stagingDir,
      revision,
      baseRevision,
      checkpoint: (name) => triggerFailpoint(failpoint, name, {
        stagingDir: locations.stagingDir,
        revision,
        baseRevision,
      }),
    };

    if (buildFrames) await buildFrames(context);
    await triggerFailpoint(failpoint, 'after-frames', context);
    if (buildAtlas) await buildAtlas(context);
    if (buildAtlases) await buildAtlases(context);
    await triggerFailpoint(failpoint, 'after-atlas', context);
    if (build) await build(context);

    const beforeFingerprint = await treeFingerprint(locations.stagingDir);
    await triggerFailpoint(failpoint, 'before-revision-rename', context);
    journal = { ...journal, state: 'revision-moving' };
    await writeJournal(paths, journal);
    try {
      await rename(locations.stagingDir, locations.revisionDir, 'revision');
    } catch (error) {
      if (error?.code === 'EEXIST' || error?.code === 'ENOTEMPTY') {
        throw transactionError('REVISION_EXISTS', `Immutable revision already exists: ${revision}`, error);
      }
      throw transactionError('REVISION_RENAME_FAILED', `Cannot publish revision directory: ${revision}`, error);
    }
    journal = { ...journal, state: 'revision-moved' };
    await writeJournal(paths, journal);

    const afterFingerprint = await treeFingerprint(locations.revisionDir);
    if (beforeFingerprint !== afterFingerprint) {
      throw transactionError('TREE_FINGERPRINT_MISMATCH', 'Revision tree changed while being published');
    }
    assertBaseRevision(await readPointer(paths.pointerPath), baseRevision);
    await triggerFailpoint(failpoint, 'before-pointer', { ...context, beforeFingerprint, afterFingerprint });
    journal = { ...journal, state: 'pointer-writing' };
    await writeJournal(paths, journal);
    await durableWriteJson({
      targetPath: paths.pointerPath,
      temporaryPath: locations.pointerTemporary,
      value: { revision },
      rename,
      kind: 'pointer',
      beforeRename: () => triggerFailpoint(failpoint, 'before-pointer-rename', context),
    });
    journal = { ...journal, state: 'pointer-committed' };
    await writeJournal(paths, journal);
    await triggerFailpoint(failpoint, 'after-pointer', context);

    return {
      revision,
      baseRevision,
      revisionDir: locations.revisionDir,
      pointerPath: paths.pointerPath,
      beforeFingerprint,
      afterFingerprint,
      fingerprint: afterFingerprint,
    };
  } finally {
    try {
      if (journal) await cleanupTransaction(paths, journal);
    } finally {
      await lockHandle?.close().catch(() => {});
      if (lockHandle) {
        await removeOwnedJson(paths.lockPath, owner.operationId, 'INVALID_LOCK', 'publish lock');
      }
    }
  }
}

export const runArtPipelineTransaction = publishArtRevision;
export const publishRevision = publishArtRevision;
