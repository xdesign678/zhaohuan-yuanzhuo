// 轻量 WebAudio 合成音效，无需任何音频文件
const Sfx = (() => {
  let ac = null;
  let muted = localStorage.getItem('ss_muted') === '1';
  const last = {};

  function ensure() {
    if (!ac) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ac = new AC();
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }

  function tone(freq, dur, type = 'square', vol = 0.12, slide = 0) {
    if (muted) return;
    const ctx = ensure();
    if (!ctx) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, ctx.currentTime);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), ctx.currentTime + dur);
    g.gain.setValueAtTime(vol, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(); o.stop(ctx.currentTime + dur);
  }

  function throttled(key, ms, fn) {
    const now = performance.now();
    if (last[key] && now - last[key] < ms) return;
    last[key] = now;
    fn();
  }

  return {
    _ctx: ensure,
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      localStorage.setItem('ss_muted', muted ? '1' : '0');
      return muted;
    },
    click() { tone(660, 0.06, 'square', 0.08); },
    pickup() { throttled('pk', 60, () => tone(880, 0.07, 'sine', 0.09, 300)); },
    hit() { throttled('ht', 50, () => tone(160, 0.06, 'square', 0.07, -60)); },
    shoot() { throttled('sh', 80, () => tone(420, 0.07, 'triangle', 0.07, -180)); },
    arrow() { throttled('ar', 70, () => tone(540, 0.11, 'sawtooth', 0.06, -300)); },
    arrowhit() { throttled('ah', 50, () => tone(210, 0.07, 'square', 0.07, -100)); },
    fuse() { throttled('fz', 90, () => { tone(300, 0.18, 'square', 0.06, 260); setTimeout(() => tone(520, 0.1, 'square', 0.05, 200), 120); }); },
    splat() { throttled('sp', 60, () => { tone(190, 0.12, 'sawtooth', 0.08, -80); tone(90, 0.1, 'sine', 0.06, -30); }); },
    zap() { throttled('zp', 120, () => tone(1200, 0.12, 'sawtooth', 0.06, -900)); },
    hurt() { throttled('hr', 200, () => tone(110, 0.18, 'sawtooth', 0.14, -50)); },
    heal() { throttled('he', 400, () => tone(520, 0.15, 'sine', 0.08, 200)); },
    levelup() {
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
      tone(392, 0.12, 'square', 0.12);
      setTimeout(() => tone(523, 0.12, 'square', 0.12), 110);
      setTimeout(() => tone(659, 0.12, 'square', 0.12), 220);
      setTimeout(() => tone(1047, 0.3, 'square', 0.12), 330);
    },
    win() {
      [523, 659, 784, 1047, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.2, 'square', 0.12), i * 140));
    },
    lose() {
      [330, 277, 220, 165].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'sawtooth', 0.1), i * 180));
    },
    coin() { throttled('cn', 70, () => tone(1320, 0.08, 'sine', 0.09, 500)); },
    slam() { throttled('sl', 200, () => tone(70, 0.22, 'sawtooth', 0.16, -30)); },
    boom() { tone(60, 0.45, 'sawtooth', 0.2, -40); tone(220, 0.3, 'square', 0.1, -180); },
    chest() {
      [659, 784, 988, 1319].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.1), i * 90));
    },
  };
})();

// ===================== 背景音乐（芯片音合成循环） =====================
const Music = (() => {
  let timer = null, nextT = 0, step = 0;
  const SPB = 60 / 132 / 2; // 132 BPM 八分音符
  // A 小调：低音线 + 旋律（midi 音高，0 = 休止）
  const bass = [45, 45, 41, 41, 43, 43, 40, 40];
  const lead = [
    69, 0, 72, 0, 76, 0, 72, 74, 0, 71, 0, 69, 67, 0, 71, 0,
    69, 0, 72, 76, 0, 79, 76, 74, 0, 72, 71, 72, 74, 0, 0, 0,
  ];
  const freq = m => 440 * Math.pow(2, (m - 69) / 12);

  function note(ctx, t, f, type, vol, dur) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }

  function sched() {
    const ctx = Sfx._ctx();
    if (!ctx) return;
    while (nextT < ctx.currentTime + 0.18) {
      if (!Sfx.muted) {
        if (step % 2 === 0) note(ctx, nextT, freq(bass[(step / 2) % bass.length]), 'square', 0.035, SPB * 1.8);
        const m = lead[step % lead.length];
        if (m) note(ctx, nextT, freq(m), 'triangle', 0.05, SPB * 0.95);
      }
      nextT += SPB;
      step++;
    }
  }

  return {
    start() {
      if (timer) return;
      const ctx = Sfx._ctx();
      if (!ctx) return;
      step = 0;
      nextT = ctx.currentTime + 0.1;
      timer = setInterval(sched, 60);
    },
    stop() {
      if (timer) { clearInterval(timer); timer = null; }
    },
  };
})();
