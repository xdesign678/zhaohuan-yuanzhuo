// 绘本渲染适配层：只消费正式素材包，不拥有或修改任何玩法状态。
(function (global) {
  'use strict';

  const ASSET_ROOT = 'assets/illustrated-outline/';
  const INDEX_URL = ASSET_ROOT + 'manifest.v2.json';
  const frameCache = global.IllustratedFrameCache;
  const requestedMode = new URLSearchParams(global.location.search).get('art');
  function savedMode() {
    try {
      const saved = JSON.parse(global.localStorage?.getItem('ss_save_v1') || 'null');
      return saved?.artMode === 'pixel' || saved?.artMode === 'illustrated' ? saved.artMode : null;
    } catch (_) {
      return null;
    }
  }
  const preferredMode = requestedMode === 'pixel' || requestedMode === 'illustrated'
    ? requestedMode
    : savedMode() || 'illustrated';
  const sequences = new Map();
  const images = new Map();
  const atlasDescriptors = new Map();
  const atlasLoads = new Map();
  const failedAtlases = new Set();
  const atlasRetryState = new Map();
  const requestedUrls = [];
  const deathEffects = [];
  const fxEffects = [];
  let state = preferredMode === 'pixel' ? 'pixel' : 'idle';
  let activeStage = null;
  let error = null;
  let packStage = null;
  let startPromise = null;
  let decorCount = 0;
  let decalCount = 0;
  let landmarkCount = 0;
  const missingSequences = new Set();
  const unmappedSprites = new Set();

  function mode() {
    return preferredMode === 'illustrated' && (activeStage === null || activeStage === 'graveyard')
      ? 'illustrated'
      : 'pixel';
  }

  function publishedState() {
    return mode() === 'pixel' ? 'pixel' : state;
  }

  const decalEntities = Object.freeze([
    'prop:decal_bone_pile_a', 'prop:decal_bone_pile_b', 'prop:decal_skull', 'prop:decal_cracked_slab_a',
    'prop:decal_cracked_slab_b', 'prop:decal_moss_a', 'prop:decal_moss_b', 'prop:decal_grave_soil_a',
    'prop:decal_grave_soil_b', 'prop:decal_dry_grass_a', 'prop:decal_dry_grass_b', 'prop:decal_rubble',
    'prop:decal_roots', 'prop:decal_puddle', 'prop:decal_broken_branch', 'prop:decal_ash_ring',
  ]);
  const mediumDecorEntities = Object.freeze([
    'prop:tombstone_a', 'prop:tombstone_b', 'prop:tombstone_c', 'prop:tombstone_d',
    'prop:iron_fence_a', 'prop:iron_fence_b', 'prop:coffin', 'prop:skull_heap',
    'prop:lamp_post', 'prop:tree_stump', 'prop:stone_pile_a', 'prop:stone_pile_b',
    'prop:amber_cluster_a', 'prop:amber_cluster_b', 'prop:burial_urn', 'prop:signpost',
  ]);
  const landmarkEntities = Object.freeze([
    'prop:landmark_dead_tree', 'prop:landmark_stone_arch',
    'prop:landmark_broken_statue', 'prop:landmark_dry_well',
  ]);

  const spriteEntities = Object.freeze({
    player: 'player:default',
    skeleton: 'summon:skeleton',
    firesprite: 'summon:firesprite',
    wolf: 'summon:wolf',
    hawk: 'summon:hawk',
    turtle: 'summon:turtle',
    butterfly: 'summon:butterfly',
    orbitblade: 'summon:orbitblade',
    golem: 'summon:golem',
    frog: 'summon:frog',
    reaper: 'summon:reaper',
    flameguard: 'summon:flameguard',
    pyromancer: 'summon:pyromancer',
    stormseer: 'summon:stormseer',
    frostarcher: 'summon:frostarcher',
    templar: 'summon:templar',
    plaguewitch: 'summon:plaguewitch',
    bonearcher: 'summon:bonearcher',
    lightpriest: 'summon:lightpriest',
    icegolem: 'summon:icegolem',
    queenbee: 'summon:queenbee',
    windsong: 'summon:windsong',
    corruptbeast: 'summon:corruptbeast',
    emberbound: 'summon:emberbound',
    deathcleric: 'summon:deathcleric',
    union_deathguard: 'summon:union_deathguard',
    union_stormfire: 'summon:union_stormfire',
    union_glacialwall: 'summon:union_glacialwall',
    union_swarmhunt: 'summon:union_swarmhunt',
    union_lifedeath: 'summon:union_lifedeath',
    union_holyblade: 'summon:union_holyblade',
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
    splitling: 'enemy:splitling',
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
    'player:default': 38,
    'summon:skeleton': 34,
    'summon:firesprite': 34,
    'summon:wolf': 36,
    'enemy:bat': 21,
    'enemy:zombie': 27,
    'enemy:slime': 24,
    'enemy:ghost': 26,
    'enemy:brute': 36,
    'enemy:demon': 30,
    'enemy:goblin': 25,
    'enemy:archer': 29,
    'enemy:bomber': 29,
    'enemy:splitter': 30,
    'enemy:splitling': 19,
    'enemy:boss': 66,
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
    'prop:dead_tree': 82,
    'prop:amber_crystal': 48,
    'prop:ruined_pillar': 64,
    'prop:thorn_bush': 46,
    'prop:stone_arch': 92,
  });

  // —— 图集分级加载的 Tier-1 核心集：ready 前必须就绪，其余图集 ready 后空闲分批预热 ——
  // 圈定原则：首帧必画 + 开局约 90 秒内必现，宁可多不可少。
  // - floor:/prop:/pickup: 第一帧就绘制的地面、墓园装饰与掉落物（它们若缺席，draw 会立即
  //   热加载对应图集，分级就失去了意义）；
  // - player:default 与三个可选初始召唤物（data.js STARTER_KEYS = skeleton/firesprite/wolf，开局即上阵）；
  // - enemy:bat/zombie/slime：data.js 墓园 WAVES 前 90 秒波次（t=0/30/90），并覆盖 180s 史莱姆小 Boss；
  // - 基础 fx：斩击/命中/魂火/召唤烟雾/投射物/拾取闪光（fx-a/fx-b 图集）与死亡爆点/玩家受击（stage7-contact）。
  // 其余（ghost 起的中后期敌、Boss、财宝哥布林、stage7 投射物/区域 fx）开局一分钟内不会出现，
  // 放入 Tier-2；即便提前遭遇，也有单图集像素兜底 + 解码完成后热替换，不会黑屏或缺帧。
  const CORE_ENTITIES = new Set([
    'player:default',
    'summon:skeleton', 'summon:firesprite', 'summon:wolf',
    'enemy:bat', 'enemy:zombie', 'enemy:slime',
    'fx:impact', 'fx:slash', 'fx:soulfire', 'fx:spawn_smoke', 'fx:flame',
    'fx:pickup_flash', 'fx:spell_projectile', 'fx:death_burst', 'fx:player_hit',
  ]);
  const CORE_ENTITY_PREFIXES = Object.freeze(['floor:', 'prop:', 'pickup:']);

  function notify() {
    const root = global.document?.documentElement;
    if (root?.dataset) {
      root.dataset.artMode = mode();
      root.dataset.artState = publishedState();
    }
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

  function registerPack(pack, expectedStage) {
    if (pack.releaseStatus !== 'production' || pack.pack?.stage !== expectedStage) {
      throw new Error(`Invalid ${expectedStage} production pack`);
    }
    for (const [id, atlas] of Object.entries(pack.atlases ?? {})) {
      if (atlasDescriptors.has(id)) throw new Error(`Duplicate illustrated atlas: ${id}`);
      atlasDescriptors.set(id, { ...atlas, url: ASSET_ROOT + atlas.src, stage: expectedStage });
    }
    for (const animation of pack.animations ?? []) {
      if (!animation.productionReady) continue;
      const key = `${animation.entity}|${animation.action}`;
      if (sequences.has(key)) throw new Error(`Duplicate illustrated sequence: ${key}`);
      // 注册时预计算热路径常量：序列总时长与帧缓存 key，draw 热路径零求和零拼接
      animation.totalDuration = animation.frames.reduce((total, frame) => total + frame.duration, 0);
      for (const frame of animation.frames) {
        frame.cacheKey = `${key}|${frame.atlas}|${frame.frame}`;
        frame.cacheKeyWhite = `${frame.cacheKey}|white`;
      }
      sequences.set(key, animation);
    }
  }

  function ensureAtlas(id) {
    if (images.has(id)) return Promise.resolve(true);
    if (!atlasDescriptors.has(id)) return Promise.resolve(false);
    const now = global.performance?.now?.() ?? Date.now();
    const retry = atlasRetryState.get(id);
    if (failedAtlases.has(id) && (!retry || now < retry.retryAt)) return Promise.resolve(false);
    if (atlasLoads.has(id)) return atlasLoads.get(id);
    failedAtlases.delete(id);
    const descriptor = atlasDescriptors.get(id);
    const pending = loadImage(descriptor.url).then((image) => {
      images.set(id, image);
      atlasLoads.delete(id);
      failedAtlases.delete(id);
      atlasRetryState.delete(id);
      notify();
      return true;
    }).catch(() => {
      atlasLoads.delete(id);
      failedAtlases.add(id);
      const attempts = (atlasRetryState.get(id)?.attempts ?? 0) + 1;
      atlasRetryState.set(id, {
        attempts,
        retryAt: (global.performance?.now?.() ?? Date.now()) + Math.min(30_000, 1000 * (2 ** (attempts - 1))),
      });
      frameCache?.clear();
      notify();
      return false;
    });
    atlasLoads.set(id, pending);
    return pending;
  }

  async function preloadEntity(entity) {
    if (mode() !== 'illustrated' || !entity) return false;
    const atlases = new Set();
    for (const sequence of sequences.values()) {
      if (sequence.entity !== entity) continue;
      for (const frame of sequence.frames) atlases.add(frame.atlas);
    }
    if (!atlases.size) return false;
    const loaded = await Promise.all(Array.from(atlases, id => ensureAtlas(id)));
    return loaded.every(Boolean);
  }

  function actionTiming(entity, action) {
    const sequence = sequences.get(`${entity}|${action}`);
    if (!sequence) return null;
    const events = {};
    for (const [name, eventFrame] of Object.entries(sequence.eventFrame ?? {})) {
      const index = sequence.frames.findIndex(frame => frame.frame === eventFrame);
      if (index < 0) continue;
      events[name] = sequence.frames.slice(0, index)
        .reduce((total, frame) => total + frame.duration, 0) / 1000;
    }
    return Object.freeze({
      duration: sequence.totalDuration / 1000,
      events: Object.freeze(events),
    });
  }

  // 当前关图集按核心实体归属分为两级：核心集在 ready 前加载完，延迟集 ready 后空闲预热。
  // 只分流当前关包的图集；shared 包保持完全懒加载（preloadEntity / draw 按需），符合分关契约。
  function stageAtlasTiers(stagePack) {
    const coreIds = new Set();
    for (const sequence of sequences.values()) {
      const isCore = CORE_ENTITIES.has(sequence.entity)
        || CORE_ENTITY_PREFIXES.some((prefix) => sequence.entity.startsWith(prefix));
      if (!isCore) continue;
      for (const frame of sequence.frames) coreIds.add(frame.atlas);
    }
    const core = [];
    const deferred = [];
    for (const id of Object.keys(stagePack.atlases ?? {})) {
      (coreIds.has(id) ? core : deferred).push(id);
    }
    return { core, deferred };
  }

  // Tier-2 空闲预热：每批最多 3 张，串行批次，避免解码尖峰与首屏/战斗争抢主线程。
  // 失败不翻转全局状态：记入 failedAtlases 由既有退避重试接管，单图集仍有像素兜底。
  // 无调度 API 的环境（如测试 vm）退化为纯懒加载，draw 缺失时同样会按需 ensureAtlas。
  function scheduleDeferredAtlases(ids) {
    if (!ids.length) return;
    const pending = ids.slice();
    const schedule = typeof global.requestIdleCallback === 'function'
      ? (fn) => global.requestIdleCallback(fn, { timeout: 1500 })
      : typeof global.setTimeout === 'function'
        ? (fn) => global.setTimeout(fn, 32)
        : null;
    if (!schedule) return;
    const pump = () => {
      if (state !== 'ready' || !pending.length) return;
      const batch = pending.splice(0, 3);
      Promise.all(batch.map((id) => ensureAtlas(id))).then(() => {
        if (pending.length) schedule(pump);
      });
    };
    schedule(pump);
  }

  async function load() {
    state = 'loading';
    error = null;
    notify();
    try {
      const index = await fetchJson(INDEX_URL);
      const stageEntry = index.packs?.find((item) => item.id === 'graveyard');
      const sharedEntry = index.packs?.find((item) => item.id === 'shared');
      if (!stageEntry || stageEntry.status !== 'ready' || !stageEntry.src) {
        throw new Error('Graveyard illustrated pack is not ready');
      }
      const stagePack = await fetchJson(ASSET_ROOT + stageEntry.src);
      const sharedPack = sharedEntry?.status === 'ready' && sharedEntry.src
        ? await fetchJson(ASSET_ROOT + sharedEntry.src)
        : null;
      if (sharedPack) registerPack(sharedPack, 'shared');
      registerPack(stagePack, 'graveyard');
      const tiers = stageAtlasTiers(stagePack);
      await Promise.all(tiers.core.map((id) => ensureAtlas(id)));
      if (tiers.core.some((id) => !images.has(id))) {
        throw new Error('One or more graveyard core atlases failed to decode');
      }
      packStage = stagePack.pack.stage;
      state = 'ready';
      notify();
      scheduleDeferredAtlases(tiers.deferred);
      return true;
    } catch (cause) {
      images.clear();
      sequences.clear();
      atlasDescriptors.clear();
      atlasLoads.clear();
      failedAtlases.clear();
      atlasRetryState.clear();
      frameCache?.clear();
      deathEffects.length = 0;
      fxEffects.length = 0;
      error = cause instanceof Error ? cause.message : String(cause);
      state = 'failed';
      notify();
      return false;
    }
  }

  function start() {
    if (mode() !== 'illustrated') return Promise.resolve(false);
    if (!startPromise) startPromise = load();
    return startPromise;
  }

  function setStage(stage) {
    activeStage = stage || null;
    if (activeStage && activeStage !== 'graveyard') resetEffects();
    notify();
  }

  function status() {
    return {
      mode: mode(),
      state: publishedState(),
      preferredMode,
      activeStage,
      stage: packStage,
      error,
      requestedUrls: requestedUrls.slice(),
      sequenceCount: sequences.size,
      atlasCount: images.size,
      atlasDescriptorCount: atlasDescriptors.size,
      pendingAtlasCount: atlasLoads.size,
      failedAtlases: Array.from(failedAtlases),
      atlasRetries: Array.from(atlasRetryState, ([id, retry]) => ({ id, ...retry })),
      cache: typeof frameCache?.stats === 'function' ? frameCache.stats() : null,
      decorCount,
      decalCount,
      landmarkCount,
      fxCount: fxEffects.length,
      missingSequences: Array.from(missingSequences),
      unmappedSprites: Array.from(unmappedSprites),
    };
  }

  function entityForSprite(name) {
    if (spriteEntities[name]) return spriteEntities[name];
    const variantBase = typeof name === 'string' ? name.replace(/_[a-z]$/, '') : '';
    if (spriteEntities[variantBase]) return spriteEntities[variantBase];
    const summon = `summon:${name}`;
    if (sequences.has(`${summon}|idle`)) return summon;
    unmappedSprites.add(name);
    return null;
  }

  function stableHash(value) {
    const text = String(value ?? '');
    let hash = 2166136261;
    for (let index = 0; index < text.length; index += 1) {
      hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
    }
    return hash >>> 0;
  }

  function animationTime(options) {
    if (Number.isFinite(options.time)) return options.time;
    return (global.performance?.now?.() || 0) / 1000;
  }

  function pickFrame(sequence, requestedFrame, options) {
    if (Number.isInteger(requestedFrame)) return sequence.frames[Math.max(0, Math.min(sequence.frames.length - 1, requestedFrame))];
    if (sequence.frames.length === 1) return sequence.frames[0];
    const duration = sequence.totalDuration;
    const time = animationTime(options);
    const looping = sequence.action === 'idle' || sequence.action === 'move';
    const actionStart = Number.isFinite(options.actionStart) ? options.actionStart : time;
    const speed = options.speed > 0 ? options.speed : 1;
    let cursor = looping
      ? ((time * 1000 + stableHash(options.animKey) % duration) % duration + duration) % duration
      : Math.max(0, time - actionStart) * 1000 * speed;
    if (!looping && cursor >= duration) return sequence.frames.at(-1);
    for (const frame of sequence.frames) {
      cursor -= frame.duration;
      if (cursor < 0) return frame;
    }
    return sequence.frames.at(-1);
  }

  // 模块级 scratch：draw 每帧数百次调用，返回值只在 draw 内立即消费，不得跨调用持有或存储
  const motionScratch = { bob: 0, rotate: 0, scaleX: 1, scaleY: 1 };
  const MULTI_FRAME_MOTION_ENTITY = /^(player|summon|enemy):/;

  function identityMotion() {
    motionScratch.bob = 0;
    motionScratch.rotate = 0;
    motionScratch.scaleX = 1;
    motionScratch.scaleY = 1;
    return motionScratch;
  }

  function oneShotProgress(options, sequence) {
    const time = animationTime(options);
    const actionStart = Number.isFinite(options.actionStart) ? options.actionStart : time;
    const speed = options.speed > 0 ? options.speed : 1;
    if (!(sequence.totalDuration > 0)) return 1;
    return Math.max(0, Math.min(1, (time - actionStart) * 1000 * speed / sequence.totalDuration));
  }

  // 多帧烘焙动画只有约 10–14fps，叠加连续 60fps 的变换曲线补足丝滑感；
  // 一次性动作的曲线在 p=0 和 p=1 处回到恒等变换，动作首尾不产生跳变
  function multiFrameMotion(options, sequence) {
    if (!MULTI_FRAME_MOTION_ENTITY.test(options.entity)) return identityMotion();
    const now = animationTime(options);
    const phase = stableHash(options.animKey ?? options.entity) * 0.0000017;
    let bob = 0;
    let rotate = 0;
    let scaleX = 1;
    let scaleY = 1;
    if (sequence.action === 'move') {
      bob = Math.abs(Math.sin(now * 7.2 + phase)) * 0.6;
      rotate = 0.02 + Math.sin(now * 7.2 + phase) * 0.014;
    } else if (sequence.action === 'idle') {
      bob = Math.sin(now * 3.1 + phase) * 0.35;
      scaleY = 1 - Math.sin(now * 3.1 + phase) * 0.008;
    } else if (sequence.action === 'attack') {
      const lunge = Math.sin(oneShotProgress(options, sequence) * Math.PI);
      rotate = -lunge * 0.05;
      scaleX = 1 + lunge * 0.055;
      scaleY = 1 - lunge * 0.045;
    } else if (sequence.action === 'hit') {
      const p = oneShotProgress(options, sequence);
      const k = (1 - p) * (1 - p);
      scaleX = 1 + k * 0.09;
      scaleY = 1 - k * 0.12;
      rotate = Math.sin(p * 26 + phase) * 0.028 * (1 - p);
    } else {
      return identityMotion();
    }
    if (options.entity.startsWith('enemy:')) {
      bob *= 0.4;
      rotate *= 0.4;
      scaleX = 1 + (scaleX - 1) * 0.4;
      scaleY = 1 + (scaleY - 1) * 0.4;
    }
    motionScratch.bob = bob;
    motionScratch.rotate = rotate;
    motionScratch.scaleX = scaleX;
    motionScratch.scaleY = scaleY;
    return motionScratch;
  }

  function sequenceMotion(options, sequence) {
    if (sequence.frames.length !== 1) return multiFrameMotion(options, sequence);
    const now = animationTime(options);
    const phase = stableHash(options.animKey ?? options.entity) * 0.0000017;
    const flying = /hawk|butterfly|bee|windsong|storm|firesprite/.test(options.entity);
    let bob = Math.sin(now * (flying ? 4.8 : 3.1) + phase) * (flying ? 1.35 : 0.48);
    let rotate = Math.sin(now * 2.4 + phase) * (flying ? 0.025 : 0.012);
    let scaleX = 1 + Math.sin(now * 3.1 + phase) * 0.012;
    let scaleY = 1 - Math.sin(now * 3.1 + phase) * 0.018;
    if (sequence.action === 'move') {
      bob += Math.abs(Math.sin(now * 7.2 + phase)) * 0.8;
      rotate += Math.sin(now * 7.2 + phase) * 0.02;
    } else if (sequence.action === 'attack') {
      const recoil = Math.max(0, Math.sin(now * 10 + phase));
      rotate -= recoil * 0.045;
      scaleX += recoil * 0.035;
      scaleY -= recoil * 0.04;
    } else if (sequence.action === 'hit') {
      rotate += Math.sin(now * 22 + phase) * 0.035;
      scaleX += 0.025;
      scaleY -= 0.035;
    }
    if (options.entity.startsWith('enemy:')) {
      bob *= 0.4;
      rotate *= 0.4;
      scaleX = 1 + (scaleX - 1) * 0.4;
      scaleY = 1 + (scaleY - 1) * 0.4;
    }
    motionScratch.bob = bob;
    motionScratch.rotate = rotate;
    motionScratch.scaleX = scaleX;
    motionScratch.scaleY = scaleY;
    return motionScratch;
  }

  function cacheFrame(ctx, request) {
    if (typeof ctx.getTransform !== 'function' || typeof frameCache?.get !== 'function') return null;
    try {
      const transform = ctx.getTransform();
      const values = [transform?.a, transform?.b, transform?.c, transform?.d];
      if (!values.every(Number.isFinite)) return null;
      const scaleX = Math.hypot(transform.a, transform.b);
      const scaleY = Math.hypot(transform.c, transform.d);
      if (!(scaleX > 0) || !(scaleY > 0)) return null;
      const physicalWidth = Math.ceil(request.logicalWidth * scaleX);
      const physicalHeight = Math.ceil(request.logicalHeight * scaleY);
      return frameCache.get(request.key, request.image, request.rect, physicalWidth, physicalHeight, request.tint);
    } catch (_) {
      return null;
    }
  }

  function draw(options) {
    if (state !== 'ready' || !options?.ctx || options.stage !== packStage) return false;
    const sequence = sequences.get(`${options.entity}|${options.action}`) || sequences.get(`${options.entity}|idle`);
    if (!sequence) {
      missingSequences.add(`${options.entity}|${options.action}`);
      return false;
    }
    const frame = pickFrame(sequence, options.frame, options);
    const image = images.get(frame.atlas);
    if (!image) {
      void ensureAtlas(frame.atlas);
      return false;
    }

    const ctx = options.ctx;
    const baseSize = baseSizes[options.entity]
      || (options.entity.startsWith('prop:landmark_') ? 128
        : options.entity.startsWith('prop:decal_') ? 54
          : options.entity.startsWith('prop:') ? 58
            : options.entity.startsWith('summon:union_') ? 42
              : options.entity.startsWith('summon:') ? 35 : 30);
    const size = baseSize * (options.scale ?? 1);
    const rect = frame.visualRect || frame.rect;
    const visualScale = size / Math.max(rect.width, rect.height);
    const width = rect.width * visualScale;
    const height = rect.height * visualScale * (options.sy ?? 1);
    const anchor = options.anchor || frame.anchor || { x: 0.5, y: 1 };
    const anchorX = frame.rect.x + frame.rect.width * anchor.x - rect.x;
    const anchorY = frame.rect.y + frame.rect.height * anchor.y - rect.y;
    const dx = -anchorX * visualScale;
    const dy = -anchorY * visualScale * (options.sy ?? 1);
    const cached = cacheFrame(ctx, {
      key: frame.cacheKey,
      image,
      rect,
      logicalWidth: width * (options.rasterScale ?? 1),
      logicalHeight: height * (options.rasterScale ?? 1),
    });
    ctx.save();
    const motion = sequenceMotion(options, sequence);
    ctx.translate(options.x, options.y + motion.bob);
    if (Number.isFinite(options.rotation) && options.rotation !== 0 && typeof ctx.rotate === 'function') {
      ctx.rotate(options.rotation);
    }
    if (options.flip) ctx.scale(-1, 1);
    if (motion.rotate && typeof ctx.rotate === 'function') ctx.rotate(options.flip ? -motion.rotate : motion.rotate);
    if ((motion.scaleX !== 1 || motion.scaleY !== 1) && typeof ctx.scale === 'function') ctx.scale(motion.scaleX, motion.scaleY);
    ctx.globalAlpha = options.alpha ?? 1;
    ctx.imageSmoothingEnabled = true;
    if (cached) ctx.drawImage(cached, dx, dy, width, height);
    else ctx.drawImage(image, rect.x, rect.y, rect.width, rect.height, dx, dy, width, height);
    // 受击白闪：叠一份白色剪影帧（仅表现，缓存失败时静默跳过）
    const flash = options.flash > 0 ? Math.min(1, options.flash) : 0;
    if (flash) {
      const white = cacheFrame(ctx, {
        key: frame.cacheKeyWhite,
        image,
        rect,
        logicalWidth: width * (options.rasterScale ?? 1),
        logicalHeight: height * (options.rasterScale ?? 1),
        tint: '#ffffff',
      });
      if (white) {
        ctx.globalAlpha = (options.alpha ?? 1) * flash * 0.75;
        ctx.drawImage(white, dx, dy, width, height);
      }
    }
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
    const cached = cacheFrame(ctx, {
      key: frame.cacheKey,
      image,
      rect: frame.visualRect || frame.rect,
      logicalWidth: options.size,
      logicalHeight: options.size,
    });
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    if (cached) ctx.drawImage(cached, options.x, options.y, options.size, options.size);
    else ctx.drawImage(image, frame.rect.x, frame.rect.y, frame.rect.width, frame.rect.height, options.x, options.y, options.size, options.size);
    ctx.restore();
    return true;
  }

  function decorHash(x, y) {
    let value = Math.imul(x ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(y ^ 0xc2b2ae35, 0x27d4eb2f);
    value ^= value >>> 16;
    return value >>> 0;
  }

  function drawDecals(options) {
    if (state !== 'ready' || options?.stage !== packStage || !options.ctx) return false;
    const perfStage = options.perfStage || 0;
    if (perfStage >= 3) {
      decalCount = 0;
      return false;
    }
    const cell = 96;
    const x0 = Math.floor((options.cx - options.hw) / cell);
    const x1 = Math.floor((options.cx + options.hw) / cell);
    const y0 = Math.floor((options.cy - options.hh) / cell);
    const y1 = Math.floor((options.cy + options.hh) / cell);
    let visibleCount = 0;
    for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) {
      const hash = decorHash(x, y);
      if ((hash & 1) !== 0 || (perfStage >= 2 && (hash & 4) !== 0)) continue;
      const entity = decalEntities[(hash >>> 5) % decalEntities.length];
      const offsetX = 18 + ((hash >>> 8) % 60);
      const offsetY = 18 + ((hash >>> 16) % 60);
      const scale = 0.72 + ((hash >>> 24) % 4) * 0.08;
      visibleCount += 1;
      draw({ ctx: options.ctx, entity, action: 'idle', frame: 0, stage: options.stage,
        x: x * cell + offsetX, y: y * cell + offsetY, scale,
        flip: !!(hash & 8), alpha: 0.92, sy: 1 });
    }
    decalCount = visibleCount;
    return visibleCount > 0;
  }

  function drawDecor(options) {
    if (state !== 'ready' || options?.stage !== packStage || !options.ctx) return false;
    const cell = 160;
    const x0 = Math.floor((options.cx - options.hw) / cell);
    const x1 = Math.floor((options.cx + options.hw) / cell);
    const y0 = Math.floor((options.cy - options.hh) / cell);
    const y1 = Math.floor((options.cy + options.hh) / cell);
    let mediumCount = 0;
    for (let x = x0; x <= x1; x += 1) for (let y = y0; y <= y1; y += 1) {
      const hash = decorHash(x, y);
      if ((hash & 7) === 7) continue;
      const entity = mediumDecorEntities[(hash >>> 3) % mediumDecorEntities.length];
      const offsetX = 24 + ((hash >>> 8) % 112);
      const offsetY = 28 + ((hash >>> 16) % 104);
      const scale = 0.82 + ((hash >>> 24) % 4) * 0.08;
      const worldY = y * cell + offsetY;
      mediumCount += 1;
      if (options.layer === 'back' && worldY > options.cy) continue;
      if (options.layer === 'front' && worldY <= options.cy) continue;
      draw({ ctx: options.ctx, entity, action: 'idle', frame: 0, stage: options.stage,
        x: x * cell + offsetX, y: worldY, scale, flip: !!(hash & 4), alpha: 0.96, sy: 1 });
    }

    const landmarkCell = 960;
    const lx0 = Math.floor((options.cx - options.hw) / landmarkCell);
    const lx1 = Math.floor((options.cx + options.hw) / landmarkCell);
    const ly0 = Math.floor((options.cy - options.hh) / landmarkCell);
    const ly1 = Math.floor((options.cy + options.hh) / landmarkCell);
    let visibleLandmarks = 0;
    for (let x = lx0; x <= lx1; x += 1) for (let y = ly0; y <= ly1; y += 1) {
      const hash = decorHash(x * 7 + 47, y * 11 - 83);
      if ((hash & 7) !== 0) continue;
      const entity = landmarkEntities[(hash >>> 4) % landmarkEntities.length];
      const offsetX = 150 + ((hash >>> 8) % 660);
      const offsetY = 170 + ((hash >>> 16) % 620);
      const scale = 0.92 + ((hash >>> 24) % 4) * 0.08;
      const worldY = y * landmarkCell + offsetY;
      visibleLandmarks += 1;
      if (options.layer === 'back' && worldY > options.cy) continue;
      if (options.layer === 'front' && worldY <= options.cy) continue;
      draw({ ctx: options.ctx, entity, action: 'idle', frame: 0, stage: options.stage,
        x: x * landmarkCell + offsetX, y: worldY, scale,
        flip: !!(hash & 4), alpha: 0.98, sy: 1 });
    }
    landmarkCount = visibleLandmarks;
    decorCount = mediumCount + visibleLandmarks;
    return decorCount > 0;
  }

  function topOffset(entity, scale = 1, stage = packStage) {
    if (state !== 'ready' || stage !== packStage) return 0;
    const size = baseSizes[entity] || (entity.startsWith('summon:union_') ? 42 : entity.startsWith('summon:') ? 35 : 0);
    return size * scale * 0.94;
  }

  function groundRadius(entity, scale = 1) {
    const size = baseSizes[entity]
      || (entity.startsWith('summon:union_') ? 42
        : entity.startsWith('summon:') ? 35
          : entity.startsWith('enemy:') ? 30 : 0);
    if (!(size > 0) || !(scale > 0)) return 0;
    const aerial = /hawk|butterfly|bee|windsong|storm|firesprite/.test(entity);
    return size * scale * (aerial ? 0.22 : 0.29);
  }

  function spawnDeath(options) {
    if (state !== 'ready' || options.stage !== packStage || !sequences.has(`${options.entity}|death`)) return false;
    if (deathEffects.length >= 64) deathEffects.shift();
    deathEffects.push({ ...options });
    return true;
  }

  function insideViewport(effect, viewport) {
    if (!viewport) return true;
    const margin = viewport.margin ?? 64;
    return effect.x >= viewport.cx - viewport.hw - margin
      && effect.x <= viewport.cx + viewport.hw + margin
      && effect.y >= viewport.cy - viewport.hh - margin
      && effect.y <= viewport.cy + viewport.hh + margin;
  }

  function drawDeaths(ctx, stage, time, viewport) {
    if (state !== 'ready' || stage !== packStage) return;
    let write = 0;
    for (const effect of deathEffects) {
      const sequence = sequences.get(`${effect.entity}|death`);
      const total = sequence.totalDuration / 1000;
      const elapsed = time - effect.time;
      if (elapsed < 0 || elapsed > total) continue;
      if (!insideViewport(effect, viewport)) {
        deathEffects[write++] = effect;
        continue;
      }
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

  function spawnFx(options) {
    if (state !== 'ready' || options?.stage !== packStage) return false;
    const action = options.action || 'idle';
    if (!sequences.has(`${options.entity}|${action}`)) return false;
    if (fxEffects.length >= 96) fxEffects.shift();
    fxEffects.push({ ...options, action });
    return true;
  }

  function drawFx(ctx, stage, time, viewport) {
    if (state !== 'ready' || stage !== packStage) return;
    let write = 0;
    for (const effect of fxEffects) {
      const sequence = sequences.get(`${effect.entity}|${effect.action}`);
      if (!sequence) continue;
      const total = sequence.totalDuration / 1000;
      const elapsed = time - effect.time;
      if (elapsed < 0) {
        fxEffects[write++] = effect;
        continue;
      }
      if (elapsed > total) continue;
      if (!insideViewport(effect, viewport)) {
        fxEffects[write++] = effect;
        continue;
      }
      let cursor = elapsed * 1000;
      let frame = 0;
      for (let index = 0; index < sequence.frames.length; index += 1) {
        cursor -= sequence.frames[index].duration;
        frame = index;
        if (cursor < 0) break;
      }
      draw({ ctx, entity: effect.entity, action: effect.action, frame, stage,
        x: effect.x, y: effect.y, scale: effect.scale, flip: effect.flip,
        alpha: effect.alpha ?? 1, sy: effect.sy ?? 1,
        rotation: effect.rotation, anchor: effect.anchor });
      fxEffects[write++] = effect;
    }
    fxEffects.length = write;
  }

  function resetEffects() {
    deathEffects.length = 0;
    fxEffects.length = 0;
  }

  notify();
  global.IllustratedArt = Object.freeze({ get mode() { return mode(); }, start, setStage, status, preloadEntity, actionTiming, draw, drawFloor, drawDecals, drawDecor, topOffset, groundRadius,
    spawnDeath, drawDeaths, spawnFx, drawFx, resetEffects, entityForSprite });
})(window);
