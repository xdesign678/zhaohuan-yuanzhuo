// 输入：手机虚拟摇杆（按下处出现，拖动控制）+ 电脑键盘
const Input = {
  keys: {},
  joy: { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 },
  RADIUS: 56,
  // P2.7：点击集火检测——记录按下时间/位置，抬起时判定是否为轻触
  tap: { sx: 0, sy: 0, st: 0, maxMove: 15, maxTime: 150 },
  // P5.6 彩蛋2：Konami 码序列检测
  _konamiSeq: ['ArrowUp','ArrowUp','ArrowDown','ArrowDown','ArrowLeft','ArrowRight','ArrowLeft','ArrowRight','KeyB','KeyA'],
  _konamiIdx: 0,

  init(canvas) {
    this._canvas = canvas;
    window.addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) UI.togglePause();
      // P2.7：Tab 键切换随从 AI 三档指令
      if (e.code === 'Tab' && !e.repeat) { e.preventDefault(); if (typeof cycleStance === 'function') cycleStance(); }
      // P5.6 彩蛋2：Konami 码 ↑↑↓↓←→←→BA → 彩虹描边
      if (!e.repeat) {
        if (e.code === this._konamiSeq[this._konamiIdx]) {
          this._konamiIdx++;
          if (this._konamiIdx >= this._konamiSeq.length) {
            this._konamiIdx = 0;
            if (typeof G !== 'undefined' && G.state === 'playing') {
              G.rainbowFx = true;
              if (typeof banner === 'function') banner('🌈 作弊码激活！彩虹模式 🌈', 0);
              if (typeof Sfx !== 'undefined') Sfx.evolve();
            }
          }
        } else {
          this._konamiIdx = (e.code === this._konamiSeq[0]) ? 1 : 0;
        }
      }
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });

    canvas.addEventListener('pointerdown', e => {
      Sfx.unlock();
      if (this.joy.active) return;
      this.joy.active = true;
      this.joy.id = e.pointerId;
      this.joy.ox = e.clientX; this.joy.oy = e.clientY;
      this.joy.dx = 0; this.joy.dy = 0;
      // P2.7：记录点击起点用于集火判定
      this.tap.sx = e.clientX; this.tap.sy = e.clientY; this.tap.st = performance.now();
      canvas.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    canvas.addEventListener('pointermove', e => {
      if (!this.joy.active || e.pointerId !== this.joy.id) return;
      let dx = e.clientX - this.joy.ox, dy = e.clientY - this.joy.oy;
      const d = Math.hypot(dx, dy);
      if (d > this.RADIUS) { dx = dx / d * this.RADIUS; dy = dy / d * this.RADIUS; }
      this.joy.dx = dx; this.joy.dy = dy;
      e.preventDefault();
    });
    const end = e => {
      if (e.pointerId === this.joy.id) {
        // P2.7：抬起时判定是否为轻触（位移小 + 时间短）→ 集火标记
        const moveDist = Math.hypot(e.clientX - this.tap.sx, e.clientY - this.tap.sy);
        const elapsed = performance.now() - this.tap.st;
        if (moveDist < this.tap.maxMove && elapsed < this.tap.maxTime) {
          if (typeof handleCanvasTap === 'function') handleCanvasTap(e.clientX, e.clientY);
        }
        this.joy.active = false; this.joy.id = null;
        this.joy.dx = 0; this.joy.dy = 0;
      }
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    // 极老设备没有 PointerEvent 时退回 touch 事件
    if (!window.PointerEvent) {
      canvas.addEventListener('touchstart', e => {
        Sfx.unlock();
        if (this.joy.active) return;
        const t = e.changedTouches[0];
        this.joy.active = true; this.joy.id = t.identifier;
        this.joy.ox = t.clientX; this.joy.oy = t.clientY;
        this.joy.dx = 0; this.joy.dy = 0;
        this.tap.sx = t.clientX; this.tap.sy = t.clientY; this.tap.st = performance.now();
        e.preventDefault();
      }, { passive: false });
      canvas.addEventListener('touchmove', e => {
        if (!this.joy.active) return;
        for (const t of e.changedTouches) {
          if (t.identifier !== this.joy.id) continue;
          let dx = t.clientX - this.joy.ox, dy = t.clientY - this.joy.oy;
          const d = Math.hypot(dx, dy);
          if (d > this.RADIUS) { dx = dx / d * this.RADIUS; dy = dy / d * this.RADIUS; }
          this.joy.dx = dx; this.joy.dy = dy;
        }
        e.preventDefault();
      }, { passive: false });
      const tend = e => {
        for (const t of e.changedTouches) {
          if (t.identifier === this.joy.id) {
            const moveDist = Math.hypot(t.clientX - this.tap.sx, t.clientY - this.tap.sy);
            const elapsed = performance.now() - this.tap.st;
            if (moveDist < this.tap.maxMove && elapsed < this.tap.maxTime) {
              if (typeof handleCanvasTap === 'function') handleCanvasTap(t.clientX, t.clientY);
            }
            this.joy.active = false; this.joy.id = null;
            this.joy.dx = 0; this.joy.dy = 0;
          }
        }
      };
      canvas.addEventListener('touchend', tend);
      canvas.addEventListener('touchcancel', tend);
    }
  },

  // 返回归一化移动向量
  vec() {
    let x = 0, y = 0;
    if (this.keys['KeyW'] || this.keys['ArrowUp']) y -= 1;
    if (this.keys['KeyS'] || this.keys['ArrowDown']) y += 1;
    if (this.keys['KeyA'] || this.keys['ArrowLeft']) x -= 1;
    if (this.keys['KeyD'] || this.keys['ArrowRight']) x += 1;
    if (this.joy.active) {
      const d = Math.hypot(this.joy.dx, this.joy.dy);
      if (d > 8) { // 小死区
        x = this.joy.dx / this.RADIUS;
        y = this.joy.dy / this.RADIUS;
      }
    }
    const len = Math.hypot(x, y);
    if (len > 1) { x /= len; y /= len; }
    return { x, y };
  }
};
