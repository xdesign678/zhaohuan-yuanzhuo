import assert from 'node:assert/strict';
import test from 'node:test';

import {
  ImageContractValidationError,
  assertImageContract,
  validateImageContract,
} from '../../scripts/art-pipeline/image-contract.mjs';

function validContract() {
  return {
    frames: [
      {
        id: 'hero:idle:0',
        canvas: { width: 32, height: 32 },
        content: { x: 4, y: 3, width: 24, height: 26 },
        anchor: { x: 0.5, y: 0.9 },
        components: [
          { id: 'body', role: 'primary', bounds: { x: 5, y: 3, width: 22, height: 26 } },
          { id: 'spark', role: 'satellite', bounds: { x: 4, y: 8, width: 2, height: 2 } },
        ],
        declaredSatelliteComponents: ['spark'],
        transparentGutter: { top: 3, right: 4, bottom: 3, left: 4 },
        sourceCell: { sheet: 'heroes', row: 0, column: 0 },
      },
      {
        id: 'hero:move:0',
        canvas: { width: 32, height: 32 },
        content: { x: 6, y: 4, width: 20, height: 24 },
        anchor: { x: 0.5, y: 0.875 },
        components: [
          { id: 'body', role: 'primary', bounds: { x: 6, y: 4, width: 20, height: 24 } },
        ],
        declaredSatelliteComponents: [],
        transparentGutter: { top: 4, right: 6, bottom: 4, left: 6 },
        sourceCell: { sheet: 'heroes', row: 1, column: 0 },
      },
    ],
    atlas: {
      width: 64,
      height: 32,
      rects: [
        {
          x: 0, y: 0, width: 32, height: 32,
          identity: { frameId: 'hero:idle:0', sourceCell: { sheet: 'heroes', row: 0, column: 0 } },
        },
        {
          x: 32, y: 0, width: 32, height: 32,
          identity: { frameId: 'hero:move:0', sourceCell: { sheet: 'heroes', row: 1, column: 0 } },
        },
      ],
    },
  };
}

function codes(contract) {
  return validateImageContract(contract).errors.map((error) => error.code);
}

test('accepts complete frame and final-atlas identity metadata', () => {
  // Given: a complete synthetic metadata contract.
  const contract = validContract();

  // When: the contract is validated.
  const result = validateImageContract(contract);

  // Then: no contract violations are reported.
  assert.deepEqual(result, { ok: true, errors: [] });
  assert.equal(assertImageContract(contract), contract);
});

test('rejects missing or non-finite anchors and empty frames with structured codes', () => {
  // Given: three independently malformed synthetic frames.
  const missingAnchor = validContract();
  delete missingAnchor.frames[0].anchor;
  const infiniteAnchor = validContract();
  infiniteAnchor.frames[0].anchor.x = Number.POSITIVE_INFINITY;
  const empty = validContract();
  empty.frames[0].content.width = 0;
  const noComponents = validContract();
  noComponents.frames[0].components = [];

  // When: each malformed contract is validated.
  const results = [codes(missingAnchor), codes(infiniteAnchor), codes(empty), codes(noComponents)];

  // Then: the failure class is stable and machine-readable.
  assert.ok(results[0].includes('ANCHOR_MISSING'));
  assert.ok(results[1].includes('ANCHOR_NON_FINITE'));
  assert.ok(results[2].includes('FRAME_EMPTY'));
  assert.ok(results[3].includes('FRAME_EMPTY'));
});

test('rejects edge contact, false gutter metadata, and undeclared satellite components', () => {
  // Given: frame geometry that violates four alpha-isolation claims.
  const touching = validContract();
  touching.frames[0].content.x = 0;
  touching.frames[0].content.width = 28;
  touching.frames[0].transparentGutter.left = 0;
  const primaryTouching = validContract();
  primaryTouching.frames[0].components[0].bounds.x = 0;
  const falseGutter = validContract();
  falseGutter.frames[0].transparentGutter.right = 3;
  const satellite = validContract();
  satellite.frames[0].declaredSatelliteComponents = [];

  // When: each malformed contract is validated.
  const results = [codes(touching), codes(primaryTouching), codes(falseGutter), codes(satellite)];

  // Then: touching, gutter, and component failures remain distinguishable.
  assert.ok(results[0].includes('CONTENT_TOUCHES_CANVAS_EDGE'));
  assert.ok(results[1].includes('PRIMARY_COMPONENT_TOUCHES_CANVAS_EDGE'));
  assert.ok(results[2].includes('TRANSPARENT_GUTTER_MISMATCH'));
  assert.ok(results[3].includes('SATELLITE_COMPONENT_UNDECLARED'));
});

test('rejects zero-size, out-of-bounds, overlapping, or misidentified atlas rects', () => {
  // Given: one synthetic atlas defect per contract.
  const zero = validContract();
  zero.atlas.rects[0].width = 0;
  const overflow = validContract();
  overflow.atlas.rects[1].x = 40;
  const overlap = validContract();
  overlap.atlas.rects[1].x = 16;
  const wrongIdentity = validContract();
  wrongIdentity.atlas.rects[0].identity.frameId = 'hero:move:0';

  // When: each malformed atlas is validated.
  const results = [codes(zero), codes(overflow), codes(overlap), codes(wrongIdentity)];

  // Then: packing and identity defects have dedicated codes.
  assert.ok(results[0].includes('ATLAS_RECT_ZERO_SIZE'));
  assert.ok(results[1].includes('ATLAS_RECT_OUT_OF_BOUNDS'));
  assert.ok(results[2].includes('ATLAS_RECT_OVERLAP'));
  assert.ok(results[3].includes('ATLAS_RECT_IDENTITY_MISMATCH'));
});

test('rejects duplicate source-cell claims and assertion exposes all structured errors', () => {
  // Given: two frame identities claiming the same source sheet cell.
  const contract = validContract();
  contract.frames[1].sourceCell = { ...contract.frames[0].sourceCell };
  contract.atlas.rects[1].identity.sourceCell = { ...contract.frames[0].sourceCell };

  // When: validation and assertion are invoked.
  const result = validateImageContract(contract);

  // Then: both APIs preserve the structured conflict error.
  assert.ok(result.errors.some((error) => (
    error.code === 'SOURCE_CELL_CLAIM_CONFLICT'
    && error.path === 'frames[1].sourceCell'
    && error.details.claimedBy === 'hero:idle:0'
  )));
  assert.throws(
    () => assertImageContract(contract),
    (error) => (
      error instanceof ImageContractValidationError
      && error.errors.some((item) => item.code === 'SOURCE_CELL_CLAIM_CONFLICT')
    ),
  );
});
