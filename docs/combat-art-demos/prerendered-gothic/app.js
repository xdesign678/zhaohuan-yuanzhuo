(() => {
  'use strict';

  const simulation = window.GothicSimulation;
  const renderer = window.GothicRenderer;
  const $ = id => document.getElementById(id);
  let paused = false;
  let previousTime = performance.now();
  let accumulator = 0;
  const perf = { frames: 0, fps: 60, stamp: performance.now(), domStamp: 0 };
  const movementCodes = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyA', 'KeyS', 'KeyD']);

  function setPaused(next) {
    paused = next;
    $('pause-button').setAttribute('aria-pressed', String(paused));
    $('pause-button').querySelector('span').textContent = paused ? '继续' : '暂停';
    $('arena-frame').classList.toggle('is-paused', paused);
    $('pause-overlay').textContent = paused ? '战斗已暂停' : '';
  }

  function restart() {
    simulation.reset();
    accumulator = 0;
    setPaused(false);
    $('arena-frame').classList.remove('restart-flash');
    requestAnimationFrame(() => $('arena-frame').classList.add('restart-flash'));
  }

  function updateMetrics(now) {
    perf.frames++;
    const elapsed = now - perf.stamp;
    if (elapsed >= 500) {
      perf.fps = perf.frames * 1000 / elapsed;
      perf.frames = 0;
      perf.stamp = now;
    }
    if (now - perf.domStamp < 240) return;
    perf.domStamp = now;
    const state = simulation.state;
    const hp = Math.max(0, state.player.hp / state.player.maxHp * 100);
    $('fps').textContent = String(Math.round(perf.fps));
    $('frame-ms').textContent = renderer.renderMs.toFixed(2);
    $('enemy-count').textContent = String(state.enemies.length);
    $('hp-label').textContent = `${Math.round(hp)}%`;
    $('hp-bar').style.width = `${hp}%`;
    $('hp-bar').classList.toggle('is-low', hp < 55);
  }

  function frame(now) {
    const delta = Math.min(.1, Math.max(0, (now - previousTime) / 1000));
    previousTime = now;
    if (!paused) {
      accumulator += delta;
      while (accumulator >= simulation.FIXED_STEP) {
        simulation.step(simulation.FIXED_STEP);
        accumulator -= simulation.FIXED_STEP;
      }
    }
    renderer.render();
    updateMetrics(now);
    requestAnimationFrame(frame);
  }

  function releaseAll() {
    movementCodes.forEach(code => simulation.setKey(code, false));
    document.querySelectorAll('[data-code].is-active').forEach(button => button.classList.remove('is-active'));
  }

  $('pause-button').addEventListener('click', () => setPaused(!paused));
  $('restart-button').addEventListener('click', restart);
  window.addEventListener('keydown', event => {
    if (movementCodes.has(event.code)) {
      event.preventDefault();
      simulation.setKey(event.code, true);
    } else if ((event.code === 'Space' || event.code === 'KeyP') && !event.repeat) {
      event.preventDefault();
      setPaused(!paused);
    } else if (event.code === 'KeyR' && !event.repeat) restart();
  });
  window.addEventListener('keyup', event => { if (movementCodes.has(event.code)) simulation.setKey(event.code, false); });
  window.addEventListener('blur', releaseAll);
  document.querySelectorAll('[data-code]').forEach(button => {
    const code = button.dataset.code;
    button.addEventListener('pointerdown', event => { event.preventDefault(); button.setPointerCapture(event.pointerId); button.classList.add('is-active'); simulation.setKey(code, true); });
    const release = () => { button.classList.remove('is-active'); simulation.setKey(code, false); };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });

  requestAnimationFrame(frame);
})();
