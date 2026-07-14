(() => {
  'use strict';
  const WORLD_W = 480, WORLD_H = 300, FIXED_STEP = 1 / 60, MAX_ENEMIES = 96;
  const ENEMY_TYPES = [
    { kind: 'bat', hp: 30, speed: 30, scale: 2.15, tint: 0xb993ff },
    { kind: 'slime', hp: 42, speed: 19, scale: 2.1, tint: 0x6df0bd },
    { kind: 'zombie', hp: 55, speed: 16, scale: 2.2, tint: 0xd2c08b },
    { kind: 'ghost', hp: 36, speed: 23, scale: 2.15, tint: 0x8ed7ff },
  ];
  const SUMMONS = [
    { id: 'summon-skeleton', kind: 'skeleton', angle: 0.3, radius: 31, speed: 0.85, fireRate: 0.54, color: 0xe9f4ff },
    { id: 'summon-fire', kind: 'firesprite', angle: 2.35, radius: 36, speed: -0.72, fireRate: 0.43, color: 0xff8b4c },
    { id: 'summon-hawk', kind: 'hawk', angle: 4.5, radius: 43, speed: 1.08, fireRate: 0.7, color: 0x7be8ff },
  ];
  const keys = new Set();
  let random, nextId, manualUntil = 0;
  const state = { time: 0, spawnClock: 0, novaClock: 2.2, shake: 0, flash: 0, player: null, summons: [], enemies: [], projectiles: [], effects: [], drops: [] };
  function makeRandom(seed) { return () => { seed |= 0; seed = seed + 0x6d2b79f5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function reset() {
    random = makeRandom(0x51a7cafe); nextId = 1; state.time = 0; state.spawnClock = 0.1; state.novaClock = 2.2; state.shake = 0; state.flash = 0;
    state.player = { id: 'player', role: 'player', kind: 'player', x: 240, y: 150, hp: 96, maxHp: 100, hit: 0 };
    state.summons = SUMMONS.map(item => ({ ...item, role: 'ally', x: 0, y: 0, cooldown: random() * item.fireRate }));
    state.enemies = []; state.projectiles = []; state.effects = []; state.drops = [];
    for (let i = 0; i < 44; i++) spawnEnemy(true);
  }
  function spawnEnemy(initial = false) {
    const def = ENEMY_TYPES[(random() * ENEMY_TYPES.length) | 0]; let x, y;
    if (initial) { x = random() * WORLD_W; y = random() * WORLD_H; if (Math.hypot(x - 240, y - 150) < 72) x = x < 240 ? 24 : 456; }
    else { const side = (random() * 4) | 0; if (side === 0) { x = -10; y = random() * 300; } else if (side === 1) { x = 490; y = random() * 300; } else if (side === 2) { x = random() * 480; y = -10; } else { x = random() * 480; y = 310; } }
    const elite = random() < 0.07, hp = def.hp * (elite ? 2.4 : 1);
    state.enemies.push({ id: `enemy-${nextId++}`, role: 'enemy', kind: def.kind, x, y, hp, maxHp: hp, speed: def.speed * (0.86 + random() * 0.26), scale: def.scale * (elite ? 1.28 : 1), tint: elite ? 0xffd45f : def.tint, elite, hit: 0, attackClock: random() * 0.7, sway: random() * Math.PI * 2, dead: false });
  }
  function nearest(x, y, max = 250) { let best = null, d2 = max * max; for (const e of state.enemies) { if (e.dead) continue; const dx = e.x - x, dy = e.y - y, n = dx * dx + dy * dy; if (n < d2) { d2 = n; best = e; } } return best; }
  function sparks(x, y, color, count = 8, force = 28) { for (let i = 0; i < count; i++) { const a = random() * Math.PI * 2, speed = force * (0.35 + random() * 0.8); state.effects.push({ id: `fx-${nextId++}`, kind: 'spark', x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, age: 0, life: 0.28 + random() * 0.4, size: 1.2 + random() * 2.8, color }); } }
  function trail(p) { state.effects.push({ id: `fx-${nextId++}`, kind: 'trail', x: p.x, y: p.y, vx: -p.vx * 0.018, vy: -p.vy * 0.018, age: 0, life: 0.22, size: p.size * 1.35, color: p.color }); }
  function kill(e, color) { if (e.dead) return; e.dead = true; state.shake = Math.max(state.shake, e.elite ? 0.32 : 0.16); sparks(e.x, e.y, color || e.tint, e.elite ? 18 : 9, e.elite ? 44 : 29); if (state.drops.length < 28 && random() < 0.68) state.drops.push({ id: `drop-${nextId++}`, x: e.x, y: e.y, bob: random() * 6.28 }); }
  function nova() { const { x, y } = state.player; state.effects.push({ id: `fx-${nextId++}`, kind: 'nova', x, y, age: 0, life: 0.8, size: 115, color: 0x75f7dc }); state.flash = 0.22; state.shake = 0.45; for (const e of state.enemies) { if (e.dead) continue; const d = Math.hypot(e.x - x, e.y - y); if (d < 112) { e.hp -= 45 * (1 - d / 180); e.hit = 0.12; if (e.hp <= 0) kill(e, 0x75f7dc); } } sparks(x, y, 0xb8fff2, 24, 62); }
  function step(dt) {
    state.time += dt; if (state.time > 90) reset(); const p = state.player;
    let mx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0), my = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    if (mx || my || performance.now() < manualUntil) { const len = Math.hypot(mx, my) || 1; p.x += mx / len * 76 * dt; p.y += my / len * 76 * dt; }
    else { const tx = 240 + Math.sin(state.time * 0.42) * 62, ty = 150 + Math.sin(state.time * 0.68 + 0.8) * 39; p.x += (tx - p.x) * Math.min(1, dt * 2.4); p.y += (ty - p.y) * Math.min(1, dt * 2.4); }
    p.x = Math.max(24, Math.min(456, p.x)); p.y = Math.max(24, Math.min(276, p.y)); p.hit = Math.max(0, p.hit - dt);
    for (const s of state.summons) { const a = s.angle + state.time * s.speed; s.x = p.x + Math.cos(a) * s.radius; s.y = p.y + Math.sin(a) * s.radius * 0.62; s.cooldown -= dt; if (s.cooldown <= 0) { const target = nearest(s.x, s.y); if (target) { const a2 = Math.atan2(target.y - s.y, target.x - s.x), velocity = s.kind === 'firesprite' ? 145 : 125; state.projectiles.push({ id: `shot-${nextId++}`, x: s.x, y: s.y - 5, vx: Math.cos(a2) * velocity, vy: Math.sin(a2) * velocity, targetId: target.id, damage: s.kind === 'firesprite' ? 25 : 20, color: s.color, size: s.kind === 'firesprite' ? 3.3 : 2.4, age: 0, life: 2.1, trailClock: 0, dead: false }); } s.cooldown = s.fireRate; } }
    state.spawnClock -= dt; if (state.spawnClock <= 0 && state.enemies.length < MAX_ENEMIES) { spawnEnemy(); if (state.time > 8 && random() < 0.32) spawnEnemy(); state.spawnClock = Math.max(0.12, 0.34 - state.time * 0.0025); }
    for (const e of state.enemies) { if (e.dead) continue; e.hit = Math.max(0, e.hit - dt); e.attackClock -= dt; const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1, sway = Math.sin(state.time * 2.2 + e.sway) * 0.18; e.x += (dx / d - dy / d * sway) * e.speed * dt; e.y += (dy / d + dx / d * sway) * e.speed * dt; if (d < 12 && e.attackClock <= 0) { p.hp = Math.max(42, p.hp - (e.elite ? 7 : 3)); p.hit = 0.12; e.attackClock = 0.72; state.shake = Math.max(state.shake, 0.18); } }
    for (const shot of state.projectiles) { if (shot.dead) continue; shot.age += dt; shot.life -= dt; shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.trailClock -= dt; if (shot.trailClock <= 0) { trail(shot); shot.trailClock = 0.035; } let target = state.enemies.find(e => e.id === shot.targetId && !e.dead); if (!target) target = nearest(shot.x, shot.y, 34); if (target && Math.hypot(target.x - shot.x, target.y - shot.y) < 9) { target.hp -= shot.damage; target.hit = 0.1; shot.dead = true; sparks(shot.x, shot.y, shot.color, 4, 17); if (target.hp <= 0) kill(target, shot.color); } if (shot.life <= 0 || shot.x < -30 || shot.x > 510 || shot.y < -30 || shot.y > 330) shot.dead = true; }
    for (const d of state.drops) { d.bob += dt * 3; const dx = p.x - d.x, dy = p.y - d.y, dist = Math.hypot(dx, dy) || 1; if (dist < 70) { const speed = 26 + (70 - dist) * 2.1; d.x += dx / dist * speed * dt; d.y += dy / dist * speed * dt; } d.dead = dist < 7; }
    for (const fx of state.effects) { fx.age += dt; if (fx.kind !== 'nova') { fx.x += fx.vx * dt; fx.y += fx.vy * dt; fx.vx *= Math.pow(0.06, dt); fx.vy *= Math.pow(0.06, dt); } }
    state.novaClock -= dt; if (state.novaClock <= 0) { nova(); state.novaClock = 4.4; } state.shake = Math.max(0, state.shake - dt * 2.3); state.flash = Math.max(0, state.flash - dt * 0.9); p.hp = Math.min(p.maxHp, p.hp + dt * 0.38);
    state.enemies = state.enemies.filter(e => !e.dead); state.projectiles = state.projectiles.filter(s => !s.dead); state.effects = state.effects.filter(f => f.age < f.life).slice(-520); state.drops = state.drops.filter(d => !d.dead);
  }
  function setKey(code, active) { if (active) { keys.add(code); manualUntil = performance.now() + 1200; } else keys.delete(code); }
  window.NoirSimulation = { WORLD_W, WORLD_H, FIXED_STEP, state, reset, step, setKey };
})();
