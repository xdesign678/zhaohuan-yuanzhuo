(() => {
  'use strict';

  const WORLD_W = 480;
  const WORLD_H = 300;
  const FIXED_STEP = 1 / 60;
  const MAX_ENEMIES = 96;
  const $ = id => document.getElementById(id);
  const canvas = $('battle-canvas');
  const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
  const keys = new Set();

  const ENEMY_TYPES = [
    { kind: 'bat', hp: 30, speed: 30, scale: 2.15, tint: 0xb993ff },
    { kind: 'slime', hp: 42, speed: 19, scale: 2.1, tint: 0x6df0bd },
    { kind: 'zombie', hp: 55, speed: 16, scale: 2.2, tint: 0xd2c08b },
    { kind: 'ghost', hp: 36, speed: 23, scale: 2.15, tint: 0x8ed7ff },
  ];

  const SUMMON_BLUEPRINTS = [
    { id: 'summon-skeleton', kind: 'skeleton', angle: 0.3, radius: 31, speed: 0.85, fireRate: 0.54, color: 0xe9f4ff },
    { id: 'summon-fire', kind: 'firesprite', angle: 2.35, radius: 36, speed: -0.72, fireRate: 0.43, color: 0xff8b4c },
    { id: 'summon-hawk', kind: 'hawk', angle: 4.5, radius: 43, speed: 1.08, fireRate: 0.7, color: 0x7be8ff },
  ];

  let random = makeRandom(0x51a7cafe);
  let nextId = 1;
  let paused = false;
  let manualUntil = 0;
  let viewWidth = 1;
  let viewHeight = 1;
  let dpr = 1;

  const state = {
    time: 0,
    spawnClock: 0,
    novaClock: 2.2,
    shake: 0,
    flash: 0,
    player: null,
    summons: [],
    enemies: [],
    projectiles: [],
    effects: [],
    drops: [],
  };

  function makeRandom(seed) {
    return () => {
      seed |= 0;
      seed = seed + 0x6d2b79f5 | 0;
      let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
      value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
      return ((value ^ value >>> 14) >>> 0) / 4294967296;
    };
  }

  const decorRandom = makeRandom(0xa1145eed);
  const decor = Array.from({ length: 46 }, (_, index) => ({
    x: 8 + decorRandom() * (WORLD_W - 16),
    y: 10 + decorRandom() * (WORLD_H - 20),
    kind: index % 5,
    scale: 0.7 + decorRandom() * 0.65,
    angle: decorRandom() * Math.PI,
  }));

  function resetSimulation() {
    random = makeRandom(0x51a7cafe);
    nextId = 1;
    state.time = 0;
    state.spawnClock = 0.1;
    state.novaClock = 2.2;
    state.shake = 0;
    state.flash = 0;
    state.player = { id: 'player', role: 'player', kind: 'player', x: WORLD_W / 2, y: WORLD_H / 2, hp: 96, maxHp: 100, hit: 0 };
    state.summons = SUMMON_BLUEPRINTS.map(item => ({ ...item, role: 'ally', x: 0, y: 0, cooldown: random() * item.fireRate }));
    state.enemies = [];
    state.projectiles = [];
    state.effects = [];
    state.drops = [];
    for (let index = 0; index < 44; index++) spawnEnemy(true);
    updateStatus('战斗已按相同种子重新开始');
  }

  function spawnEnemy(initial = false) {
    const definition = ENEMY_TYPES[(random() * ENEMY_TYPES.length) | 0];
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
    const hp = definition.hp * (elite ? 2.4 : 1);
    state.enemies.push({
      id: `enemy-${nextId++}`,
      role: 'enemy',
      kind: definition.kind,
      x,
      y,
      hp,
      maxHp: hp,
      speed: definition.speed * (0.86 + random() * 0.26),
      scale: definition.scale * (elite ? 1.28 : 1),
      tint: elite ? 0xffd45f : definition.tint,
      elite,
      hit: 0,
      attackClock: random() * 0.7,
      sway: random() * Math.PI * 2,
      dead: false,
    });
  }

  function nearestEnemy(x, y, maxDistance = 250) {
    let best = null;
    let bestDistanceSquared = maxDistance * maxDistance;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      const dx = enemy.x - x;
      const dy = enemy.y - y;
      const distanceSquared = dx * dx + dy * dy;
      if (distanceSquared < bestDistanceSquared) {
        bestDistanceSquared = distanceSquared;
        best = enemy;
      }
    }
    return best;
  }

  function addSparkBurst(x, y, color, count = 8, force = 28) {
    for (let index = 0; index < count; index++) {
      const angle = random() * Math.PI * 2;
      const speed = force * (0.35 + random() * 0.8);
      state.effects.push({
        id: `fx-${nextId++}`,
        kind: 'spark',
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        age: 0,
        life: 0.28 + random() * 0.4,
        size: 1.2 + random() * 2.8,
        color,
      });
    }
  }

  function addTrail(projectile) {
    state.effects.push({
      id: `fx-${nextId++}`,
      kind: 'trail',
      x: projectile.x,
      y: projectile.y,
      vx: -projectile.vx * 0.018,
      vy: -projectile.vy * 0.018,
      age: 0,
      life: 0.22,
      size: projectile.size * 1.35,
      color: projectile.color,
    });
  }

  function killEnemy(enemy, color) {
    if (enemy.dead) return;
    enemy.dead = true;
    state.shake = Math.max(state.shake, enemy.elite ? 0.32 : 0.16);
    addSparkBurst(enemy.x, enemy.y, color || enemy.tint, enemy.elite ? 18 : 9, enemy.elite ? 44 : 29);
    if (state.drops.length < 28 && random() < 0.68) {
      state.drops.push({ id: `drop-${nextId++}`, x: enemy.x, y: enemy.y, bob: random() * 6.28 });
    }
  }

  function castNova() {
    const { x, y } = state.player;
    state.effects.push({ id: `fx-${nextId++}`, kind: 'nova', x, y, age: 0, life: 0.8, size: 115, color: 0x75f7dc });
    state.flash = 0.22;
    state.shake = 0.45;
    for (const enemy of state.enemies) {
      if (enemy.dead) continue;
      const distance = Math.hypot(enemy.x - x, enemy.y - y);
      if (distance < 112) {
        enemy.hp -= 45 * (1 - distance / 180);
        enemy.hit = 0.12;
        if (enemy.hp <= 0) killEnemy(enemy, 0x75f7dc);
      }
    }
    addSparkBurst(x, y, 0xb8fff2, 24, 62);
  }

  function stepSimulation(dt) {
    state.time += dt;
    if (state.time > 90) resetSimulation();
    const player = state.player;
    let moveX = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
    let moveY = (keys.has('ArrowDown') || keys.has('KeyS') ? 1 : 0) - (keys.has('ArrowUp') || keys.has('KeyW') ? 1 : 0);
    if (moveX || moveY || performance.now() < manualUntil) {
      const length = Math.hypot(moveX, moveY) || 1;
      player.x += moveX / length * 76 * dt;
      player.y += moveY / length * 76 * dt;
    } else {
      const targetX = WORLD_W / 2 + Math.sin(state.time * 0.42) * 62;
      const targetY = WORLD_H / 2 + Math.sin(state.time * 0.68 + 0.8) * 39;
      player.x += (targetX - player.x) * Math.min(1, dt * 2.4);
      player.y += (targetY - player.y) * Math.min(1, dt * 2.4);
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
          const shotAngle = Math.atan2(target.y - summon.y, target.x - summon.x);
          const velocity = summon.kind === 'firesprite' ? 145 : 125;
          state.projectiles.push({
            id: `shot-${nextId++}`,
            x: summon.x,
            y: summon.y - 5,
            vx: Math.cos(shotAngle) * velocity,
            vy: Math.sin(shotAngle) * velocity,
            targetId: target.id,
            damage: summon.kind === 'firesprite' ? 25 : 20,
            color: summon.color,
            size: summon.kind === 'firesprite' ? 3.3 : 2.4,
            age: 0,
            life: 2.1,
            trailClock: 0,
            dead: false,
          });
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

    for (const projectile of state.projectiles) {
      if (projectile.dead) continue;
      projectile.age += dt;
      projectile.life -= dt;
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.trailClock -= dt;
      if (projectile.trailClock <= 0) { addTrail(projectile); projectile.trailClock = 0.035; }
      let target = state.enemies.find(enemy => enemy.id === projectile.targetId && !enemy.dead);
      if (!target) target = nearestEnemy(projectile.x, projectile.y, 34);
      if (target && Math.hypot(target.x - projectile.x, target.y - projectile.y) < 9) {
        target.hp -= projectile.damage;
        target.hit = 0.1;
        projectile.dead = true;
        addSparkBurst(projectile.x, projectile.y, projectile.color, 4, 17);
        if (target.hp <= 0) killEnemy(target, projectile.color);
      }
      if (projectile.life <= 0 || projectile.x < -30 || projectile.x > WORLD_W + 30 || projectile.y < -30 || projectile.y > WORLD_H + 30) projectile.dead = true;
    }

    for (const drop of state.drops) {
      drop.bob += dt * 3;
      const dx = player.x - drop.x;
      const dy = player.y - drop.y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < 70) {
        const speed = 26 + (70 - distance) * 2.1;
        drop.x += dx / distance * speed * dt;
        drop.y += dy / distance * speed * dt;
      }
      drop.dead = distance < 7;
    }

    for (const effect of state.effects) {
      effect.age += dt;
      if (effect.kind !== 'nova') {
        effect.x += effect.vx * dt;
        effect.y += effect.vy * dt;
        effect.vx *= Math.pow(0.06, dt);
        effect.vy *= Math.pow(0.06, dt);
      }
    }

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

  function path(fill, stroke = '#171713', lineWidth = 2.3) {
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();
    }
  }

  function ellipse(x, y, radiusX, radiusY, fill, stroke = '#171713', lineWidth = 2.3) {
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    path(fill, stroke, lineWidth);
  }

  function drawGround() {
    ctx.fillStyle = '#353927';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(18,20,14,.38)';
    for (let y = -18; y < WORLD_H + 18; y += 18) {
      const offset = ((y / 18) & 1) ? -16 : 0;
      for (let x = offset; x < WORLD_W + 32; x += 32) {
        ctx.beginPath();
        ctx.moveTo(x + 1, y + 1);
        ctx.lineTo(x + 29, y + 2);
        ctx.lineTo(x + 31, y + 16);
        ctx.lineTo(x + 2, y + 17);
        ctx.closePath();
        ctx.stroke();
      }
    }
    const lift = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 20, WORLD_W / 2, WORLD_H / 2, 250);
    lift.addColorStop(0, 'rgba(106,102,73,.25)');
    lift.addColorStop(0.58, 'rgba(52,56,39,.02)');
    lift.addColorStop(1, 'rgba(8,10,7,.58)');
    ctx.fillStyle = lift;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    for (const item of decor) {
      ctx.save();
      ctx.translate(item.x, item.y);
      ctx.rotate(item.angle);
      ctx.scale(item.scale, item.scale);
      if (item.kind < 2) {
        ctx.strokeStyle = 'rgba(24,29,18,.75)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(-4, 0); ctx.lineTo(4, 0);
        ctx.moveTo(-1, -4); ctx.lineTo(0, 4);
        ctx.stroke();
      } else if (item.kind === 2) {
        ellipse(0, 0, 2.2, 1.3, '#5b593e', null);
      } else {
        ctx.fillStyle = item.kind === 3 ? '#746631' : '#424a2c';
        ctx.fillRect(-1.2, -1.2, 2.4, 2.4);
      }
      ctx.restore();
    }
  }

  function drawShadow(entity, width, opacity = 0.42) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ellipse(entity.x + 2.5, entity.y + 3.5, width, width * 0.36, '#0b0c09', null);
    ctx.restore();
  }

  function drawSkullEnemy(enemy) {
    const size = enemy.elite ? 1.28 : 1;
    const bob = Math.sin(state.time * 5 + enemy.sway) * 0.8;
    ctx.save();
    ctx.translate(enemy.x, enemy.y + bob);
    ctx.scale(size, size);
    const fur = enemy.kind === 'bat' ? '#2a2725' : enemy.kind === 'slime' ? '#303b2d' : enemy.kind === 'ghost' ? '#344044' : '#343127';
    const bone = enemy.hit > 0 ? '#f2dfbd' : '#b8a681';
    ctx.beginPath();
    ctx.moveTo(-7, 4); ctx.lineTo(-10, -3); ctx.lineTo(-5, -10); ctx.lineTo(0, -7);
    ctx.lineTo(5, -10); ctx.lineTo(10, -3); ctx.lineTo(7, 5); ctx.lineTo(0, 8); ctx.closePath();
    path(fur);
    if (enemy.elite) {
      ctx.strokeStyle = '#171713';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-4, -10); ctx.lineTo(-9, -17); ctx.lineTo(-13, -16); ctx.moveTo(-8, -15); ctx.lineTo(-7, -20);
      ctx.moveTo(4, -10); ctx.lineTo(9, -17); ctx.lineTo(13, -16); ctx.moveTo(8, -15); ctx.lineTo(7, -20);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-5.8, -7); ctx.quadraticCurveTo(0, -12, 5.8, -7);
    ctx.lineTo(5, 0); ctx.lineTo(2.2, 3.5); ctx.lineTo(0, 1.8); ctx.lineTo(-2.2, 3.5); ctx.lineTo(-5, 0); ctx.closePath();
    path(bone);
    ellipse(-2.4, -3.4, 1.4, 1.8, '#171713', null);
    ellipse(2.4, -3.4, 1.4, 1.8, '#171713', null);
    ctx.strokeStyle = '#171713';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-2.5, 1.4); ctx.lineTo(2.5, 1.4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-6, 3); ctx.lineTo(-9, 8); ctx.moveTo(6, 3); ctx.lineTo(9, 8); ctx.stroke();
    ctx.restore();

    if (enemy.hp < enemy.maxHp) {
      ctx.fillStyle = '#171713';
      ctx.fillRect(enemy.x - 8, enemy.y - (enemy.elite ? 25 : 18), 16, 3);
      ctx.fillStyle = enemy.elite ? '#e3a83c' : '#a33a29';
      ctx.fillRect(enemy.x - 7, enemy.y - (enemy.elite ? 24 : 17), 14 * Math.max(0, enemy.hp / enemy.maxHp), 1);
    }
  }

  function drawPlayer(player) {
    const bob = Math.sin(state.time * 5) * 0.45;
    ctx.save();
    ctx.translate(player.x, player.y + bob);
    ctx.beginPath();
    ctx.moveTo(0, -15); ctx.lineTo(8, -6); ctx.lineTo(11, 10); ctx.lineTo(3, 8);
    ctx.lineTo(0, 13); ctx.lineTo(-3, 8); ctx.lineTo(-11, 10); ctx.lineTo(-8, -6); ctx.closePath();
    path(player.hit > 0 ? '#3f8f83' : '#173f40', '#171713', 2.8);
    ctx.beginPath();
    ctx.moveTo(-7, -8); ctx.quadraticCurveTo(0, -16, 7, -8); ctx.lineTo(4, -2); ctx.lineTo(-4, -2); ctx.closePath();
    path('#236a66');
    ellipse(0, -7, 3.5, 4.2, '#1b2421');
    ctx.strokeStyle = '#6fd4ba';
    ctx.lineWidth = 1.3;
    ctx.beginPath(); ctx.moveTo(-4, 1); ctx.lineTo(0, 6); ctx.lineTo(4, 1); ctx.stroke();
    ctx.strokeStyle = '#171713';
    ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.moveTo(8, -3); ctx.lineTo(15, -14); ctx.stroke();
    ellipse(16, -16, 3.3, 3.3, '#5fd7c2', '#171713', 2);
    ctx.restore();
  }

  function drawSkeleton(summon) {
    ctx.save();
    ctx.translate(summon.x, summon.y + Math.sin(state.time * 6) * 0.8);
    ctx.beginPath(); ctx.moveTo(-7, 6); ctx.lineTo(-5, -5); ctx.lineTo(0, -10); ctx.lineTo(5, -5); ctx.lineTo(7, 6); ctx.closePath();
    path('#466d64');
    ellipse(0, -7, 5.3, 5, '#c7b991');
    ellipse(-2, -8, 1.2, 1.5, '#171713', null);
    ellipse(2, -8, 1.2, 1.5, '#171713', null);
    ctx.restore();
  }

  function drawFireSprite(summon) {
    ctx.save();
    ctx.translate(summon.x, summon.y + Math.sin(state.time * 7 + 1) * 0.7);
    ctx.beginPath();
    ctx.moveTo(-9, 4); ctx.quadraticCurveTo(-5, -6, 0, -5); ctx.quadraticCurveTo(6, -7, 9, 1);
    ctx.lineTo(6, 7); ctx.lineTo(-5, 7); ctx.closePath();
    path('#ef7b22');
    ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(-8, -11); ctx.lineTo(-1, -7); ctx.moveTo(5, -4); ctx.lineTo(8, -11); ctx.lineTo(1, -7); path('#ef7b22');
    ctx.beginPath(); ctx.moveTo(-7, 4); ctx.quadraticCurveTo(-15, 0, -14, -9); ctx.quadraticCurveTo(-8, -5, -6, 1); path('#b83f20');
    ellipse(-2.5, 0, 1, 1.4, '#171713', null); ellipse(2.5, 0, 1, 1.4, '#171713', null);
    ctx.restore();
  }

  function drawHawk(summon) {
    ctx.save();
    ctx.translate(summon.x, summon.y - 4 + Math.sin(state.time * 8 + 2) * 1.4);
    ctx.beginPath();
    ctx.moveTo(0, 2); ctx.lineTo(-12, -5); ctx.lineTo(-7, 3); ctx.lineTo(0, 7);
    ctx.lineTo(7, 3); ctx.lineTo(12, -5); ctx.lineTo(0, 2); ctx.closePath();
    path('#588f83');
    ctx.beginPath(); ctx.moveTo(-3, 0); ctx.lineTo(0, -6); ctx.lineTo(3, 0); ctx.lineTo(0, 4); ctx.closePath(); path('#9acabb');
    ctx.restore();
  }

  function drawSummon(summon) {
    if (summon.kind === 'skeleton') drawSkeleton(summon);
    else if (summon.kind === 'firesprite') drawFireSprite(summon);
    else drawHawk(summon);
  }

  function drawDrop(drop) {
    const y = drop.y + Math.sin(drop.bob) * 1.5;
    ctx.save();
    ctx.translate(drop.x, y);
    ctx.beginPath(); ctx.moveTo(0, -5); ctx.lineTo(4, 0); ctx.lineTo(0, 6); ctx.lineTo(-4, 0); ctx.closePath();
    path('#e3a83c', '#171713', 1.6);
    ctx.beginPath(); ctx.moveTo(0, -3); ctx.lineTo(1, 0); ctx.lineTo(0, 3); ctx.strokeStyle = '#ffd06a'; ctx.lineWidth = 1; ctx.stroke();
    ctx.restore();
  }

  function drawEffects() {
    for (const projectile of state.projectiles) {
      const color = `#${projectile.color.toString(16).padStart(6, '0')}`;
      ellipse(projectile.x, projectile.y, projectile.size, projectile.size * 0.72, color, '#171713', 1.2);
    }
    for (const effect of state.effects) {
      const progress = effect.age / effect.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      if (effect.kind === 'nova') {
        ctx.strokeStyle = '#b9f5df';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.size * progress, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = '#236a66';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.size * progress + 3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const color = `#${effect.color.toString(16).padStart(6, '0')}`;
        const size = effect.size * (1 - progress * 0.5);
        ctx.translate(effect.x, effect.y);
        ctx.rotate(progress * 1.8);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -size * 1.5); ctx.lineTo(size * 0.45, -size * 0.35); ctx.lineTo(size * 1.4, 0);
        ctx.lineTo(size * 0.45, size * 0.35); ctx.lineTo(0, size * 1.5); ctx.lineTo(-size * 0.45, size * 0.35);
        ctx.lineTo(-size * 1.4, 0); ctx.lineTo(-size * 0.45, -size * 0.35); ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  const perf = { fps: 60, frames: 0, stamp: performance.now(), drawMs: 0, domStamp: 0 };

  function drawFrame() {
    const started = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#25291d';
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    const scale = Math.min(viewWidth / WORLD_W, viewHeight / WORLD_H);
    const offsetX = (viewWidth - WORLD_W * scale) / 2;
    const offsetY = (viewHeight - WORLD_H * scale) / 2;
    const jitterX = Math.sin(state.time * 173) * state.shake * 4;
    const jitterY = Math.cos(state.time * 137) * state.shake * 3;
    ctx.save();
    ctx.translate(offsetX + jitterX * scale, offsetY + jitterY * scale);
    ctx.scale(scale, scale);
    ctx.beginPath(); ctx.rect(0, 0, WORLD_W, WORLD_H); ctx.clip();
    drawGround();
    for (const drop of state.drops) drawDrop(drop);
    const units = [state.player, ...state.summons, ...state.enemies].sort((a, b) => a.y - b.y);
    for (const unit of units) {
      drawShadow(unit, unit.role === 'player' ? 12 : unit.role === 'enemy' ? (unit.elite ? 12 : 8) : 8);
      if (unit.role === 'player') drawPlayer(unit);
      else if (unit.role === 'ally') drawSummon(unit);
      else drawSkullEnemy(unit);
    }
    drawEffects();
    if (state.flash > 0) {
      ctx.globalAlpha = state.flash * 0.42;
      ctx.fillStyle = '#b9f5df';
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
    ctx.restore();
    const elapsed = performance.now() - started;
    perf.drawMs = perf.drawMs ? perf.drawMs + (elapsed - perf.drawMs) * 0.1 : elapsed;
  }

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    viewWidth = Math.max(1, Math.round(rect.width));
    viewHeight = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);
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
    $('fps').textContent = Math.round(perf.fps);
    $('frame-ms').textContent = perf.drawMs.toFixed(2);
    $('enemy-count').textContent = state.enemies.length;
    $('health-fill').style.width = `${Math.max(0, state.player.hp / state.player.maxHp * 100)}%`;
    $('nova-time').textContent = Math.max(0, state.novaClock).toFixed(1);
  }

  function updateStatus(message) {
    $('live-status').textContent = message;
  }

  function togglePause() {
    paused = !paused;
    $('pause-btn').firstChild.textContent = paused ? '继续 ' : '暂停 ';
    $('pause-curtain').hidden = !paused;
    $('dpad-pause').textContent = paused ? '▶' : 'Ⅱ';
    updateStatus(paused ? '战斗已暂停' : '战斗运行中');
  }

  function pressDirection(code, button) {
    keys.add(code);
    button.classList.add('is-active');
    manualUntil = performance.now() + 1200;
  }

  function releaseDirection(code, button) {
    keys.delete(code);
    button.classList.remove('is-active');
  }

  $('pause-btn').addEventListener('click', togglePause);
  $('dpad-pause').addEventListener('click', togglePause);
  $('restart-btn').addEventListener('click', resetSimulation);
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if ((event.code === 'KeyP' || event.code === 'Space') && !event.repeat) { togglePause(); return; }
    if (event.code === 'KeyR' && !event.repeat) { resetSimulation(); return; }
    keys.add(event.code);
    manualUntil = performance.now() + 1200;
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.querySelectorAll('[data-key]').forEach(button => {
    const code = button.dataset.key;
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      button.setPointerCapture(event.pointerId);
      pressDirection(code, button);
    });
    button.addEventListener('pointerup', () => releaseDirection(code, button));
    button.addEventListener('pointercancel', () => releaseDirection(code, button));
    button.addEventListener('lostpointercapture', () => releaseDirection(code, button));
  });
  window.addEventListener('resize', resizeCanvas);
  new ResizeObserver(resizeCanvas).observe(canvas);

  let previousTime = performance.now();
  let accumulator = 0;
  function frame(now) {
    const delta = Math.min(0.1, Math.max(0, (now - previousTime) / 1000));
    previousTime = now;
    if (!paused) {
      accumulator += delta;
      while (accumulator >= FIXED_STEP) {
        stepSimulation(FIXED_STEP);
        accumulator -= FIXED_STEP;
      }
    }
    drawFrame();
    updateMetrics(now);
    requestAnimationFrame(frame);
  }

  resetSimulation();
  resizeCanvas();
  requestAnimationFrame(frame);
})();
