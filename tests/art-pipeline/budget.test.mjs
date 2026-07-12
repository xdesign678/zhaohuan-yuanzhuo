import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BUDGETS,
  calculateAtlasBudget,
  calculateCacheBudget,
  calculatePackBudget,
  calculateShardBudget,
  calculateTransitionBudget,
  validateBudget,
} from '../../scripts/art-pipeline/budget.mjs';

const MiB = 1024 * 1024;

function atlas(overrides = {}) {
  return {
    id: 'atlas-a',
    width: 1024,
    height: 1024,
    bytes: 700_000,
    rects: Array.from({ length: 16 }, (_, index) => ({
      x: (index % 4) * 256,
      y: Math.floor(index / 4) * 256,
      width: 256,
      height: 256,
    })),
    ...overrides,
  };
}

test('versioned tiers expose the audited high limits', () => {
  // Given / When: the immutable budget table is read.
  const high = BUDGETS.tiers.high;

  // Then: the audit numbers remain exact integers.
  assert.equal(BUDGETS.version, 1);
  assert.equal(high.atlas.maxDecodedBytes, 4 * MiB);
  assert.equal(high.pack.maxBytes, 5.5 * MiB);
  assert.equal(high.resident.maxDecodedBytes, 32 * MiB);
  assert.equal(high.transition.maxBytes, 40 * MiB);
  assert.ok(Object.isFrozen(BUDGETS));
});

test('atlas budget counts duplicate rect references only once', () => {
  // Given: the same frame rect is referenced twice.
  const duplicate = { x: 0, y: 0, width: 256, height: 256 };

  // When: atlas occupancy is calculated.
  const result = calculateAtlasBudget(atlas({ rects: [duplicate, { ...duplicate }] }));

  // Then: duplicate references cannot inflate occupancy.
  assert.equal(result.uniqueFrames, 1);
  assert.equal(result.occupancyPermille, 63);
});

test('compressed-small atlas is rejected when decoded bytes exceed the tier', () => {
  // Given: a highly compressed image whose dimensions decode above 4 MiB.
  const input = {
    tier: 'high',
    packJsonBytes: 1,
    atlases: [atlas({ width: 1024, height: 1025, bytes: 1, rects: [] })],
  };

  // When: the complete budget is validated.
  const result = validateBudget(input);

  // Then: decoded memory is independently rejected.
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((error) => error.code === 'ATLAS_DECODED_BYTES_EXCEEDED'));
});

test('low occupancy is rejected and duplicate rects do not hide it', () => {
  // Given: two references cover only one 256 square in a high atlas.
  const duplicate = { x: 0, y: 0, width: 256, height: 256 };
  const input = {
    tier: 'high',
    packJsonBytes: 1,
    atlases: [atlas({ rects: [duplicate, { ...duplicate }] })],
  };

  // When: the complete budget is validated.
  const result = validateBudget(input);

  // Then: occupancy fails with structured audit values.
  assert.deepEqual(
    result.errors.find((error) => error.code === 'ATLAS_OCCUPANCY_TOO_LOW'),
    {
      code: 'ATLAS_OCCUPANCY_TOO_LOW',
      subject: 'atlas-a',
      actual: 63,
      limit: 750,
    },
  );
});

test('high audited boundaries pass exactly and fail at plus one', () => {
  // Given: direct metrics at each audited high boundary.
  const atLimit = {
    tier: 'high',
    atlases: [],
    packJsonBytes: 5.5 * MiB,
    residentDecodedBytes: 32 * MiB,
    transitionPeakBytes: 40 * MiB,
  };

  // When / Then: equality passes; one byte over each limit fails.
  assert.equal(validateBudget(atLimit).ok, true);
  for (const [field, code] of [
    ['packJsonBytes', 'PACK_BYTES_EXCEEDED'],
    ['residentDecodedBytes', 'RESIDENT_DECODED_BYTES_EXCEEDED'],
    ['transitionPeakBytes', 'TRANSITION_BYTES_EXCEEDED'],
  ]) {
    const result = validateBudget({ ...atLimit, [field]: atLimit[field] + 1 });
    assert.ok(result.errors.some((error) => error.code === code), `${field} + 1 must fail`);
  }

  const decodedAtLimit = validateBudget({
    tier: 'high',
    packJsonBytes: 0,
    atlases: [atlas()],
  });
  assert.equal(decodedAtLimit.errors.some((error) => error.code === 'ATLAS_DECODED_BYTES_EXCEEDED'), false);
  const decodedOver = validateBudget({
    tier: 'high',
    packJsonBytes: 0,
    atlases: [atlas({ height: 1025 })],
  });
  assert.ok(decodedOver.errors.some((error) => error.code === 'ATLAS_DECODED_BYTES_EXCEEDED'));
});

test('pack request shard cache and transition calculations are integer and deduplicated', () => {
  // Given: repeated requests, repeated atlas ids, and fractional cache dimensions.
  const atlases = [
    atlas({ id: 'a', width: 512, height: 512, bytes: 100 }),
    atlas({ id: 'b', width: 256, height: 256, bytes: 200, rects: [] }),
  ];

  // When: each pure calculator is called.
  const pack = calculatePackBudget({ packJsonBytes: 50, atlases, requests: ['pack', 'a', 'a', 'b'] });
  const shard = calculateShardBudget({ id: 's', atlasIds: ['a', 'a', 'b'] }, atlases);
  const cache = calculateCacheBudget({ frames: [{ width: 10.1, height: 20.1 }], serviceWorkerBytes: 7 });
  const transition = calculateTransitionBudget({ residentDecodedBytes: 10, maxConcurrentDecode: 2, maxAtlasDecodedBytes: 7 });

  // Then: byte and count formulas match the audit contract.
  assert.deepEqual(pack, { compressedBytes: 350, requestCount: 3 });
  assert.deepEqual(shard, { id: 's', compressedBytes: 300, decodedBytes: 1_310_720, uniqueFrames: 16 });
  assert.deepEqual(cache, { frameBytes: 924, frameEntries: 1, serviceWorkerBytes: 7 });
  assert.equal(transition, 24);
});

test('request shard and cache limits pass at equality and reject the next value', () => {
  // Given: each secondary high-tier metric is exactly at its limit.
  const base = { tier: 'high', atlases: [], packJsonBytes: 0 };
  const requests = Array.from({ length: 10 }, (_, index) => `request-${index}`);
  const shards = Array.from({ length: 7 }, (_, index) => ({ id: `shard-${index}`, atlasIds: [] }));
  const entries = Array.from({ length: 256 }, () => ({ width: 1, height: 1 }));

  // When / Then: equality passes and one additional unit returns the matching code.
  assert.equal(validateBudget({ ...base, requests }).ok, true);
  assert.ok(validateBudget({ ...base, requests: [...requests, 'request-10'] }).errors
    .some((error) => error.code === 'REQUEST_COUNT_EXCEEDED'));
  assert.equal(validateBudget({ ...base, shards }).ok, true);
  assert.ok(validateBudget({ ...base, shards: [...shards, { id: 'shard-7', atlasIds: [] }] }).errors
    .some((error) => error.code === 'SHARD_COUNT_EXCEEDED'));
  assert.equal(validateBudget({ ...base, cache: { frames: entries, serviceWorkerBytes: 24 * MiB } }).ok, true);
  const cacheOver = validateBudget({
    ...base,
    cache: { frames: [...entries, { width: 1, height: 1 }], serviceWorkerBytes: 24 * MiB + 1 },
  });
  assert.ok(cacheOver.errors.some((error) => error.code === 'FRAME_CACHE_ENTRIES_EXCEEDED'));
  assert.ok(cacheOver.errors.some((error) => error.code === 'SERVICE_WORKER_CACHE_BYTES_EXCEEDED'));
});

test('atlas compressed bytes and occupancy use strict inclusive boundaries', () => {
  // Given: a 1024 square atlas at the byte ceiling and exactly 75% occupied.
  const boundary = atlas({
    bytes: 786_432,
    rects: [{ x: 0, y: 0, width: 1024, height: 768 }],
  });

  // When / Then: the boundary passes; byte + 1 and one row less fail.
  assert.equal(validateBudget({ tier: 'high', packJsonBytes: 0, atlases: [boundary] }).ok, true);
  assert.ok(validateBudget({ tier: 'high', packJsonBytes: 0, atlases: [{ ...boundary, bytes: 786_433 }] }).errors
    .some((error) => error.code === 'ATLAS_BYTES_EXCEEDED'));
  assert.ok(validateBudget({
    tier: 'high',
    packJsonBytes: 0,
    atlases: [{ ...boundary, rects: [{ x: 0, y: 0, width: 1024, height: 767 }] }],
  }).errors.some((error) => error.code === 'ATLAS_OCCUPANCY_TOO_LOW'));
});
