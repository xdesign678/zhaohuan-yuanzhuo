#!/usr/bin/env node
import { canonicalJson } from './art-pipeline/canonical.mjs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildGraveyardAssets } from './art-pipeline/graveyard-build.mjs';
import { loadProjectRegistry } from './art-pipeline/project-registry.mjs';
import { recoverArtTransaction } from './art-pipeline/transaction.mjs';
import {
  compareCandidateTrees,
  defaults,
  digestTree,
  publishCandidate,
  verifyCandidate,
  verifyConfig,
  verifyG2,
} from './art-pipeline/coordinator.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_REGISTRY = path.join(ROOT, 'assets/illustrated-outline/pipeline/registry.v1.json');
const COMMANDS = new Set([
  'verify-project',
  'verify-config',
  'verify-candidate',
  'build',
  'digest',
  'compare',
  'publish',
  'recover',
  'verify-g2',
]);

function parse(argv) {
  const [command, ...tokens] = argv;
  if (!COMMANDS.has(command)) throw new Error(`Unknown command: ${command ?? '<missing>'}`);
  const values = { _: [] };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token.startsWith('--')) {
      values._.push(token);
      continue;
    }
    const value = tokens[index + 1];
    if (value === undefined || value.startsWith('--')) throw new Error(`Missing value for ${token}`);
    values[token.slice(2)] = value;
    index += 1;
  }
  return { command, values };
}

function baseRevision(value) {
  if (value === undefined) return undefined;
  return value === 'null' ? null : value;
}

async function execute(command, values) {
  const configPath = values.config ?? defaults.configPath;
  if (command === 'verify-project') {
    const project = loadProjectRegistry(values.registry ?? DEFAULT_REGISTRY);
    return {
      ok: true,
      version: project.registry.version,
      requiredShards: project.registry.requiredShards,
      configs: project.configs.map(({ id, config }) => ({ id, frames: config.frames.length, atlases: config.atlases.length })),
    };
  }
  if (command === 'verify-config') return verifyConfig(configPath);
  if (command === 'verify-candidate') {
    return verifyCandidate({ configPath, candidateRoot: values.candidate ?? values._[0], packPath: values.pack });
  }
  if (command === 'digest') return digestTree(values.root ?? values._[0]);
  if (command === 'build') {
    if (!values.target || !values.cache) throw new Error('build requires --target and --cache');
    return buildGraveyardAssets({
      mode: values.mode ?? 'incremental',
      sourceRoot: values.source,
      targetRoot: values.target,
      cacheRoot: values.cache,
    });
  }
  if (command === 'compare') {
    return compareCandidateTrees(values.fresh ?? values._[0], values.incremental ?? values._[1]);
  }
  if (command === 'publish') {
    if (!values.store || !values.revision) throw new Error('publish requires --store and --revision');
    return publishCandidate({
      configPath,
      candidateRoot: values.candidate,
      packPath: values.pack,
      storeRoot: values.store,
      revision: values.revision,
      baseRevision: baseRevision(values.base),
    });
  }
  if (command === 'recover') {
    if (!values.store) throw new Error('recover requires --store');
    return { ok: true, ...(await recoverArtTransaction({ root: values.store })) };
  }
  return verifyG2({
    configPath,
    runtimeRoot: values.runtime,
    packPath: values.pack,
    manifestPath: values.manifest,
  });
}

export async function runCli(argv, output = process) {
  try {
    const { command, values } = parse(argv);
    const result = await execute(command, values);
    output.stdout.write(`${canonicalJson(result)}\n`);
    return result.ok === false ? 1 : 0;
  } catch (error) {
    const code = typeof error?.code === 'string' ? ` [${error.code}]` : '';
    output.stderr.write(`${error?.message ?? String(error)}${code}\n`);
    return 1;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = await runCli(process.argv.slice(2));
}
