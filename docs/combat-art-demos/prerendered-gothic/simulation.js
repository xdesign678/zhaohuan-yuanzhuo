(() => {
  'use strict';

  const WORLD_W = 480;
  const WORLD_H = 300;
  const FIXED_STEP = 1 / 60;
  const MAX_ENEMIES = 96;
  const ENEMY_TYPES = [
    { kind: 'bat', hp: 30, speed: 30, scale: 2.15, tint: '#b993ff' },
    { kind: 'slime', hp: 42, speed: 19, scale: 2.1, tint: '#6df0bd' },
    { kind: 'zombie', hp: 55, speed: 16, scale: 2.2, tint: '#d2c08b' },
    { kind: 'ghost', hp: 36, speed: 23, scale: 2.15, tint: '#8ed7ff' },
  ];
  const SUMMONS = [
    { id: 'summon-skeleton', kind: 'skeleton', angle: 0.3, radius: 31, speed: 0.85, fireRate: 0.54, color: '#e9f4ff' },
    { id: 'summon-fire', kind: 'firesprite', angle: 2.35, radius: 36, speed: -0.72, fireRate: 0.43, color: '#ff8b4c' },
    { id: 'summon-hawk', kind: 'hawk', angle: 4.5, radius: 43, speed: 1.08, fireRate: 0.7, color: '#7be8ff' },
  ];

  let random = makeRandom(0x51a7cafe);
  let nextId = 1;
  let manualUntil = 0;
  const keys = new Set();
  const state = { time: 0, spawnClock: 0, novaClock: 2.2, shake: 0, flash: 0, player: null, summons: [], enemies: [], projectiles: [], effects: [], drops: [] };

  function makeRandom(seed) {
    return () => {
      seed |= 0;
      seed = seed + 0x6d2b79f5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  function spawnEnemy(initial = false) {
    const def = ENEMY_TYPES[(random() * ENEMY_TYPES.length) | 0];
    let x;
    let y;
    if (initial) {
      x = random() * WORLD_W;
      y = random() * WORLD_H;
      if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 72) x = x < WORLD_W / 2 ? 24 : WORLD_W - 24;
    } else {
      const side = (random() * 4) | 0;
      if (side === 0) { x = -10; y = random() * WORLD_H; }
      else if (side === 1) { x = WORLD_W + 10; y = random() * WORLD_H; }
      else if (side === 2) { x = random() * WORLD_W; y = -10; }
      else { x = random() * WORLD_W; y = WORLD_H + 10; }
    }
    const elite = random() < 0.07;
    const hp = def.hp * (elite ? 2.4 : 1);
    state.enemies.push({ id: `enemy-${nextId++}`, role: 'enemy', kind: def.kind, x, y, hp, maxHp: hp, speed: def.speed * (0.86 + random() * 0.26), scale: def.scale * (elite ? 1.28 : 1), tint: elite ? '#ffd45f' : def.tint, elite, hit: 0, attackClock: random() * 0.7, sway: random() * Math.PI * 2, dead: false });
  }

  function nearestEnemy(x, y, maxDistance = 250) {
    let best = null;
    let bestD2 = maxDistance * maxDistance;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = enemy; }
    }
    return best;
  }

  function sparkBurst(x, y, color, count = 8, force = 28) {
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const speed = force * (0.35 + random() * 0.8);
      state.effects.push({ id: `fx-${nextId++}`, kind: 'spark', x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, age: 0, life: 0.28 + random() * 0.4, size: 1.2 + random() * 2.8, color });
    }
  }

  function killEnemy(enemy, color) {
    if (enemy.dead) return;
    enemy.dead = true;
    state.shake = Math.max(state.shake, enemy.elite ? 0.32 : 0.16);
    sparkBurst(enemy.x, enemy.y, color || enemy.tint, enemy.elite ? 18 : 9, enemy.elite ? 44 : 29);
    if (state.drops.length < 28 && random() < 0.68) state.drops.push({ id: `drop-${nextId++}`, x: enemy.x, y: enemy.y, bob: random() * 6.28 });
  }

  function castNova() {
    const { x, y } = state.player;
    state.effects.push({ id: `fx-${nextId++}`, kind: 'nova', x, y, age: 0, life: 0.8, size: 115, color: '#75f7dc' });
    state.flash = 0.22;
    state.shake = 0.45;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < 112) {
        enemy.hp -= 45 * (1 - distance / 180);
        enemy.hit = 0.12;
        if (enemy.hp <= 0) killEnemy(enemy, '#75f7dc');
      }
    }
    sparkBurst(x, y, '#b8fff2', 24, 62);
  }

  function reset() {
    random = makeRandom(0x51a7cafe);
    nextId = 1;
    Object.assign(state, { time: 0, spawnClock: 0.1, novaClock: 2.2, shake: 0, flash: 0, player: { id: 'player', role: 'player', kind: 'player', x: WORLD_W / 2, y: WORLD_H / 2, hp: 96, maxHp: 100, hit: 0 }, summons: SUMMONS.map(item => ({ ...item, role: 'ally', x: 0, y: 0, cooldown: random() * item.fireRate })), enemies: [], projectiles: [], effects: [], drops: [] });
    for (let i = 0; i < 44; i++) spawnEnemy(true);
  }

  function step(dt) {
    state.time += dt;
    if (state.time > 90) reset();
    const player = state.player;
    let mx = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    let my = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    if (mx || my || performance.now() < manualUntil) {
      const length = Math.hypot(mx, my) || 1;
      player.x += mx / length * 76 * dt;
      player.y += my / length * 76 * dt;
    } else {
      const tx = WORLD_W / 2 + Math.sin(state.time * 0.42) * 62;
      const ty = WORLD_H / 2 + Math.sin(state.time * 0.68 + 0.8) * 39;
      player.x += (tx - player.x) * Math.min(1, dt * 2.4);
      player.y += (ty - player.y) * Math.min(1, dt * 2.4);
    }
    player.x = Math.max(24, Math.min(WORLD_W - 24, player.x));
    player.y = Math.max(24, Math.min(WORLD_H - 24, player.y));
    player.hit = Math.max(0, player.hit - dt);
    for (const summon of state.summons) {
      const angle = summon.angle + state.time * summon.speed;
      summon.x = player.x + Math.cos(angle) * summon.radius;
      summon.y = player.y + Math.sin(angle) * summon.radius * 0.62;
      summon.cooldown -= dt;
      if (summon.cooldown <= 0) {
        const target = nearestEnemy(summon.x, summon.y);
        if (target) {
          const aim = Math.atan2(target.y - summon.y, target.x - summon.x);
          const velocity = summon.kind === 'firesprite' ? 145 : 125;
          state.projectiles.push({ id: `shot-${nextId++}`, x: summon.x, y: summon.y - 5, vx: Math.cos(aim) * velocity, vy: Math.sin(aim) * velocity, targetId: target.id, damage: summon.kind === 'firesprite' ? 25 : 20, color: summon.color, size: summon.kind === 'firesprite' ? 3.3 : 2.4, age: 0, life: 2.1, trailClock: 0, dead: false });
        }
        summon.cooldown = summon.fireRate;
      }
    }
    state.spawnClock -= dt;
    if (state.spawnClock <= 0 && state.enemies.length < MAX_ENEMIES) {
      spawnEnemy(false);
      if (state.time > 8 && random() < 0.32) spawnEnemy(false);
      state.spawnClock = Math.max(0.12, 0.34 - state.time * 0.0025);
    }
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      enemy.hit = Math.max(0, enemy.hit - dt);
      enemy.attackClock -= dt;
      const dx = player.x - enemy.x;
      const dy = player.y - enemy.y;
      const distance = Math.hypot(dx, dy) || 1;
      const sway = Math.sin(state.time * 2.2 + enemy.sway) * 0.18;
      enemy.x += (dx / distance - dy / distance * sway) * enemy.speed * dt;
      enemy.y += (dy / distance + dx / distance * sway) * enemy.speed * dt;
      if (distance < 12 && enemy.attackClock <= 0) {
        player.hp = Math.max(42, player.hp - (enemy.elite ? 7 : 3));
        player.hit = 0.12;
        enemy.attackClock = 0.72;
        state.shake = Math.max(state.shake, 0.18);
      }
    }
    updateProjectiles(dt);
    updateDrops(dt);
    updateEffects(dt);
    state.novaClock -= dt;
    if (state.novaClock <= 0) { castNova(); state.novaClock = 4.4; }
    state.shake = Math.max(0, state.shake - dt * 2.3);
    state.flash = Math.max(0, state.flash - dt * 0.9);
    player.hp = Math.min(player.maxHp, player.hp + dt * 0.38);
    state.enemies = state.enemies.filter(enemy => !enemy.dead);
    state.projectiles = state.projectiles.filter(projectile => !projectile.dead);
    state.effects = state.effects.filter(effect => effect.age < effect.life).slice(-520);
    state.drops = state.drops.filter(drop => !drop.dead);
  }

  function updateProjectiles(dt) {
    for (const projectile of state.projectiles) {
      if (projectile.dead) continue;
      projectile.age += dt; projectile.life -= dt; projectile.x += projectile.vx * dt; projectile.y += projectile.vy * dt; projectile.trailClock -= dt;
      if (projectile.trailClock <= 0) {
        state.effects.push({ id: `fx-${nextId++}`, kind: 'trail', x: projectile.x, y: projectile.y, vx: -projectile.vx * 0.018, vy: -projectile.vy * 0.018, age: 0, life: 0.22, size: projectile.size * 1.35, color: projectile.color });
        projectile.trailClock = 0.035;
      }
      let target = state.enemies.find(enemy => enemy.id === projectile.targetId && !enemy.dead);
      if (!target) target = nearestEnemy(projectile.x, projectile.y, 34);
      if (target && Math.hypot(target.x - projectile.x, target.y - projectile.y) < 9) {
        target.hp -= projectile.damage; target.hit = 0.1; projectile.dead = true;
        sparkBurst(projectile.x, projectile.y, projectile.color, 4, 17);
        if (target.hp <= 0) killEnemy(target, projectile.color);
      }
      if (projectile.life <= 0 || projectile.x < -30 || projectile.x > WORLD_W + 30 || projectile.y < -30 || projectile.y > WORLD_H + 30) projectile.dead = true;
    }
  }

  function updateDrops(dt) {
    for (const drop of state.drops) {
      drop.bob += dt * 3;
      const dx = state.player.x - drop.x;
      const dy = state.player.y - drop.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < 70) { const speed = 26 + (70 - distance) * 2.1; drop.x += dx / distance * speed * dt; drop.y += dy / distance * speed * dt; }
      drop.dead = distance < 7;
    }
  }

  function updateEffects(dt) {
    for (const effect of state.effects) {
      effect.age += dt;
      if (effect.kind !== 'nova') { effect.x += effect.vx * dt; effect.y += effect.vy * dt; effect.vx *= Math.pow(0.06, dt); effect.vy *= Math.pow(0.06, dt); }
    }
  }

  function setKey(code, active) { active ? keys.add(code) : keys.delete(code); manualUntil = performance.now() + 1200; }
  window.GothicSimulation = { WORLD_W, WORLD_H, FIXED_STEP, MAX_ENEMIES, state, reset, step, setKey };
  reset();
})();
