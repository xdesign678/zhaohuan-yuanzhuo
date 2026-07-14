(() => {
  'use strict';

  const simulation = window.GothicSimulation;
  const art = window.GothicArt;
  const canvas = document.getElementById('battle-canvas');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
  let width = 1;
  let height = 1;
  let dpr = 1;
  let renderMs = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    width = Math.max(1, Math.round(rect.width));
    height = Math.max(1, Math.round(rect.height));
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  }

  function colorWithAlpha(hex, alpha) {
    const value = Number.parseInt(hex.slice(1), 16);
    return `rgba(${value >> 16},${value >> 8 & 255},${value & 255},${alpha})`;
  }

  function glow(x, y, radius, color, alpha) {
    const radial = ctx.createRadialGradient(x, y, 0, x, y, radius);
    radial.addColorStop(0, colorWithAlpha(color, alpha));
    radial.addColorStop(.25, colorWithAlpha(color, alpha * .55));
    radial.addColorStop(1, colorWithAlpha(color, 0));
    ctx.fillStyle = radial;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function drawUnit(entity) {
    const sprite = art.sprites[entity.kind] || art.sprites.zombie;
    const baseSize = entity.role === 'player' ? 39 : entity.role === 'enemy' ? 29 * (entity.scale / 2.2) : 31;
    const bob = Math.sin(simulation.state.time * 5 + entity.x * .03) * (entity.role === 'player' ? .55 : 1);
    const energy = entity.role === 'player' ? '#71dbc8' : entity.role === 'ally' ? (entity.color || '#8ff1dc') : entity.tint;
    if (entity.role !== 'enemy' || entity.elite) {
      ctx.save(); ctx.globalCompositeOperation = 'screen'; glow(entity.x - 2, entity.y - 8, entity.elite ? 22 : 17, energy, entity.elite ? .18 : .12); ctx.restore();
    }
    ctx.save();
    ctx.filter = 'blur(2px)';
    ctx.fillStyle = 'rgba(0,0,0,.56)';
    ctx.beginPath(); ctx.ellipse(entity.x + 5, entity.y + 4, baseSize * .35, baseSize * .13, .16, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = entity.role === 'enemy' ? .96 : 1;
    if (entity.hit > 0) ctx.filter = 'brightness(2.2) saturate(.25)';
    ctx.drawImage(sprite, entity.x - baseSize / 2, entity.y - baseSize * .78 + bob, baseSize, baseSize);
    ctx.restore();
    if (entity.role === 'enemy' && entity.hp < entity.maxHp) drawHealth(entity, baseSize);
  }

  function drawHealth(entity, size) {
    const width = entity.elite ? 19 : 15;
    const x = entity.x - width / 2;
    const y = entity.y - size * .72 - 4;
    ctx.fillStyle = 'rgba(6,8,8,.86)'; ctx.fillRect(x - 1, y - 1, width + 2, 3);
    ctx.fillStyle = entity.elite ? '#c28d3f' : '#a93f43'; ctx.fillRect(x, y, width * Math.max(0, entity.hp / entity.maxHp), 1);
  }

  function drawDrop(drop) {
    const y = drop.y + Math.sin(drop.bob) * 1.5;
    ctx.save(); ctx.globalCompositeOperation = 'screen'; glow(drop.x, y, 11, '#64e6d1', .28); ctx.restore();
    ctx.save(); ctx.translate(drop.x, y); ctx.rotate(Math.PI / 4); ctx.fillStyle = '#a9ffef'; ctx.fillRect(-2.5, -2.5, 5, 5); ctx.fillStyle = '#ffffff'; ctx.fillRect(-1.5, -1.5, 2, 2); ctx.restore();
  }

  function drawProjectile(projectile) {
    const angle = Math.atan2(projectile.vy, projectile.vx);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    ctx.strokeStyle = colorWithAlpha(projectile.color, .42); ctx.lineWidth = projectile.size * 2.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(projectile.x - Math.cos(angle) * 9, projectile.y - Math.sin(angle) * 9); ctx.lineTo(projectile.x, projectile.y); ctx.stroke();
    glow(projectile.x, projectile.y, projectile.size * 4, projectile.color, .62);
    ctx.fillStyle = '#fffdf2'; ctx.beginPath(); ctx.arc(projectile.x, projectile.y, projectile.size * .55, 0, Math.PI * 2); ctx.fill(); ctx.restore();
  }

  function drawEffect(effect) {
    const progress = effect.age / effect.life;
    const alpha = Math.max(0, 1 - progress);
    ctx.save(); ctx.globalCompositeOperation = 'screen';
    if (effect.kind === 'nova') {
      const radius = effect.size * Math.min(1, progress * 1.25);
      ctx.strokeStyle = colorWithAlpha(effect.color, alpha * .75); ctx.lineWidth = 2.4 - progress;
      ctx.beginPath(); ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = colorWithAlpha('#fff9df', alpha * .6); ctx.lineWidth = .7; ctx.beginPath(); ctx.arc(effect.x, effect.y, radius * .88, 0, Math.PI * 2); ctx.stroke();
    } else {
      const size = effect.size * (1 - progress * .5);
      glow(effect.x, effect.y, size * 3, effect.color, alpha * .35);
      ctx.fillStyle = colorWithAlpha(effect.color, alpha); ctx.beginPath(); ctx.arc(effect.x, effect.y, Math.max(.45, size * .45), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawAmbient(state) {
    const pulse = (Math.sin(state.time * 1.1) + 1) * .5;
    ctx.save(); ctx.globalCompositeOperation = 'screen'; glow(state.player.x, state.player.y, 58, '#3ba897', .055 + pulse * .02); ctx.restore();
    if (state.novaClock < .7) {
      const progress = 1 - state.novaClock / .7;
      ctx.strokeStyle = `rgba(114,232,210,${.12 + progress * .25})`; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(state.player.x, state.player.y, 32 + progress * 10, 0, Math.PI * 2); ctx.stroke();
    }
    const vignette = ctx.createRadialGradient(240, 145, 95, 240, 145, 275);
    vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(.72, 'rgba(0,4,7,.12)'); vignette.addColorStop(1, 'rgba(0,3,6,.55)');
    ctx.fillStyle = vignette; ctx.fillRect(0, 0, 480, 300);
  }

  function render() {
    const started = performance.now();
    const state = simulation.state;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#07090b'; ctx.fillRect(0, 0, width, height);
    const scale = Math.min(width / simulation.WORLD_W, height / simulation.WORLD_H);
    const ox = (width - simulation.WORLD_W * scale) / 2;
    const oy = (height - simulation.WORLD_H * scale) / 2;
    const jitterX = Math.sin(state.time * 173) * state.shake * 4;
    const jitterY = Math.cos(state.time * 137) * state.shake * 3;
    ctx.save(); ctx.translate(ox + jitterX * scale, oy + jitterY * scale); ctx.scale(scale, scale); ctx.beginPath(); ctx.rect(0, 0, 480, 300); ctx.clip();
    ctx.imageSmoothingEnabled = true; ctx.drawImage(art.ground, 0, 0);
    drawAmbient(state);
    state.drops.forEach(drawDrop);
    const units = [state.player, ...state.summons, ...state.enemies].sort((a, b) => a.y - b.y);
    units.forEach(drawUnit);
    state.projectiles.forEach(drawProjectile);
    state.effects.forEach(drawEffect);
    if (state.flash > 0) { ctx.fillStyle = `rgba(190,255,240,${state.flash * .22})`; ctx.fillRect(0, 0, 480, 300); }
    ctx.restore();
    renderMs = renderMs ? renderMs + (performance.now() - started - renderMs) * .1 : performance.now() - started;
  }

  new ResizeObserver(resize).observe(canvas);
  window.addEventListener('resize', resize);
  resize();
  window.GothicRenderer = { render, resize, get renderMs() { return renderMs; } };
})();
