// ===================== 启动与主循环 =====================
function resize() {
  VW = window.innerWidth;
  VH = window.innerHeight;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(VW * DPR);
  canvas.height = Math.round(VH * DPR);
  canvas.style.width = VW + 'px';
  canvas.style.height = VH + 'px';
  // 短边显示约 320 世界像素（贴近吸血鬼幸存者手机版的画面比例）
  G.camera.zoom = Math.min(VW, VH) / 320;
  menuDrawn = false;
}

let lastT = performance.now();
let menuDrawn = false;   // 主菜单画面是静态的，画一帧后停渲染省电
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;
  if (G.state === 'playing') {
    if (G.hitstop > 0) { G.hitstop -= dt; update(dt * 0.05); }
    else update(dt);
  }
  if (G.state === 'menu') {
    if (!menuDrawn) { render(); menuDrawn = true; }
  } else {
    menuDrawn = false;
    render();
  }
  UI.updateHUD();
  requestAnimationFrame(frame);
}

window.addEventListener('load', () => {
  canvas = document.getElementById('game');
  ctx = canvas.getContext('2d');
  buildSprites();
  buildGround();
  Input.init(canvas);
  UI.init();
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 100));
  requestAnimationFrame(frame);
  // PWA：离线缓存
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
});
