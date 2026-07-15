import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { normalizePngMetadata } from './coordinator.mjs';
import { DETERMINISTIC_BUILD_ENV, runIncrementalBuild } from './incremental-build.mjs';
import { loadPipelineConfig, parseJsonStrict } from './config.mjs';
import { cellDescriptors, runtimeFramePath } from '../process-graveyard-assets.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const PIPELINE_ROOT = path.join(ROOT, 'assets/illustrated-outline/pipeline');
const DEFAULT_SOURCE_ROOT = path.join(ROOT, 'assets/illustrated-outline/source-sheets/graveyard');
const DEFAULT_CHROMA = path.join(process.env.HOME || '/root', '.codex/skills/.system/imagegen/scripts/remove_chroma_key.py');
const PROCESS_SCRIPT = path.join(ROOT, 'scripts/process-graveyard-assets.mjs');
const PACK_SCRIPT = path.join(ROOT, 'scripts/build-graveyard-pack.mjs');
const REFERENCE_PACK = path.join(ROOT, 'assets/illustrated-outline/packs/reference-prototype.v2.json');
const CONFIG = path.join(PIPELINE_ROOT, 'project.v1.json');
const RUNTIME_PREFIX = 'runtime/graveyard';
const PACK_OUTPUT = 'packs/graveyard.v2.json';

export class GraveyardBuildError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'GraveyardBuildError';
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

function fail(code, message, details) {
  throw new GraveyardBuildError(code, message, details);
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function hashFile(file) {
  return sha256(fs.readFileSync(file));
}

function commandVersion(command, args) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: { ...process.env, ...DETERMINISTIC_BUILD_ENV },
  });
  if (result.status !== 0) fail('TOOL_VERSION_FAILED', `${command} version probe failed`, result.stderr);
  return `${result.stdout}${result.stderr}`.trim();
}

function run(command, args, environment) {
  const result = spawnSync(command, args, {
    encoding: 'utf8',
    env: { ...process.env, ...environment },
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) fail('BUILD_PROCESS_FAILED', `${command} failed`, result.stderr || result.stdout);
}

function copyFile(source, destination) {
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(source, destination);
}

function toolFingerprints(chromaProcessor) {
  const imageMagick = commandVersion('convert', ['-version']);
  const montage = commandVersion('montage', ['-version']);
  const python = commandVersion('python3', ['--version']);
  return {
    processor: sha256(JSON.stringify({
      processScript: hashFile(PROCESS_SCRIPT),
      chromaProcessor: hashFile(chromaProcessor),
      imageMagick,
      python,
    })),
    encoder: sha256(JSON.stringify({
      packScript: hashFile(PACK_SCRIPT),
      referencePack: hashFile(REFERENCE_PACK),
      imageMagick,
      montage,
      python,
    })),
  };
}

function declarations(sourceRoot, chromaProcessor) {
  const manifestPath = path.join(sourceRoot, 'source-manifest.json');
  const manifest = parseJsonStrict(fs.readFileSync(manifestPath, 'utf8'), manifestPath);
  const config = loadPipelineConfig(CONFIG);
  const fingerprints = toolFingerprints(chromaProcessor);
  const outputOwners = new Map();
  for (const sheet of manifest.sheets) {
    for (const descriptor of cellDescriptors(sheet)) outputOwners.set(runtimeFramePath(descriptor), sheet.id);
  }
  const sheetJobs = manifest.sheets.map((sheet) => {
    const frames = config.frames.filter(({ sourceCell }) => sourceCell.sheet === sheet.id);
    const frameOutputs = [...outputOwners]
      .filter(([, owner]) => owner === sheet.id)
      .map(([outputPath]) => path.posix.join(RUNTIME_PREFIX, outputPath));
    const fragment = `.pipeline/graveyard/${sheet.id}.json`;
    return {
      id: `sheet-${sheet.id}`,
      config: { sheet, frames, ownedOutputs: frameOutputs },
      sources: [manifestPath, path.join(sourceRoot, sheet.file)],
      outputs: [...frameOutputs, fragment],
      publicOutputs: frameOutputs,
      processorFingerprint: fingerprints.processor,
      encoderFingerprint: 'png-rgba8@1',
    };
  });
  const atlasOutputs = config.atlases.map(({ outputPath }) => path.posix.join(RUNTIME_PREFIX, outputPath));
  const assemble = {
    id: 'assemble-graveyard',
    config: { stage: 'graveyard', sheets: manifest.sheets.map(({ id, grid }) => ({ id, grid })) },
    sources: [manifestPath],
    dependencies: sheetJobs.map(({ id }) => id),
    outputs: [path.posix.join(RUNTIME_PREFIX, 'pipeline-report.json'), ...atlasOutputs, PACK_OUTPUT],
    processorFingerprint: `assemble@${fingerprints.processor}`,
    encoderFingerprint: `lossless-webp@${fingerprints.encoder}`,
  };
  return { manifest, jobs: [...sheetJobs, assemble] };
}

function executeSheet(job, context, options) {
  const sheetId = job.id.slice('sheet-'.length);
  const runtimeRoot = path.join(context.outputRoot, RUNTIME_PREFIX);
  run(process.execPath, [
    PROCESS_SCRIPT,
    '--source-root', options.sourceRoot,
    '--chroma-processor', options.chromaProcessor,
    '--output-root', runtimeRoot,
    '--sheet', sheetId,
  ], context.environment);
  const owned = new Set(job.publicOutputs.map((output) => output.slice(`${RUNTIME_PREFIX}/`.length)));
  const framesRoot = path.join(runtimeRoot, 'frames');
  if (fs.existsSync(framesRoot)) {
    const pending = [framesRoot];
    while (pending.length) {
      const directory = pending.pop();
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        const file = path.join(directory, entry.name);
        if (entry.isDirectory()) pending.push(file);
        else if (!owned.has(path.relative(runtimeRoot, file).split(path.sep).join('/'))) fs.rmSync(file);
      }
    }
  }
  normalizePngMetadata(runtimeRoot);
  const report = path.join(runtimeRoot, 'pipeline-report.json');
  const fragment = path.join(context.outputRoot, `.pipeline/graveyard/${sheetId}.json`);
  fs.mkdirSync(path.dirname(fragment), { recursive: true });
  fs.renameSync(report, fragment);
}

function executeAssemble(job, context, options, manifest) {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'graveyard-assemble-'));
  try {
    const runtimeRoot = path.join(temporary, RUNTIME_PREFIX);
    const packPath = path.join(temporary, PACK_OUTPUT);
    fs.mkdirSync(runtimeRoot, { recursive: true });
    fs.cpSync(path.join(context.dependencyRoot, RUNTIME_PREFIX, 'frames'), path.join(runtimeRoot, 'frames'), { recursive: true });
    const fragments = manifest.sheets.map(({ id }) => parseJsonStrict(
      fs.readFileSync(path.join(context.dependencyRoot, `.pipeline/graveyard/${id}.json`), 'utf8'),
      id,
    ));
    const report = { ...fragments[0], sheets: fragments.map(({ sheets }) => sheets[0]) };
    fs.writeFileSync(path.join(runtimeRoot, 'pipeline-report.json'), `${JSON.stringify(report, null, 2)}\n`);
    run(process.execPath, [
      PACK_SCRIPT,
      '--asset-root', temporary,
      '--runtime-root', runtimeRoot,
      '--pack-out', packPath,
    ], context.environment);
    for (const output of job.outputs) copyFile(path.join(temporary, output), path.join(context.outputRoot, output));
  } finally {
    fs.rmSync(temporary, { recursive: true, force: true });
  }
}

export async function buildGraveyardAssets(input = {}) {
  const options = {
    mode: input.mode ?? 'incremental',
    sourceRoot: path.resolve(input.sourceRoot ?? DEFAULT_SOURCE_ROOT),
    targetRoot: path.resolve(input.targetRoot ?? path.join(ROOT, '.art-build/graveyard-bundle')),
    cacheRoot: path.resolve(input.cacheRoot ?? path.join(ROOT, '.art-build/cache')),
    chromaProcessor: path.resolve(input.chromaProcessor ?? DEFAULT_CHROMA),
    reverseJobs: input.reverseJobs === true,
  };
  const { manifest, jobs } = declarations(options.sourceRoot, options.chromaProcessor);
  const declaredJobs = options.reverseJobs ? [...jobs].reverse() : jobs;
  const result = await runIncrementalBuild({
    jobs: declaredJobs,
    sourceRoot: options.sourceRoot,
    targetRoot: options.targetRoot,
    cacheRoot: options.cacheRoot,
    toolAbi: 'illustrated-outline-graveyard@1',
    mode: options.mode,
    processorFingerprint: 'required-per-job',
    encoderFingerprint: 'required-per-job',
    execute: async (job, context) => {
      if (job.id.startsWith('sheet-')) executeSheet(job, context, options);
      else if (job.id === 'assemble-graveyard') executeAssemble(job, context, options, manifest);
      else fail('UNKNOWN_JOB', `Unknown graveyard build job: ${job.id}`);
    },
  });
  return {
    ...result,
    targetRoot: options.targetRoot,
    runtimeRoot: path.join(options.targetRoot, RUNTIME_PREFIX),
    packPath: path.join(options.targetRoot, PACK_OUTPUT),
  };
}

export const graveyardBuildDefaults = Object.freeze({
  sourceRoot: DEFAULT_SOURCE_ROOT,
  chromaProcessor: DEFAULT_CHROMA,
});
