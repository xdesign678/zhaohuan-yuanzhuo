import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const SOURCE = fs.readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

class FakeParam {
  constructor(value = 0) {
    this.value = value;
    this.events = [];
  }
  setValueAtTime(value, time) { this.value = value; this.events.push(['set', value, time]); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push(['linear', value, time]); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push(['exponential', value, time]); }
  cancelScheduledValues(time) { this.events.push(['cancel', time]); }
  cancelAndHoldAtTime(time) { this.events.push(['hold', time]); }
}

class FakeAudioContext {
  constructor() {
    this.currentTime = 10;
    this.sampleRate = 1000;
    this.state = 'running';
    this.destination = {};
    this.gains = [];
    this.oscillators = [];
    this.buffers = [];
    this.sources = [];
    contexts.push(this);
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() {
    const node = { gain: new FakeParam(1), connect() {} };
    this.gains.push(node);
    return node;
  }
  createOscillator() {
    const node = {
      type: '',
      frequency: new FakeParam(),
      connect() {},
      start() {},
      stop() {},
      onended: null,
    };
    this.oscillators.push(node);
    return node;
  }
  createBuffer(channels, length, sampleRate) {
    const data = new Float32Array(length);
    const buffer = { channels, length, sampleRate, getChannelData: () => data };
    this.buffers.push(buffer);
    return buffer;
  }
  createBufferSource() {
    const node = { buffer: null, connect() {}, start() {}, stop() {}, onended: null };
    this.sources.push(node);
    return node;
  }
  createBiquadFilter() { return { type: '', frequency: {}, Q: {}, connect() {} }; }
}

let contexts;

function loadAudio({ audioContext = FakeAudioContext, random = Math.random } = {}) {
  contexts = [];
  const pendingTimeouts = [];
  const intervals = new Set();
  const storage = new Map();
  const context = {
    console,
    performance: { now: () => 1000 },
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
    },
    setTimeout: (fn, delay) => {
      const handle = { fn, delay, cleared: false };
      pendingTimeouts.push(handle);
      return handle;
    },
    clearTimeout: handle => { if (handle) handle.cleared = true; },
    setInterval: fn => { const handle = { fn }; intervals.add(handle); return handle; },
    clearInterval: handle => intervals.delete(handle),
    Math: Object.assign(Object.create(Math), { random }),
    window: { AudioContext: audioContext, webkitAudioContext: audioContext },
  };
  vm.runInNewContext(`${SOURCE}\nthis.__audio = { Sfx, Music };`, context, { filename: 'audio.js' });
  return {
    ...context,
    ...context.__audio,
    contexts,
    intervals,
    flushTimeouts() {
      for (const handle of pendingTimeouts.splice(0)) {
        if (!handle.cleared) handle.fn();
      }
    },
  };
}

test('P4 ritual APIs schedule distinct Boss, evolution, union, and awakening voices', () => {
  const bossIntro = sourceBetween(SOURCE, '    bossIntro() {', '    // P4-4：合体');
  assert.doesNotMatch(bossIntro, /jitter\(|Math\.random/, 'Boss intro must preserve the legacy slam RNG budget');
  const env = loadAudio();
  assert.equal(typeof env.Sfx.bossIntro, 'function');
  assert.equal(typeof env.Sfx.evolve, 'function');
  assert.equal(typeof env.Sfx.union, 'function');
  assert.equal(typeof env.Sfx.awaken, 'function');

  env.Sfx.bossIntro();
  env.Sfx.evolve();
  env.Sfx.union();
  env.Sfx.awaken();
  env.flushTimeouts();

  const ctx = env.contexts[0];
  assert.ok(ctx.sources.length >= 3, 'Boss intro has three drum/noise hits');
  assert.ok(ctx.oscillators.some(o => o.frequency.events.some(e => e[1] < 90)), 'Boss intro has a low dissonant bass');
  assert.ok(ctx.oscillators.some(o => o.frequency.events.some(e => e[1] === 330)));
  assert.ok(ctx.oscillators.some(o => o.frequency.events.some(e => e[1] === 495)), 'Union has a second voice');
  assert.ok(ctx.gains.some(g => g.gain.events.some(e => e[0] === 'exponential' && e[2] === 11.6)), 'Awakening has a long decay');
});

test('Boss intro preserves the legacy slam synchronous shared-RNG budget', () => {
  let legacyCalls = 0;
  const legacy = loadAudio({ random: () => { legacyCalls++; return 0.5; } });
  legacy.Sfx.slam();

  let bossCalls = 0;
  const boss = loadAudio({ random: () => { bossCalls++; return 0.5; } });
  boss.Sfx.bossIntro();

  assert.equal(bossCalls, legacyCalls);
  assert.equal(bossCalls, 220, 'both paths initialize the same 220-sample noise buffer synchronously');
});

test('Music keeps menu idle behind an explicit interaction unlock and smooths run/pause/end envelopes', () => {
  const env = loadAudio();
  assert.equal(env.Music.startMenuIdle(), false, 'autoplay must not start menu music');
  assert.equal(env.Music.unlockMenu(), true);
  assert.equal(env.intervals.size, 1);

  const music = env.Sfx._layer('music');
  assert.equal(env.Music.pause(), true);
  assert.ok(music.gain.events.some(e => e[0] === 'linear' && e[1] === 0.3 && e[2] === 10.18));
  assert.equal(env.Music.resume(), true);
  assert.ok(music.gain.events.some(e => e[0] === 'linear' && e[1] === 1 && e[2] === 10.18));

  assert.equal(env.Music.startRun(), true);
  assert.ok(music.gain.events.some(e => e[0] === 'linear' && e[1] === 1 && e[2] === 10.8), 'startRun fades in over 0.8 seconds');
  assert.equal(env.Music.fadeOut(0.4), true);
  assert.equal(env.intervals.size, 1, 'fadeOut keeps scheduling under the falling gain envelope');
  assert.ok(music.gain.events.some(e => e[0] === 'linear' && e[1] === 0 && e[2] === 10.4));
  env.flushTimeouts();
  assert.equal(env.intervals.size, 0, 'fadeOut stops scheduling after the envelope completes');
  env.Music.stop();
});

test('all new APIs are safe without AudioContext and on repeated calls', () => {
  const env = loadAudio({ audioContext: null });
  assert.doesNotThrow(() => {
    env.Sfx.bossIntro();
    env.Sfx.union();
    env.Sfx.awaken();
    env.Music.unlockMenu();
    env.Music.startMenuIdle();
    env.Music.startRun();
    env.Music.pause();
    env.Music.resume();
    env.Music.fadeOut();
    env.Music.stop();
  });
  assert.equal(env.Music.startRun(), false);
});
