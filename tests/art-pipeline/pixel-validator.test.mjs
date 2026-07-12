import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

import {
  PixelValidationError,
  assertPixelFiles,
  validatePixelFiles,
} from '../../scripts/art-pipeline/pixel-validator.mjs';

function convert(args) {
  const result = spawnSync('convert', args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
}

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'pixel-validator-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const image = (name, draws, format = 'png') => {
    const file = path.join(root, `${name}.${format}`);
    const args = ['-size', '8x8', 'xc:none'];
    for (const { color, shape } of draws) args.push('-fill', color, '-draw', shape);
    if (format === 'webp') args.push('-define', 'webp:lossless=true');
    convert([...args, file]);
    return file;
  };
  return { root, image };
}

function frame(id, file, content, components) {
  return { id, file, content, components };
}

function contract(root, frames, rects) {
  const atlasFile = path.join(root, 'atlas.png');
  convert([...frames.map(({ file }) => file), '+append', atlasFile]);
  return { frames, atlas: { file: atlasFile, rects } };
}

function rect(frameId, x) {
  return { x, y: 0, width: 8, height: 8, identity: { frameId } };
}

function codes(result) {
  return result.errors.map(({ code }) => code);
}

test('Given PNG and lossless WebP frames, when pixels and atlas rects agree, then validation succeeds', (t) => {
  // Given: two real files with declared, disconnected primary and satellite alpha components.
  const { root, image } = fixture(t);
  const heroFile = image('hero', [{ color: '#345678ff', shape: 'rectangle 2,2 4,5' }]);
  const sparkFile = image('spark', [
    { color: '#cc8800ff', shape: 'rectangle 2,2 4,4' },
    { color: '#ffffff80', shape: 'point 6,5' },
  ], 'webp');
  const frames = [
    frame('hero', heroFile, { x: 2, y: 2, width: 3, height: 4 }, [
      { id: 'body', role: 'primary', bounds: { x: 2, y: 2, width: 3, height: 4 } },
    ]),
    frame('spark', sparkFile, { x: 2, y: 2, width: 5, height: 4 }, [
      { id: 'body', role: 'primary', bounds: { x: 2, y: 2, width: 3, height: 3 } },
      { id: 'glint', role: 'satellite', bounds: { x: 6, y: 5, width: 1, height: 1 } },
    ]),
  ];
  const input = contract(root, frames, [rect('hero', 0), rect('spark', 8)]);

  // When: ImageMagick decodes every source and the final atlas to RGBA8.
  const result = validatePixelFiles(input, { gutter: 1 });

  // Then: both formats, alpha geometry, components, and atlas bytes pass.
  assert.deepEqual(result, { ok: true, errors: [] });
  assert.equal(assertPixelFiles(input, { gutter: 1 }), input);
});

test('Given alpha in a configured outer gutter, when validated, then the edge is rejected', (t) => {
  // Given: an otherwise valid frame with one opaque pixel in the two-pixel gutter.
  const { root, image } = fixture(t);
  const file = image('edge', [{ color: '#223344ff', shape: 'rectangle 1,2 4,5' }]);
  const item = frame('edge', file, { x: 1, y: 2, width: 4, height: 4 }, [
    { id: 'body', role: 'primary', bounds: { x: 1, y: 2, width: 4, height: 4 } },
  ]);

  // When: a two-pixel outer gutter is required.
  const result = validatePixelFiles(contract(root, [item], [rect('edge', 0)]), { gutter: 2 });

  // Then: physical edge alpha has a dedicated code.
  assert.ok(codes(result).includes('GUTTER_ALPHA_NONZERO'));
});

test('Given declared content different from physical alpha bounds, when validated, then the claim is rejected', (t) => {
  // Given: physical alpha spans 3x4 but metadata claims 4x4.
  const { root, image } = fixture(t);
  const file = image('bounds', [{ color: '#223344ff', shape: 'rectangle 2,2 4,5' }]);
  const item = frame('bounds', file, { x: 2, y: 2, width: 4, height: 4 }, [
    { id: 'body', role: 'primary', bounds: { x: 2, y: 2, width: 3, height: 4 } },
  ]);

  // When: real pixels are compared with the declaration.
  const result = validatePixelFiles(contract(root, [item], [rect('bounds', 0)]));

  // Then: the alpha-bound mismatch remains machine-readable.
  assert.ok(codes(result).includes('ALPHA_BOUNDS_MISMATCH'));
});

test('Given near-transparent magenta or green edge residue, when validated, then chroma halo is rejected', (t) => {
  // Given: a solid body plus low-alpha magenta and green pixels at its edge.
  const { root, image } = fixture(t);
  const file = image('halo', [
    { color: '#777777ff', shape: 'rectangle 2,2 5,5' },
    { color: '#ff00ff18', shape: 'point 1,3' },
    { color: '#00ff0018', shape: 'point 6,3' },
  ]);
  const item = frame('halo', file, { x: 1, y: 2, width: 6, height: 4 }, [
    { id: 'body', role: 'primary', bounds: { x: 1, y: 2, width: 6, height: 4 } },
  ]);

  // When: low-alpha chroma residue is scanned.
  const result = validatePixelFiles(contract(root, [item], [rect('halo', 0)]));

  // Then: both key colors use the same stable halo code.
  assert.equal(result.errors.filter(({ code }) => code === 'CHROMA_KEY_HALO').length, 2);
});

test('Given an all-transparent decoded frame, when validated, then it is rejected as empty', (t) => {
  // Given: a valid PNG container with no non-zero alpha.
  const { root, image } = fixture(t);
  const file = image('empty', []);
  const item = frame('empty', file, { x: 2, y: 2, width: 1, height: 1 }, []);

  // When: its decoded RGBA is inspected.
  const result = validatePixelFiles(contract(root, [item], [rect('empty', 0)]));

  // Then: emptiness is distinct from decode failure.
  assert.ok(codes(result).includes('FRAME_EMPTY'));
  assert.ok(!codes(result).includes('IMAGE_DECODE_FAILED'));
});

test('Given a disconnected undeclared satellite, when components are calculated, then it is rejected', (t) => {
  // Given: one declared body and one separate opaque pixel.
  const { root, image } = fixture(t);
  const file = image('satellite', [
    { color: '#334455ff', shape: 'rectangle 2,2 4,4' },
    { color: '#ffffffff', shape: 'point 6,5' },
  ]);
  const item = frame('satellite', file, { x: 2, y: 2, width: 5, height: 4 }, [
    { id: 'body', role: 'primary', bounds: { x: 2, y: 2, width: 3, height: 3 } },
  ]);

  // When: alpha uses eight-neighbour connected-component analysis.
  const result = validatePixelFiles(contract(root, [item], [rect('satellite', 0)]));

  // Then: the extra physical component cannot pass as an undeclared satellite.
  assert.ok(codes(result).includes('UNDECLARED_ALPHA_COMPONENT'));
});

test('Given an atlas rect pointing at another frame, when cropped, then byte comparison rejects it', (t) => {
  // Given: two different source frames packed side by side with swapped rect identities.
  const { root, image } = fixture(t);
  const leftFile = image('left', [{ color: '#ff0000ff', shape: 'rectangle 2,2 4,4' }]);
  const rightFile = image('right', [{ color: '#0000ffff', shape: 'rectangle 3,2 5,4' }]);
  const frames = [
    frame('left', leftFile, { x: 2, y: 2, width: 3, height: 3 }, [{ id: 'body', role: 'primary', bounds: { x: 2, y: 2, width: 3, height: 3 } }]),
    frame('right', rightFile, { x: 3, y: 2, width: 3, height: 3 }, [{ id: 'body', role: 'primary', bounds: { x: 3, y: 2, width: 3, height: 3 } }]),
  ];

  // When: rect identities point at the opposite physical atlas cells.
  const result = validatePixelFiles(contract(root, frames, [rect('left', 8), rect('right', 0)]));

  // Then: both wrong crops are detected byte for byte.
  assert.equal(result.errors.filter(({ code }) => code === 'ATLAS_RECT_PIXEL_MISMATCH').length, 2);
});

test('Given an HTTP-200-style HTML body named PNG, when decoded, then a structured decode error is thrown by assertion', (t) => {
  // Given: an HTML response body saved under an image extension.
  const { root } = fixture(t);
  const fake = path.join(root, 'response.png');
  fs.writeFileSync(fake, '<!doctype html><title>200 OK, not an image</title>');
  const atlas = path.join(root, 'atlas.png');
  fs.copyFileSync(fake, atlas);
  const input = {
    frames: [frame('fake', fake, { x: 1, y: 1, width: 1, height: 1 }, [])],
    atlas: { file: atlas, rects: [rect('fake', 0)] },
  };

  // When/Then: decode failure is stable in both result and throwing APIs.
  const result = validatePixelFiles(input);
  assert.ok(codes(result).includes('IMAGE_DECODE_FAILED'));
  assert.throws(
    () => assertPixelFiles(input),
    (error) => error instanceof PixelValidationError
      && error.errors.some(({ code }) => code === 'IMAGE_DECODE_FAILED'),
  );
});
