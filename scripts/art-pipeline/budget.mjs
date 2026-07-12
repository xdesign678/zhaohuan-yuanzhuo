const MiB = 1024 * 1024;

function freeze(value) {
  for (const child of Object.values(value)) {
    if (child && typeof child === 'object') freeze(child);
  }
  return Object.freeze(value);
}

export const BUDGETS = freeze({
  version: 1,
  tiers: {
    high: {
      atlas: { maxWidth: 1024, maxHeight: 1024, maxBytes: 786_432, maxDecodedBytes: 4 * MiB, minOccupancyPermille: 750 },
      pack: { maxBytes: 5.5 * MiB, maxRequests: 10 },
      resident: { maxDecodedBytes: 32 * MiB },
      transition: { maxBytes: 40 * MiB, maxConcurrentDecode: 2 },
      shard: { maxCount: 7, maxFrames: 32, maxBytes: 1.5 * MiB, maxDecodedBytes: 8 * MiB },
      cache: { maxFrameBytes: 2 * MiB, maxFrameEntries: 256, maxServiceWorkerBytes: 24 * MiB },
    },
    balanced: {
      atlas: { maxWidth: 768, maxHeight: 768, maxBytes: 458_752, maxDecodedBytes: 2_359_296, minOccupancyPermille: 750 },
      pack: { maxBytes: 3.5 * MiB, maxRequests: 8 },
      resident: { maxDecodedBytes: 18 * MiB },
      transition: { maxBytes: 20.25 * MiB, maxConcurrentDecode: 1 },
      shard: { maxCount: 7, maxFrames: 32, maxBytes: 1 * MiB, maxDecodedBytes: 4.5 * MiB },
      cache: { maxFrameBytes: 2 * MiB, maxFrameEntries: 256, maxServiceWorkerBytes: 24 * MiB },
    },
    low: {
      atlas: { maxWidth: 512, maxHeight: 512, maxBytes: 229_376, maxDecodedBytes: 1 * MiB, minOccupancyPermille: 750 },
      pack: { maxBytes: 1.75 * MiB, maxRequests: 6 },
      resident: { maxDecodedBytes: 8 * MiB },
      transition: { maxBytes: 9 * MiB, maxConcurrentDecode: 1 },
      shard: { maxCount: 7, maxFrames: 32, maxBytes: 0.5 * MiB, maxDecodedBytes: 2 * MiB },
      cache: { maxFrameBytes: 2 * MiB, maxFrameEntries: 256, maxServiceWorkerBytes: 24 * MiB },
    },
  },
});

function rectKey(rect) {
  return `${rect.x},${rect.y},${rect.width},${rect.height}`;
}

function uniqueRects(rects = []) {
  return [...new Map(rects.map((rect) => [rectKey(rect), rect])).values()];
}

export function calculateAtlasBudget(atlas) {
  const rects = uniqueRects(atlas.rects);
  const atlasArea = atlas.width * atlas.height;
  const usedArea = rects.reduce((total, rect) => total + rect.width * rect.height, 0);
  return {
    id: atlas.id,
    compressedBytes: atlas.bytes,
    decodedBytes: atlasArea * 4,
    uniqueFrames: rects.length,
    occupancyPermille: atlasArea === 0 ? 0 : Math.round((usedArea * 1000) / atlasArea),
    rects,
  };
}

export function calculatePackBudget({ packJsonBytes = 0, atlases = [], requests }) {
  const uniqueAtlases = [...new Map(atlases.map((atlas) => [atlas.id, atlas])).values()];
  const compressedBytes = packJsonBytes + uniqueAtlases.reduce((total, atlas) => total + atlas.bytes, 0);
  const requestCount = new Set(requests ?? ['pack', ...uniqueAtlases.map((atlas) => atlas.id)]).size;
  return { compressedBytes, requestCount };
}

export function calculateShardBudget(shard, atlases) {
  const byId = new Map(atlases.map((atlas) => [atlas.id, atlas]));
  const selected = [...new Set(shard.atlasIds)].map((id) => byId.get(id)).filter(Boolean);
  return {
    id: shard.id,
    compressedBytes: selected.reduce((total, atlas) => total + atlas.bytes, 0),
    decodedBytes: selected.reduce((total, atlas) => total + atlas.width * atlas.height * 4, 0),
    uniqueFrames: selected.reduce((total, atlas) => total + uniqueRects(atlas.rects).length, 0),
  };
}

export function calculateCacheBudget({ frames = [], serviceWorkerBytes = 0 } = {}) {
  return {
    frameBytes: frames.reduce((total, frame) => total + Math.ceil(frame.width) * Math.ceil(frame.height) * 4, 0),
    frameEntries: frames.length,
    serviceWorkerBytes,
  };
}

export function calculateTransitionBudget({ residentDecodedBytes, maxConcurrentDecode, maxAtlasDecodedBytes }) {
  return residentDecodedBytes + maxConcurrentDecode * maxAtlasDecodedBytes;
}

function issue(code, subject, actual, limit) {
  return { code, subject, actual, limit };
}

function validateRects(atlas, rects, errors) {
  for (const rect of rects) {
    const valid = rect.width > 0 && rect.height > 0 && rect.x >= 0 && rect.y >= 0
      && rect.x + rect.width <= atlas.width && rect.y + rect.height <= atlas.height;
    if (!valid) errors.push(issue('ATLAS_RECT_OUT_OF_BOUNDS', atlas.id, rectKey(rect), `${atlas.width}x${atlas.height}`));
  }
  for (let left = 0; left < rects.length; left += 1) {
    for (let right = left + 1; right < rects.length; right += 1) {
      const a = rects[left];
      const b = rects[right];
      if (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y) {
        errors.push(issue('ATLAS_RECTS_OVERLAP', atlas.id, `${rectKey(a)}|${rectKey(b)}`, 'no-overlap'));
      }
    }
  }
}

export function validateBudget(input) {
  const limits = BUDGETS.tiers[input.tier];
  if (!limits) {
    return { ok: false, report: null, errors: [issue('BUDGET_TIER_UNKNOWN', input.tier, input.tier, 'high|balanced|low')] };
  }

  const atlases = input.atlases ?? [];
  const atlasReports = atlases.map(calculateAtlasBudget);
  const pack = calculatePackBudget({ packJsonBytes: input.packJsonBytes, atlases, requests: input.requests });
  const cache = calculateCacheBudget(input.cache);
  const shards = (input.shards ?? []).map((shard) => calculateShardBudget(shard, atlases));
  const decodedBytes = atlasReports.reduce((total, atlas) => total + atlas.decodedBytes, 0);
  const residentDecodedBytes = input.residentDecodedBytes ?? decodedBytes;
  const maxAtlasDecodedBytes = Math.max(0, ...atlasReports.map((atlas) => atlas.decodedBytes));
  const transitionPeakBytes = input.transitionPeakBytes ?? calculateTransitionBudget({
    residentDecodedBytes,
    maxConcurrentDecode: limits.transition.maxConcurrentDecode,
    maxAtlasDecodedBytes,
  });
  const errors = [];

  const seenAtlasIds = new Set();
  for (let index = 0; index < atlases.length; index += 1) {
    const atlas = atlases[index];
    const report = atlasReports[index];
    if (seenAtlasIds.has(atlas.id)) errors.push(issue('ATLAS_ID_DUPLICATE', atlas.id, atlas.id, 'unique'));
    seenAtlasIds.add(atlas.id);
    if (atlas.width > limits.atlas.maxWidth || atlas.height > limits.atlas.maxHeight) {
      errors.push(issue('ATLAS_DIMENSIONS_EXCEEDED', atlas.id, `${atlas.width}x${atlas.height}`, `${limits.atlas.maxWidth}x${limits.atlas.maxHeight}`));
    }
    if (report.compressedBytes > limits.atlas.maxBytes) errors.push(issue('ATLAS_BYTES_EXCEEDED', atlas.id, report.compressedBytes, limits.atlas.maxBytes));
    const densityLimit = Math.ceil(atlas.width * atlas.height * 0.8);
    if (report.compressedBytes > densityLimit) errors.push(issue('ATLAS_DENSITY_BYTES_EXCEEDED', atlas.id, report.compressedBytes, densityLimit));
    if (report.decodedBytes > limits.atlas.maxDecodedBytes) errors.push(issue('ATLAS_DECODED_BYTES_EXCEEDED', atlas.id, report.decodedBytes, limits.atlas.maxDecodedBytes));
    if (report.occupancyPermille < limits.atlas.minOccupancyPermille) errors.push(issue('ATLAS_OCCUPANCY_TOO_LOW', atlas.id, report.occupancyPermille, limits.atlas.minOccupancyPermille));
    validateRects(atlas, report.rects, errors);
  }

  if (pack.compressedBytes > limits.pack.maxBytes) errors.push(issue('PACK_BYTES_EXCEEDED', 'pack', pack.compressedBytes, limits.pack.maxBytes));
  if (pack.requestCount > limits.pack.maxRequests) errors.push(issue('REQUEST_COUNT_EXCEEDED', 'pack', pack.requestCount, limits.pack.maxRequests));
  if (residentDecodedBytes > limits.resident.maxDecodedBytes) errors.push(issue('RESIDENT_DECODED_BYTES_EXCEEDED', 'resident', residentDecodedBytes, limits.resident.maxDecodedBytes));
  if (transitionPeakBytes > limits.transition.maxBytes) errors.push(issue('TRANSITION_BYTES_EXCEEDED', 'transition', transitionPeakBytes, limits.transition.maxBytes));
  if (shards.length > limits.shard.maxCount) errors.push(issue('SHARD_COUNT_EXCEEDED', 'shards', shards.length, limits.shard.maxCount));
  for (const shard of shards) {
    if (shard.uniqueFrames > limits.shard.maxFrames) errors.push(issue('SHARD_FRAMES_EXCEEDED', shard.id, shard.uniqueFrames, limits.shard.maxFrames));
    if (shard.compressedBytes > limits.shard.maxBytes) errors.push(issue('SHARD_BYTES_EXCEEDED', shard.id, shard.compressedBytes, limits.shard.maxBytes));
    if (shard.decodedBytes > limits.shard.maxDecodedBytes) errors.push(issue('SHARD_DECODED_BYTES_EXCEEDED', shard.id, shard.decodedBytes, limits.shard.maxDecodedBytes));
  }
  if (cache.frameBytes > limits.cache.maxFrameBytes) errors.push(issue('FRAME_CACHE_BYTES_EXCEEDED', 'cache', cache.frameBytes, limits.cache.maxFrameBytes));
  if (cache.frameEntries > limits.cache.maxFrameEntries) errors.push(issue('FRAME_CACHE_ENTRIES_EXCEEDED', 'cache', cache.frameEntries, limits.cache.maxFrameEntries));
  if (cache.serviceWorkerBytes > limits.cache.maxServiceWorkerBytes) errors.push(issue('SERVICE_WORKER_CACHE_BYTES_EXCEEDED', 'cache', cache.serviceWorkerBytes, limits.cache.maxServiceWorkerBytes));

  const atlasArea = atlases.reduce((total, atlas) => total + atlas.width * atlas.height, 0);
  const usedArea = atlasReports.reduce((total, atlas) => total + atlas.rects.reduce((sum, rect) => sum + rect.width * rect.height, 0), 0);
  const report = {
    version: BUDGETS.version,
    tier: input.tier,
    atlasCount: atlases.length,
    uniqueFrames: atlasReports.reduce((total, atlas) => total + atlas.uniqueFrames, 0),
    compressedBytes: pack.compressedBytes,
    decodedBytes,
    occupancyPermille: atlasArea === 0 ? 1000 : Math.round((usedArea * 1000) / atlasArea),
    cacheBytes: cache.frameBytes,
    maxAtlasBytes: Math.max(0, ...atlasReports.map((atlas) => atlas.compressedBytes)),
    maxAtlasDecodedBytes,
    requestCount: pack.requestCount,
    shardCount: shards.length,
    residentDecodedBytes,
    transitionPeakBytes,
  };
  return { ok: errors.length === 0, report, errors };
}
