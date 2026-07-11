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
  const ASSET_ROOT = 'assets/runtime/';
  const art = { ready: false, frames: {}, images: new Map() };

  document.body.classList.add('is-loading');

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
  let adaptiveDprCap = null;
  let lowFpsSamples = 0;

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

  const sceneProps = [
    { name: 'dead-tree', x: 42, y: 132, width: 94, height: 94 },
    { name: 'teal-shrine', x: 433, y: 104, width: 72, height: 72 },
    { name: 'gravestones', x: 437, y: 230, width: 60, height: 60 },
    { name: 'rock-cluster', x: 53, y: 247, width: 64, height: 64 },
    { name: 'amber-crystals', x: 382, y: 288, width: 36, height: 36 },
    { name: 'ruined-pillars', x: 119, y: 62, width: 54, height: 54 },
    { name: 'thorn-bush', x: 307, y: 47, width: 46, height: 46 },
    { name: 'stone-arch', x: 213, y: 38, width: 50, height: 50 },
  ];

  async function loadImage(path) {
    const image = new Image();
    image.decoding = 'async';
    image.src = path;
    await image.decode();
    return image;
  }

  async function loadAssets() {
    const response = await fetch(`${ASSET_ROOT}manifest.json`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`图集清单加载失败：${response.status}`);
    const manifest = await response.json();
    art.frames = manifest.frames;
    const loaded = await Promise.all(manifest.atlases.map(async filename => [filename, await loadImage(`${ASSET_ROOT}${filename}`)]));
    loaded.forEach(([filename, image]) => art.images.set(filename, image));
    art.ready = true;
    document.body.classList.remove('is-loading');
    updateStatus(`图集已加载：${manifest.totalFrames} 个真实美术帧`);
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
    for (let index = 0; index < 44; index++) spawnEnemy(true);
    const bossSkin = state.enemies.reduce((best, enemy) => {
      const distance = Math.hypot(enemy.x - WORLD_W / 2, enemy.y - 45);
      return !best || distance < best.distance ? { enemy, distance } : best;
    }, null);
    if (bossSkin) bossSkin.enemy.boss = true;
    updateStatus(paused ? '战斗已按相同种子重开并保持暂停' : '战斗已按相同种子重新开始');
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
      boss: false,
      variant: elite ? 6 : (nextId - 2) % 6,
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
      if (state.time > 8) {
        const bonusSpawn = random() < 0.32;
        if (bonusSpawn && state.enemies.length < MAX_ENEMIES) spawnEnemy(false);
      }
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

  function ellipse(x, y, radiusX, radiusY, fill) {
    ctx.beginPath();
    ctx.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function renderAtlas(name, x, y, width, height, options = {}) {
    const frame = art.frames[name];
    if (!frame) return;
    const image = art.images.get(frame.atlas);
    if (!image) return;
    ctx.save();
    ctx.translate(x, y + (options.bob || 0));
    if (options.flip) ctx.scale(-1, 1);
    if (options.alpha !== undefined) ctx.globalAlpha = options.alpha;
    if (options.hit) ctx.filter = 'brightness(1.8) saturate(.55)';
    ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height, -width * frame.anchorX, -height * frame.anchorY, width, height);
    ctx.restore();
  }

  function renderGround() {
    ctx.fillStyle = '#2b2d20';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    if (art.ready) {
      const image = art.images.get('floors-atlas.webp');
      const placements = [
        ['floor-0', 0, 0], ['floor-1', 240, 0],
        ['floor-2', 0, 150], ['floor-3', 240, 150],
      ];
      for (const [name, x, y] of placements) {
        const frame = art.frames[name];
        ctx.drawImage(image, frame.x, frame.y, frame.width, frame.height, x, y, 240, 150);
      }
    }
    const light = ctx.createRadialGradient(245, 160, 24, 245, 160, 270);
    light.addColorStop(0, 'rgba(126,119,77,.12)');
    light.addColorStop(.55, 'rgba(26,29,20,.02)');
    light.addColorStop(1, 'rgba(4,6,4,.68)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  function renderShadow(entity, width, opacity = .46) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ellipse(entity.x + 2.6, entity.y + 2.5, width, width * .29, '#090a07', null);
    ctx.restore();
  }

  function renderDangerZones() {
    for (const enemy of state.enemies) {
      if (!enemy.boss || enemy.dead) continue;
      const radius = 37 * (1 + Math.sin(state.time * 2.4) * .04);
      const glow = ctx.createRadialGradient(enemy.x, enemy.y, radius * .35, enemy.x, enemy.y, radius);
      glow.addColorStop(0, 'rgba(177,53,38,.04)');
      glow.addColorStop(.72, 'rgba(177,53,38,.16)');
      glow.addColorStop(1, 'rgba(225,78,49,.04)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(enemy.x, enemy.y, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(226,85,58,.82)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function renderEnemy(enemy) {
    const names = ['raider-spear', 'raider-hood', 'raider-bones', 'raider-claw', 'raider-scout', 'raider-cultist'];
    const name = enemy.boss ? 'antler-boss' : enemy.elite ? 'raider-elite' : names[enemy.variant % names.length];
    const size = enemy.boss ? 68 : enemy.elite ? 39 : 28;
    const bob = Math.sin(state.time * (enemy.boss ? 2.2 : 5) + enemy.sway) * (enemy.boss ? .45 : .75);
    renderAtlas(name, enemy.x, enemy.y, size, size, { flip: state.player.x > enemy.x, bob, hit: enemy.hit > 0 });
    if (enemy.hp < enemy.maxHp || enemy.boss) {
      const barWidth = enemy.boss ? 54 : enemy.elite ? 28 : 18;
      const barY = enemy.y - (enemy.boss ? 67 : enemy.elite ? 39 : 27);
      ctx.fillStyle = '#11130e';
      ctx.fillRect(enemy.x - barWidth / 2 - 1, barY - 1, barWidth + 2, enemy.boss ? 5 : 3);
      ctx.fillStyle = enemy.boss ? '#d84e37' : enemy.elite ? '#e3a83c' : '#a33a29';
      ctx.fillRect(enemy.x - barWidth / 2, barY, barWidth * Math.max(0, enemy.hp / enemy.maxHp), enemy.boss ? 3 : 1.5);
    }
  }

  function renderPlayer(player) {
    const target = nearestEnemy(player.x, player.y);
    renderAtlas('summoner', player.x, player.y, 48, 48, {
      flip: Boolean(target && target.x < player.x),
      bob: Math.sin(state.time * 4.2) * .42,
      hit: player.hit > 0,
    });
  }

  function renderSummon(summon) {
    const mapping = {
      skeleton: { name: 'spectral-knight', width: 35, height: 40, phase: 0 },
      firesprite: { name: 'fire-fox', width: 36, height: 34, phase: 1.3 },
      hawk: { name: 'stone-golem', width: 42, height: 42, phase: 2.4 },
    };
    const spec = mapping[summon.kind];
    const target = nearestEnemy(summon.x, summon.y);
    renderAtlas(spec.name, summon.x, summon.y, spec.width, spec.height, {
      flip: Boolean(target && target.x < summon.x),
      bob: Math.sin(state.time * 5.4 + spec.phase) * .72,
    });
  }

  function renderDrop(drop) {
    renderAtlas('amber-crystals', drop.x, drop.y + Math.sin(drop.bob) * 1.5, 12, 12);
  }

  function renderEffects() {
    for (const projectile of state.projectiles) {
      const color = `#${projectile.color.toString(16).padStart(6, '0')}`;
      ctx.save();
      ctx.globalAlpha = .22;
      ellipse(projectile.x, projectile.y, projectile.size * 2.6, projectile.size * 2.1, color, null);
      ctx.globalAlpha = 1;
      ellipse(projectile.x, projectile.y, projectile.size, projectile.size * .72, color, null);
      ctx.fillStyle = '#effff9';
      ctx.fillRect(projectile.x - .65, projectile.y - .65, 1.3, 1.3);
      ctx.restore();
    }
    for (const effect of state.effects) {
      const progress = effect.age / effect.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress);
      if (effect.kind === 'nova') {
        ctx.strokeStyle = '#b9f5df';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.size * progress, 0, Math.PI * 2);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(35,106,102,.7)';
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.arc(effect.x, effect.y, effect.size * progress + 4, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        const color = `#${effect.color.toString(16).padStart(6, '0')}`;
        const size = effect.size * (1 - progress * .5);
        ctx.translate(effect.x, effect.y);
        ctx.rotate(progress * 1.8);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, -size * 1.5); ctx.lineTo(size * .4, -size * .32); ctx.lineTo(size * 1.45, 0);
        ctx.lineTo(size * .4, size * .32); ctx.lineTo(0, size * 1.5); ctx.lineTo(-size * .4, size * .32);
        ctx.lineTo(-size * 1.45, 0); ctx.lineTo(-size * .4, -size * .32); ctx.closePath();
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
    renderGround();
    renderDangerZones();
    for (const drop of state.drops) renderDrop(drop);
    const drawables = [
      ...sceneProps.map(prop => ({ ...prop, role: 'prop' })),
      state.player,
      ...state.summons,
      ...state.enemies,
    ].sort((a, b) => a.y - b.y);
    for (const unit of drawables) {
      if (unit.role === 'prop') { renderAtlas(unit.name, unit.x, unit.y, unit.width, unit.height); continue; }
      const shadowWidth = unit.role === 'player' ? 12 : unit.role === 'enemy' ? unit.boss ? 24 : unit.elite ? 14 : 9 : 9;
      renderShadow(unit, shadowWidth, unit.boss ? .55 : .42);
      if (unit.role === 'player') renderPlayer(unit);
      else if (unit.role === 'ally') renderSummon(unit);
      else renderEnemy(unit);
    }
    renderEffects();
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
    const viewportCap = window.innerWidth <= 620 ? 1.5 : 2;
    const activeCap = adaptiveDprCap === null ? viewportCap : Math.min(viewportCap, adaptiveDprCap);
    dpr = Math.max(1, Math.min(activeCap, window.devicePixelRatio || 1));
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
      lowFpsSamples = perf.fps < 50 ? lowFpsSamples + 1 : 0;
      if (lowFpsSamples >= 4 && dpr > 1) {
        adaptiveDprCap = Math.max(1, dpr - .25);
        lowFpsSamples = 0;
        resizeCanvas();
      }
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

  loadAssets().then(() => {
    resetSimulation();
    resizeCanvas();
    updateStatus('高保真图集已加载，战斗运行中');
    requestAnimationFrame(frame);
  }).catch(error => {
    document.body.classList.remove('is-loading');
    updateStatus('图集加载失败，请刷新重试');
    console.error(error);
  });
})();
