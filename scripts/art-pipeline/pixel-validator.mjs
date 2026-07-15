import crypto from 'node:crypto';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';

// allow: SIZE_OK — G3 explicitly keeps decoding and validation in this single production file.

export const PIXEL_VALIDATION_ERROR_CODES = Object.freeze({
  INPUT_INVALID: 'INPUT_INVALID',
  IMAGE_DECODE_FAILED: 'IMAGE_DECODE_FAILED',
  FRAME_EMPTY: 'FRAME_EMPTY',
  GUTTER_ALPHA_NONZERO: 'GUTTER_ALPHA_NONZERO',
  ALPHA_BOUNDS_MISMATCH: 'ALPHA_BOUNDS_MISMATCH',
  CHROMA_KEY_HALO: 'CHROMA_KEY_HALO',
  COMPONENTS_INVALID: 'COMPONENTS_INVALID',
  DECLARED_COMPONENT_MISSING: 'DECLARED_COMPONENT_MISSING',
  UNDECLARED_ALPHA_COMPONENT: 'UNDECLARED_ALPHA_COMPONENT',
  ATLAS_RECT_MISSING: 'ATLAS_RECT_MISSING',
  ATLAS_RECT_INVALID: 'ATLAS_RECT_INVALID',
  ATLAS_RECT_PIXEL_MISMATCH: 'ATLAS_RECT_PIXEL_MISMATCH',
});

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const FRAME_DECODE_CACHE_MAX = 512;
const frameDecodeCache = new Map();
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const sameBox = (left, right) => left.x === right.x && left.y === right.y
  && left.width === right.width && left.height === right.height;

export class PixelDecodeError extends Error {
  constructor(file, reason) {
    super(`Cannot decode image as fixed RGBA8: ${file}`);
    Object.assign(this, { name: 'PixelDecodeError', file, reason });
  }
}

export class PixelValidationError extends Error {
  constructor(errors) {
    super(`Pixel validation failed with ${errors.length} error(s)`);
    Object.assign(this, { name: 'PixelValidationError', errors });
  }
}

function decodeFailure(file, reason) {
  throw new PixelDecodeError(file, String(reason).trim() || 'unknown ImageMagick failure');
}

export function decodeImageRgba8(file) {
  if (typeof file !== 'string' || file.length === 0) decodeFailure(String(file), 'image path is required');
  let bytes;
  try {
    bytes = fs.readFileSync(file);
  } catch (error) {
    if (error instanceof Error) decodeFailure(file, error.message);
    throw error;
  }
  const header = bytes.subarray(0, 12);
  const png = header.length >= 8 && header.subarray(0, 8).equals(PNG_SIGNATURE);
  const webp = header.length >= 12 && header.toString('ascii', 0, 4) === 'RIFF'
    && header.toString('ascii', 8, 12) === 'WEBP';
  if (!png && !webp) decodeFailure(file, 'file signature is neither PNG nor WebP');

  const cacheKey = png ? crypto.createHash('sha256').update(bytes).digest('hex') : null;
  const cached = cacheKey ? frameDecodeCache.get(cacheKey) : null;
  if (cached) {
    frameDecodeCache.delete(cacheKey);
    frameDecodeCache.set(cacheKey, cached);
    return { ...cached, file };
  }

  const source = `${file}[0]`;
  const identified = spawnSync('identify', ['-quiet', '-format', '%m %w %h', source],
    { encoding: 'utf8', maxBuffer: 1024 * 1024 });
  if (identified.status !== 0) decodeFailure(file, identified.error?.message ?? identified.stderr);
  const [format, widthText, heightText, ...extra] = identified.stdout.trim().split(/\s+/);
  const width = Number(widthText);
  const height = Number(heightText);
  if (extra.length > 0 || !['PNG', 'WEBP'].includes(format)
    || !Number.isSafeInteger(width) || width <= 0
    || !Number.isSafeInteger(height) || height <= 0) {
    decodeFailure(file, `invalid identify output: ${identified.stdout}`);
  }
  const expectedBytes = width * height * 4;
  if (!Number.isSafeInteger(expectedBytes)) decodeFailure(file, 'decoded dimensions are too large');
  const converted = spawnSync('convert', [source, '-alpha', 'on', '-colorspace', 'sRGB', '-depth', '8', 'rgba:-'],
    { encoding: null, maxBuffer: Math.max(1024 * 1024, expectedBytes + 64 * 1024) });
  if (converted.status !== 0) decodeFailure(file, converted.error?.message ?? converted.stderr?.toString('utf8'));
  if (!Buffer.isBuffer(converted.stdout) || converted.stdout.length !== expectedBytes) {
    decodeFailure(file, `expected ${expectedBytes} RGBA bytes, received ${converted.stdout?.length ?? 0}`);
  }
  const decoded = { width, height, rgba: converted.stdout };
  if (cacheKey && width <= 256 && height <= 256) {
    frameDecodeCache.set(cacheKey, decoded);
    if (frameDecodeCache.size > FRAME_DECODE_CACHE_MAX) frameDecodeCache.delete(frameDecodeCache.keys().next().value);
  }
  return { file, ...decoded };
}

function addError(errors, code, path, message, details) {
  errors.push(details === undefined ? { code, path, message } : { code, path, message, details });
}

function readGutter(value) {
  if (Number.isInteger(value) && value >= 0) return { top: value, right: value, bottom: value, left: value };
  if (isRecord(value) && ['top', 'right', 'bottom', 'left'].every((edge) => Number.isInteger(value[edge]) && value[edge] >= 0)) return value;
  return null;
}

function alphaBounds(image, threshold = 0) {
  let minX = image.width; let minY = image.height; let maxX = -1; let maxY = -1;
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (image.rgba[(y * image.width + x) * 4 + 3] <= threshold) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }
  return maxX < 0 ? null : { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

function alphaComponents(image, threshold) {
  const visited = new Uint8Array(image.width * image.height);
  const components = [];
  for (let start = 0; start < visited.length; start += 1) {
    if (visited[start] || image.rgba[start * 4 + 3] <= threshold) continue;
    visited[start] = 1;
    const queue = [start];
    let cursor = 0; let pixels = 0;
    let minX = start % image.width; let maxX = minX;
    let minY = Math.floor(start / image.width); let maxY = minY;
    while (cursor < queue.length) {
      const index = queue[cursor];
      cursor += 1;
      pixels += 1;
      const x = index % image.width;
      const y = Math.floor(index / image.width);
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
      for (let dy = -1; dy <= 1; dy += 1) {
        for (let dx = -1; dx <= 1; dx += 1) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx === 0 && dy === 0) || nx < 0 || ny < 0 || nx >= image.width || ny >= image.height) continue;
          const neighbour = ny * image.width + nx;
          if (visited[neighbour] || image.rgba[neighbour * 4 + 3] <= threshold) continue;
          visited[neighbour] = 1;
          queue.push(neighbour);
        }
      }
    }
    components.push({ bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 }, pixels });
  }
  return components.sort((left, right) => right.pixels - left.pixels);
}

export function inspectAlphaComponents(file, threshold = 0) {
  return alphaComponents(decodeImageRgba8(file), threshold);
}

function validateGutter(image, gutter, path, errors) {
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const inGutter = y < gutter.top || y >= image.height - gutter.bottom
        || x < gutter.left || x >= image.width - gutter.right;
      const alpha = image.rgba[(y * image.width + x) * 4 + 3];
      if (inGutter && alpha !== 0) {
        addError(errors, PIXEL_VALIDATION_ERROR_CODES.GUTTER_ALPHA_NONZERO, path, 'configured outer gutter must be fully transparent', { x, y, alpha });
        return;
      }
    }
  }
}

function validateHalo(image, options, path, errors) {
  const alphaMin = options.haloAlphaMin ?? 5;
  const alphaMax = options.haloAlphaMax ?? 32;
  const chromaMin = options.haloChromaMin ?? 180; const separation = options.haloChromaSeparation ?? 80;
  for (let offset = 0; offset < image.rgba.length; offset += 4) {
    const [red, green, blue, alpha] = image.rgba.subarray(offset, offset + 4);
    if (alpha < alphaMin || alpha > alphaMax) continue;
    const magenta = red >= chromaMin && blue >= chromaMin && Math.min(red, blue) - green >= separation;
    const greenKey = green >= chromaMin && green - Math.max(red, blue) >= separation;
    if (!magenta && !greenKey) continue;
    const pixel = offset / 4;
    addError(errors, PIXEL_VALIDATION_ERROR_CODES.CHROMA_KEY_HALO, path, 'near-transparent chroma-key residue detected', {
      x: pixel % image.width,
      y: Math.floor(pixel / image.width),
      rgba: [red, green, blue, alpha],
      key: magenta ? 'magenta' : 'green',
    });
  }
}

function validateComponents(image, frame, threshold, path, errors) {
  if (!Array.isArray(frame.components)) {
    addError(errors, PIXEL_VALIDATION_ERROR_CODES.COMPONENTS_INVALID, `${path}.components`, 'component declarations must be an array');
    return;
  }
  const physical = alphaComponents(image, threshold);
  const matched = new Set();
  const ids = new Set();
  let primaryCount = 0;
  for (const [index, declared] of frame.components.entries()) {
    const componentPath = `${path}.components[${index}]`;
    if (!isRecord(declared) || typeof declared.id !== 'string'
      || !['primary', 'satellite'].includes(declared.role) || !isRecord(declared.bounds)) {
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.COMPONENTS_INVALID, componentPath, 'component requires id, role, and bounds');
      continue;
    }
    if (ids.has(declared.id)) addError(errors, PIXEL_VALIDATION_ERROR_CODES.COMPONENTS_INVALID, componentPath, 'component ids must be unique');
    ids.add(declared.id);
    if (declared.role === 'primary') primaryCount += 1;
    const found = physical.findIndex(({ bounds }, candidate) => !matched.has(candidate) && sameBox(bounds, declared.bounds));
    if (found < 0) addError(errors, PIXEL_VALIDATION_ERROR_CODES.DECLARED_COMPONENT_MISSING, componentPath, 'no alpha component matches declared bounds', { bounds: declared.bounds });
    else matched.add(found);
  }
  if (primaryCount !== 1) addError(errors, PIXEL_VALIDATION_ERROR_CODES.COMPONENTS_INVALID, `${path}.components`, 'exactly one primary component must be declared');
  physical.forEach((component, index) => {
    if (!matched.has(index)) addError(errors, PIXEL_VALIDATION_ERROR_CODES.UNDECLARED_ALPHA_COMPONENT, path, 'alpha component has no declaration', component);
  });
}

function validateFrame(image, frame, options, path, errors) {
  const bounds = alphaBounds(image);
  if (bounds === null) {
    addError(errors, PIXEL_VALIDATION_ERROR_CODES.FRAME_EMPTY, path, 'decoded frame contains no non-zero alpha');
    return;
  }
  const gutter = readGutter(options.gutter ?? frame.gutter ?? 1);
  if (gutter === null) addError(errors, PIXEL_VALIDATION_ERROR_CODES.INPUT_INVALID, `${path}.gutter`, 'gutter must be a non-negative integer or four-edge object');
  else validateGutter(image, gutter, `${path}.file`, errors);
  if (!isRecord(frame.content) || !sameBox(bounds, frame.content)) {
    addError(errors, PIXEL_VALIDATION_ERROR_CODES.ALPHA_BOUNDS_MISMATCH, `${path}.content`, 'declared content must equal physical alpha bounds', { declared: frame.content, actual: bounds });
  }
  validateHalo(image, options, `${path}.file`, errors);
  validateComponents(image, frame, options.componentAlphaThreshold ?? 0, path, errors);
}

function validateAtlas(atlasImage, atlas, decodedFrames, errors) {
  const seen = new Set();
  for (const [index, rect] of atlas.rects.entries()) {
    const rectPath = `atlas.rects[${index}]`;
    const frameId = rect?.identity?.frameId ?? rect?.frameId;
    const source = decodedFrames.get(frameId);
    if (!source) {
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.ATLAS_RECT_INVALID, rectPath, 'atlas rect must identify a decoded source frame', { frameId });
      continue;
    }
    if (seen.has(frameId)) {
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.ATLAS_RECT_INVALID, rectPath, 'source frame must own exactly one atlas rect', { frameId });
      continue;
    }
    seen.add(frameId);
    const integers = ['x', 'y', 'width', 'height'].every((key) => Number.isInteger(rect[key]));
    const fits = integers && rect.width === source.width && rect.height === source.height
      && rect.x >= 0 && rect.y >= 0
      && rect.x + rect.width <= atlasImage.width && rect.y + rect.height <= atlasImage.height;
    if (!fits) {
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.ATLAS_RECT_INVALID, rectPath, 'atlas rect must fit and equal source frame dimensions', { source: { width: source.width, height: source.height } });
      continue;
    }
    let mismatch = null;
    for (let y = 0; y < source.height && mismatch === null; y += 1) {
      const atlasStart = ((rect.y + y) * atlasImage.width + rect.x) * 4;
      const sourceStart = y * source.width * 4;
      for (let x = 0; x < source.width; x += 1) {
        const atlasPixel = atlasStart + x * 4;
        const sourcePixel = sourceStart + x * 4;
        const sourceAlpha = source.rgba[sourcePixel + 3];
        const atlasAlpha = atlasImage.rgba[atlasPixel + 3];
        const alphaDiffers = sourceAlpha !== atlasAlpha;
        const visibleRgbDiffers = sourceAlpha !== 0 && (
          atlasImage.rgba[atlasPixel] !== source.rgba[sourcePixel]
          || atlasImage.rgba[atlasPixel + 1] !== source.rgba[sourcePixel + 1]
          || atlasImage.rgba[atlasPixel + 2] !== source.rgba[sourcePixel + 2]
        );
        if (alphaDiffers || visibleRgbDiffers) {
          const channel = alphaDiffers ? 3 : [0, 1, 2].find(
            (candidate) => atlasImage.rgba[atlasPixel + candidate] !== source.rgba[sourcePixel + candidate],
          );
          mismatch = { x, y, channel };
          break;
        }
      }
    }
    if (mismatch) addError(errors, PIXEL_VALIDATION_ERROR_CODES.ATLAS_RECT_PIXEL_MISMATCH, rectPath, 'atlas crop differs from source RGBA8 bytes', mismatch);
  }
  for (const frameId of decodedFrames.keys()) {
    if (!seen.has(frameId)) addError(errors, PIXEL_VALIDATION_ERROR_CODES.ATLAS_RECT_MISSING, 'atlas.rects', `no final atlas rect declares frame ${frameId}`, { frameId });
  }
}

export function validatePixelFiles(input, options = {}) {
  const errors = [];
  if (!isRecord(input) || !Array.isArray(input.frames) || !isRecord(input.atlas)
    || typeof input.atlas.file !== 'string' || !Array.isArray(input.atlas.rects)) {
    addError(errors, PIXEL_VALIDATION_ERROR_CODES.INPUT_INVALID, '$', 'input requires frame files and one final atlas file with rects');
    return { ok: false, errors };
  }
  const decodedFrames = new Map();
  for (const [index, frame] of input.frames.entries()) {
    const framePath = `frames[${index}]`;
    if (!isRecord(frame) || typeof frame.id !== 'string' || frame.id.length === 0 || typeof frame.file !== 'string') {
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.INPUT_INVALID, framePath, 'frame requires id and file');
      continue;
    }
    if (decodedFrames.has(frame.id)) {
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.INPUT_INVALID, `${framePath}.id`, 'frame ids must be unique', { frameId: frame.id });
      continue;
    }
    try {
      const image = decodeImageRgba8(frame.file);
      decodedFrames.set(frame.id, image);
      validateFrame(image, frame, options, framePath, errors);
    } catch (error) {
      if (!(error instanceof PixelDecodeError)) throw error;
      addError(errors, PIXEL_VALIDATION_ERROR_CODES.IMAGE_DECODE_FAILED, `${framePath}.file`, error.message, { file: error.file, reason: error.reason });
    }
  }
  try {
    validateAtlas(decodeImageRgba8(input.atlas.file), input.atlas, decodedFrames, errors);
  } catch (error) {
    if (!(error instanceof PixelDecodeError)) throw error;
    addError(errors, PIXEL_VALIDATION_ERROR_CODES.IMAGE_DECODE_FAILED, 'atlas.file', error.message, { file: error.file, reason: error.reason });
  }
  return { ok: errors.length === 0, errors };
}

export function assertPixelFiles(input, options = {}) {
  const result = validatePixelFiles(input, options);
  if (!result.ok) throw new PixelValidationError(result.errors);
  return input;
}
