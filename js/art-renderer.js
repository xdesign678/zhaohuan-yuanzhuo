// 绘本渲染适配层：只消费正式素材包，不拥有或修改任何玩法状态。
(function (global) {
  'use strict';

  const ASSET_ROOT = 'assets/illustrated-outline/';
  const INDEX_URL = ASSET_ROOT + 'manifest.v2.json';
  const frameCache = global.IllustratedFrameCache;
  const requestedMode = new URLSearchParams(global.location.search).get('art');
  const mode = requestedMode === 'illustrated' ? 'illustrated' : 'pixel';
  const sequences = new Map();
  const images = new Map();
  const requestedUrls = [];
  const deathEffects = [];
  let state = mode === 'pixel' ? 'pixel' : 'idle';
  let error = null;
  let packStage = null;
  let startPromise = null;

  const spriteEntities = Object.freeze({
    player: 'player:default',
    skeleton: 'summon:skeleton',
    firesprite: 'summon:firesprite',
    wolf: 'summon:wolf',
    bat: 'enemy:bat',
    zombie: 'enemy:zombie',
    slime: 'enemy:slime',
    ghost: 'enemy:ghost',
    brute: 'enemy:brute',
    demon: 'enemy:demon',
    goblin: 'enemy:goblin',
    archer: 'enemy:archer',
    bomber: 'enemy:bomber',
    splitter: 'enemy:splitter',
    boss: 'enemy:boss',
    tombstone: 'terrain:tombstone',
    shrine: 'pickup:shrine',
    cursedshrine: 'pickup:shrine',
    gem: 'pickup:gem',
    coin: 'pickup:coin',
    chest: 'pickup:chest',
    chicken: 'pickup:chicken',
    bomb: 'pickup:bomb',
    magnet: 'pickup:magnet',
  });

  const baseSizes = Object.freeze({
    'player:default': 44,
    'summon:skeleton': 40,
    'summon:firesprite': 40,
    'summon:wolf': 42,
    'enemy:bat': 27,
    'enemy:zombie': 34,
    'enemy:slime': 31,
    'enemy:ghost': 34,
    'enemy:brute': 48,
    'enemy:demon': 38,
    'enemy:goblin': 31,
    'enemy:archer': 36,
    'enemy:bomber': 36,
    'enemy:splitter': 38,
    'enemy:splitling': 23,
    'enemy:boss': 72,
    'terrain:tombstone': 48,
    'pickup:shrine': 52,
    'pickup:gem': 24,
    'pickup:coin': 22,
    'pickup:chest': 38,
    'pickup:chicken': 29,
    'pickup:union_token': 30,
    'pickup:soulmark': 31,
    'pickup:bomb': 29,
    'pickup:magnet': 29,
  });

  function notify() {
    if (typeof global.dispatchEvent !== 'function' || typeof global.CustomEvent !== 'function') return;
    global.dispatchEvent(new global.CustomEvent('illustrated-art-status', { detail: status() }));
  }

  async function fetchJson(url) {
    requestedUrls.push(url);
    const response = await global.fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${url}`);
    return response.json();
  }

  function loadImage(url) {
    requestedUrls.push(url);
    return new Promise((resolve, reject) => {
      const image = new global.Image();
      image.decoding = 'async';
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error(`Image decode failed for ${url}`));
      image.src = url;
      if (typeof image.decode === 'function') image.decode().then(() => resolve(image), reject);
    });
  }

  async function load() {
    state = 'loading';
    notify();
    try {
      const index = await fetchJson(INDEX_URL);
      const entry = index.packs?.find((item) => item.id === 'graveyard');
      if (!entry || entry.status !== 'ready' || !entry.src) throw new Error('Graveyard illustrated pack is not ready');
      const pack = await fetchJson(ASSET_ROOT + entry.src);
      if (pack.releaseStatus !== 'production' || pack.pack?.stage !== 'graveyard') throw new Error('Invalid graveyard production pack');

      const loaded = await Promise.all(Object.entries(pack.atlases).map(async ([id, atlas]) => {
        const image = await loadImage(ASSET_ROOT + atlas.src);
        return [id, image];
      }));
      for (const [id, image] of loaded) images.set(id, image);
      for (const animation of pack.animations) {
        if (!animation.productionReady) continue;
        sequences.set(`${animation.entity}|${animation.action}`, animation);
      }
      packStage = pack.pack.stage;
      state = 'ready';
      notify();
      return true;
    } catch (cause) {
      images.clear();
      sequences.clear();
      frameCache?.clear();
      error = cause instanceof Error ? cause.message : String(cause);
      state = 'failed';
      notify();
      return false;
    }
  }

  function start() {
    if (mode !== 'illustrated') return Promise.resolve(false);
    if (!startPromise) startPromise = load();
    return startPromise;
  }

  function status() {
    return {
      mode,
      state,
      stage: packStage,
      error,
      requestedUrls: requestedUrls.slice(),
      sequenceCount: sequences.size,
      atlasCount: images.size,
    };
  }

  function entityForSprite(name) {
    return spriteEntities[name] || null;
  }

  function pickFrame(sequence, requestedFrame) {
    if (Number.isInteger(requestedFrame)) return sequence.frames[Math.max(0, Math.min(sequence.frames.length - 1, requestedFrame))];
    if (sequence.frames.length === 1) return sequence.frames[0];
    const duration = sequence.frames.reduce((total, frame) => total + frame.duration, 0);
    let cursor = global.performance.now() % duration;
    for (const frame of sequence.frames) {
      cursor -= frame.duration;
      if (cursor < 0) return frame;
    }
    return sequence.frames.at(-1);
  }

  function draw(options) {
    if (state !== 'ready' || !options?.ctx || options.stage !== packStage) return false;
    const sequence = sequences.get(`${options.entity}|${options.action}`);
    if (!sequence) return false;
    const frame = pickFrame(sequence, options.frame);
    const image = images.get(frame.atlas);
    if (!image) return false;

    const ctx = options.ctx;
    const baseSize = baseSizes[options.entity] || 30;
    const size = baseSize * (options.scale ?? 1);
    const height = size * (options.sy ?? 1);
    const anchor = frame.anchor || { x: 0.5, y: 1 };
    const dx = -size * anchor.x;
    const dy = -height * anchor.y;
    ctx.save();
    ctx.translate(options.x, options.y);
    if (options.flip) ctx.scale(-1, 1);
    ctx.globalAlpha = options.alpha ?? 1;
    ctx.imageSmoothingEnabled = true;
    const cached = frameCache?.get(`${options.entity}|${options.action}|${frame.frame}`, image, frame.rect, baseSize, baseSize);
    if (cached) ctx.drawImage(cached, dx, dy, size, height);
    else ctx.drawImage(image, frame.rect.x, frame.rect.y, frame.rect.width, frame.rect.height, dx, dy, size, height);
    ctx.restore();
    return true;
  }

  function drawFloor(options) {
    if (state !== 'ready' || !options?.ctx || options.stage !== packStage) return false;
    const sequence = sequences.get(`floor:${options.stage}|idle`);
    if (!sequence) return false;
    const frame = sequence.frames[Math.abs(options.variant || 0) % sequence.frames.length];
    const image = images.get(frame.atlas);
    if (!image) return false;
    const ctx = options.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const cached = frameCache?.get(`floor|${frame.atlas}|${frame.frame}|${options.size}`, image, frame.rect, options.size, options.size);
    if (cached) ctx.drawImage(cached, options.x, options.y);
    else ctx.drawImage(image, frame.rect.x, frame.rect.y, frame.rect.width, frame.rect.height, options.x, options.y, options.size, options.size);
    ctx.restore();
    return true;
  }

  function topOffset(entity, scale = 1, stage = packStage) {
    if (state !== 'ready' || stage !== packStage) return 0;
    return (baseSizes[entity] || 0) * scale * 0.94;
  }

  function spawnDeath(options) {
    if (state !== 'ready' || options.stage !== packStage || !sequences.has(`${options.entity}|death`)) return false;
    if (deathEffects.length >= 64) deathEffects.shift();
    deathEffects.push({ ...options });
    return true;
  }

  function drawDeaths(ctx, stage, time) {
    if (state !== 'ready' || stage !== packStage) return;
    let write = 0;
    for (const effect of deathEffects) {
      const sequence = sequences.get(`${effect.entity}|death`);
      const total = sequence.frames.reduce((sum, frame) => sum + frame.duration, 0) / 1000;
      const elapsed = time - effect.time;
      if (elapsed < 0 || elapsed > total) continue;
      let cursor = elapsed * 1000;
      let frame = 0;
      for (let index = 0; index < sequence.frames.length; index += 1) {
        cursor -= sequence.frames[index].duration;
        frame = index;
        if (cursor < 0) break;
      }
      draw({ ctx, entity: effect.entity, action: 'death', frame, stage, x: effect.x, y: effect.y,
        scale: effect.scale, flip: effect.flip, alpha: Math.max(0, 1 - elapsed / total), sy: 1 });
      deathEffects[write++] = effect;
    }
    deathEffects.length = write;
  }

  global.IllustratedArt = Object.freeze({ mode, start, status, draw, drawFloor, topOffset, spawnDeath, drawDeaths, entityForSprite });
})(window);
