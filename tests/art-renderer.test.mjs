import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const SOURCE = fs.readFileSync(path.join(ROOT, 'js/art-renderer.js'), 'utf8');
const CACHE_SOURCE = fs.readFileSync(path.join(ROOT, 'js/art-frame-cache.js'), 'utf8');

function fixturePack(floorRect = { x: 0, y: 0, width: 512, height: 512 }) {
  return {
    releaseStatus: 'production',
    pack: { stage: 'graveyard' },
    atlases: {
      'graveyard-test': { src: 'runtime/graveyard/atlases/test.webp' },
    },
    animations: [
      {
        entity: 'player:default', action: 'idle', productionReady: true,
        frames: [{ frame: 0, duration: 1000, anchor: { x: 0.5, y: 0.9375 }, atlas: 'graveyard-test', rect: { x: 0, y: 0, width: 256, height: 256 } }],
      },
      {
        entity: 'floor:graveyard', action: 'idle', productionReady: true,
        frames: [{ frame: 0, duration: 1000, atlas: 'graveyard-test', rect: floorRect }],
      },
    ],
  };
}

function animation(entity, action, durations) {
  return {
    entity,
    action,
    productionReady: true,
    frames: durations.map((duration, frame) => ({
      frame,
      duration,
      anchor: { x: 0.5, y: 0.9375 },
      atlas: 'graveyard-test',
      rect: { x: frame * 16, y: 0, width: 16, height: 16 },
    })),
  };
}

function sharedFixturePack() {
  return {
    releaseStatus: 'production',
    pack: { stage: 'shared' },
    atlases: {
      'shared-hawk': { src: 'runtime/shared/atlases/hawk.webp' },
    },
    animations: [{
      entity: 'summon:hawk', action: 'idle', productionReady: true,
      frames: [{ frame: 0, duration: 200, anchor: { x: 0.5, y: 0.9375 },
        atlas: 'shared-hawk', rect: { x: 0, y: 0, width: 256, height: 256 } }],
    }],
  };
}

function sharedTimingFixturePack() {
  return {
    releaseStatus: 'production',
    pack: { stage: 'shared' },
    atlases: {
      'shared-hawk-a': { src: 'runtime/shared/atlases/hawk-a.webp' },
      'shared-hawk-b': { src: 'runtime/shared/atlases/hawk-b.webp' },
    },
    animations: [
      {
        entity: 'summon:hawk', action: 'idle', productionReady: true,
        eventFrame: {},
        frames: [
          { frame: 0, duration: 200, anchor: { x: 0.5, y: 0.9375 },
            atlas: 'shared-hawk-a', rect: { x: 0, y: 0, width: 256, height: 256 } },
          { frame: 1, duration: 200, anchor: { x: 0.5, y: 0.9375 },
            atlas: 'shared-hawk-b', rect: { x: 0, y: 0, width: 256, height: 256 } },
        ],
      },
      {
        entity: 'summon:hawk', action: 'attack', productionReady: true,
        eventFrame: { impact: 1 },
        frames: [
          { frame: 0, duration: 70, anchor: { x: 0.5, y: 0.9375 },
            atlas: 'shared-hawk-a', rect: { x: 0, y: 0, width: 256, height: 256 } },
          { frame: 1, duration: 100, anchor: { x: 0.5, y: 0.9375 },
            atlas: 'shared-hawk-a', rect: { x: 256, y: 0, width: 256, height: 256 } },
          { frame: 2, duration: 250, anchor: { x: 0.5, y: 0.9375 },
            atlas: 'shared-hawk-b', rect: { x: 256, y: 0, width: 256, height: 256 } },
        ],
      },
    ],
  };
}

function drawSnapshot(renderer, options) {
  const snapshot = { draw: null, translate: null, rotations: [], scales: [] };
  const ctx = {
    imageSmoothingEnabled: false,
    globalAlpha: 1,
    save() {},
    restore() {},
    translate(...args) { snapshot.translate = args; },
    rotate(value) { snapshot.rotations.push(value); },
    scale(...args) { snapshot.scales.push(args); },
    drawImage(...args) { snapshot.draw = args; },
  };
  assert.equal(renderer.draw({
    ctx,
    stage: 'graveyard',
    x: 10,
    y: 20,
    ...options,
  }), true);
  return snapshot;
}

function drawnFrame(snapshot) {
  return snapshot.draw[1] / 16;
}

function loadRenderer(search, fetchImpl, options = {}) {
  const requests = [];
  class FakeImage {
    set src(value) { this._src = value; requests.push(value); }
    get src() { return this._src; }
    decode() { return options.imageDecode ? options.imageDecode(this._src) : Promise.resolve(); }
  }
  const context = {
    URLSearchParams,
    performance: { now: () => typeof options.performanceNow === 'function'
      ? options.performanceNow()
      : options.performanceNow ?? 0 },
    location: { search },
    localStorage: options.localStorage,
    Image: FakeImage,
    CustomEvent: class CustomEvent { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    dispatchEvent() {},
    document: options.document,
    OffscreenCanvas: options.OffscreenCanvas,
    fetch: async (url) => {
      requests.push(url);
      return fetchImpl(url);
    },
    ...(options.globals || {}),
  };
  context.window = context;
  if (options.realFrameCache) vm.runInNewContext(CACHE_SOURCE, context);
  else context.IllustratedFrameCache = options.frameCache;
  vm.runInNewContext(SOURCE, context);
  return { renderer: context.IllustratedArt, frameCache: context.IllustratedFrameCache, requests };
}

test('one-shot illustrated actions start at frame zero, honor durations, and clamp at the end', async () => {
  // Given: every one-shot action has three frames with unequal durations.
  const actions = ['attack', 'hit', 'death', 'spawn', 'telegraph', 'cast', 'phase'];
  const pack = fixturePack();
  pack.animations.push(...actions.map(action => animation('enemy:boss', action, [100, 200, 300])));
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), { performanceNow: 250 });
  assert.equal(await renderer.start(), true);

  // When/Then: game time advances from each action's own start timestamp.
  for (const action of actions) {
    const frameAt = time => drawnFrame(drawSnapshot(renderer, {
      entity: 'enemy:boss', action, animKey: 'boss-1', actionStart: 10, time,
    }));
    assert.deepEqual(
      [frameAt(10), frameAt(10.099), frameAt(10.101), frameAt(10.299), frameAt(10.301), frameAt(99)],
      [0, 0, 1, 1, 2, 2],
      action,
    );
  }

  // Then: explicit frame remains the highest-priority compatibility entry point.
  assert.equal(drawnFrame(drawSnapshot(renderer, {
    entity: 'enemy:boss', action: 'attack', frame: 1, actionStart: 0, time: 99,
  })), 1);
  assert.equal(drawnFrame(drawSnapshot(renderer, {
    entity: 'enemy:boss', action: 'attack', time: 10,
  })), 0);
});

test('looping actions use deterministic animKey phase and fallback idle keeps loop semantics', async () => {
  // Given: idle and move are four-frame loops, while the requested attack is absent on one entity.
  const pack = fixturePack();
  pack.animations.push(
    animation('enemy:bat', 'idle', [100, 100, 100, 100]),
    animation('enemy:bat', 'move', [100, 100, 100, 100]),
  );
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }));
  assert.equal(await renderer.start(), true);

  // When: multiple identities render at the same game time.
  for (const action of ['idle', 'move']) {
    const frameFor = animKey => drawnFrame(drawSnapshot(renderer, {
      entity: 'enemy:bat', action, animKey, time: 12.5,
    }));
    const first = frameFor('bat-7');
    const frames = Array.from({ length: 24 }, (_, index) => frameFor(`bat-${index}`));

    // Then: the same key is deterministic and the crowd is not globally synchronized.
    assert.equal(frameFor('bat-7'), first, action);
    assert.ok(new Set(frames).size > 1, action);
  }
  const fallbackFrames = Array.from({ length: 24 }, (_, index) => drawnFrame(drawSnapshot(renderer, {
    entity: 'enemy:bat', action: 'attack', animKey: `fallback-${index}`, actionStart: 12.5, time: 12.5,
  })));
  assert.ok(new Set(fallbackFrames).size > 1);
});

test('single-frame motion covers allies and enemies at reduced enemy amplitude, but multi-frame stays identity', async () => {
  // Given: single-frame player/summon/enemy sequences and one multi-frame player sequence.
  const pack = fixturePack();
  pack.animations.push(
    animation('summon:skeleton', 'idle', [1000]),
    animation('enemy:zombie', 'idle', [1000]),
    animation('player:default', 'move', [100, 100]),
    animation('fx:impact', 'move', [100, 100]),
  );
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), { performanceNow: 1234 });
  assert.equal(await renderer.start(), true);

  // When: all single-frame roles render with the same stable phase.
  const render = (entity, action = 'idle') => drawSnapshot(renderer, {
    entity, action, animKey: 'shared-phase', actionStart: 0, time: 1.234,
  });
  const player = render('player:default');
  const summon = render('summon:skeleton');
  const enemy = render('enemy:zombie');
  const multi = render('player:default', 'move');
  const transform = snapshot => ({
    bob: snapshot.translate[1] - 20,
    rotate: snapshot.rotations[0] ?? 0,
    scaleX: snapshot.scales[0]?.[0] ?? 1,
    scaleY: snapshot.scales[0]?.[1] ?? 1,
  });
  const playerMotion = transform(player);
  const enemyMotion = transform(enemy);

  // Then: player and summon move; enemies retain exactly 40% deviation; multi-frame actors get a
  // continuous gait overlay while non-actor entities (fx/prop) stay identity.
  assert.notDeepEqual(playerMotion, { bob: 0, rotate: 0, scaleX: 1, scaleY: 1 });
  assert.notDeepEqual(transform(summon), { bob: 0, rotate: 0, scaleX: 1, scaleY: 1 });
  assert.ok(Math.abs(enemyMotion.bob - playerMotion.bob * 0.4) < 1e-9);
  assert.ok(Math.abs(enemyMotion.rotate - playerMotion.rotate * 0.4) < 1e-9);
  assert.ok(Math.abs((enemyMotion.scaleX - 1) - (playerMotion.scaleX - 1) * 0.4) < 1e-9);
  assert.ok(Math.abs((enemyMotion.scaleY - 1) - (playerMotion.scaleY - 1) * 0.4) < 1e-9);
  const multiMotion = transform(multi);
  assert.ok(multiMotion.bob > 0);
  assert.ok(multiMotion.rotate !== 0);
  assert.deepEqual(transform(render('fx:impact', 'move')), { bob: 0, rotate: 0, scaleX: 1, scaleY: 1 });
});

test('multi-frame one-shot overlays start and end at identity and peak mid-action', async () => {
  // Given: a three-frame attack and hit on a summon plus the same actions on an enemy.
  const pack = fixturePack();
  pack.animations.push(
    animation('summon:skeleton', 'attack', [100, 100, 100]),
    animation('summon:skeleton', 'hit', [100, 100, 100]),
    animation('enemy:zombie', 'attack', [100, 100, 100]),
  );
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), { performanceNow: 0 });
  assert.equal(await renderer.start(), true);

  const transform = snapshot => ({
    bob: snapshot.translate[1] - 20,
    rotate: snapshot.rotations[0] ?? 0,
    scaleX: snapshot.scales[0]?.[0] ?? 1,
    scaleY: snapshot.scales[0]?.[1] ?? 1,
  });
  const assertIdentity = (motion, label) => {
    assert.ok(Math.abs(motion.bob) < 1e-9, `${label} bob`);
    assert.ok(Math.abs(motion.rotate) < 1e-9, `${label} rotate`);
    assert.ok(Math.abs(motion.scaleX - 1) < 1e-9, `${label} scaleX`);
    assert.ok(Math.abs(motion.scaleY - 1) < 1e-9, `${label} scaleY`);
  };
  const attackAt = (entity, time) => transform(drawSnapshot(renderer, {
    entity, action: 'attack', animKey: 'one-shot', actionStart: 10, time,
  }));

  // Then: the lunge is identity at start and end, and peaks at the midpoint without gameplay effect.
  assertIdentity(attackAt('summon:skeleton', 10), 'attack start');
  const peak = attackAt('summon:skeleton', 10.15);
  assert.ok(peak.rotate < -0.04);
  assert.ok(peak.scaleX > 1.05);
  assert.ok(peak.scaleY < 0.96);
  assertIdentity(attackAt('summon:skeleton', 10.3), 'attack end');
  assertIdentity(attackAt('summon:skeleton', 99), 'attack clamp');

  // Then: enemies keep the 40% amplitude contract on the same curve.
  const enemyPeak = attackAt('enemy:zombie', 10.15);
  assert.ok(Math.abs(enemyPeak.rotate - peak.rotate * 0.4) < 1e-9);
  assert.ok(Math.abs((enemyPeak.scaleX - 1) - (peak.scaleX - 1) * 0.4) < 1e-9);

  // Then: hit squash pops immediately after impact and settles back to identity.
  const hitAt = time => transform(drawSnapshot(renderer, {
    entity: 'summon:skeleton', action: 'hit', animKey: 'one-shot', actionStart: 10, time,
  }));
  const hitStart = hitAt(10);
  assert.ok(hitStart.scaleX > 1.08);
  assert.ok(hitStart.scaleY < 0.89);
  assertIdentity(hitAt(10.3), 'hit end');
});

async function drawFloorScenario({ transformScale, sourceRect, logicalSize, cacheAvailable }) {
  const cacheCanvases = [];
  class RecordingOffscreenCanvas {
    constructor(width, height) {
      this.width = width;
      this.height = height;
      cacheCanvases.push(this);
    }

    getContext() {
      return {
        imageSmoothingEnabled: false,
        imageSmoothingQuality: 'low',
        drawImage() {},
      };
    }
  }
  const pack = fixturePack(sourceRect);
  const { renderer, frameCache } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), {
    realFrameCache: true,
    OffscreenCanvas: cacheAvailable ? RecordingOffscreenCanvas : undefined,
  });
  assert.equal(await renderer.start(), true);

  const drawCalls = [];
  const ctx = {
    imageSmoothingEnabled: false,
    save() {}, restore() {},
    drawImage(...args) { drawCalls.push(args); },
    getTransform() { return { a: transformScale, b: 0, c: 0, d: transformScale }; },
  };
  assert.equal(renderer.drawFloor({ ctx, stage: 'graveyard', variant: 0, x: 11, y: 22, size: logicalSize }), true);
  return { cacheCanvases, drawCalls, frameCache };
}

test('pixel mode performs no illustrated asset requests', async () => {
  const { renderer, requests } = loadRenderer('?art=pixel', () => { throw new Error('must not fetch'); });
  assert.equal(renderer.mode, 'pixel');
  assert.equal(await renderer.start(), false);
  assert.deepEqual(requests, []);
});

test('art mode defaults to illustrated, honors saved preference, and lets URL override storage', () => {
  const storage = artMode => ({ getItem: () => JSON.stringify({ artMode }) });
  const defaultMode = loadRenderer('', () => { throw new Error('not started'); }).renderer;
  const savedPixel = loadRenderer('', () => { throw new Error('not started'); }, {
    localStorage: storage('pixel'),
  }).renderer;
  const forcedPixel = loadRenderer('?art=pixel', () => { throw new Error('not started'); }, {
    localStorage: storage('illustrated'),
  }).renderer;

  assert.equal(defaultMode.mode, 'illustrated');
  assert.equal(savedPixel.mode, 'pixel');
  assert.equal(forcedPixel.mode, 'pixel');
});

test('non-graveyard stages publish pixel fallback without requesting another illustrated pack', async () => {
  const root = { dataset: {} };
  const pack = fixturePack();
  const { renderer, requests } = loadRenderer('', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), { document: { documentElement: root } });
  await renderer.start();
  const loadedRequests = requests.length;

  renderer.setStage('forest');
  assert.deepEqual({ ...root.dataset }, { artMode: 'pixel', artState: 'pixel' });
  assert.equal(renderer.mode, 'pixel');
  assert.equal(renderer.status().activeStage, 'forest');
  assert.equal(requests.length, loadedRequests);

  renderer.setStage(null);
  assert.deepEqual({ ...root.dataset }, { artMode: 'illustrated', artState: 'ready' });
  assert.equal(renderer.mode, 'illustrated');
});

test('a non-graveyard stage selected before startup performs no illustrated requests', async () => {
  const root = { dataset: {} };
  const { renderer, requests } = loadRenderer('', () => {
    throw new Error('non-graveyard startup must not fetch illustrated assets');
  }, { document: { documentElement: root } });

  renderer.setStage('lava');
  assert.equal(await renderer.start(), false);
  assert.deepEqual(requests, []);
  assert.deepEqual({ ...root.dataset }, { artMode: 'pixel', artState: 'pixel' });
});

test('illustrated mode loads a ready pack and draws a production frame', async () => {
  const pack = fixturePack();
  const { renderer, requests } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }));
  assert.equal(await renderer.start(), true);
  assert.equal(renderer.status().state, 'ready');
  assert.equal(requests.length, 3);

  const calls = [];
  const ctx = {
    imageSmoothingEnabled: false,
    save() { calls.push('save'); }, restore() { calls.push('restore'); },
    translate() {}, scale() {},
    drawImage(...args) { calls.push(args); },
    globalAlpha: 1,
  };
  assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);
  assert.equal(calls.filter(Array.isArray).length, 1);
});

test('illustrated actors consume manifest anchors, expose grounded shadow size, and allow oriented FX', async () => {
  const pack = fixturePack();
  pack.animations[0].frames[0] = {
    ...pack.animations[0].frames[0],
    anchor: { x: 0.3, y: 0.7 },
    rect: { x: 0, y: 0, width: 100, height: 100 },
    visualRect: { x: 20, y: 10, width: 50, height: 70 },
  };
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }));
  assert.equal(await renderer.start(), true);

  const snapshot = drawSnapshot(renderer, {
    entity: 'player:default',
    action: 'idle',
    rotation: 0.5,
  });
  const destination = snapshot.draw.slice(-4);
  assert.ok(Math.abs(destination[0] - (-38 / 7)) < 1e-9);
  assert.ok(Math.abs(destination[1] - (-228 / 7)) < 1e-9);
  assert.ok(Math.abs(destination[2] - (190 / 7)) < 1e-9);
  assert.equal(destination[3], 38);
  assert.equal(snapshot.rotations[0], 0.5);
  assert.ok(renderer.groundRadius('player:default') > renderer.groundRadius('summon:hawk'));
  assert.ok(renderer.groundRadius('enemy:boss', 1.5) > renderer.groundRadius('enemy:zombie'));
});

test('shared summon atlases load lazily and retry transient decode failures with bounded backoff', async () => {
  const graveyard = fixturePack();
  const shared = sharedFixturePack();
  const index = { packs: [
    { id: 'shared', status: 'ready', src: 'packs/shared.v2.json' },
    { id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' },
  ] };
  const response = url => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json') ? index
      : url.endsWith('shared.v2.json') ? shared : graveyard,
  });
  const success = loadRenderer('?art=illustrated', response);
  assert.equal(await success.renderer.start(), true);
  assert.equal(success.renderer.status().state, 'ready');
  assert.equal(success.renderer.status().atlasCount, 1);
  assert.equal(success.renderer.status().atlasDescriptorCount, 2);
  assert.equal(success.requests.some((url) => url.endsWith('/hawk.webp')), false);
  const ctx = {
    imageSmoothingEnabled: false, globalAlpha: 1,
    save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
  };
  assert.equal(success.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(success.requests.filter((url) => url.endsWith('/hawk.webp')).length, 1);
  assert.equal(success.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), true);
  assert.equal(success.renderer.entityForSprite('union_glacialwall_a'), 'summon:union_glacialwall');

  let failureCacheClears = 0;
  let failureAttempts = 0;
  let now = 0;
  const failure = loadRenderer('?art=illustrated', response, {
    performanceNow: () => now,
    imageDecode: url => {
      if (!url.endsWith('/hawk.webp')) return Promise.resolve();
      failureAttempts += 1;
      return failureAttempts === 1 ? Promise.reject(new Error('decode failed')) : Promise.resolve();
    },
    frameCache: { clear() { failureCacheClears += 1; } },
  });
  assert.equal(await failure.renderer.start(), true);
  assert.equal(failure.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failure.renderer.status().state, 'ready');
  assert.deepEqual(Array.from(failure.renderer.status().failedAtlases), ['shared-hawk']);
  assert.equal(failureCacheClears, 1);
  assert.equal(failure.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), false);
  assert.equal(failure.requests.filter((url) => url.endsWith('/hawk.webp')).length, 1);
  now = 999;
  assert.equal(failure.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), false);
  assert.equal(failure.requests.filter((url) => url.endsWith('/hawk.webp')).length, 1);
  now = 1000;
  assert.equal(failure.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(failure.requests.filter((url) => url.endsWith('/hawk.webp')).length, 2);
  assert.deepEqual(Array.from(failure.renderer.status().failedAtlases), []);
  assert.equal(failure.renderer.draw({ ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), true);

  let persistentNow = 0;
  const persistent = loadRenderer('?art=illustrated', response, {
    performanceNow: () => persistentNow,
    imageDecode: url => url.endsWith('/hawk.webp')
      ? Promise.reject(new Error('still unavailable'))
      : Promise.resolve(),
  });
  assert.equal(await persistent.renderer.start(), true);
  const drawPersistent = () => persistent.renderer.draw({
    ctx, entity: 'summon:hawk', action: 'idle', stage: 'graveyard', x: 0, y: 0,
  });
  assert.equal(drawPersistent(), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(persistent.requests.filter((url) => url.endsWith('/hawk.webp')).length, 1);
  persistentNow = 1000;
  assert.equal(drawPersistent(), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(persistent.requests.filter((url) => url.endsWith('/hawk.webp')).length, 2);
  assert.deepEqual(
    Array.from(persistent.renderer.status().atlasRetries, retry => [retry.id, retry.attempts, retry.retryAt]),
    [['shared-hawk', 2, 3000]],
  );
  persistentNow = 2999;
  assert.equal(drawPersistent(), false);
  assert.equal(persistent.requests.filter((url) => url.endsWith('/hawk.webp')).length, 2);
  persistentNow = 3000;
  assert.equal(drawPersistent(), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(persistent.requests.filter((url) => url.endsWith('/hawk.webp')).length, 3);
});

test('shared summon presentation exposes event timing and can preload every hot atlas before combat', async () => {
  const graveyard = fixturePack();
  const shared = sharedTimingFixturePack();
  const index = { packs: [
    { id: 'shared', status: 'ready', src: 'packs/shared.v2.json' },
    { id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' },
  ] };
  const { renderer, requests } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json') ? index
      : url.endsWith('shared.v2.json') ? shared : graveyard,
  }));
  assert.equal(await renderer.start(), true);

  const timing = renderer.actionTiming('summon:hawk', 'attack');
  assert.equal(timing.duration, 0.42);
  assert.equal(timing.events.impact, 0.07);
  assert.equal(requests.some((url) => url.endsWith('/hawk-a.webp')), false);
  assert.equal(requests.some((url) => url.endsWith('/hawk-b.webp')), false);

  assert.equal(await renderer.preloadEntity('summon:hawk'), true);
  assert.equal(requests.filter((url) => url.endsWith('/hawk-a.webp')).length, 1);
  assert.equal(requests.filter((url) => url.endsWith('/hawk-b.webp')).length, 1);
  assert.equal(renderer.status().pendingAtlasCount, 0);
  assert.equal(renderer.status().atlasCount, 3);
});

test('manifest failure leaves the renderer in safe pixel fallback state', async () => {
  const { renderer } = loadRenderer('?art=illustrated', async () => ({ ok: false, status: 503 }));
  assert.equal(await renderer.start(), false);
  assert.equal(renderer.status().state, 'failed');
  assert.equal(renderer.draw({}), false);
});

test('illustrated renderer requests the final physical footprint from getTransform', async () => {
  const pack = fixturePack();
  const cacheRequests = [];
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), {
    frameCache: {
      get(...args) { cacheRequests.push(args); return { width: args[3], height: args[4] }; },
      clear() {},
    },
  });
  assert.equal(await renderer.start(), true);

  const ctx = {
    imageSmoothingEnabled: false,
    save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
    getTransform() { return { a: 2.8125, b: 0, c: 0, d: 2 }; },
    globalAlpha: 1,
  };
  assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);
  assert.equal(cacheRequests.length, 1);
  assert.equal(cacheRequests[0][3], 107);
  assert.equal(cacheRequests[0][4], 76);
  assert.equal(renderer.draw({
    ctx, entity: 'player:default', action: 'idle', stage: 'graveyard',
    x: 10, y: 20, rasterScale: 0.5,
  }), true);
  assert.equal(cacheRequests[1][3], 54);
  assert.equal(cacheRequests[1][4], 38);
});

test('illustrated renderer bypasses raster cache when OffscreenCanvas is unavailable', async () => {
  const pack = fixturePack();
  let canvasAllocations = 0;
  let rasterizations = 0;
  const document = {
    createElement() {
      canvasAllocations += 1;
      return {
        width: 0,
        height: 0,
        getContext: () => ({
          imageSmoothingEnabled: false,
          imageSmoothingQuality: 'low',
          drawImage() { rasterizations += 1; },
        }),
      };
    },
  };
  const { renderer, frameCache } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), { document, realFrameCache: true });
  assert.equal(await renderer.start(), true);

  const drawCalls = [];
  const ctx = {
    imageSmoothingEnabled: false,
    save() {}, restore() {}, translate() {}, scale() {},
    drawImage(...args) { drawCalls.push(args); },
    getTransform() { return { a: 2.8125, b: 0, c: 0, d: 2.8125 }; },
    globalAlpha: 1,
  };
  assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);

  assert.equal(canvasAllocations, 0);
  assert.equal(rasterizations, 0);
  assert.deepEqual({ ...frameCache.stats() }, { entries: 0, hits: 0, misses: 1, evictions: 0 });
  assert.equal(drawCalls.length, 1);
  assert.equal(drawCalls[0].length, 9);
});

test('illustrated floor cache uses physical pixels but preserves logical destination size', async () => {
  const transformScale = 2.8125;
  const logicalSize = 160;
  const sourceRect = { x: 0, y: 0, width: 512, height: 512 };
  const result = await drawFloorScenario({ transformScale, sourceRect, logicalSize, cacheAvailable: true });
  const minimumPhysicalSize = Math.ceil(logicalSize * transformScale);
  const [cacheCanvas] = result.cacheCanvases;

  assert.equal(result.cacheCanvases.length, 1);
  assert.ok(cacheCanvas.width >= minimumPhysicalSize);
  assert.ok(cacheCanvas.height >= minimumPhysicalSize);
  assert.ok(cacheCanvas.width <= sourceRect.width);
  assert.ok(cacheCanvas.height <= sourceRect.height);
  assert.equal(cacheCanvas.width % 8, 0);
  assert.equal(cacheCanvas.height % 8, 0);
  assert.equal(cacheCanvas.width, 456);
  assert.equal(cacheCanvas.height, 456);
  assert.deepEqual({ ...result.frameCache.stats() }, { entries: 1, hits: 0, misses: 1, evictions: 0 });
  assert.equal(result.drawCalls.length, 1);
  assert.equal(result.drawCalls[0].length, 5);
  assert.equal(result.drawCalls[0][0], cacheCanvas);
  assert.deepEqual(result.drawCalls[0].slice(1), [11, 22, 160, 160]);
});

test('illustrated floor atlas fallback preserves logical destination size', async () => {
  const transformScale = 2.8125;
  const logicalSize = 160;
  const sourceRect = { x: 0, y: 0, width: 512, height: 512 };
  const result = await drawFloorScenario({ transformScale, sourceRect, logicalSize, cacheAvailable: false });

  assert.deepEqual(result.cacheCanvases, []);
  assert.deepEqual({ ...result.frameCache.stats() }, { entries: 0, hits: 0, misses: 1, evictions: 0 });
  assert.equal(result.drawCalls.length, 1);
  assert.equal(result.drawCalls[0].length, 9);
  assert.deepEqual(result.drawCalls[0].slice(1, 5), [sourceRect.x, sourceRect.y, sourceRect.width, sourceRect.height]);
  assert.deepEqual(result.drawCalls[0].slice(5), [11, 22, 160, 160]);
});

test('illustrated renderer publishes DOM loading before ready and failed after error', async () => {
  const pack = fixturePack();
  const pixelRoot = { dataset: {} };
  const readyRoot = { dataset: {} };
  const failedRoot = { dataset: {} };
  const pixel = loadRenderer('?art=pixel', () => { throw new Error('must not fetch'); }, {
    document: { documentElement: pixelRoot },
  });
  let resolveManifest;
  const ready = loadRenderer('?art=illustrated', (url) => {
    if (url.endsWith('manifest.v2.json')) {
      return new Promise((resolve) => { resolveManifest = resolve; });
    }
    return { ok: true, json: async () => pack };
  }, { document: { documentElement: readyRoot } });
  const failed = loadRenderer('?art=illustrated', async () => ({ ok: false, status: 503 }), {
    document: { documentElement: failedRoot },
  });
  const pixelStart = pixel.renderer.start();
  const readyStart = ready.renderer.start();
  const loading = { ...readyRoot.dataset };
  resolveManifest({
    ok: true,
    json: async () => ({ packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }),
  });
  await Promise.all([pixelStart, readyStart, failed.renderer.start()]);

  assert.deepEqual(
    {
      pixel: { ...pixelRoot.dataset },
      loading,
      ready: { ...readyRoot.dataset },
      failed: { ...failedRoot.dataset },
    },
    {
      pixel: { artMode: 'pixel', artState: 'pixel' },
      loading: { artMode: 'illustrated', artState: 'loading' },
      ready: { artMode: 'illustrated', artState: 'ready' },
      failed: { artMode: 'illustrated', artState: 'failed' },
    },
  );
});

test('illustrated renderer safely draws the atlas when getTransform is missing or throws', async () => {
  const pack = fixturePack();
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }), {
    frameCache: {
      get() { throw new Error('cache must be bypassed without a canvas transform'); },
      clear() {},
    },
  });
  assert.equal(await renderer.start(), true);

  for (const getTransform of [undefined, () => { throw new Error('transform failed'); }]) {
    const drawCalls = [];
    const ctx = {
      imageSmoothingEnabled: false,
      save() {}, restore() {}, translate() {}, scale() {},
      drawImage(...args) { drawCalls.push(args); },
      getTransform,
      globalAlpha: 1,
    };
    assert.doesNotThrow(() => {
      assert.equal(renderer.draw({ ctx, entity: 'player:default', action: 'idle', stage: 'graveyard', x: 10, y: 20 }), true);
    });
    assert.equal(drawCalls.length, 1);
    assert.equal(drawCalls[0].length, 9);
  }
});

test('illustrated FX queue caps at 96, draws generated frames, expires, and rejects missing sequences', async () => {
  // Given: a ready two-frame generated impact sequence.
  const pack = fixturePack();
  pack.animations.push(animation('fx:impact', 'hit', [60, 60]));
  const { renderer } = loadRenderer('?art=illustrated', (url) => ({
    ok: true,
    json: async () => url.endsWith('manifest.v2.json')
      ? { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] }
      : pack,
  }));
  assert.equal(await renderer.start(), true);

  // When: one more effect than the bounded queue accepts is spawned.
  for (let index = 0; index < 97; index += 1) {
    assert.equal(renderer.spawnFx({ entity: 'fx:impact', action: 'hit', stage: 'graveyard',
      x: index, y: 20, scale: 1, time: 0 }), true);
  }

  // Then: the oldest effect is evicted, valid effects draw, and expired effects are reclaimed.
  assert.equal(renderer.status().fxCount, 96);
  const drawCalls = [];
  const ctx = {
    imageSmoothingEnabled: false,
    globalAlpha: 1,
    save() {}, restore() {}, translate() {}, scale() {},
    drawImage(...args) { drawCalls.push(args); },
  };
  renderer.drawFx(ctx, 'graveyard', 0.08, { cx: 50, cy: 20, hw: 10, hh: 5, margin: 0 });
  assert.equal(drawCalls.length, 21);
  assert.equal(renderer.status().fxCount, 96);
  drawCalls.length = 0;
  renderer.drawFx(ctx, 'graveyard', 0.08);
  assert.equal(drawCalls.length, 96);
  assert.equal(renderer.spawnFx({ entity: 'fx:missing', action: 'hit', stage: 'graveyard',
    x: 0, y: 0, time: 0 }), false);
  renderer.drawFx(ctx, 'graveyard', 1);
  assert.equal(renderer.status().fxCount, 0);
});

function tieredFixturePack() {
  const frame = (atlas) => ({
    frame: 0, duration: 1000, anchor: { x: 0.5, y: 0.9375 },
    atlas, rect: { x: 0, y: 0, width: 256, height: 256 },
  });
  return {
    releaseStatus: 'production',
    pack: { stage: 'graveyard' },
    atlases: {
      'graveyard-core': { src: 'runtime/graveyard/atlases/core.webp' },
      'graveyard-late': { src: 'runtime/graveyard/atlases/late.webp' },
    },
    animations: [
      { entity: 'player:default', action: 'idle', productionReady: true, frames: [frame('graveyard-core')] },
      { entity: 'enemy:boss', action: 'idle', productionReady: true, frames: [frame('graveyard-late')] },
    ],
  };
}

test('stage atlases load in two tiers: core before ready, the rest in idle background batches', async () => {
  // Given: a stage pack with one core (player) and one deferred (boss) atlas.
  const pack = tieredFixturePack();
  const index = { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] };
  const response = (url) => ({ ok: true, json: async () => url.endsWith('manifest.v2.json') ? index : pack });
  const ctx = {
    imageSmoothingEnabled: false, globalAlpha: 1,
    save() {}, restore() {}, translate() {}, scale() {}, drawImage() {},
  };

  // When: no idle scheduler exists (browser-less fallback), ready only requires the core tier.
  const lazy = loadRenderer('?art=illustrated', response);
  assert.equal(await lazy.renderer.start(), true);
  assert.equal(lazy.renderer.status().state, 'ready');
  assert.equal(lazy.renderer.status().atlasCount, 1);
  assert.equal(lazy.renderer.status().atlasDescriptorCount, 2);
  assert.equal(lazy.requests.some((url) => url.endsWith('/core.webp')), true);
  assert.equal(lazy.requests.some((url) => url.endsWith('/late.webp')), false);

  // Then: the deferred atlas still hot-loads on demand behind the per-atlas pixel fallback.
  assert.equal(lazy.renderer.draw({ ctx, entity: 'enemy:boss', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), false);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(lazy.requests.filter((url) => url.endsWith('/late.webp')).length, 1);
  assert.equal(lazy.renderer.draw({ ctx, entity: 'enemy:boss', action: 'idle', stage: 'graveyard', x: 0, y: 0 }), true);

  // When: an idle scheduler exists, the deferred tier preloads in background batches after ready.
  const scheduled = [];
  const warm = loadRenderer('?art=illustrated', response, {
    globals: { setTimeout: (fn) => { scheduled.push(fn); return scheduled.length; } },
  });
  assert.equal(await warm.renderer.start(), true);
  assert.equal(warm.requests.some((url) => url.endsWith('/late.webp')), false);
  while (scheduled.length) {
    scheduled.shift()();
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(warm.requests.filter((url) => url.endsWith('/late.webp')).length, 1);
  assert.equal(warm.renderer.status().state, 'ready');
  assert.equal(warm.renderer.status().atlasCount, 2);
});

test('a failed core atlas fails startup while a failed deferred atlas keeps ready with per-atlas fallback', async () => {
  // Given: the same two-tier pack, failing either the core or the deferred atlas decode.
  const pack = tieredFixturePack();
  const index = { packs: [{ id: 'graveyard', status: 'ready', src: 'packs/graveyard.v2.json' }] };
  const response = (url) => ({ ok: true, json: async () => url.endsWith('manifest.v2.json') ? index : pack });

  // Then: core failure keeps the whole-renderer failed contract (pixel fallback for everything).
  const coreFailure = loadRenderer('?art=illustrated', response, {
    imageDecode: (url) => url.endsWith('/core.webp')
      ? Promise.reject(new Error('core decode failed'))
      : Promise.resolve(),
  });
  assert.equal(await coreFailure.renderer.start(), false);
  assert.equal(coreFailure.renderer.status().state, 'failed');
  assert.equal(coreFailure.requests.some((url) => url.endsWith('/late.webp')), false);

  // Then: deferred failure stays ready, records the atlas, and lets backoff retry take over.
  const scheduled = [];
  const lateFailure = loadRenderer('?art=illustrated', response, {
    imageDecode: (url) => url.endsWith('/late.webp')
      ? Promise.reject(new Error('late decode failed'))
      : Promise.resolve(),
    globals: { setTimeout: (fn) => { scheduled.push(fn); return scheduled.length; } },
  });
  assert.equal(await lateFailure.renderer.start(), true);
  assert.equal(lateFailure.renderer.status().state, 'ready');
  while (scheduled.length) {
    scheduled.shift()();
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.equal(lateFailure.renderer.status().state, 'ready');
  assert.deepEqual(Array.from(lateFailure.renderer.status().failedAtlases), ['graveyard-late']);
});
