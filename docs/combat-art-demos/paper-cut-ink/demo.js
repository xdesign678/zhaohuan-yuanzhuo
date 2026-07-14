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

  const COLOR = {
    paper: '#d8c297', paperLight: '#ead9b3', paperShadow: '#9a815f',
    ink: '#171b18', inkWash: '#38443b', bone: '#e9dcb9',
    red: '#a63f32', redLight: '#d76a4e', jade: '#4f9a83',
    jadeLight: '#a8d4bd', gold: '#c99131',
  };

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
    time: 0, spawnClock: 0, novaClock: 2.2, shake: 0, flash: 0,
    player: null, summons: [], enemies: [], projectiles: [], effects: [], drops: [],
  };

  const paperMarks = Array.from({ length: 92 }, (_, index) => ({
    x: random() * WORLD_W,
    y: random() * WORLD_H,
    length: 4 + random() * 19,
    angle: random() * Math.PI,
    alpha: 0.04 + random() * 0.1,
    kind: index % 7,
  }));

  function makeRandom(seed) {
    return () => {
      seed |= 0;
      seed = seed + 0x6d2b79f5 | 0;
      let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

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
    for (let i = 0; i < 44; i++) spawnEnemy(true);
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
    state.enemies.push({
      id: `enemy-${nextId++}`, role: 'enemy', kind: def.kind, x, y, hp, maxHp: hp,
      speed: def.speed * (0.86 + random() * 0.26), scale: def.scale * (elite ? 1.28 : 1),
      tint: elite ? 0xffd45f : def.tint, elite, hit: 0, attackClock: random() * 0.7,
      sway: random() * Math.PI * 2, dead: false,
    });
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

  function addSparkBurst(x, y, color, count = 8, force = 28) {
    for (let i = 0; i < count; i++) {
      const angle = random() * Math.PI * 2;
      const speed = force * (0.35 + random() * 0.8);
      state.effects.push({
        id: `fx-${nextId++}`, kind: 'spark', x, y,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        age: 0, life: 0.28 + random() * 0.4, size: 1.2 + random() * 2.8, color,
      });
    }
  }

  function addTrail(projectile) {
    state.effects.push({
      id: `fx-${nextId++}`, kind: 'trail', x: projectile.x, y: projectile.y,
      vx: -projectile.vx * 0.018, vy: -projectile.vy * 0.018,
      age: 0, life: 0.22, size: projectile.size * 1.35, color: projectile.color,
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
          const shotAngle = Math.atan2(target.y - summon.y, target.x - summon.x);
          const velocity = summon.kind === 'firesprite' ? 145 : 125;
          state.projectiles.push({
            id: `shot-${nextId++}`, x: summon.x, y: summon.y - 5,
            vx: Math.cos(shotAngle) * velocity, vy: Math.sin(shotAngle) * velocity,
            targetId: target.id, damage: summon.kind === 'firesprite' ? 25 : 20,
            color: summon.color, size: summon.kind === 'firesprite' ? 3.3 : 2.4,
            age: 0, life: 2.1, trailClock: 0, dead: false,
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

  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    viewWidth = Math.max(1, Math.round(rect.width));
    viewHeight = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(viewWidth * dpr);
    canvas.height = Math.round(viewHeight * dpr);
  }

  function polygon(points, fill, stroke = null, lineWidth = 1) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i++) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lineWidth; ctx.stroke(); }
  }

  function drawGround() {
    ctx.fillStyle = COLOR.paper;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    ctx.save();
    ctx.globalAlpha = 0.23;
    ctx.strokeStyle = COLOR.paperShadow;
    ctx.lineWidth = 0.6;
    for (let x = -40; x < WORLD_W + 40; x += 32) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 95, WORLD_H);
      ctx.stroke();
    }
    for (let y = 18; y < WORLD_H; y += 31) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(WORLD_W, y + 4);
      ctx.stroke();
    }
    ctx.restore();
    for (const mark of paperMarks) {
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.angle);
      ctx.globalAlpha = mark.alpha;
      ctx.strokeStyle = mark.kind === 0 ? COLOR.red : COLOR.inkWash;
      ctx.lineWidth = mark.kind === 0 ? 1.4 : 0.65;
      ctx.beginPath();
      ctx.moveTo(-mark.length / 2, 0);
      ctx.quadraticCurveTo(0, mark.kind % 2 ? 1.6 : -1.2, mark.length / 2, 0);
      ctx.stroke();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(WORLD_W / 2, WORLD_H / 2);
    ctx.rotate(-0.11);
    ctx.globalAlpha = 0.13;
    ctx.strokeStyle = COLOR.red;
    ctx.lineWidth = 5;
    ctx.setLineDash([17, 8, 4, 7]);
    ctx.beginPath();
    ctx.arc(0, 0, 88, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    for (let i = 0; i < 8; i++) {
      ctx.rotate(Math.PI / 4);
      polygon([[71, -4], [96, 0], [71, 4], [79, 0]], COLOR.red);
    }
    ctx.restore();
  }

  function drawEnemy(entity) {
    const size = 7.5 * entity.scale / 2.15;
    const bob = Math.sin(state.time * 5 + entity.x * 0.03);
    ctx.save();
    ctx.translate(entity.x, entity.y + bob);
    ctx.fillStyle = COLOR.ink;
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(2, 5, size * 1.2, size * 0.36, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    if (entity.elite) {
      ctx.strokeStyle = COLOR.gold;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, -4, size * 1.8, 0, Math.PI * 2);
      ctx.stroke();
    }
    const body = entity.hit > 0 ? COLOR.redLight : COLOR.ink;
    polygon([[-size * 1.1, 4], [-size * .72, -5], [-size * 1.35, -9], [-size * .4, -10], [0, -15], [size * .4, -10], [size * 1.35, -9], [size * .72, -5], [size * 1.1, 4], [0, 1]], body);
    polygon([[-size, 2], [-size * .42, -7], [0, 1]], COLOR.inkWash);
    polygon([[size, 2], [size * .42, -7], [0, 1]], entity.elite ? COLOR.red : COLOR.jade);
    if (entity.kind === 'bat') {
      polygon([[-size * .5, -9], [-size * 1.8, -15], [-size * 1.25, -4]], COLOR.ink);
      polygon([[size * .5, -9], [size * 1.8, -15], [size * 1.25, -4]], COLOR.ink);
    } else if (entity.kind === 'ghost') {
      polygon([[-size, 3], [-size * .55, 9], [0, 4], [size * .55, 9], [size, 3]], COLOR.inkWash);
    } else if (entity.kind === 'slime') {
      polygon([[-size * 1.2, 4], [-size * .8, 8], [-size * .25, 4], [size * .3, 8], [size * 1.15, 3]], COLOR.ink);
    }
    polygon([[-size * .56, -14], [-size * .2, -19], [0, -16], [size * .24, -20], [size * .58, -14], [size * .38, -7], [0, -5], [-size * .4, -7]], COLOR.bone, COLOR.ink, .8);
    polygon([[-size * .31, -13], [-size * .12, -11], [-size * .3, -9]], COLOR.ink);
    polygon([[size * .31, -13], [size * .12, -11], [size * .3, -9]], COLOR.ink);
    ctx.fillStyle = entity.elite ? COLOR.gold : COLOR.red;
    ctx.fillRect(-.8, -8.5, 1.6, 2.5);
    if (entity.hp < entity.maxHp) {
      ctx.fillStyle = COLOR.ink;
      ctx.fillRect(-8, -25, 16, 2.4);
      ctx.fillStyle = entity.elite ? COLOR.gold : COLOR.red;
      ctx.fillRect(-8, -25, 16 * Math.max(0, entity.hp / entity.maxHp), 2.4);
    }
    ctx.restore();
  }

  function drawPlayer(entity) {
    const bob = Math.sin(state.time * 5) * .6;
    ctx.save();
    ctx.translate(entity.x, entity.y + bob);
    ctx.globalAlpha = .25;
    ctx.fillStyle = COLOR.ink;
    ctx.beginPath(); ctx.ellipse(3, 6, 13, 4, -.1, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (entity.hit > 0) {
      ctx.strokeStyle = COLOR.redLight;
      ctx.lineWidth = 2;
      ctx.strokeRect(-14, -26, 28, 32);
    }
    polygon([[-13, 6], [-9, -14], [-3, -25], [4, -21], [9, -12], [14, 6], [3, 1], [-2, 7]], COLOR.ink, COLOR.bone, 1);
    polygon([[-9, 5], [-5, -13], [0, -2], [1, 7]], COLOR.jade);
    polygon([[1, 7], [0, -2], [8, -12], [12, 5]], COLOR.inkWash);
    polygon([[-4, -22], [0, -28], [5, -23], [3, -17], [-2, -16]], COLOR.bone, COLOR.ink, .8);
    ctx.strokeStyle = COLOR.gold;
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(8, -17); ctx.lineTo(15, 7); ctx.stroke();
    ctx.beginPath(); ctx.arc(7, -20, 4, -.9, 1.7); ctx.stroke();
    ctx.restore();
  }

  function drawSummon(summon) {
    const bob = Math.sin(state.time * 7 + summon.angle) * 1.2;
    ctx.save();
    ctx.translate(summon.x, summon.y + bob);
    ctx.globalAlpha = .22;
    ctx.fillStyle = COLOR.ink;
    ctx.beginPath(); ctx.ellipse(2, 3, 7, 2.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    if (summon.kind === 'firesprite') {
      polygon([[0, -15], [5, -8], [9, -11], [8, -2], [3, 3], [-5, 1], [-8, -5], [-4, -12]], COLOR.redLight, COLOR.ink, 1);
      polygon([[0, -10], [4, -5], [1, 0], [-4, -3]], COLOR.gold);
    } else if (summon.kind === 'hawk') {
      polygon([[-13, -5], [-4, -12], [0, -7], [5, -12], [14, -6], [5, 0], [0, -2], [-5, 0]], COLOR.jade, COLOR.ink, 1);
      polygon([[-2, -8], [1, -13], [4, -7], [1, -4]], COLOR.bone);
    } else {
      polygon([[-8, 3], [-6, -8], [0, -13], [7, -7], [8, 3], [0, 0]], COLOR.bone, COLOR.ink, 1);
      polygon([[-6, 2], [0, -5], [7, 2]], COLOR.jade);
      ctx.fillStyle = COLOR.ink; ctx.fillRect(-3, -9, 2, 2); ctx.fillRect(2, -9, 2, 2);
    }
    ctx.restore();
  }

  function drawCombat() {
    for (const drop of state.drops) {
      ctx.save();
      ctx.translate(drop.x, drop.y + Math.sin(drop.bob) * 1.5);
      ctx.rotate(Math.PI / 4);
      polygon([[-3, -3], [2, -5], [5, 1], [0, 5], [-5, 1]], COLOR.gold, COLOR.bone, .7);
      ctx.restore();
    }

    if (state.novaClock < .8) {
      const pulse = 1 - state.novaClock / .8;
      ctx.save();
      ctx.globalAlpha = .55 + pulse * .35;
      ctx.strokeStyle = COLOR.red;
      ctx.lineWidth = 2.4;
      ctx.setLineDash([9, 5, 2, 5]);
      ctx.beginPath();
      ctx.arc(state.player.x, state.player.y, 112, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const units = [state.player, ...state.summons, ...state.enemies].sort((a, b) => a.y - b.y);
    for (const unit of units) {
      if (unit.role === 'player') drawPlayer(unit);
      else if (unit.role === 'ally') drawSummon(unit);
      else drawEnemy(unit);
    }

    for (const projectile of state.projectiles) {
      const angle = Math.atan2(projectile.vy, projectile.vx);
      ctx.save();
      ctx.translate(projectile.x, projectile.y);
      ctx.rotate(angle);
      polygon([[-6, -2], [3, -3], [8, 0], [3, 3], [-6, 2], [-2, 0]], projectile.size > 3 ? COLOR.redLight : COLOR.jadeLight, COLOR.bone, .6);
      ctx.restore();
    }

    for (const effect of state.effects) {
      const progress = effect.age / effect.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      if (effect.kind === 'nova') {
        const radius = effect.size * progress;
        ctx.strokeStyle = COLOR.jadeLight;
        ctx.lineWidth = 3 * (1 - progress) + .6;
        ctx.setLineDash([13, 5, 3, 5]);
        ctx.beginPath(); ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2); ctx.stroke();
        ctx.rotate(progress * .3);
        for (let i = 0; i < 12; i++) {
          ctx.save();
          ctx.translate(effect.x, effect.y);
          ctx.rotate(i * Math.PI / 6);
          polygon([[radius - 8, -2], [radius + 6, 0], [radius - 8, 2], [radius - 3, 0]], COLOR.jadeLight);
          ctx.restore();
        }
      } else {
        ctx.translate(effect.x, effect.y);
        ctx.rotate(effect.vx + effect.vy);
        const size = effect.size * (1 - progress * .45);
        polygon([[-size, -size * .25], [size * .5, -size], [size, size * .2], [-size * .35, size]], effect.kind === 'trail' ? COLOR.jadeLight : COLOR.redLight);
      }
      ctx.restore();
    }
  }

  function drawFrame() {
    const started = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = COLOR.paperShadow;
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
    drawCombat();
    if (state.flash > 0) {
      ctx.globalAlpha = state.flash * 1.8;
      ctx.fillStyle = COLOR.jadeLight;
      ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }
    ctx.restore();
    perf.renderMs = smooth(perf.renderMs, performance.now() - started, .12);
  }

  const perf = { fps: 60, frames: 0, stamp: performance.now(), domStamp: 0, renderMs: 0 };
  function smooth(previous, next, amount) { return previous ? previous + (next - previous) * amount : next; }

  function updateMetrics(now) {
    perf.frames++;
    const elapsed = now - perf.stamp;
    if (elapsed >= 500) {
      perf.fps = perf.frames * 1000 / elapsed;
      perf.frames = 0;
      perf.stamp = now;
    }
    if (now - perf.domStamp < 200) return;
    perf.domStamp = now;
    $('fps-value').textContent = Math.round(perf.fps);
    $('ms-value').textContent = perf.renderMs.toFixed(2);
    $('enemy-value').textContent = state.enemies.length;
    $('hp-bar').style.transform = `scaleX(${Math.max(0, state.player.hp / state.player.maxHp)})`;
    $('nova-hand').style.transform = `rotate(${(1 - state.novaClock / 4.4) * 360}deg)`;
  }

  let previousTime = performance.now();
  let accumulator = 0;
  function frame(now) {
    const delta = Math.min(.1, Math.max(0, (now - previousTime) / 1000));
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

  function setPaused(value) {
    paused = value;
    $('pause-btn').classList.toggle('pressed', paused);
    $('pause-btn').setAttribute('aria-pressed', String(paused));
    $('pause-btn').querySelector('span').textContent = paused ? '继续' : '暂停';
    $('pause-curtain').hidden = !paused;
  }

  function pressDirection(code, active) {
    if (active) {
      keys.add(code);
      manualUntil = performance.now() + 1200;
    } else keys.delete(code);
  }

  $('pause-btn').addEventListener('click', () => setPaused(!paused));
  $('restart-btn').addEventListener('click', () => { resetSimulation(); setPaused(false); });
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    if ((event.code === 'KeyP' || event.code === 'Space') && !event.repeat) setPaused(!paused);
    else if (event.code === 'KeyR' && !event.repeat) { resetSimulation(); setPaused(false); }
    else {
      keys.add(event.code);
      manualUntil = performance.now() + 1200;
    }
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('blur', () => keys.clear());
  document.querySelectorAll('[data-code]').forEach(button => {
    const code = button.dataset.code;
    button.addEventListener('pointerdown', event => {
      event.preventDefault();
      try { button.setPointerCapture(event.pointerId); } catch {}
      button.classList.add('pressed');
      pressDirection(code, true);
    });
    const release = () => { button.classList.remove('pressed'); pressDirection(code, false); };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('lostpointercapture', release);
  });

  new ResizeObserver(resizeCanvas).observe(canvas);
  window.addEventListener('resize', resizeCanvas);
  resetSimulation();
  resizeCanvas();
  requestAnimationFrame(frame);
})();
