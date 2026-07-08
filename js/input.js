// 输入：手机虚拟摇杆（按下处出现，拖动控制）+ 电脑键盘
const Input = {
  keys: {},
  joy: { active: false, id: null, ox: 0, oy: 0, dx: 0, dy: 0 },
  RADIUS: 56,

  init(canvas) {
    window.addEventListener('keydown', e => {
      this.keys[e.code] = true;
      if (['ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Space'].includes(e.code)) e.preventDefault();
      if ((e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) UI.togglePause();
    });
    window.addEventListener('keyup', e => { this.keys[e.code] = false; });

    canvas.addEventListener('pointerdown', e => {
      Sfx.unlock();
      if (this.joy.active) return;
      this.joy.active = true;
      this.joy.id = e.pointerId;
      this.joy.ox = e.clientX; this.joy.oy = e.clientY;
      this.joy.dx = 0; this.joy.dy = 0;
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
