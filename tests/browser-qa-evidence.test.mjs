import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const {
  buildCaptureMatrix,
  clampEffectiveDpr,
  classifyFallbackEvidence,
  evidenceErrors,
  performanceGateErrors,
  unifiedVerdict,
  visualGateErrors,
} = require('../.omo/evidence/full-game-hifi/g2/browser-qa.cjs');

const REQUIRED_VERDICT_BUCKETS = ['visual', 'runtime', 'fallback', 'determinism', 'save', 'pwa', 'performance'];
const VALID_VISUAL_METRICS = {
  width: 390,
  edgeDensity: 0.075,
  grayscaleSd: 0.075,
  illustratedDecorCount: 1,
  legacyPixelDecorCount: 0,
  cacheEntries: 256,
  stale: false,
};
const REQUIRED_VISUAL_METRICS = Object.keys(VALID_VISUAL_METRICS);
const VALID_PERFORMANCE_METRICS = {
  medianFPS: 55,
  p95FrameMs: 25,
  state: 'playing',
  enemies: 180,
  simulationSeconds: 14.5,
  performanceStage: 0,
};
const REQUIRED_PERFORMANCE_METRICS = Object.keys(VALID_PERFORMANCE_METRICS);

test('fallback evidence exempts only the intentionally blocked heroes atlas', () => {
  const evidence = {
    consoleErrors: [],
    exceptions: [],
    failed: [
      { url: 'http://game/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp', errorText: 'blocked' },
      { url: 'http://game/assets/enemies.webp', errorText: 'reset' },
      { url: 'http://game/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp.evil', errorText: 'reset' },
      { url: 'http://game/unexpected.webp?source=heroes-actions.webp', errorText: 'reset' },
      { url: 'http://game/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp/other-atlas.webp', errorText: 'reset' },
    ],
    http: ['404 http://game/unexpected.webp'],
    requests: ['http://game/assets/heroes-actions.webp', 'http://game/unexpected.webp'],
  };

  const result = classifyFallbackEvidence(evidence);

  assert.deepEqual(result.expectedNetworkFailures, [evidence.failed[0]]);
  assert.deepEqual(result.errors.failed, evidence.failed.slice(1));
  assert.deepEqual(result.errors.http, evidence.http);
  assert.equal(evidenceErrors(result.errors).length, 5);
});

test('unified evidence flattener includes every error category', () => {
  const errors = evidenceErrors({
    consoleErrors: ['console'],
    exceptions: ['exception'],
    failed: [{ url: 'asset', errorText: 'failed' }],
    http: ['500 asset'],
  });

  assert.equal(errors.length, 4);
});

test('capture matrix enumerates natural and showcase fixtures across every viewport and device scale factor', () => {
  // Given: the fixed browser fixture dimensions and requested scale factors.
  const fixtures = ['natural', 'showcase'];
  const viewports = [[390, 844], [768, 900], [1280, 900]];
  const deviceScaleFactors = [1, 2, 3];
  const expected = fixtures.flatMap(fixture => viewports.flatMap(([width, height]) =>
    deviceScaleFactors.map(deviceScaleFactor => ({ fixture, width, height, deviceScaleFactor }))));

  // When: the browser capture matrix is built.
  const matrix = buildCaptureMatrix();

  // Then: all 18 explicit combinations exist once, in deterministic order.
  assert.equal(matrix.length, 18);
  assert.deepEqual(matrix, expected);
});

test('effective DPR clamps requested device scale factor three to two', () => {
  // Given: every requested device scale factor in the capture contract.
  const requested = [1, 2, 3];

  // When: each value is converted to its effective runtime DPR.
  const effective = requested.map(clampEffectiveDpr);

  // Then: DPR 3 is independently observable as the runtime clamp to 2.
  assert.deepEqual(effective, [1, 2, 2]);
});

test('visual gate reports every threshold, decor, cache, and freshness violation', () => {
  // Given: captures that violate each visual release boundary.
  const mobileErrors = visualGateErrors({
    width: 390,
    edgeDensity: 0.0749,
    grayscaleSd: 0.2,
    illustratedDecorCount: 0,
    legacyPixelDecorCount: 1,
    cacheEntries: 257,
    stale: true,
  });
  const desktopErrors = visualGateErrors({
    width: 1280,
    edgeDensity: 0.0449,
    grayscaleSd: 0.0749,
    illustratedDecorCount: 1,
    legacyPixelDecorCount: 0,
    cacheEntries: 256,
    stale: false,
  });

  // When: the errors from both viewport classes are combined.
  const errors = [...mobileErrors, ...desktopErrors];

  // Then: each bad metric produces its own stable binary-gate reason.
  assert.deepEqual(errors, [
    'mobile_edge_density_below_0.075',
    'illustrated_decor_missing',
    'legacy_pixel_decor_present',
    'cache_entries_above_256',
    'capture_stale',
    'desktop_edge_density_below_0.045',
    'desktop_grayscale_sd_below_0.075',
  ]);

  // Given/When: mobile and desktop fixtures sit exactly on every passing boundary.
  const mobileBoundaryErrors = visualGateErrors(VALID_VISUAL_METRICS);
  const desktopBoundaryErrors = visualGateErrors({
    ...VALID_VISUAL_METRICS,
    width: 1280,
    edgeDensity: 0.045,
  });

  // Then: equality passes for edge/contrast, one illustrated prop, zero legacy props, and 256 cache entries.
  assert.deepEqual(mobileBoundaryErrors, []);
  assert.deepEqual(desktopBoundaryErrors, []);
});

test('visual gate rejects NaN in each required metric family', () => {
  // Given/When/Then: each required field independently rejects NaN rather than passing by comparison fall-through.
  for (const field of REQUIRED_VISUAL_METRICS) {
    const errors = visualGateErrors({ ...VALID_VISUAL_METRICS, [field]: Number.NaN });
    assert.ok(errors.includes('visual_metrics_invalid'), field);
  }
});

test('visual gate rejects each missing required metric family', () => {
  // Given/When/Then: each required field independently fails closed when absent.
  for (const field of REQUIRED_VISUAL_METRICS) {
    const malformed = { ...VALID_VISUAL_METRICS };
    delete malformed[field];
    assert.ok(visualGateErrors(malformed).includes('visual_metrics_invalid'), field);
  }
});

const PASSING_VERDICT_BUCKETS = Object.fromEntries(REQUIRED_VERDICT_BUCKETS.map(bucket => [bucket, true]));

test('unified verdict passes only when every required evidence bucket passes', () => {
  // Given/When/Then: the complete seven-bucket release fixture passes.
  assert.equal(unifiedVerdict(PASSING_VERDICT_BUCKETS), 'PASS');
});

for (const bucket of REQUIRED_VERDICT_BUCKETS) {
  test(`unified verdict rejects failed or absent ${bucket} bucket`, () => {
    // Given/When: this bucket is first false, then absent from otherwise-passing evidence.
    const absent = { ...PASSING_VERDICT_BUCKETS };
    delete absent[bucket];

    // Then: neither explicit failure nor omission can produce PASS.
    assert.equal(unifiedVerdict({ ...PASSING_VERDICT_BUCKETS, [bucket]: false }), 'FAIL', `${bucket}:false`);
    assert.equal(unifiedVerdict(absent), 'FAIL', `${bucket}:absent`);
  });
}

test('performance gate enforces FPS, frame time, runtime load, simulation duration, and stage', () => {
  // Given: a fixture exactly on every accepted performance boundary.
  const violations = [
    ['medianFPS', 54.99, 'median_fps_below_55'],
    ['p95FrameMs', 25.01, 'p95_frame_ms_above_25'],
    ['state', 'paused', 'state_not_playing'],
    ['enemies', 179, 'enemies_below_180'],
    ['simulationSeconds', 14.49, 'simulation_seconds_below_14.5'],
    ['performanceStage', 1, 'performance_stage_not_0'],
  ];

  // When/Then: the boundary fixture passes and each isolated violation is named.
  assert.deepEqual(performanceGateErrors(VALID_PERFORMANCE_METRICS), []);
  for (const [field, value, error] of violations) {
    assert.deepEqual(performanceGateErrors({ ...VALID_PERFORMANCE_METRICS, [field]: value }), [error], field);
  }
});

test('performance gate rejects NaN in each required metric family', () => {
  // Given/When/Then: each required field independently rejects NaN.
  for (const field of REQUIRED_PERFORMANCE_METRICS) {
    const errors = performanceGateErrors({ ...VALID_PERFORMANCE_METRICS, [field]: Number.NaN });
    assert.ok(errors.includes('performance_metrics_invalid'), field);
  }
});

test('performance gate rejects each missing required metric family', () => {
  // Given/When/Then: each required field independently fails closed when absent.
  for (const field of REQUIRED_PERFORMANCE_METRICS) {
    const malformed = { ...VALID_PERFORMANCE_METRICS };
    delete malformed[field];
    assert.ok(performanceGateErrors(malformed).includes('performance_metrics_invalid'), field);
  }
});
