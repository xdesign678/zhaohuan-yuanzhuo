import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { normalizePipelineConfig, validatePipelineConfig } from './config.mjs';
import { G2_LEGACY_RUNTIME_FRAMES } from './coordinator.mjs';
import { inspectAlphaComponents } from './pixel-validator.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const DEFAULT_REPORT = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard/pipeline-report.json');
const DEFAULT_PACK = path.join(ROOT, 'assets/illustrated-outline/packs/graveyard.v2.json');
const DEFAULT_OUTPUT = path.join(ROOT, 'assets/illustrated-outline/pipeline/project.v1.json');

function sourceReference(sheet, row, column) {
  return `${sheet}:r${row + 1}c${column + 1}`;
}

export function buildGraveyardPipelineConfig(report, pack, { runtimeRoot = path.join(ROOT, 'assets/illustrated-outline/runtime/graveyard') } = {}) {
  const cells = new Map();
  const reportCells = [];
  for (const sheet of report.sheets ?? []) {
    for (const cell of sheet.cells ?? []) {
      const reference = sourceReference(sheet.id, cell.row, cell.column);
      if (cells.has(reference)) throw new Error(`Duplicate report source cell: ${reference}`);
      const record = { ...cell, sheet: sheet.id, reference };
      cells.set(reference, record);
      reportCells.push(record);
    }
  }

  const atlases = Object.entries(pack.atlases ?? {})
    .filter(([id]) => id.startsWith('graveyard-'))
    .map(([id, atlas]) => {
      const prefix = 'runtime/graveyard/';
      if (!atlas.src.startsWith(prefix)) throw new Error(`Graveyard atlas is outside runtime root: ${id}`);
      return { id, outputPath: atlas.src.slice(prefix.length) };
    });

  const frames = [];
  const referencedCells = new Set();
  const referencedOutputPaths = new Set();
  for (const animation of pack.animations ?? []) {
    const shardFrames = animation.frames.filter(({ atlas }) => atlas.startsWith('graveyard-'));
    if (shardFrames.length === 0) continue;
    const references = String(animation.sourceFrame ?? '').split(',').filter(Boolean);
    if (references.length !== shardFrames.length) {
      throw new Error(`Source-frame inventory mismatch for ${animation.entity}|${animation.action}`);
    }
    for (const [index, packed] of shardFrames.entries()) {
      const cell = cells.get(references[index]);
      if (!cell) throw new Error(`Pack references missing report cell: ${references[index]}`);
      if (cell.entity !== animation.entity || cell.action !== animation.action || cell.frame !== packed.frame) {
        throw new Error(`Pack/report identity mismatch at ${references[index]}`);
      }
      referencedCells.add(cell.reference);
      referencedOutputPaths.add(cell.file);
      const events = Object.entries(animation.eventFrame ?? {})
        .filter(([, frame]) => frame === packed.frame)
        .map(([name, frame]) => ({ name, frame }));
      const physicalComponents = inspectAlphaComponents(path.join(runtimeRoot, cell.file), 4);
      if (physicalComponents.length === 0) throw new Error(`Final frame is empty: ${cell.file}`);
      frames.push({
        semanticKey: `${animation.entity}|default|${animation.action}|none|${animation.qualityTier}|${packed.frame}`,
        atlasId: packed.atlas,
        sourceCell: { sheet: cell.sheet, row: cell.row, column: cell.column },
        outputPath: cell.file,
        anchor: cell.anchor,
        events,
        components: physicalComponents.map((component, componentIndex) => ({
          id: componentIndex === 0 ? 'primary' : `satellite-${componentIndex}`,
          role: componentIndex === 0 ? 'primary' : 'satellite',
          bounds: component.bounds,
        })),
        gameplayProfile: `${pack.pack.id}.v${pack.version}#${animation.entity}|${animation.skin}|${animation.action}|${animation.direction}|${animation.qualityTier}`,
        actionStrategy: shardFrames.length === 1 ? 'single-frame' : 'sequence',
      });
    }
  }

  const approvedLegacy = new Set(G2_LEGACY_RUNTIME_FRAMES);
  for (const cell of reportCells) {
    if (referencedCells.has(cell.reference) || referencedOutputPaths.has(cell.file) || approvedLegacy.has(cell.file)) continue;
    throw new Error(`Unconfigured report frame: ${cell.reference} -> ${cell.file}`);
  }

  const config = {
    $schema: 'pipeline.v1.schema.json',
    version: 1,
    shard: 'graveyard',
    sourceRoot: 'assets/illustrated-outline/source-sheets/graveyard',
    outputRoot: 'assets/illustrated-outline/runtime/graveyard',
    atlases,
    frames,
  };
  validatePipelineConfig(config);
  return normalizePipelineConfig(config);
}

export function rebaselineGraveyardPipeline({ reportPath = DEFAULT_REPORT, packPath = DEFAULT_PACK, outputPath = DEFAULT_OUTPUT } = {}) {
  const report = JSON.parse(fs.readFileSync(reportPath, 'utf8'));
  const pack = JSON.parse(fs.readFileSync(packPath, 'utf8'));
  const config = buildGraveyardPipelineConfig(report, pack);
  fs.writeFileSync(outputPath, `${JSON.stringify(config, null, 2)}\n`);
  return { outputPath, frames: config.frames.length, atlases: config.atlases.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log(JSON.stringify(rebaselineGraveyardPipeline(), null, 2));
}
