export const IMAGE_CONTRACT_ERROR_CODES = Object.freeze({
  CONTRACT_INVALID: 'CONTRACT_INVALID',
  FRAME_ID_INVALID: 'FRAME_ID_INVALID',
  FRAME_CANVAS_INVALID: 'FRAME_CANVAS_INVALID',
  FRAME_CONTENT_INVALID: 'FRAME_CONTENT_INVALID',
  FRAME_EMPTY: 'FRAME_EMPTY',
  ANCHOR_MISSING: 'ANCHOR_MISSING',
  ANCHOR_NON_FINITE: 'ANCHOR_NON_FINITE',
  ANCHOR_OUT_OF_RANGE: 'ANCHOR_OUT_OF_RANGE',
  COMPONENTS_INVALID: 'COMPONENTS_INVALID',
  SATELLITE_COMPONENT_UNDECLARED: 'SATELLITE_COMPONENT_UNDECLARED',
  CONTENT_TOUCHES_CANVAS_EDGE: 'CONTENT_TOUCHES_CANVAS_EDGE',
  PRIMARY_COMPONENT_TOUCHES_CANVAS_EDGE: 'PRIMARY_COMPONENT_TOUCHES_CANVAS_EDGE',
  TRANSPARENT_GUTTER_MISMATCH: 'TRANSPARENT_GUTTER_MISMATCH',
  SOURCE_CELL_INVALID: 'SOURCE_CELL_INVALID',
  SOURCE_CELL_CLAIM_CONFLICT: 'SOURCE_CELL_CLAIM_CONFLICT',
  ATLAS_INVALID: 'ATLAS_INVALID',
  ATLAS_RECT_INVALID: 'ATLAS_RECT_INVALID',
  ATLAS_RECT_ZERO_SIZE: 'ATLAS_RECT_ZERO_SIZE',
  ATLAS_RECT_OUT_OF_BOUNDS: 'ATLAS_RECT_OUT_OF_BOUNDS',
  ATLAS_RECT_OVERLAP: 'ATLAS_RECT_OVERLAP',
  ATLAS_RECT_IDENTITY_INVALID: 'ATLAS_RECT_IDENTITY_INVALID',
  ATLAS_RECT_IDENTITY_MISMATCH: 'ATLAS_RECT_IDENTITY_MISMATCH',
});

const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const isPositive = (value) => isFiniteNumber(value) && value > 0;

function addError(errors, code, path, message, details) {
  errors.push(details === undefined ? { code, path, message } : { code, path, message, details });
}

function readCanvas(value) {
  if (Array.isArray(value) && value.length === 2) return { width: value[0], height: value[1] };
  if (isRecord(value)) return { width: value.width, height: value.height };
  return null;
}

function isSourceCell(value) {
  return isRecord(value)
    && typeof value.sheet === 'string'
    && value.sheet.length > 0
    && Number.isInteger(value.row)
    && value.row >= 0
    && Number.isInteger(value.column)
    && value.column >= 0;
}

function sourceCellKey(value) {
  return `${value.sheet}:${value.row}:${value.column}`;
}

function isBox(value) {
  return isRecord(value)
    && isFiniteNumber(value.x)
    && isFiniteNumber(value.y)
    && isPositive(value.width)
    && isPositive(value.height);
}

function fits(box, container) {
  return box.x >= 0
    && box.y >= 0
    && box.x + box.width <= container.width
    && box.y + box.height <= container.height;
}

function validateAnchor(frame, path, errors) {
  if (!own(frame, 'anchor') || !isRecord(frame.anchor)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.ANCHOR_MISSING, `${path}.anchor`, 'anchor metadata is required');
    return;
  }
  if (!isFiniteNumber(frame.anchor.x) || !isFiniteNumber(frame.anchor.y)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.ANCHOR_NON_FINITE, `${path}.anchor`, 'anchor coordinates must be finite numbers');
    return;
  }
  if (frame.anchor.x < 0 || frame.anchor.x > 1 || frame.anchor.y < 0 || frame.anchor.y > 1) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.ANCHOR_OUT_OF_RANGE, `${path}.anchor`, 'anchor coordinates must use normalized unit bounds');
  }
}

function validateContent(frame, canvas, path, errors) {
  if (isRecord(frame.content) && (frame.content.width === 0 || frame.content.height === 0)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_EMPTY, `${path}.content`, 'frame content must not be empty');
    return;
  }
  if (!isBox(frame.content) || !fits(frame.content, canvas)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_CONTENT_INVALID, `${path}.content`, 'content must be a positive finite rectangle inside the canvas');
    return;
  }
  const expected = {
    top: frame.content.y,
    right: canvas.width - frame.content.x - frame.content.width,
    bottom: canvas.height - frame.content.y - frame.content.height,
    left: frame.content.x,
  };
  if (Object.values(expected).some((value) => value <= 0)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.CONTENT_TOUCHES_CANVAS_EDGE, `${path}.content`, 'content must retain transparent gutter on every canvas edge');
  }
  if (!isRecord(frame.transparentGutter)
    || Object.entries(expected).some(([edge, value]) => frame.transparentGutter[edge] !== value)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.TRANSPARENT_GUTTER_MISMATCH, `${path}.transparentGutter`, 'transparent gutter must match canvas and content geometry');
  }
}

function validateComponents(frame, canvas, path, errors) {
  if (!Array.isArray(frame.components) || frame.components.length === 0) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_EMPTY, `${path}.components`, 'frame must contain one primary component');
    return;
  }
  const declared = new Set(Array.isArray(frame.declaredSatelliteComponents)
    ? frame.declaredSatelliteComponents
    : []);
  let primaryCount = 0;
  const componentIds = new Set();
  for (const [index, component] of frame.components.entries()) {
    const componentPath = `${path}.components[${index}]`;
    if (!isRecord(component) || typeof component.id !== 'string' || component.id.length === 0
      || componentIds.has(component.id) || !['primary', 'satellite'].includes(component.role)
      || !isBox(component.bounds) || !fits(component.bounds, canvas)) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.COMPONENTS_INVALID, componentPath, 'component requires unique identity, role, and in-canvas bounds');
      continue;
    }
    componentIds.add(component.id);
    if (component.role === 'primary') {
      primaryCount += 1;
      if (component.bounds.x <= 0 || component.bounds.y <= 0
        || component.bounds.x + component.bounds.width >= canvas.width
        || component.bounds.y + component.bounds.height >= canvas.height) {
        addError(errors, IMAGE_CONTRACT_ERROR_CODES.PRIMARY_COMPONENT_TOUCHES_CANVAS_EDGE, `${componentPath}.bounds`, 'primary component must retain transparent gutter on every canvas edge');
      }
    }
    if (component.role === 'satellite' && !declared.has(component.id)) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.SATELLITE_COMPONENT_UNDECLARED, componentPath, `satellite component ${component.id} is not declared`);
    }
  }
  if (primaryCount === 0) addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_EMPTY, `${path}.components`, 'frame must contain one primary component');
  else if (primaryCount > 1) addError(errors, IMAGE_CONTRACT_ERROR_CODES.COMPONENTS_INVALID, `${path}.components`, 'frame must contain exactly one primary component');
}

export function validateFrameImageContract(frame, index = 0) {
  const errors = [];
  const path = `frames[${index}]`;
  if (!isRecord(frame)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.CONTRACT_INVALID, path, 'frame must be an object');
    return { ok: false, errors };
  }
  if (typeof frame.id !== 'string' || frame.id.length === 0) addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_ID_INVALID, `${path}.id`, 'frame id is required');
  if (!isSourceCell(frame.sourceCell)) addError(errors, IMAGE_CONTRACT_ERROR_CODES.SOURCE_CELL_INVALID, `${path}.sourceCell`, 'source cell requires sheet, row, and column identity');
  const canvas = readCanvas(frame.canvas);
  if (!canvas || !isPositive(canvas.width) || !isPositive(canvas.height)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_CANVAS_INVALID, `${path}.canvas`, 'canvas dimensions must be positive finite numbers');
  } else {
    validateContent(frame, canvas, path, errors);
    validateComponents(frame, canvas, path, errors);
  }
  validateAnchor(frame, path, errors);
  return { ok: errors.length === 0, errors };
}

function rectsOverlap(left, right) {
  return left.x < right.x + right.width
    && left.x + left.width > right.x
    && left.y < right.y + right.height
    && left.y + left.height > right.y;
}

export function validateAtlasImageContract(atlas, path = 'atlas') {
  const errors = [];
  if (!isRecord(atlas) || !isPositive(atlas.width) || !isPositive(atlas.height) || !Array.isArray(atlas.rects)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_INVALID, path, 'atlas requires positive dimensions and a rect list');
    return { ok: false, errors };
  }
  const packableRects = [];
  for (const [index, rect] of atlas.rects.entries()) {
    const rectPath = `${path}.rects[${index}]`;
    if (!isRecord(rect) || !isFiniteNumber(rect.x) || !isFiniteNumber(rect.y)
      || !isFiniteNumber(rect.width) || !isFiniteNumber(rect.height)) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_INVALID, rectPath, 'rect geometry must use finite numbers');
      continue;
    }
    if (rect.width <= 0 || rect.height <= 0) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_ZERO_SIZE, rectPath, 'rect dimensions must be greater than zero');
      continue;
    }
    if (rect.x < 0 || rect.y < 0 || rect.x + rect.width > atlas.width || rect.y + rect.height > atlas.height) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_OUT_OF_BOUNDS, rectPath, 'rect must fit inside atlas bounds');
    }
    if (!isRecord(rect.identity) || typeof rect.identity.frameId !== 'string'
      || rect.identity.frameId.length === 0 || !isSourceCell(rect.identity.sourceCell)) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_IDENTITY_INVALID, `${rectPath}.identity`, 'rect identity requires frameId and sourceCell');
    }
    packableRects.push({ rect, path: rectPath });
  }
  for (let left = 0; left < packableRects.length; left += 1) {
    for (let right = left + 1; right < packableRects.length; right += 1) {
      if (rectsOverlap(packableRects[left].rect, packableRects[right].rect)) {
        addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_OVERLAP, packableRects[right].path, `rect overlaps ${packableRects[left].path}`);
      }
    }
  }
  return { ok: errors.length === 0, errors };
}

export function validateImageContract(contract) {
  const errors = [];
  if (!isRecord(contract) || !Array.isArray(contract.frames) || !isRecord(contract.atlas)) {
    addError(errors, IMAGE_CONTRACT_ERROR_CODES.CONTRACT_INVALID, '$', 'contract requires frames and atlas metadata');
    return { ok: false, errors };
  }
  contract.frames.forEach((frame, index) => errors.push(...validateFrameImageContract(frame, index).errors));
  errors.push(...validateAtlasImageContract(contract.atlas).errors);

  const framesById = new Map();
  const sourceClaims = new Map();
  for (const [index, frame] of contract.frames.entries()) {
    if (!isRecord(frame) || typeof frame.id !== 'string' || frame.id.length === 0) continue;
    if (framesById.has(frame.id)) addError(errors, IMAGE_CONTRACT_ERROR_CODES.FRAME_ID_INVALID, `frames[${index}].id`, `duplicate frame id ${frame.id}`);
    else framesById.set(frame.id, frame);
    if (!isSourceCell(frame.sourceCell)) continue;
    const claim = sourceCellKey(frame.sourceCell);
    const claimedBy = sourceClaims.get(claim);
    if (claimedBy && claimedBy !== frame.id) {
      addError(errors, IMAGE_CONTRACT_ERROR_CODES.SOURCE_CELL_CLAIM_CONFLICT, `frames[${index}].sourceCell`, `source cell ${claim} is already claimed`, { claimedBy, claimant: frame.id, sourceCell: frame.sourceCell });
    } else sourceClaims.set(claim, frame.id);
  }

  const rectCounts = new Map();
  if (Array.isArray(contract.atlas.rects)) {
    for (const [index, rect] of contract.atlas.rects.entries()) {
      if (!isRecord(rect) || !isRecord(rect.identity) || typeof rect.identity.frameId !== 'string'
        || !isSourceCell(rect.identity.sourceCell)) continue;
      const frame = framesById.get(rect.identity.frameId);
      rectCounts.set(rect.identity.frameId, (rectCounts.get(rect.identity.frameId) ?? 0) + 1);
      if (!frame || !isSourceCell(frame.sourceCell)
        || sourceCellKey(frame.sourceCell) !== sourceCellKey(rect.identity.sourceCell)) {
        addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_IDENTITY_MISMATCH, `atlas.rects[${index}].identity`, 'rect identity must match exactly one source frame');
      }
    }
  }
  for (const frameId of framesById.keys()) {
    if (rectCounts.get(frameId) !== 1) addError(errors, IMAGE_CONTRACT_ERROR_CODES.ATLAS_RECT_IDENTITY_MISMATCH, `frames.${frameId}`, 'frame must own exactly one final atlas rect');
  }
  return { ok: errors.length === 0, errors };
}

export class ImageContractValidationError extends Error {
  constructor(errors) {
    super(`Image contract validation failed with ${errors.length} error(s)`);
    this.name = 'ImageContractValidationError';
    this.errors = errors;
  }
}

export function assertImageContract(contract) {
  const result = validateImageContract(contract);
  if (!result.ok) throw new ImageContractValidationError(result.errors);
  return contract;
}
