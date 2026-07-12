const CAPTURE_FIXTURES = ['natural', 'showcase'];
const CAPTURE_VIEWPORTS = [[390, 844], [768, 900], [1280, 900]];
const CAPTURE_DEVICE_SCALE_FACTORS = [1, 2, 3];
const REQUIRED_VERDICT_BUCKETS = ['visual', 'runtime', 'fallback', 'determinism', 'save', 'pwa', 'performance'];
const EXPECTED_BLOCKED_ATLAS_PATH = '/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp';

const VISUAL_NUMERIC_FIELDS = [
  'width',
  'edgeDensity',
  'grayscaleSd',
  'illustratedDecorCount',
  'legacyPixelDecorCount',
  'cacheEntries',
];
const REQUIRED_VISUAL_FIELDS = [...VISUAL_NUMERIC_FIELDS, 'stale'];
const PERFORMANCE_NUMERIC_FIELDS = [
  'medianFPS',
  'p95FrameMs',
  'enemies',
  'simulationSeconds',
  'performanceStage',
];
const REQUIRED_PERFORMANCE_FIELDS = [...PERFORMANCE_NUMERIC_FIELDS, 'state'];

function hasFiniteFields(value, fields) {
  return value !== null && typeof value === 'object'
    && fields.every(field => Object.hasOwn(value, field) && Number.isFinite(value[field]));
}

function buildCaptureMatrix() {
  return CAPTURE_FIXTURES.flatMap(fixture => CAPTURE_VIEWPORTS.flatMap(([width, height]) =>
    CAPTURE_DEVICE_SCALE_FACTORS.map(deviceScaleFactor => ({ fixture, width, height, deviceScaleFactor }))));
}

function clampEffectiveDpr(requestedDpr) {
  return Math.min(requestedDpr, 2);
}

function evidenceErrors(evidence) {
  return [...evidence.consoleErrors, ...evidence.exceptions, ...evidence.failed, ...evidence.http];
}

function classifyFallbackEvidence(evidence) {
  const expectedNetworkFailures = evidence.failed.filter(item => {
    try {
      return new URL(item.url).pathname === EXPECTED_BLOCKED_ATLAS_PATH;
    } catch {
      return false;
    }
  });
  return {
    expectedNetworkFailures,
    errors: {
      consoleErrors: evidence.consoleErrors,
      exceptions: evidence.exceptions,
      failed: evidence.failed.filter(item => !expectedNetworkFailures.includes(item)),
      http: evidence.http,
      requests: evidence.requests,
    },
  };
}

function visualGateErrors(metrics) {
  if (!hasFiniteFields(metrics, VISUAL_NUMERIC_FIELDS)
    || typeof metrics.stale !== 'boolean') return ['visual_metrics_invalid'];

  const errors = [];
  if (metrics.width <= 390) {
    if (metrics.edgeDensity < 0.075) errors.push('mobile_edge_density_below_0.075');
  } else {
    if (metrics.edgeDensity < 0.045) errors.push('desktop_edge_density_below_0.045');
    if (metrics.grayscaleSd < 0.075) errors.push('desktop_grayscale_sd_below_0.075');
  }
  if (metrics.illustratedDecorCount <= 0) errors.push('illustrated_decor_missing');
  if (metrics.legacyPixelDecorCount > 0) errors.push('legacy_pixel_decor_present');
  if (metrics.cacheEntries > 256) errors.push('cache_entries_above_256');
  if (metrics.stale) errors.push('capture_stale');
  return errors;
}

function unifiedVerdict(evidence) {
  return evidence !== null && typeof evidence === 'object'
    && REQUIRED_VERDICT_BUCKETS.every(bucket => evidence[bucket] === true) ? 'PASS' : 'FAIL';
}

function performanceGateErrors(metrics) {
  if (!hasFiniteFields(metrics, PERFORMANCE_NUMERIC_FIELDS)
    || typeof metrics.state !== 'string') return ['performance_metrics_invalid'];

  const errors = [];
  if (metrics.medianFPS < 55) errors.push('median_fps_below_55');
  if (metrics.p95FrameMs > 25) errors.push('p95_frame_ms_above_25');
  if (metrics.state !== 'playing') errors.push('state_not_playing');
  if (metrics.enemies < 180) errors.push('enemies_below_180');
  if (metrics.simulationSeconds < 14.5) errors.push('simulation_seconds_below_14.5');
  if (metrics.performanceStage !== 0) errors.push('performance_stage_not_0');
  return errors;
}

module.exports = {
  buildCaptureMatrix,
  clampEffectiveDpr,
  classifyFallbackEvidence,
  evidenceErrors,
  performanceGateErrors,
  unifiedVerdict,
  visualGateErrors,
};
