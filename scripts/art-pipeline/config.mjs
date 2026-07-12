import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// allow: SIZE_OK — this boundary keeps strict JSON parsing, schema checks, and cross-frame config invariants atomic.
const MODULE_DIRECTORY = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_SCHEMA_PATH = path.resolve(MODULE_DIRECTORY, '../../assets/illustrated-outline/pipeline/pipeline.v1.schema.json');

export class PipelineConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PipelineConfigError';
  }
}

export function compareAscii(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function normalizeIdentity(value) {
  return value.normalize('NFKC').trim().toLowerCase();
}

function normalizeRelativePath(value) {
  return path.posix.normalize(value.normalize('NFKC').trim().replaceAll('\\', '/'));
}

export function safeName(value) {
  return normalizeIdentity(value)
    .replaceAll(/[^a-z0-9_-]+/g, '-')
    .replaceAll(/-+/g, '-')
    .replaceAll(/^-|-$/g, '');
}

function scanDuplicateProperties(source) {
  let cursor = 0;

  function whitespace() {
    while (/\s/.test(source[cursor] ?? '')) cursor += 1;
  }

  function stringToken() {
    const start = cursor;
    cursor += 1;
    while (cursor < source.length) {
      if (source[cursor] === '\\') {
        cursor += 2;
      } else if (source[cursor] === '"') {
        cursor += 1;
        return source.slice(start, cursor);
      } else {
        cursor += 1;
      }
    }
    return source.slice(start);
  }

  function value(location) {
    whitespace();
    if (source[cursor] === '{') {
      cursor += 1;
      whitespace();
      const keys = new Set();
      while (source[cursor] !== '}') {
        const key = JSON.parse(stringToken());
        const propertyLocation = location ? `${location}.${key}` : key;
        if (keys.has(key)) {
          throw new PipelineConfigError(`Duplicate JSON property at ${propertyLocation}`);
        }
        keys.add(key);
        whitespace();
        cursor += 1;
        value(propertyLocation);
        whitespace();
        if (source[cursor] === ',') {
          cursor += 1;
          whitespace();
        } else {
          break;
        }
      }
      cursor += 1;
      return;
    }
    if (source[cursor] === '[') {
      cursor += 1;
      whitespace();
      let index = 0;
      while (source[cursor] !== ']') {
        value(`${location}[${index}]`);
        index += 1;
        whitespace();
        if (source[cursor] === ',') {
          cursor += 1;
          whitespace();
        } else {
          break;
        }
      }
      cursor += 1;
      return;
    }
    if (source[cursor] === '"') {
      stringToken();
      return;
    }
    while (cursor < source.length && !/[\s,\]}]/.test(source[cursor])) cursor += 1;
  }

  value('');
}

export function parseJsonStrict(source, sourceName = '<json>') {
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch (error) {
    if (error instanceof SyntaxError) {
      throw new PipelineConfigError(`Invalid JSON in ${sourceName}: ${error.message}`);
    }
    throw error;
  }
  scanDuplicateProperties(source);
  return parsed;
}

function matchesType(value, type) {
  if (type === 'array') return Array.isArray(value);
  if (type === 'object') return value !== null && typeof value === 'object' && !Array.isArray(value);
  if (type === 'integer') return Number.isInteger(value);
  if (type === 'number') return typeof value === 'number' && Number.isFinite(value);
  return typeof value === type;
}

function schemaAt(root, reference) {
  return reference.slice(2).split('/').reduce((current, segment) => current[segment], root);
}

function collectSchemaErrors(value, schema, root, location, errors) {
  if (schema.$ref) {
    collectSchemaErrors(value, schemaAt(root, schema.$ref), root, location, errors);
    return;
  }
  if (schema.type && !matchesType(value, schema.type)) {
    errors.push(`${location} must be ${schema.type}`);
    return;
  }
  if (Object.hasOwn(schema, 'const') && value !== schema.const) errors.push(`${location} must equal ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(value)) errors.push(`${location} must be one of enum: ${schema.enum.join(', ')}`);
  if (typeof value === 'string') {
    if (schema.minLength && value.length < schema.minLength) errors.push(`${location} must not be empty`);
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${location} does not match pattern`);
  }
  if (typeof value === 'number' && schema.minimum !== undefined && value < schema.minimum) {
    errors.push(`${location} must be >= ${schema.minimum}`);
  }
  if (typeof value === 'number' && schema.maximum !== undefined && value > schema.maximum) {
    errors.push(`${location} must be <= ${schema.maximum}`);
  }
  if (Array.isArray(value)) {
    if (schema.minItems && value.length < schema.minItems) errors.push(`${location} requires at least ${schema.minItems} items`);
    if (schema.items) value.forEach((item, index) => collectSchemaErrors(item, schema.items, root, `${location}[${index}]`, errors));
  } else if (value !== null && typeof value === 'object') {
    for (const required of schema.required ?? []) {
      if (!Object.hasOwn(value, required)) errors.push(`${location} required property missing: ${required}`);
    }
    for (const [key, propertyValue] of Object.entries(value)) {
      if (schema.properties && Object.hasOwn(schema.properties, key)) {
        collectSchemaErrors(propertyValue, schema.properties[key], root, `${location}.${key}`, errors);
      } else if (schema.additionalProperties === false) {
        errors.push(`${location} unknown property: ${key}`);
      }
    }
  }
}

function assertSafePath(value, location) {
  const slashPath = value.normalize('NFKC').trim().replaceAll('\\', '/');
  const hasParentSegment = slashPath.split('/').includes('..');
  const isWindowsAbsolute = /^[a-z]:\//i.test(slashPath) || slashPath.startsWith('//');
  if (!slashPath || slashPath.includes('\0') || path.posix.isAbsolute(slashPath) || isWindowsAbsolute || hasParentSegment) {
    throw new PipelineConfigError(`${location} is an unsafe relative path: ${value}`);
  }
}

function assertUnique(items, normalizedValue, label) {
  const seen = new Map();
  for (const [index, item] of items.entries()) {
    const normalized = normalizedValue(item);
    if (seen.has(normalized)) {
      throw new PipelineConfigError(`${label} normalized duplicate at indexes ${seen.get(normalized)} and ${index}: ${normalized}`);
    }
    seen.set(normalized, index);
  }
}

function assertSafeNameUnique(values, label) {
  const seen = new Map();
  for (const [index, value] of values.entries()) {
    const name = safeName(value);
    if (!name) throw new PipelineConfigError(`${label} at index ${index} has an empty safeName`);
    if (seen.has(name)) {
      throw new PipelineConfigError(`${label} safeName collision at indexes ${seen.get(name)} and ${index}: ${name}`);
    }
    seen.set(name, index);
  }
}

function readSchema(schemaOrPath) {
  if (typeof schemaOrPath === 'object' && schemaOrPath !== null) return schemaOrPath;
  const schemaPath = schemaOrPath ?? DEFAULT_SCHEMA_PATH;
  return parseJsonStrict(fs.readFileSync(schemaPath, 'utf8'), schemaPath);
}

function frameSequence(frame) {
  const normalized = normalizeIdentity(frame.semanticKey);
  const parts = normalized.split('|');
  const frameIndex = Number(parts.at(-1));
  if (parts.length !== 6 || !/^\d+$/.test(parts.at(-1)) || !Number.isSafeInteger(frameIndex)) {
    throw new PipelineConfigError(`Invalid semantic frame key: ${frame.semanticKey}`);
  }
  return {
    key: parts.slice(0, -1).join('|'),
    frame: frameIndex,
  };
}

function assertFrameMetadata(config) {
  const sequences = new Map();
  for (const [index, frame] of config.frames.entries()) {
    assertUnique(frame.components, (component) => normalizeIdentity(component.id), `frames[${index}] component id`);
    const primaryCount = frame.components.filter((component) => component.role === 'primary').length;
    if (primaryCount !== 1) {
      throw new PipelineConfigError(`frames[${index}].components must contain exactly one primary component`);
    }

    const sequence = frameSequence(frame);
    const entries = sequences.get(sequence.key) ?? [];
    entries.push({ frame, index, sequenceFrame: sequence.frame });
    sequences.set(sequence.key, entries);
  }

  for (const [sequenceKey, entries] of sequences) {
    assertUnique(entries, (entry) => String(entry.sequenceFrame), `${sequenceKey} sequence frame`);
    const availableFrames = new Set(entries.map((entry) => entry.sequenceFrame));
    const events = entries.flatMap((entry) => entry.frame.events);
    assertUnique(events, (event) => normalizeIdentity(event.name), `${sequenceKey} event name`);
    for (const event of events) {
      if (!availableFrames.has(event.frame)) {
        throw new PipelineConfigError(`${sequenceKey} event ${event.name} references missing frame ${event.frame}`);
      }
    }

    const profiles = new Set(entries.map((entry) => normalizeIdentity(entry.frame.gameplayProfile)));
    if (profiles.size !== 1) {
      throw new PipelineConfigError(`${sequenceKey} gameplayProfile must be identical after normalization`);
    }
    const expectedStrategy = entries.length === 1 ? 'single-frame' : 'sequence';
    for (const { frame, index } of entries) {
      if (normalizeIdentity(frame.actionStrategy) !== expectedStrategy) {
        throw new PipelineConfigError(`frames[${index}].actionStrategy must be ${expectedStrategy} for ${sequenceKey}`);
      }
    }
  }
}

export function validatePipelineConfig(config, schemaOrPath = DEFAULT_SCHEMA_PATH) {
  const errors = [];
  const schema = readSchema(schemaOrPath);
  collectSchemaErrors(config, schema, schema, '$', errors);
  if (errors.length) throw new PipelineConfigError(`Pipeline config schema validation failed:\n${errors.join('\n')}`);

  assertSafePath(config.sourceRoot, 'sourceRoot');
  assertSafePath(config.outputRoot, 'outputRoot');
  config.atlases.forEach((atlas, index) => assertSafePath(atlas.outputPath, `atlases[${index}].outputPath`));
  config.frames.forEach((frame, index) => assertSafePath(frame.outputPath, `frames[${index}].outputPath`));

  assertUnique(config.frames, (frame) => normalizeIdentity(frame.semanticKey), 'semantic key');
  assertUnique(config.atlases, (atlas) => normalizeIdentity(atlas.id), 'atlas id');
  assertUnique(config.frames, (frame) => {
    const { sheet, row, column } = frame.sourceCell;
    return `${normalizeIdentity(sheet)}\0${row}\0${column}`;
  }, 'source cell');
  assertUnique(
    [...config.atlases, ...config.frames],
    (entry) => normalizeRelativePath(entry.outputPath).toLowerCase(),
    'output path',
  );
  assertSafeNameUnique(config.frames.map((frame) => frame.semanticKey), 'semantic key');
  assertSafeNameUnique(config.atlases.map((atlas) => atlas.id), 'atlas id');

  const atlasIds = new Set(config.atlases.map((atlas) => normalizeIdentity(atlas.id)));
  for (const [index, frame] of config.frames.entries()) {
    if (!atlasIds.has(normalizeIdentity(frame.atlasId))) {
      throw new PipelineConfigError(`frames[${index}].atlasId references an unknown atlas: ${frame.atlasId}`);
    }
  }
  assertFrameMetadata(config);
  return config;
}

function sortObjectKeys(value) {
  if (Array.isArray(value)) return value.map(sortObjectKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.keys(value).sort(compareAscii).map((key) => [key, sortObjectKeys(value[key])]));
}

export function normalizePipelineConfig(config) {
  const atlases = config.atlases.map((atlas) => ({
    ...atlas,
    id: normalizeIdentity(atlas.id),
    outputPath: normalizeRelativePath(atlas.outputPath),
  })).sort((left, right) => compareAscii(left.id, right.id));
  const frames = config.frames.map((frame) => ({
    ...frame,
    semanticKey: normalizeIdentity(frame.semanticKey),
    atlasId: normalizeIdentity(frame.atlasId),
    sourceCell: { ...frame.sourceCell, sheet: normalizeIdentity(frame.sourceCell.sheet) },
    outputPath: normalizeRelativePath(frame.outputPath),
    events: frame.events.map((event) => ({ ...event, name: normalizeIdentity(event.name) })),
    components: frame.components.map((component) => ({ ...component, id: normalizeIdentity(component.id) })),
    gameplayProfile: normalizeIdentity(frame.gameplayProfile),
    actionStrategy: normalizeIdentity(frame.actionStrategy),
  })).sort((left, right) => compareAscii(left.semanticKey, right.semanticKey));
  return sortObjectKeys({ ...config, atlases, frames });
}

export function loadPipelineConfig(configPath, schemaOrPath = DEFAULT_SCHEMA_PATH) {
  const config = parseJsonStrict(fs.readFileSync(configPath, 'utf8'), configPath);
  validatePipelineConfig(config, schemaOrPath);
  return normalizePipelineConfig(config);
}

export const parseJson = parseJsonStrict;
export const loadConfig = loadPipelineConfig;
export const validateConfig = validatePipelineConfig;
export const normalizeConfig = normalizePipelineConfig;
