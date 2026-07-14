// 将大图集格一次性降采样为运行时尺寸，避免战斗帧内重复缩放。
(function (global) {
  'use strict';
  const MAX_ENTRIES = 256;
  const cache = new Map();
  let hits = 0;
  let misses = 0;
  let evictions = 0;

  function makeCanvas(width, height) {
    if (typeof global.OffscreenCanvas !== 'function') return null;
    return new global.OffscreenCanvas(width, height);
  }

  function get(key, image, rect, width, height, tint) {
    const targetWidth = Math.min(rect.width, Math.max(1, Math.ceil(width / 8) * 8));
    const targetHeight = Math.min(rect.height, Math.max(1, Math.ceil(height / 8) * 8));
    const sizedKey = `${key}|${targetWidth}x${targetHeight}${tint ? '|' + tint : ''}`;
    if (cache.has(sizedKey)) {
      const cached = cache.get(sizedKey);
      cache.delete(sizedKey);
      cache.set(sizedKey, cached);
      hits += 1;
      return cached;
    }

    misses += 1;
    try {
      const canvas = makeCanvas(targetWidth, targetHeight);
      if (!canvas) return null;
      const ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) return null;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
      if (tint) {
        // 受击白闪：用 source-in 把帧染成纯色剪影（保留 alpha 轮廓）
        ctx.globalCompositeOperation = 'source-in';
        ctx.fillStyle = tint;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalCompositeOperation = 'source-over';
      }
      cache.set(sizedKey, canvas);
      if (cache.size > MAX_ENTRIES) {
        cache.delete(cache.keys().next().value);
        evictions += 1;
      }
      return canvas;
    } catch (_) {
      return null;
    }
  }

  function clear() {
    cache.clear();
    hits = 0;
    misses = 0;
    evictions = 0;
  }

  function stats() {
    return Object.freeze({ entries: cache.size, hits, misses, evictions });
  }

  global.IllustratedFrameCache = Object.freeze({ get, clear, stats });
})(window);
