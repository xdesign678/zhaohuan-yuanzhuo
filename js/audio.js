// 轻量 WebAudio 合成音效，无需任何音频文件
// P6.4：分层混音（打击/拾取/UI/音乐），每层独立限声防爆音，关键时刻音乐 duck
const Sfx = (() => {
  let ac = null;
  let muted = localStorage.getItem('ss_muted') === '1';
  const last = {};
  // 分层 gain 节点与每层当前发声数（BALANCE 在 data.js 加载后才可用，全部惰性读取）
  const layers = {};   // { hit, pickup, ui, music } -> GainNode
  const voices = { hit: 0, pickup: 0, ui: 0, music: 0 };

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

  // P6.4：关键时刻音乐 duck（压低音乐层，随后平滑恢复）
  function duck() {
    const ctx = ensure();
    if (!ctx) return;
    const cfg = audioCfg();
    const D = cfg ? cfg.duck : { amount: 0.30, attack: 0.04, hold: 0.35, release: 0.60 };
    const ml = layerNode('music');
    if (!ml) return;
    const base = (cfg && cfg.layerVol.music !== undefined) ? cfg.layerVol.music : 1;
    const t = ctx.currentTime;
    // cancelAndHoldAtTime 保持当前包络值续接，避免连发 duck 时音量跳变
    if (ml.gain.cancelAndHoldAtTime) {
      ml.gain.cancelAndHoldAtTime(t);
    } else {
      ml.gain.cancelScheduledValues(t);
      ml.gain.setValueAtTime(ml.gain.value, t);
    }
    ml.gain.linearRampToValueAtTime(base * D.amount, t + D.attack);
    ml.gain.setValueAtTime(base * D.amount, t + D.attack + D.hold);
    ml.gain.linearRampToValueAtTime(base, t + D.attack + D.hold + D.release);
  }

  return {
    _ctx: ensure,
    _layer: layerNode,
    duck,
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      localStorage.setItem('ss_muted', muted ? '1' : '0');
      const m = masterNode();
      if (m) {
        const t = ac.currentTime;
        m.gain.cancelScheduledValues(t);
        m.gain.setValueAtTime(muted ? 0 : 1, t);
      }
      return muted;
    },
    click() { tone(660, 0.06, 'square', 0.08, 0, 'ui'); },
    pickup() { throttled('pk', 60, () => tone(880, 0.07, 'sine', 0.09, 300, 'pickup')); },
    hit() {
      throttled('ht', 45, () => {
        const j = jitter();
        tone(150 * j, 0.07, 'triangle', 0.1, -70, 'hit');
        noise(0.045, 0.09, 1400 * j);
      });
    },
    // 暴击/重击：更低的砸击 + 更厚的噪声层
    hitHeavy() {
      const j = jitter();
      tone(85 * j, 0.13, 'sine', 0.17, -30, 'hit');
      tone(200 * j, 0.06, 'square', 0.07, -120, 'hit');
      noise(0.09, 0.14, 700 * j, 'hit', 'lowpass');
    },
    shoot() { throttled('sh', 80, () => { const j = jitter(); tone(420 * j, 0.07, 'triangle', 0.07, -180, 'hit'); noise(0.03, 0.04, 2400 * j, 'hit', 'highpass'); }); },
    arrow() { throttled('ar', 70, () => { const j = jitter(); tone(540 * j, 0.11, 'sawtooth', 0.06, -300, 'hit'); noise(0.05, 0.035, 3000 * j, 'hit', 'highpass'); }); },
    arrowhit() { throttled('ah', 45, () => { const j = jitter(); tone(210 * j, 0.07, 'square', 0.07, -100, 'hit'); noise(0.04, 0.08, 1100 * j); }); },
    fuse() { throttled('fz', 90, () => { tone(300, 0.18, 'square', 0.06, 260, 'hit'); setTimeout(() => tone(520, 0.1, 'square', 0.05, 200, 'hit'), 120); }); },
    splat() { throttled('sp', 55, () => { const j = jitter(); tone(190 * j, 0.12, 'sawtooth', 0.08, -80, 'hit'); tone(90 * j, 0.1, 'sine', 0.07, -30, 'hit'); noise(0.07, 0.1, 500 * j, 'hit', 'lowpass'); }); },
    zap() { throttled('zp', 120, () => tone(1200, 0.12, 'sawtooth', 0.06, -900, 'hit')); },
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
      return startInternal('run', 0);
    },
    // P4-5：菜单 BGM 只允许在明确的首次用户交互后解锁。
    unlockMenu() {
      menuUnlocked = true;
      return startInternal('menu', 0.35);
    },
    startMenuIdle() {
      if (!menuUnlocked) return false;
      return startInternal('menu', 0.35);
    },
    // P4-5：开局立即排程 BGM，并在 0.8 秒内淡入。
    startRun() {
      return startInternal('run', 0.8);
    },
    // P4-5：暂停只压低音乐层，不能停止排程；恢复时平滑回到基准音量。
    pause() {
      return rampMusic(0.3, 0.18);
    },
    resume() {
      if (!timer) return startInternal('run', 0.18);
      return rampMusic(1, 0.18);
    },
    // P4-2/P4-5：结束时停止后续排程，但让已排程尾音完成淡出。
    fadeOut(duration = 0.8) {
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
      clearFadeTimer();
      if (timer) { clearInterval(timer); timer = null; }
    },
  };
})();
