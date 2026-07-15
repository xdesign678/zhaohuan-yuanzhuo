import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const AUDIO_SOURCE = fs.readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');
const UI_SOURCE = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');
const DATA_SOURCE = fs.readFileSync(new URL('../js/data.js', import.meta.url), 'utf8');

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
    this.destination = { kind: 'destination' };
    this.gains = [];
    this.oscillators = [];
    this.buffers = [];
    this.sources = [];
    this.filters = [];
  }
  resume() { this.state = 'running'; return Promise.resolve(); }
  createGain() {
    const node = {
      gain: new FakeParam(1),
      connections: [],
      connect(target) { this.connections.push(target); },
    };
    this.gains.push(node);
    return node;
  }
  createOscillator() {
    const node = {
      type: '',
      frequency: new FakeParam(),
      connections: [],
      starts: [],
      stops: [],
      onended: null,
      connect(target) { this.connections.push(target); },
      start(time) { this.starts.push(time); },
      stop(time) { this.stops.push(time); },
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
    const node = {
      buffer: null,
      loop: false,
      connections: [],
      starts: [],
      stops: [],
      onended: null,
      connect(target) { this.connections.push(target); },
      start(time) { this.starts.push(time); },
      stop(time) { this.stops.push(time); },
    };
    this.sources.push(node);
    return node;
  }
  createBiquadFilter() {
    const node = {
      type: '',
      frequency: new FakeParam(),
      Q: new FakeParam(),
      connections: [],
      connect(target) { this.connections.push(target); },
    };
    this.filters.push(node);
    return node;
  }
}

function loadAudio({
  audioContext = FakeAudioContext,
  random = Math.random,
  stageKey,
  artMode,
  artState,
} = {}) {
  const contexts = [];
  const WrappedAudioContext = audioContext && class extends audioContext {
    constructor() { super(); contexts.push(this); }
  };
  const timeouts = new Set();
  const intervals = new Set();
  const storage = new Map();
  let now = 1000;
  const context = {
    console,
    performance: { now: () => now },
    localStorage: {
      getItem: key => storage.get(key) || null,
      setItem: (key, value) => storage.set(key, value),
    },
    setTimeout: (fn, delay) => {
      const handle = { fn, delay, cleared: false };
      timeouts.add(handle);
      return handle;
    },
    clearTimeout: handle => {
      if (!handle) return;
      handle.cleared = true;
      timeouts.delete(handle);
    },
    setInterval: (fn, delay) => {
      const handle = { fn, delay };
      intervals.add(handle);
      return handle;
    },
    clearInterval: handle => intervals.delete(handle),
    Math: Object.assign(Object.create(Math), { random }),
    BALANCE: {
      p6: {
        audio: {
          layerVol: { hit: 1, pickup: 0.9, ui: 1, music: 1, ambient: 0.14 },
          maxVoices: { hit: 6, pickup: 4, ui: 5, ambient: 4 },
          duck: { amount: 0.3, attack: 0.04, hold: 0.35, release: 0.6 },
          ambient: { windVol: 0.032, minDelay: 30000, maxDelay: 90000 },
          variations: { graveyard: { transpose: 0, bpm: 132, lead: 'triangle', bass: 'square' } },
        },
      },
    },
    window: { AudioContext: WrappedAudioContext, webkitAudioContext: WrappedAudioContext },
  };
  if (stageKey !== undefined) context.G = { stageKey };
  if (artMode !== undefined || artState !== undefined) {
    context.document = { documentElement: { dataset: { artMode, artState } } };
  }
  vm.runInNewContext(`${AUDIO_SOURCE}\nthis.__audio = { Sfx, Music };`, context, { filename: 'audio.js' });
  return {
    ...context,
    ...context.__audio,
    contexts,
    intervals,
    timeouts,
    advance(ms) { now += ms; },
    runTimeout(handle) {
      if (!handle || handle.cleared) return;
      timeouts.delete(handle);
      handle.fn();
    },
  };
}

function releaseVoices(ctx) {
  for (const node of [...ctx.oscillators, ...ctx.sources]) {
    if (typeof node.onended === 'function') node.onended();
  }
}

function firstFrequency(ctx) {
  return ctx.oscillators[0].frequency.events.find(event => event[0] === 'set')[1];
}

test('P5 impact API exposes four families, three weights, three private variants, and a heavier critical layer', () => {
  const familySource = sourceBetween(AUDIO_SOURCE, 'const IMPACT_FAMILIES', 'function playImpact');
  for (const family of ['slash', 'pierce', 'blunt', 'magic']) {
    assert.match(familySource, new RegExp(`${family}: Object\\.freeze`));
  }
  assert.equal((familySource.match(/variants: Object\.freeze\(\[/g) || []).length, 4);
  assert.equal((familySource.match(/\{ pitch:/g) || []).length, 12, 'each family keeps three distinguishable variants');
  assert.match(AUDIO_SOURCE, /hit\(family = 'slash'/);
  assert.match(AUDIO_SOURCE, /arrowhit\(\)[\s\S]{0,100}playImpact\('pierce', 'light'/);
  assert.match(AUDIO_SOURCE, /splat\(\)[\s\S]{0,100}playImpact\('blunt', 'medium'/);
  assert.match(AUDIO_SOURCE, /zap\(\)[\s\S]{0,100}playImpact\('magic', 'light'/);

  const familyFrequencies = new Map();
  for (const family of ['slash', 'pierce', 'blunt', 'magic']) {
    const env = loadAudio();
    env.Sfx.impact(family, 'light');
    familyFrequencies.set(family, firstFrequency(env.contexts[0]));
  }
  assert.equal(new Set(familyFrequencies.values()).size, 4, 'family recipes have distinct runtime pitches');

  const voiceCounts = {};
  for (const weight of ['light', 'medium', 'heavy']) {
    const env = loadAudio();
    env.Sfx.impact('blunt', weight);
    const ctx = env.contexts[0];
    voiceCounts[weight] = ctx.oscillators.length + ctx.sources.length;
  }
  assert.ok(voiceCounts.light < voiceCounts.medium);
  assert.ok(voiceCounts.medium < voiceCounts.heavy, 'light/medium/heavy add audible layers');

  const normal = loadAudio();
  normal.Sfx.impact('slash', 'light');
  const normalPeak = Math.max(...normal.contexts[0].gains.flatMap(gain => gain.gain.events.filter(e => e[0] === 'set').map(e => e[1])));
  const critical = loadAudio();
  critical.Sfx.impact('slash', 'light', true);
  const criticalCtx = critical.contexts[0];
  const criticalPeak = Math.max(...criticalCtx.gains.flatMap(gain => gain.gain.events.filter(e => e[0] === 'set').map(e => e[1])));
  assert.ok(criticalCtx.oscillators.length > normal.contexts[0].oscillators.length);
  assert.ok(criticalPeak > normalPeak, 'critical is louder as well as more layered');
  const music = critical.Sfx._layer('music');
  assert.ok(music.gain.events.some(event => event[0] === 'linear' && event[1] === 0.3), 'critical ducks backing layers');
});

test('P5 hit voice cap holds and new impact/ambient randomness never consumes shared Math.random', () => {
  let sharedCalls = 0;
  const env = loadAudio({
    random: () => { sharedCalls++; return 0.5; },
    stageKey: 'graveyard',
    artMode: 'illustrated',
    artState: 'ready',
  });
  for (let i = 0; i < 10; i++) env.Sfx.impact('magic', 'heavy', true);
  const ctx = env.contexts[0];
  assert.ok(ctx.oscillators.length + ctx.sources.length <= 6, 'hit layer respects its six-voice cap');
  env.Music.startRun();
  assert.equal(sharedCalls, 0, 'private impact variants, wind, and ambient scheduling do not touch shared RNG');

  let hitCalls = 0;
  const legacyHit = loadAudio({ random: () => { hitCalls++; return 0.5; } });
  legacyHit.Sfx.hit();
  assert.equal(hitCalls, 221, 'legacy hit keeps one jitter plus the original 220-sample noise initialization');

  let heavyCalls = 0;
  const legacyHeavy = loadAudio({ random: () => { heavyCalls++; return 0.5; } });
  legacyHeavy.Sfx.hitHeavy();
  assert.equal(heavyCalls, 221, 'legacy heavy hit keeps its synchronous shared-RNG budget');

  for (const [api, expected] of [['arrowhit', 221], ['splat', 221], ['zap', 0]]) {
    let calls = 0;
    const mapped = loadAudio({ random: () => { calls++; return 0.5; } });
    mapped.Sfx[api]();
    assert.equal(calls, expected, `${api} family mapping does not increase its old shared-RNG budget`);
  }
});

test('P5 ambient starts from no-arg G.stageKey only for illustrated-ready graveyard and is idempotent', () => {
  const env = loadAudio({ stageKey: 'graveyard', artMode: 'illustrated', artState: 'ready' });
  assert.equal(env.Music.startRun(), true);
  const ctx = env.contexts[0];
  assert.equal(ctx.sources.filter(source => source.loop).length, 1, 'wind is one looping filtered-noise source');
  assert.equal(env.timeouts.size, 1);
  const firstAccent = [...env.timeouts][0];
  assert.ok(firstAccent.delay >= 30000 && firstAccent.delay <= 90000, 'accent is scheduled within 30-90 seconds');

  assert.equal(env.Music.startRun(), true);
  assert.equal(ctx.sources.filter(source => source.loop).length, 1, 'repeated startRun does not duplicate wind');
  assert.equal(env.timeouts.size, 1, 'repeated startRun keeps one accent timer');

  env.runTimeout([...env.timeouts][0]);
  assert.equal(env.timeouts.size, 1, 'accent reschedules exactly one timer');
  const nextAccent = [...env.timeouts][0];
  assert.ok(nextAccent.delay >= 30000 && nextAccent.delay <= 90000);

  env.document.documentElement.dataset.artState = 'failed';
  [...env.intervals][0].fn();
  assert.equal(env.timeouts.size, 0, 'music scheduler stops ambient promptly when art leaves ready');
  assert.equal(ctx.sources.find(source => source.loop).stops.length, 1);

  for (const [stage, mode, state] of [
    ['lava', 'illustrated', 'ready'],
    ['graveyard', 'pixel', 'pixel'],
    ['graveyard', 'illustrated', 'loading'],
  ]) {
    const blocked = loadAudio({ stageKey: stage, artMode: mode, artState: state });
    assert.equal(blocked.Music.startRun(), true, 'BGM remains safe when ambient is ineligible');
    assert.equal(blocked.contexts[0].sources.filter(source => source.loop).length, 0);
    assert.equal(blocked.timeouts.size, 0);
  }
});

test('P5 ambient pause/menu/end cleanup releases timers and voices without exhausting the cap', () => {
  const env = loadAudio({ stageKey: 'graveyard', artMode: 'illustrated', artState: 'ready' });
  for (let i = 0; i < 6; i++) {
    assert.equal(env.Music.startRun(), true);
    assert.equal(env.timeouts.size, 1);
    env.Music.stop();
    assert.equal(env.timeouts.size, 0);
    assert.equal(env.intervals.size, 0);
  }
  const ctx = env.contexts[0];
  assert.equal(ctx.sources.filter(source => source.loop).length, 6, 'each stopped wind releases its ambient voice slot');
  assert.ok(ctx.sources.filter(source => source.loop).every(source => source.stops.length === 1));

  env.Music.startRun();
  assert.equal(env.intervals.size, 1);
  assert.equal(env.Music.pause(), true);
  assert.equal(env.timeouts.size, 0, 'pause stops ambient while BGM scheduling remains alive');
  assert.equal(env.intervals.size, 1);
  assert.equal(env.Music.resume(), true);
  assert.equal(env.timeouts.size, 1);
  assert.equal(env.Music.startMenuIdle(), false, 'locked menu music remains autoplay-safe');
  assert.equal(env.timeouts.size, 0, 'menu transition still stops ambient before the unlock check');

  env.Music.startRun();
  assert.equal(env.Music.fadeOut(0.4), true);
  assert.equal([...env.timeouts].filter(handle => handle.delay >= 30000).length, 0, 'fadeOut removes ambient scheduling immediately');
  assert.equal([...env.timeouts].filter(handle => handle.delay === 420).length, 1, 'only the BGM fade completion timer remains');
});

test('P5 master mute immediately silences scheduled UI tails and ambient, and missing AudioContext is safe', () => {
  const env = loadAudio({ stageKey: 'graveyard', artMode: 'illustrated', artState: 'ready' });
  env.Music.startRun();
  env.Sfx.confirm();
  const ctx = env.contexts[0];
  const master = ctx.gains.find(gain => gain.connections.includes(ctx.destination));
  assert.ok(master, 'all layers share a master GainNode');
  assert.equal(env.Sfx.toggleMute(), true);
  assert.ok(master.gain.events.some(event => event[0] === 'set' && event[1] === 0), 'mute cuts already scheduled tails and the ambient loop at master');
  assert.equal(env.Sfx.toggleMute(), false);
  assert.ok(master.gain.events.some(event => event[0] === 'set' && event[1] === 1));

  const silent = loadAudio({ audioContext: null, stageKey: 'graveyard', artMode: 'illustrated', artState: 'ready' });
  assert.doesNotThrow(() => {
    silent.Sfx.impact('slash', 'heavy', true);
    silent.Sfx.hover();
    silent.Sfx.confirm();
    silent.Sfx.back();
    silent.Sfx.page();
    silent.Music.startRun();
    silent.Music.pause();
    silent.Music.resume();
    silent.Music.fadeOut();
    silent.Music.stop();
  });
  assert.equal(silent.Music.startRun(), false);
});

test('P5 UI sounds are distinct, click maps to one confirm voice, and wiring avoids delegated double fire', () => {
  const env = loadAudio();
  for (const api of ['hover', 'confirm', 'back', 'page']) assert.equal(typeof env.Sfx[api], 'function');
  env.Sfx.click();
  assert.equal(env.contexts[0].oscillators.length, 1, 'legacy click emits exactly one confirm voice');
  const clickFrequency = firstFrequency(env.contexts[0]);
  releaseVoices(env.contexts[0]);
  env.Sfx.confirm();
  assert.equal(env.contexts[0].oscillators.length, 2);
  const confirmFrequency = env.contexts[0].oscillators[1].frequency.events.find(event => event[0] === 'set')[1];
  assert.equal(clickFrequency, confirmFrequency, 'click is the compatibility mapping for confirm');

  const hoverWiring = sourceBetween(UI_SOURCE, 'function installUIAudioFeedback()', 'function setRitualClass');
  assert.match(hoverWiring, /addEventListener\('pointerover'/);
  assert.match(hoverWiring, /pointerType === 'touch'/);
  assert.match(hoverWiring, /relatedTarget/);
  assert.doesNotMatch(hoverWiring, /addEventListener\('click'/, 'no generic click delegation can double existing handlers');
  assert.match(UI_SOURCE, /function init\(\)[\s\S]*?installUIAudioFeedback\(\)/);
  assert.match(UI_SOURCE, /questTab = t\.id[\s\S]{0,60}refreshQuests\(\)/);
  assert.match(UI_SOURCE, /Sfx\.page\(\); questTab = t\.id/);
  assert.match(UI_SOURCE, /shopclose'[\s\S]{0,100}Sfx\.back\(\)/);
  assert.match(UI_SOURCE, /quitbtn'[\s\S]{0,100}Sfx\.back\(\)/);
  assert.match(UI_SOURCE, /const c = el\('button', 'card/);
  assert.match(UI_SOURCE, /c\.addEventListener\('click', \(\) => \{ Sfx\.click\(\)/, 'native button click preserves keyboard confirmation audio');
  assert.match(DATA_SOURCE, /ambient: 0\.14/);
  assert.match(DATA_SOURCE, /ambient: \{ windVol: 0\.032, minDelay: 30000, maxDelay: 90000 \}/);
});
