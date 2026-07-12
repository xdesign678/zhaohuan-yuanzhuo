// 将大图集格一次性降采样为运行时尺寸，避免战斗帧内重复缩放。
(function (global) {
  'use strict';
  const cache = new Map();

  function makeCanvas(width, height) {
    if (typeof global.OffscreenCanvas === 'function') return new global.OffscreenCanvas(width, height);
    if (!global.document?.createElement) return null;
    const canvas = global.document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    return canvas;
  }

  function get(key, image, rect, width, height) {
    if (cache.has(key)) return cache.get(key);
    const canvas = makeCanvas(Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height)));
    if (!canvas) return null;
    const ctx = canvas.getContext('2d', { alpha: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, 0, 0, canvas.width, canvas.height);
    cache.set(key, canvas);
    return canvas;
  }

  function clear() { cache.clear(); }
  global.IllustratedFrameCache = Object.freeze({ get, clear });
})(window);
