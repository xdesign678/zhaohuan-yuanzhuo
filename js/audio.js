// 轻量 WebAudio 合成音效，无需任何音频文件
// P6.4：分层混音（打击/拾取/UI/音乐），每层独立限声防爆音，关键时刻音乐 duck
// P5 音频随机只走模块私有 PRNG，不能扰动玩法共用的 Math.random 序列。
let audioPrngState = 0x6d2b79f5;
function audioRandom() {
  let t = audioPrngState += 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

const Sfx = (() => {
  let ac = null;
  // 存储不可用（隐私模式/禁用 Cookie）时按未静音处理，不能让音频模块整个崩掉
  let muted = false;
  try { muted = localStorage.getItem('ss_muted') === '1'; } catch (e) {}
  const last = {};
  // 分层 gain 节点与每层当前发声数（BALANCE 在 data.js 加载后才可用，全部惰性读取）
  const layers = {};   // { hit, pickup, ui, music, ambient } -> GainNode
  const voices = { hit: 0, pickup: 0, ui: 0, music: 0, ambient: 0 };

  function audioCfg() {
    return (typeof BALANCE !== 'undefined' && BALANCE.p6 && BALANCE.p6.audio) ? BALANCE.p6.audio : null;
  }

  function ensure() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  // P6.4：全局主增益，静音时立即拉 0，让已排程的尾音即刻消失
  let master = null;
  function masterNode() {
    const ctx = ensure();
    if (!ctx) return null;
    if (!master) {
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 1;
      master.connect(ctx.destination);
    }
    return master;
  }

  function layerNode(name) {
    const ctx = ensure();
    if (!ctx) return null;
    if (!layers[name]) {
      const g = ctx.createGain();
      const cfg = audioCfg();
      g.gain.value = cfg && cfg.layerVol[name] !== undefined ? cfg.layerVol[name] : 1;
      g.connect(masterNode() || ctx.destination);
      layers[name] = g;
    }
    return layers[name];
  }

  function tone(freq, dur, type = 'square', vol = 0.12, slide = 0, layer = 'ui') {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    // 每层限声：超出上限直接丢弃，防止同帧大量音效叠加爆音
    const cfg = audioCfg();
    const cap = cfg && cfg.maxVoices[layer];
    if (cap && voices[layer] >= cap) return;
    voices[layer]++;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    const dest = layerNode(layer) || ctx.destination;
    o.connect(g); g.connect(dest);
    o.onended = () => { voices[layer] = Math.max(0, voices[layer] - 1); };
    o.start(); o.stop(ctx.currentTime + dur);
  }

  function throttled(key, ms, fn) {
    const now = performance.now();
    if (last[key] && now - last[key] < ms) return;
    last[key] = now;
    fn();
  }

  // 打击感：噪声冲击层（拳拳到肉的"沙"声），配合音高随机去除机枪式单调感
  let noiseBuf = null;
  function noiseBuffer(ctx) {
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.22), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function noise(dur, vol, filterFreq, layer = 'hit', filterType = 'bandpass') {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const cfg = audioCfg();
    const cap = cfg && cfg.maxVoices[layer];
    if (cap && voices[layer] >= cap) return;
    voices[layer]++;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = filterFreq;
    f.Q.value = 0.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(layerNode(layer) || ctx.destination);
    s.onended = () => { voices[layer] = Math.max(0, voices[layer] - 1); };
    s.start(); s.stop(ctx.currentTime + dur);
  }

  // 音高随机 ±12%
  const jitter = () => 0.88 + Math.random() * 0.24;

  // P5-3：新命中族使用独立噪声缓存，生成与变体选择都不消耗共享 RNG。
  let impactNoiseBuf = null;
  function impactNoiseBuffer(ctx) {
    if (!impactNoiseBuf) {
      impactNoiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.22), ctx.sampleRate);
      const d = impactNoiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = audioRandom() * 2 - 1;
    }
    return impactNoiseBuf;
  }

  function impactNoise(dur, vol, filterFreq, filterType, q = 0.8) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const cfg = audioCfg();
    const cap = cfg && cfg.maxVoices.hit;
    if (cap && voices.hit >= cap) return;
    voices.hit++;
    const s = ctx.createBufferSource();
    s.buffer = impactNoiseBuffer(ctx);
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.value = filterFreq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    s.connect(f); f.connect(g); g.connect(layerNode('hit') || ctx.destination);
    s.onended = () => { voices.hit = Math.max(0, voices.hit - 1); };
    s.start(); s.stop(ctx.currentTime + dur);
  }

  const IMPACT_WEIGHTS = Object.freeze({
    light:  Object.freeze({ freq: 1.08, dur: 0.055, vol: 0.065, noiseDur: 0.045, noiseVol: 0.055, sub: 0 }),
    medium: Object.freeze({ freq: 0.94, dur: 0.085, vol: 0.09,  noiseDur: 0.075, noiseVol: 0.08,  sub: 78 }),
    heavy:  Object.freeze({ freq: 0.78, dur: 0.13,  vol: 0.13,  noiseDur: 0.12,  noiseVol: 0.12,  sub: 58 }),
  });
  const IMPACT_FAMILIES = Object.freeze({
    slash: Object.freeze({ freq: 180, type: 'triangle', slide: -105, filter: 'highpass', filterFreq: 1850,
      variants: Object.freeze([{ pitch: 0.96, filter: 0.86, q: 0.65 }, { pitch: 1, filter: 1.08, q: 0.9 }, { pitch: 1.04, filter: 1.22, q: 1.15 }]) }),
    pierce: Object.freeze({ freq: 310, type: 'sawtooth', slide: -190, filter: 'highpass', filterFreq: 2850,
      variants: Object.freeze([{ pitch: 0.96, filter: 0.95, q: 1.25 }, { pitch: 1, filter: 1.12, q: 1.6 }, { pitch: 1.04, filter: 1.28, q: 1.9 }]) }),
    blunt: Object.freeze({ freq: 135, type: 'triangle', slide: -58, filter: 'lowpass', filterFreq: 720,
      variants: Object.freeze([{ pitch: 0.96, filter: 0.78, q: 0.55 }, { pitch: 1, filter: 1, q: 0.7 }, { pitch: 1.04, filter: 1.18, q: 0.85 }]) }),
    magic: Object.freeze({ freq: 245, type: 'sine', slide: 95, filter: 'bandpass', filterFreq: 1320,
      variants: Object.freeze([{ pitch: 0.96, filter: 0.84, q: 1.5 }, { pitch: 1, filter: 1.05, q: 2.1 }, { pitch: 1.04, filter: 1.24, q: 2.6 }]) }),
  });

  function playImpact(familyName, weightName, critical, preserveLegacyBudget = false, legacyNoise = false) {
    const family = IMPACT_FAMILIES[familyName] || IMPACT_FAMILIES.blunt;
    const weight = IMPACT_WEIGHTS[critical ? 'heavy' : weightName] || IMPACT_WEIGHTS.light;
    if (preserveLegacyBudget) jitter();
    const variant = family.variants[Math.floor(audioRandom() * family.variants.length)];
    const pitch = (0.96 + audioRandom() * 0.08) * variant.pitch;
    const criticalMul = critical ? 1.18 : 1;
    if (critical) duck();
    tone(family.freq * weight.freq * pitch, weight.dur, family.type, weight.vol * criticalMul,
      family.slide * weight.freq, 'hit');
    if (weight.sub) tone(weight.sub * pitch, weight.dur * 1.18, 'sine', weight.vol * 0.72 * criticalMul, -22, 'hit');
    if (weight === IMPACT_WEIGHTS.heavy) {
      tone(family.freq * 0.52 * pitch, weight.dur * 0.82, familyName === 'magic' ? 'sine' : 'square',
        weight.vol * 0.48 * criticalMul, -35, 'hit');
    }
    if (critical) tone(46 * pitch, 0.17, 'sine', 0.11, -14, 'hit');
    const playNoise = legacyNoise
      ? (dur, vol, freq, type) => noise(dur, vol, freq, 'hit', type)
      : impactNoise;
    playNoise(weight.noiseDur, weight.noiseVol * criticalMul,
      family.filterFreq * variant.filter * pitch, family.filter, variant.q);
  }

  function reserveVoice(layer) {
    const cfg = audioCfg();
    const cap = cfg && cfg.maxVoices[layer];
    if (cap && voices[layer] >= cap) return null;
    voices[layer] = (voices[layer] || 0) + 1;
    let released = false;
    return () => {
      if (released) return;
      released = true;
      voices[layer] = Math.max(0, (voices[layer] || 0) - 1);
    };
  }

  // P6.4：关键时刻音乐 duck（压低音乐层，随后平滑恢复）
  function duckLayer(ctx, name, node) {
    if (!node) return;
    const cfg = audioCfg();
    const D = cfg ? cfg.duck : { amount: 0.30, attack: 0.04, hold: 0.35, release: 0.60 };
    const base = (cfg && cfg.layerVol[name] !== undefined) ? cfg.layerVol[name] : 1;
    const t = ctx.currentTime;
    if (node.gain.cancelAndHoldAtTime) {
      node.gain.cancelAndHoldAtTime(t);
    } else {
      node.gain.cancelScheduledValues(t);
      node.gain.setValueAtTime(node.gain.value, t);
    }
    node.gain.linearRampToValueAtTime(base * D.amount, t + D.attack);
    node.gain.setValueAtTime(base * D.amount, t + D.attack + D.hold);
    node.gain.linearRampToValueAtTime(base, t + D.attack + D.hold + D.release);
  }

  function duck() {
    const ctx = ensure();
    if (!ctx) return;
    const ml = layerNode('music');
    // cancelAndHoldAtTime 保持当前包络值续接，避免连发 duck 时音量跳变。
    duckLayer(ctx, 'music', ml);
    duckLayer(ctx, 'ambient', layers.ambient);
  }

  function uiConfirm() {
    tone(520, 0.055, 'triangle', 0.035, 70, 'ui');
  }

  return {
    _ctx: ensure,
    _layer: layerNode,
    _reserveVoice: reserveVoice,
    duck,
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      try { localStorage.setItem('ss_muted', muted ? '1' : '0'); } catch (e) { /* 存储不可用时静音仅本次会话有效 */ }
      const m = masterNode();
      if (m) {
        const t = ac.currentTime;
        m.gain.cancelScheduledValues(t);
        m.gain.setValueAtTime(muted ? 0 : 1, t);
      }
      return muted;
    },
    click() { uiConfirm(); },
    confirm() { uiConfirm(); },
    hover() { throttled('ui-hover', 35, () => tone(390, 0.035, 'sine', 0.014, 28, 'ui')); },
    back() { tone(360, 0.07, 'triangle', 0.028, -95, 'ui'); },
    page() { tone(455, 0.045, 'sine', 0.022, 85, 'ui'); },
    pickup() { throttled('pk', 60, () => tone(880, 0.07, 'sine', 0.09, 300, 'pickup')); },
    impact(family = 'blunt', weight = 'light', critical = false) {
      playImpact(family, weight, critical);
    },
    hit(family = 'slash', weight = 'light') {
      throttled('ht', 45, () => {
        // 保留旧 hit 的一次 jitter 与首次 noiseBuffer 初始化预算；变体本身只走私有 PRNG。
        playImpact(family, weight, false, true, true);
      });
    },
    // 暴击/重击：更低的砸击 + 更厚的噪声层
    hitHeavy(family = 'blunt') {
      // 与旧 API 一样只同步消耗一次 jitter；首次噪声缓存预算也保持不变。
      playImpact(family, 'heavy', true, true, true);
    },
    shoot() { throttled('sh', 80, () => { const j = jitter(); tone(420 * j, 0.07, 'triangle', 0.07, -180, 'hit'); noise(0.03, 0.04, 2400 * j, 'hit', 'highpass'); }); },
    arrow() { throttled('ar', 70, () => { const j = jitter(); tone(540 * j, 0.11, 'sawtooth', 0.06, -300, 'hit'); noise(0.05, 0.035, 3000 * j, 'hit', 'highpass'); }); },
    arrowhit() { throttled('ah', 45, () => playImpact('pierce', 'light', false, true, true)); },
    fuse() { throttled('fz', 90, () => { tone(300, 0.18, 'square', 0.06, 260, 'hit'); setTimeout(() => tone(520, 0.1, 'square', 0.05, 200, 'hit'), 120); }); },
    splat() { throttled('sp', 55, () => playImpact('blunt', 'medium', false, true, true)); },
    zap() { throttled('zp', 120, () => playImpact('magic', 'light', false)); },
    hurt() { throttled('hr', 200, () => { tone(110, 0.18, 'sawtooth', 0.15, -50, 'hit'); noise(0.12, 0.12, 420, 'hit', 'lowpass'); }); },
    heal() { throttled('he', 400, () => tone(520, 0.15, 'sine', 0.08, 200, 'pickup')); },
    levelup() {
      duck();
      tone(523, 0.09, 'square', 0.1);
      setTimeout(() => tone(659, 0.09, 'square', 0.1), 90);
      setTimeout(() => tone(784, 0.14, 'square', 0.1), 180);
    },
    grow() {
      throttled('gw', 150, () => {
        tone(620, 0.07, 'square', 0.08);
        setTimeout(() => tone(930, 0.1, 'square', 0.08), 70);
      });
    },
    evolve() {
      duck();
      tone(392, 0.12, 'square', 0.12);
      setTimeout(() => tone(523, 0.12, 'square', 0.12), 110);
      setTimeout(() => tone(659, 0.12, 'square', 0.12), 220);
      setTimeout(() => tone(1047, 0.3, 'square', 0.12), 330);
    },
    // P4-3：Boss 登场，不谐和低音 + 三次鼓点，沿用 hit 层限声。
    bossIntro() {
      duck();
      // 固定音高：原 boss slam 不消耗 jitter，表现升级不得改变共享 RNG 序列。
      tone(58, 0.42, 'sawtooth', 0.18, -18, 'hit');
      tone(83, 0.28, 'square', 0.08, -22, 'hit');
      // 第一鼓保持与旧 slam 相同的同步 noiseBuffer 初始化时机；后两鼓只复用缓存。
      tone(52, 0.12, 'sine', 0.12, -12, 'hit');
      noise(0.08, 0.1, 260, 'hit', 'lowpass');
      setTimeout(() => { tone(52, 0.12, 'sine', 0.12, -12, 'hit'); noise(0.08, 0.1, 260, 'hit', 'lowpass'); }, 180);
      setTimeout(() => { tone(66, 0.12, 'sine', 0.16, -12, 'hit'); noise(0.12, 0.15, 260, 'hit', 'lowpass'); }, 390);
    },
    // P4-4：合体是两个同时发声的声部，最后以双声部和弦收束。
    union() {
      duck();
      tone(330, 0.26, 'sine', 0.1, 35, 'ui');
      tone(495, 0.26, 'triangle', 0.08, 45, 'ui');
      setTimeout(() => {
        tone(440, 0.42, 'sine', 0.11, 25, 'ui');
        tone(660, 0.42, 'triangle', 0.09, 35, 'ui');
      }, 260);
    },
    // P4-4：觉醒用正弦钟声与长衰减泛音，避免与进化/合体混淆。
    awaken() {
      duck();
      tone(220, 1.6, 'sine', 0.14, 18, 'ui');
      setTimeout(() => tone(440, 1.3, 'sine', 0.08, 12, 'ui'), 80);
      setTimeout(() => tone(660, 0.95, 'sine', 0.05, 8, 'ui'), 160);
    },
    win() {
      duck();
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'square', 0.12), i * 140));
    },
    lose() {
      duck();
      [330, 277, 220, 165].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sawtooth', 0.1), i * 180));
    },
    coin() { throttled('cn', 70, () => tone(1320, 0.08, 'sine', 0.09, 500, 'pickup')); },
    slam() { throttled('sl', 200, () => { tone(70, 0.22, 'sawtooth', 0.16, -30, 'hit'); noise(0.16, 0.15, 240, 'hit', 'lowpass'); }); },
    boom() { duck(); tone(60, 0.45, 'sawtooth', 0.2, -40, 'hit'); tone(220, 0.3, 'square', 0.1, -180, 'hit'); noise(0.3, 0.18, 300, 'hit', 'lowpass'); },
    chest() {
      duck();
      [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.1), i * 90));
    },
  };
})();

// ===================== 背景音乐（芯片音合成循环） =====================
// P6.4：每关主题变奏（移调/BPM/波形，按 BALANCE.p6.audio.variations 配置）
const Music = (() => {
  let timer = null, nextT = 0, step = 0;
  let mode = 'run'; // run | menu
  let menuUnlocked = false;
  let fadeTimer = null;
  let spb = 60 / 132 / 2; // 八分音符时长，start 时按关卡 BPM 重算
  let transpose = 0, leadType = 'triangle', bassType = 'square';
  // A 小调：低音线 + 旋律（midi 音高，0 = 休止）
  const bass = [45, 45, 41, 41, 43, 43, 40, 40];
  const lead = [
    69, 0, 72, 0, 76, 0, 72, 74, 0, 71, 0, 69, 67, 0, 71, 0,
    69, 0, 72, 76, 0, 79, 76, 74, 0, 72, 71, 72, 74, 0, 0, 0,
  ];
  const menuLead = [69, 0, 72, 0, 76, 0, 72, 0, 69, 0, 67, 0, 69, 0, 0, 0];
  const freq = m => 440 * Math.pow(2, (m - 69) / 12);
  let runStageKey = null;
  let ambientTimer = null;
  let ambientActive = false;
  let ambientStageKey = null;
  let ambientWind = null;
  let ambientNoiseBuf = null;
  const ambientSources = new Set();

  function audioConfig() {
    return (typeof BALANCE !== 'undefined' && BALANCE.p6 && BALANCE.p6.audio) ? BALANCE.p6.audio : null;
  }

  function resolveRunStage(stageKey) {
    if (typeof stageKey === 'string' && stageKey) return stageKey;
    return (typeof G !== 'undefined' && G && typeof G.stageKey === 'string') ? G.stageKey : null;
  }

  function ambientEligible(stageKey) {
    if (mode !== 'run' || stageKey !== 'graveyard') return false;
    const root = typeof document !== 'undefined' ? document.documentElement : null;
    return !!(root && root.dataset
      && root.dataset.artMode === 'illustrated'
      && root.dataset.artState === 'ready');
  }

  function ambientBuffer(ctx) {
    if (!ambientNoiseBuf) {
      ambientNoiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 2), ctx.sampleRate);
      const data = ambientNoiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = audioRandom() * 2 - 1;
    }
    return ambientNoiseBuf;
  }

  function trackAmbientSource(source) {
    const releaseVoice = Sfx._reserveVoice('ambient');
    if (!releaseVoice) return null;
    const record = { source, released: false, release: null };
    record.release = () => {
      if (record.released) return;
      record.released = true;
      ambientSources.delete(record);
      if (ambientWind === record) ambientWind = null;
      releaseVoice();
    };
    source.onended = record.release;
    ambientSources.add(record);
    return record;
  }

  function stopAmbientSource(record) {
    if (!record || record.released) return;
    try { record.source.stop(); } catch (_) {}
    record.release();
  }

  function startWind(ctx) {
    if (ambientWind && !ambientWind.released) return true;
    const source = ctx.createBufferSource();
    const record = trackAmbientSource(source);
    if (!record) return false;
    source.buffer = ambientBuffer(ctx);
    source.loop = true;
    const high = ctx.createBiquadFilter();
    high.type = 'highpass';
    high.frequency.value = 85;
    high.Q.value = 0.35;
    const low = ctx.createBiquadFilter();
    low.type = 'lowpass';
    low.frequency.value = 620;
    low.Q.value = 0.45;
    const gain = ctx.createGain();
    const cfg = audioConfig();
    const windVol = cfg && cfg.ambient && Number.isFinite(cfg.ambient.windVol) ? cfg.ambient.windVol : 0.032;
    gain.gain.setValueAtTime(windVol, ctx.currentTime);
    source.connect(high); high.connect(low); low.connect(gain);
    gain.connect(Sfx._layer('ambient') || ctx.destination);
    ambientWind = record;
    source.start(ctx.currentTime);
    return true;
  }

  function ambientOscillator(ctx, start, startFreq, endFreq, duration, type, volume) {
    if (Sfx.muted) return false;
    const oscillator = ctx.createOscillator();
    const record = trackAmbientSource(oscillator);
    if (!record) return false;
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(startFreq, start);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain); gain.connect(Sfx._layer('ambient') || ctx.destination);
    oscillator.start(start); oscillator.stop(start + duration + 0.01);
    return true;
  }

  function playCrow(ctx) {
    const t = ctx.currentTime;
    const shift = 0.92 + audioRandom() * 0.16;
    ambientOscillator(ctx, t, 410 * shift, 185 * shift, 0.24, 'sawtooth', 0.018);
    ambientOscillator(ctx, t + 0.31, 350 * shift, 160 * shift, 0.2, 'sawtooth', 0.014);
  }

  function playWhisper(ctx) {
    if (Sfx.muted) return;
    const source = ctx.createBufferSource();
    const record = trackAmbientSource(source);
    if (!record) return;
    source.buffer = ambientBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 520 + audioRandom() * 240;
    filter.Q.value = 3.2;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.012, t + 0.28);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.35);
    source.connect(filter); filter.connect(gain); gain.connect(Sfx._layer('ambient') || ctx.destination);
    source.start(t); source.stop(t + 1.36);
  }

  function scheduleAmbientAccent() {
    if (!ambientActive || ambientTimer) return;
    const cfg = audioConfig();
    const minDelay = cfg && cfg.ambient && Number.isFinite(cfg.ambient.minDelay) ? cfg.ambient.minDelay : 30000;
    const maxDelay = cfg && cfg.ambient && Number.isFinite(cfg.ambient.maxDelay) ? cfg.ambient.maxDelay : 90000;
    const delay = minDelay + audioRandom() * Math.max(0, maxDelay - minDelay);
    ambientTimer = setTimeout(() => {
      ambientTimer = null;
      if (!ambientActive || !ambientEligible(ambientStageKey)) {
        stopAmbient();
        return;
      }
      const ctx = Sfx._ctx();
      if (ctx) {
        if (audioRandom() < 0.5) playCrow(ctx);
        else playWhisper(ctx);
      }
      scheduleAmbientAccent();
    }, delay);
  }

  function startAmbient(stageKey) {
    if (!ambientEligible(stageKey)) {
      stopAmbient();
      return false;
    }
    if (ambientActive && ambientStageKey === stageKey && ambientWind && !ambientWind.released) {
      scheduleAmbientAccent();
      return true;
    }
    stopAmbient();
    const ctx = Sfx._ctx();
    if (!ctx) return false;
    ambientActive = true;
    ambientStageKey = stageKey;
    if (!startWind(ctx)) {
      ambientActive = false;
      ambientStageKey = null;
      return false;
    }
    scheduleAmbientAccent();
    return true;
  }

  function stopAmbient() {
    ambientActive = false;
    ambientStageKey = null;
    if (ambientTimer) {
      clearTimeout(ambientTimer);
      ambientTimer = null;
    }
    for (const record of Array.from(ambientSources)) stopAmbientSource(record);
    ambientWind = null;
  }

  function applyVariation() {
    const cfg = (typeof BALANCE !== 'undefined' && BALANCE.p6 && BALANCE.p6.audio) ? BALANCE.p6.audio : null;
    const key = (typeof G !== 'undefined' && G.stageKey) ? G.stageKey : 'graveyard';
    const v = cfg && cfg.variations && (cfg.variations[key] || cfg.variations.graveyard);
    transpose = v ? v.transpose : 0;
    leadType = v ? v.lead : 'triangle';
    bassType = v ? v.bass : 'square';
    spb = 60 / (v ? v.bpm : 132) / 2;
  }

  function baseVolume() {
    const cfg = (typeof BALANCE !== 'undefined' && BALANCE.p6 && BALANCE.p6.audio) ? BALANCE.p6.audio : null;
    return cfg && cfg.layerVol && cfg.layerVol.music !== undefined ? cfg.layerVol.music : 1;
  }

  function rampMusic(ratio, duration, fromRatio = null) {
    const ctx = Sfx._ctx();
    if (!ctx) return false;
    const ml = Sfx._layer('music');
    if (!ml) return false;
    const t = ctx.currentTime;
    const target = baseVolume() * Math.max(0, Math.min(1, ratio));
    if (Number.isFinite(fromRatio)) {
      ml.gain.cancelScheduledValues(t);
      ml.gain.setValueAtTime(baseVolume() * Math.max(0, Math.min(1, fromRatio)), t);
    } else if (ml.gain.cancelAndHoldAtTime) {
      ml.gain.cancelAndHoldAtTime(t);
    } else {
      ml.gain.cancelScheduledValues(t);
      ml.gain.setValueAtTime(ml.gain.value, t);
    }
    if (duration > 0) ml.gain.linearRampToValueAtTime(target, t + duration);
    else ml.gain.setValueAtTime(target, t);
    return true;
  }

  function clearFadeTimer() {
    if (fadeTimer) {
      clearTimeout(fadeTimer);
      fadeTimer = null;
    }
  }

  function startInternal(nextMode, fadeIn) {
    const ctx = Sfx._ctx();
    if (!ctx) return false;
    clearFadeTimer();
    const previousMode = mode;
    const wasRunning = !!timer;
    mode = nextMode;
    applyVariation();
    step = 0;
    nextT = ctx.currentTime + 0.05;
    const fromRatio = fadeIn > 0
      ? (!wasRunning ? 0 : (previousMode === 'menu' && nextMode === 'run' ? 0.34 : null))
      : null;
    rampMusic(1, fadeIn, fromRatio);
    if (!timer) timer = setInterval(sched, 60);
    // 排程首个音符，保证 startRun 不要等一个 interval 才开始有声。
    sched();
    return true;
  }

  function note(ctx, t, f, type, vol, dur) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const dest = (Sfx._layer && Sfx._layer('music')) || ctx.destination;
    o.connect(g); g.connect(dest);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function sched() {
    const ctx = Sfx._ctx();
    if (!ctx) return;
    // 运行中素材若从 ready 退回 failed/pixel，ambient 最迟一个 60ms 调度周期内停止。
    if (ambientActive && !ambientEligible(ambientStageKey)) stopAmbient();
    const idle = mode === 'menu';
    const level = idle ? 0.34 : 1;
    const pattern = idle ? menuLead : lead;
    while (nextT < ctx.currentTime + 0.18) {
      if (!Sfx.muted) {
        if (!idle && step % 2 === 0) note(ctx, nextT, freq(bass[(step / 2) % bass.length] + transpose), bassType, 0.035 * level, spb * 1.8);
        const m = pattern[step % pattern.length];
        if (m) note(ctx, nextT, freq(m + transpose), leadType, 0.05 * level, spb * 0.95);
      }
      nextT += spb;
      step++;
    }
  }

  return {
    start() {
      runStageKey = null;
      stopAmbient();
      return startInternal('run', 0);
    },
    // P4-5：菜单 BGM 只允许在明确的首次用户交互后解锁。
    unlockMenu() {
      runStageKey = null;
      stopAmbient();
      menuUnlocked = true;
      return startInternal('menu', 0.35);
    },
    startMenuIdle() {
      runStageKey = null;
      stopAmbient();
      if (!menuUnlocked) return false;
      return startInternal('menu', 0.35);
    },
    // P4-5：开局立即排程 BGM，并在 0.8 秒内淡入。
    startRun(stageKey) {
      runStageKey = resolveRunStage(stageKey);
      const started = startInternal('run', 0.8);
      if (started) startAmbient(runStageKey);
      else stopAmbient();
      return started;
    },
    // P4-5：暂停只压低音乐层，不能停止排程；恢复时平滑回到基准音量。
    pause() {
      stopAmbient();
      return rampMusic(0.3, 0.18);
    },
    resume() {
      const resumed = !timer ? startInternal('run', 0.18) : rampMusic(1, 0.18);
      if (resumed) startAmbient(runStageKey);
      return resumed;
    },
    // P4-2/P4-5：结束时停止后续排程，但让已排程尾音完成淡出。
    fadeOut(duration = 0.8) {
      stopAmbient();
      const ctx = Sfx._ctx();
      if (!ctx) return false;
      clearFadeTimer();
      rampMusic(0, Math.max(0, duration));
      if (duration > 0) {
        fadeTimer = setTimeout(() => {
          if (timer) { clearInterval(timer); timer = null; }
          fadeTimer = null;
        }, duration * 1000 + 20);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
      return true;
    },
    stop() {
      runStageKey = null;
      stopAmbient();
      clearFadeTimer();
      if (timer) { clearInterval(timer); timer = null; }
    },
  };
})();
