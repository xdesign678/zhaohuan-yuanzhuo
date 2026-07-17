// ===================== 启动与主循环 =====================
const FrameLoop = {
  step: 1 / 60,
  maxFrame: 0.25,
  acc: 0,
  debt: 0,
  maxDebt: 0.25,
  lastT: performance.now(),
  menuDrawn: false,
};

const PerfScaler = {
  samples: new Float32Array(180),
  idx: 0,
  count: 0,
  sum: 0,
  avgMs: 16,
  badMs: 0,
  goodMs: 0,
  lockMs: 0,
  graceMs: 0,
  renderFlip: false,
  // 降级梯度拉开 stage2/3 差距：stage3 在 dpr≥2 设备上有效像素仅为原始的 40%，
  // 低端机（dpr=1）受 resize() 的 0.5 下限钳制仍落在 0.5。dprScale 是全局渲染缩放，
  // 不涉及危险预警开关，符合 DESIGN “性能降级绝不削弱危险预警”。
  dprScales: [1, 0.75, 0.55, 0.4],
  beginRun() {
    this.samples.fill(0);
    this.idx = 0;
    this.count = 0;
    this.sum = 0;
    this.avgMs = 16;
    this.badMs = 0;
    this.goodMs = 0;
    this.graceMs = 5000;
  },
  setStage(stage) {
    stage = Math.max(0, Math.min(3, stage | 0));
    if (G.perf.stage === stage) return;
    // 变更后 15s 冷却，防止临界设备在降级/回升之间来回抖振
    this.lockMs = 15000;
    G.perf.stage = stage;
    G.perf.dprScale = this.dprScales[stage];
    G.perf.reduceText = stage >= 2;
    G.perf.reduceParticles = stage >= 2;
    G.perf.frameSkip = stage >= 3;
    G.perf.degradeEvents.push({ t: G.time || 0, stage });
    console.info('[P0] perf stage ' + stage + ' dprScale=' + G.perf.dprScale + ' frameSkip=' + G.perf.frameSkip);
    if (typeof clearSpriteSizeCache === 'function') clearSpriteSizeCache();
    resize();
    if (window.BenchMode && window.BenchMode.onDegrade) window.BenchMode.onDegrade(stage);
  },
  sample(ms, elapsed) {
    const old = this.count >= this.samples.length ? this.samples[this.idx] : 0;
    if (this.count < this.samples.length) this.count++;
    this.samples[this.idx] = ms;
    this.idx = (this.idx + 1) % this.samples.length;
    this.sum += ms - old;
    this.avgMs = this.sum / this.count;
    if (G.state !== 'playing') { this.badMs = 0; this.goodMs = 0; return; }
    const e = Math.min(250, Math.max(0, elapsed * 1000));
    if (this.graceMs > 0) {
      this.graceMs -= e;
      this.badMs = 0;
      this.goodMs = 0;
      return;
    }
    if (this.lockMs > 0) {
      this.lockMs -= e;
      // 冷却期内仅在严重恶化（>2 帧预算）时放行紧急降级
      if (!(this.avgMs > 33 && G.perf.stage < 3)) { this.badMs = 0; this.goodMs = 0; return; }
    }
    if (this.avgMs > 20) {
      this.badMs += e;
      this.goodMs = 0;
      if (this.badMs >= 3000 && G.perf.stage < 3) {
        this.badMs = 0;
        this.setStage(G.perf.stage + 1);
      }
    } else if (this.avgMs < 15.5) {
      this.goodMs += e;
      this.badMs = 0;
      if (this.goodMs >= 7000 && G.perf.stage > 0) {
        this.goodMs = 0;
        this.setStage(G.perf.stage - 1);
      }
    } else {
      this.badMs = 0;
      this.goodMs = 0;
    }
  },
  shouldRender() {
    if (!G.perf.frameSkip) return true;
    this.renderFlip = !this.renderFlip;
    return this.renderFlip;
  }
};

function resize() {
  VW = window.innerWidth;
  VH = window.innerHeight;
  DPR = Math.max(0.5, Math.min(2, window.devicePixelRatio || 1) * (G.perf.dprScale || 1));
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
  canvas.style.width = VW + 'px';
  canvas.style.height = VH + 'px';
  // 短边显示约 320 世界像素（贴近吸血鬼幸存者手机版的画面比例）
  G.camera.zoom = Math.min(VW, VH) / 320;
  if (ctx) ctx.imageSmoothingEnabled = false;
  if (typeof clearSpriteSizeCache === 'function') clearSpriteSizeCache();
  if (typeof IllustratedFrameCache !== 'undefined') IllustratedFrameCache.clear();
  FrameLoop.menuDrawn = false;
}

function fixedUpdateStep(dt) {
  capturePrevPositions();
  if (G.lightHitstopCd > 0) G.lightHitstopCd = Math.max(0, G.lightHitstopCd - dt);
  if (G.hitstop > 0) { G.hitstop -= dt; update(dt * 0.05); }
  else update(dt);
  captureSummonMovementStates();
}

function frame(now) {
  const begin = performance.now();
  let elapsed = (now - FrameLoop.lastT) / 1000;
  FrameLoop.lastT = now;
  if (elapsed > 1) {
    FrameLoop.acc = 0;
    elapsed = 0;
  } else {
    elapsed = Math.max(0, Math.min(FrameLoop.maxFrame, elapsed));
  }

  if (G.state === 'playing') {
    FrameLoop.acc += elapsed;
    // 摊还此前溢出丢弃的模拟时间：每帧最多补 2 步，避免一次性追赶造成卡顿
    if (FrameLoop.debt > 0) {
      const repay = Math.min(FrameLoop.debt, FrameLoop.step * 2);
      FrameLoop.acc += repay;
      FrameLoop.debt -= repay;
    }
    let steps = 0;
    while (FrameLoop.acc >= FrameLoop.step && steps < 15 && G.state === 'playing') {
      fixedUpdateStep(FrameLoop.step);
      FrameLoop.acc -= FrameLoop.step;
      steps++;
    }
    if (steps >= 15) {
      // spiral-of-death 防护：剩余时间记入 debt 后续摊还，而非直接丢弃
      FrameLoop.debt = Math.min(FrameLoop.maxDebt, FrameLoop.debt + FrameLoop.acc);
      FrameLoop.acc = 0;
    }
  } else {
    FrameLoop.acc = 0;
    FrameLoop.debt = 0;
  }

  const alpha = G.state === 'playing' ? FrameLoop.acc / FrameLoop.step : 1;
  if (G.state === 'menu') {
    const animatedMenu = typeof menuBackgroundAnimated === 'function' && menuBackgroundAnimated();
    if (!FrameLoop.menuDrawn || animatedMenu) { render(1); FrameLoop.menuDrawn = true; }
  } else {
    FrameLoop.menuDrawn = false;
    if (PerfScaler.shouldRender()) render(alpha);
  }
  UI.updateHUD();
  const frameMs = performance.now() - begin;
  PerfScaler.sample(frameMs, elapsed);
  if (window.BenchMode && window.BenchMode.sample) window.BenchMode.sample(frameMs, entityCount(), G.perf.stage);
  requestAnimationFrame(frame);
}

function benchRequested() {
  try { return new URLSearchParams(location.search).has('bench'); }
  catch (e) { return false; }
}

function loadBenchScript(done) {
  if (!benchRequested()) { done(); return; }
  const s = document.createElement('script');
  s.src = 'js/bench.js';
  s.onload = done;
  s.onerror = done;
  document.body.appendChild(s);
}

// SW 更新提示：新版本就绪时底部 toast，点击后新 SW 接管并刷新一次
let swUpdateAccepted = false;
function showSwUpdateToast(onAccept) {
  if (document.getElementById('swUpdateToast')) return;
  const toast = document.createElement('div');
  toast.id = 'swUpdateToast';
  toast.className = 'sw-update-toast';
  const label = document.createElement('span');
  label.textContent = '新版本已就绪';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = '立即刷新';
  btn.addEventListener('click', onAccept);
  toast.appendChild(label);
  toast.appendChild(btn);
  document.body.appendChild(toast);
}

window.addEventListener('load', () => {
  canvas = document.getElementById('game');
  ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
  buildSprites();
  buildGround();
  const illustratedStart = typeof IllustratedArt !== 'undefined'
    ? IllustratedArt.start()
    : Promise.resolve(false);
  Input.init(canvas);
  UI.init();
  Promise.resolve(illustratedStart).then(() => UI.refreshArtAssets());
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 100));
  loadBenchScript(() => {
    const startLoop = () => {
      if (window.BenchMode && window.BenchMode.start) window.BenchMode.start();
      FrameLoop.lastT = performance.now();
      requestAnimationFrame(frame);
    };
    // The illustrated stress benchmark measures steady-state combat, not atlas
    // fetch/decode startup. Normal play still starts immediately with pixel fallback.
    if (benchRequested()) Promise.resolve(illustratedStart).finally(startLoop);
    else startLoop();
  });
  // PWA：离线缓存；新版本下载完成后提示用户刷新，确认后才接管（避免新旧资源混用）
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(reg => {
      if (!reg) return;
      // 新 SW 安装完成且页面正受旧 SW 控制 → 提示更新；首次安装静默缓存，不打扰
      const onUpdateReady = worker => showSwUpdateToast(() => {
        swUpdateAccepted = true;
        worker.postMessage('skipWaiting');
      });
      if (reg.waiting && navigator.serviceWorker.controller) onUpdateReady(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        if (!worker) return;
        worker.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) onUpdateReady(worker);
        });
      });
    }).catch(() => {});
    // 仅用户确认更新后的接管才触发刷新；首次安装接管不刷新
    let swReloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!swUpdateAccepted || swReloaded) return;
      swReloaded = true;
      location.reload();
    });
  }
});
