(() => {
  'use strict';

  const WORLD_W = 480;
  const WORLD_H = 300;
  const FIXED_STEP = 1 / 60;
  const MAX_ENEMIES = 96;
  const $ = id => document.getElementById(id);

  const canvas = $('baseline-canvas');
  const canvasCtx = canvas.getContext('2d', { alpha: false, desynchronized: true }) || canvas.getContext('2d');
  const pixiHost = $('pixi-host');
  const keys = new Set();

  buildSprites();
  buildGround('forest');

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
  let baselineWidth = 1;
  let baselineHeight = 1;
  let baselineDpr = 1;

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

  const decor = Array.from({ length: 46 }, (_, i) => ({
    x: 8 + random() * (WORLD_W - 16),
    y: 10 + random() * (WORLD_H - 20),
    sprite: i % Math.max(1, DecorSprites.length),
    scale: 1.4 + random() * 1.15,
    alpha: 0.48 + random() * 0.36,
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
    clearPixiDynamicViews();
  }

  function spawnEnemy(initial = false) {
    const def = ENEMY_TYPES[(random() * ENEMY_TYPES.length) | 0];
    let x;
    let y;
    if (initial) {
      x = random() * WORLD_W;
      y = random() * WORLD_H;
      if (Math.hypot(x - WORLD_W / 2, y - WORLD_H / 2) < 72) {
        x = x < WORLD_W / 2 ? 24 : WORLD_W - 24;
      }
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
      id: `enemy-${nextId++}`,
      role: 'enemy',
      kind: def.kind,
      x, y,
      hp,
      maxHp: hp,
      speed: def.speed * (0.86 + random() * 0.26),
      scale: def.scale * (elite ? 1.28 : 1),
      tint: elite ? 0xffd45f : def.tint,
      elite,
      hit: 0,
      attackClock: random() * 0.7,
      sway: random() * Math.PI * 2,
      dead: false,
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
        id: `fx-${nextId++}`,
        kind: 'spark',
        x, y,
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
      const d = Math.hypot(enemy.x - x, enemy.y - y);
      if (d < 112) {
        enemy.hp -= 45 * (1 - d / 180);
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
      const len = Math.hypot(mx, my) || 1;
      player.x += mx / len * 76 * dt;
      player.y += my / len * 76 * dt;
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
      const a = summon.angle + state.time * summon.speed;
      summon.x = player.x + Math.cos(a) * summon.radius;
      summon.y = player.y + Math.sin(a) * summon.radius * 0.62;
      summon.cooldown -= dt;
      if (summon.cooldown <= 0) {
        const target = nearestEnemy(summon.x, summon.y);
        if (target) {
          const angle = Math.atan2(target.y - summon.y, target.x - summon.x);
          const velocity = summon.kind === 'firesprite' ? 145 : 125;
          state.projectiles.push({
            id: `shot-${nextId++}`,
            x: summon.x,
            y: summon.y - 5,
            vx: Math.cos(angle) * velocity,
            vy: Math.sin(angle) * velocity,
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
      if (projectile.life <= 0 || projectile.x < -30 || projectile.x > WORLD_W + 30 || projectile.y < -30 || projectile.y > WORLD_H + 30) {
        projectile.dead = true;
      }
    }

    for (const drop of state.drops) {
      drop.bob += dt * 3;
      const dx = player.x - drop.x;
      const dy = player.y - drop.y;
      const d = Math.hypot(dx, dy) || 1;
      if (d < 70) {
        const speed = 26 + (70 - d) * 2.1;
        drop.x += dx / d * speed * dt;
        drop.y += dy / d * speed * dt;
      }
      drop.dead = d < 7;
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

  function resizeBaseline() {
    const rect = canvas.getBoundingClientRect();
    baselineDpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    baselineWidth = Math.max(1, Math.round(rect.width));
    baselineHeight = Math.max(1, Math.round(rect.height));
    canvas.width = Math.round(baselineWidth * baselineDpr);
    canvas.height = Math.round(baselineHeight * baselineDpr);
  }

  function drawCanvasSprite(entity) {
    const ally = entity.role !== 'enemy';
    const scale = entity.role === 'player' ? 2.75 : (entity.scale || 2.45);
    const normal = Sprites[entity.kind] || Sprites.zombie;
    const outline = ally ? SpritesO[entity.kind] : null;
    const image = entity.hit > 0 && SpritesW[entity.kind] ? SpritesW[entity.kind] : normal;
    canvasCtx.save();
    canvasCtx.globalAlpha = entity.role === 'enemy' ? 0.96 : 1;
    canvasCtx.fillStyle = 'rgba(0,0,0,.34)';
    canvasCtx.beginPath();
    canvasCtx.ellipse(entity.x, entity.y + 2, 8 * scale / 2.5, 3.1 * scale / 2.5, 0, 0, Math.PI * 2);
    canvasCtx.fill();
    const bob = Math.sin(state.time * 5 + entity.x * 0.03) * (entity.role === 'player' ? 0.6 : 1);
    if (outline) {
      const ow = outline.width * scale;
      const oh = outline.height * scale;
      canvasCtx.drawImage(outline, entity.x - ow / 2, entity.y - oh * 0.75 + bob, ow, oh);
    }
    const w = image.width * scale;
    const h = image.height * scale;
    canvasCtx.drawImage(image, entity.x - w / 2, entity.y - h * 0.75 + bob, w, h);
    if (entity.role === 'enemy' && entity.hp < entity.maxHp) {
      canvasCtx.fillStyle = 'rgba(5,6,9,.8)';
      canvasCtx.fillRect(entity.x - 8, entity.y - h * 0.78 - 4, 16, 2);
      canvasCtx.fillStyle = entity.elite ? '#ffd45f' : '#e36a78';
      canvasCtx.fillRect(entity.x - 8, entity.y - h * 0.78 - 4, 16 * Math.max(0, entity.hp / entity.maxHp), 2);
    }
    canvasCtx.restore();
  }

  function drawBaseline() {
    const started = performance.now();
    canvasCtx.setTransform(baselineDpr, 0, 0, baselineDpr, 0, 0);
    canvasCtx.fillStyle = GroundBg;
    canvasCtx.fillRect(0, 0, baselineWidth, baselineHeight);
    canvasCtx.imageSmoothingEnabled = false;
    const scale = Math.min(baselineWidth / WORLD_W, baselineHeight / WORLD_H);
    const ox = (baselineWidth - WORLD_W * scale) / 2;
    const oy = (baselineHeight - WORLD_H * scale) / 2;
    const jitterX = Math.sin(state.time * 173) * state.shake * 4;
    const jitterY = Math.cos(state.time * 137) * state.shake * 3;

    canvasCtx.save();
    canvasCtx.translate(ox + jitterX * scale, oy + jitterY * scale);
    canvasCtx.scale(scale, scale);
    canvasCtx.beginPath();
    canvasCtx.rect(0, 0, WORLD_W, WORLD_H);
    canvasCtx.clip();
    canvasCtx.fillStyle = GroundBg;
    canvasCtx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (let y = 0; y < WORLD_H; y += 160) {
      for (let x = 0; x < WORLD_W; x += 160) {
        const tile = GroundTiles[((x / 160) + (y / 160) * 3) % GroundTiles.length] || GroundTile;
        canvasCtx.drawImage(tile, x, y);
      }
    }
    for (const item of decor) {
      const image = DecorSprites[item.sprite];
      if (!image) continue;
      canvasCtx.globalAlpha = item.alpha;
      canvasCtx.drawImage(image, item.x - image.width * item.scale / 2, item.y - image.height * item.scale, image.width * item.scale, image.height * item.scale);
    }
    canvasCtx.globalAlpha = 1;

    for (const drop of state.drops) {
      const bob = Math.sin(drop.bob) * 1.5;
      canvasCtx.fillStyle = '#69dcff';
      canvasCtx.save();
      canvasCtx.translate(drop.x, drop.y + bob);
      canvasCtx.rotate(Math.PI / 4);
      canvasCtx.fillRect(-2.5, -2.5, 5, 5);
      canvasCtx.restore();
    }

    const units = [state.player, ...state.summons, ...state.enemies].sort((a, b) => a.y - b.y);
    for (const unit of units) drawCanvasSprite(unit);

    for (const projectile of state.projectiles) {
      canvasCtx.fillStyle = `#${projectile.color.toString(16).padStart(6, '0')}`;
      canvasCtx.fillRect(projectile.x - projectile.size / 2, projectile.y - projectile.size / 2, projectile.size, projectile.size);
    }
    for (const effect of state.effects) {
      const progress = effect.age / effect.life;
      canvasCtx.globalAlpha = Math.max(0, 1 - progress);
      if (effect.kind === 'nova') {
        canvasCtx.strokeStyle = '#8df7df';
        canvasCtx.lineWidth = 2;
        canvasCtx.beginPath();
        canvasCtx.arc(effect.x, effect.y, effect.size * progress, 0, Math.PI * 2);
        canvasCtx.stroke();
      } else {
        canvasCtx.fillStyle = `#${effect.color.toString(16).padStart(6, '0')}`;
        const size = effect.size * (1 - progress * 0.5);
        canvasCtx.fillRect(effect.x - size / 2, effect.y - size / 2, size, size);
      }
    }
    canvasCtx.globalAlpha = 1;
    canvasCtx.fillStyle = 'rgba(4,8,16,.1)';
    canvasCtx.fillRect(0, 0, WORLD_W, WORLD_H);
    canvasCtx.restore();
    perf.canvasMs = smooth(perf.canvasMs, performance.now() - started, 0.1);
  }

  let pixi = null;
  const pixiViews = { units: new Map(), projectiles: new Map(), effects: new Map(), drops: new Map() };

  function makeCanvasTexture(draw, size = 64) {
    const textureCanvas = document.createElement('canvas');
    textureCanvas.width = size;
    textureCanvas.height = size;
    draw(textureCanvas.getContext('2d'), size);
    const texture = PIXI.Texture.from(textureCanvas);
    texture.source.scaleMode = 'linear';
    return texture;
  }

  function radialTexture(inner = 1) {
    return makeCanvasTexture((ctx, size) => {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, `rgba(255,255,255,${inner})`);
      g.addColorStop(0.22, 'rgba(255,255,255,.46)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    });
  }

  function makeEnhancedGroundTexture() {
    const c = document.createElement('canvas');
    c.width = WORLD_W;
    c.height = WORLD_H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = GroundBg;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    for (let y = 0; y < WORLD_H; y += 160) {
      for (let x = 0; x < WORLD_W; x += 160) {
        const tile = GroundTiles[((x / 160) + (y / 160) * 3) % GroundTiles.length] || GroundTile;
        ctx.drawImage(tile, x, y);
      }
    }
    const center = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, 12, WORLD_W / 2, WORLD_H / 2, 220);
    center.addColorStop(0, 'rgba(70,118,77,.2)');
    center.addColorStop(0.55, 'rgba(16,36,27,.08)');
    center.addColorStop(1, 'rgba(2,8,11,.34)');
    ctx.fillStyle = center;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    const texture = PIXI.Texture.from(c);
    texture.source.scaleMode = 'nearest';
    return texture;
  }

  function pixiTexture(name, variant = 'normal') {
    const key = `${variant}:${name}`;
    if (pixi.textures.has(key)) return pixi.textures.get(key);
    const source = variant === 'white' ? SpritesW[name] : (variant === 'outline' ? SpritesO[name] : Sprites[name]);
    const texture = PIXI.Texture.from(source || Sprites.zombie);
    texture.source.scaleMode = 'nearest';
    pixi.textures.set(key, texture);
    return texture;
  }

  function createUnitView(entity) {
    const container = new PIXI.Container();
    const ally = entity.role !== 'enemy';
    const glow = new PIXI.Sprite(pixi.glowTexture);
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = entity.role === 'enemy' ? entity.tint : (entity.role === 'player' ? 0x7bf4d2 : 0x70eaa7);
    glow.alpha = entity.role === 'enemy' ? 0.08 : 0.22;
    glow.width = entity.elite ? 47 : 34;
    glow.height = entity.elite ? 47 : 34;
    glow.y = -7;
    container.addChild(glow);

    const shadow = new PIXI.Sprite(pixi.shadowTexture);
    shadow.anchor.set(0.5);
    shadow.width = entity.elite ? 28 : 21;
    shadow.height = entity.elite ? 11 : 8;
    shadow.y = 3;
    shadow.alpha = 0.55;
    container.addChild(shadow);

    let outline = null;
    if (ally) {
      outline = new PIXI.Sprite(pixiTexture(entity.kind, 'outline'));
      outline.anchor.set(0.5, 0.75);
      outline.alpha = 0.9;
      container.addChild(outline);
    }

    const sprite = new PIXI.Sprite(pixiTexture(entity.kind));
    sprite.anchor.set(0.5, 0.75);
    container.addChild(sprite);

    const barBg = new PIXI.Sprite(pixi.pixelTexture);
    barBg.anchor.set(0.5);
    barBg.tint = 0x080a10;
    barBg.width = 18;
    barBg.height = 2.4;
    barBg.y = -24;
    container.addChild(barBg);

    const bar = new PIXI.Sprite(pixi.pixelTexture);
    bar.anchor.set(0.5);
    bar.tint = entity.elite ? 0xffd45f : 0xf0717e;
    bar.width = 16;
    bar.height = 1.25;
    bar.y = -24;
    container.addChild(bar);

    container._parts = { glow, shadow, outline, sprite, barBg, bar };
    pixi.unitLayer.addChild(container);
    return container;
  }

  function updateUnitView(view, entity) {
    const parts = view._parts;
    const scale = entity.role === 'player' ? 3.05 : ((entity.scale || 2.55) * 1.08);
    const bob = Math.sin(state.time * 5 + entity.x * 0.03) * (entity.role === 'player' ? 0.7 : 1.2);
    view.position.set(entity.x, entity.y);
    view.zIndex = Math.round(entity.y * 10);
    parts.sprite.scale.set(scale);
    parts.sprite.y = bob;
    parts.sprite.texture = entity.hit > 0 ? pixiTexture(entity.kind, 'white') : pixiTexture(entity.kind);
    if (parts.outline) { parts.outline.scale.set(scale); parts.outline.y = bob; }
    parts.glow.alpha = (entity.role === 'enemy' ? 0.07 : 0.18) + (Math.sin(state.time * 3.5 + entity.x) + 1) * 0.035;
    const showBar = entity.role === 'enemy' && entity.hp < entity.maxHp;
    parts.bar.visible = parts.barBg.visible = showBar;
    if (showBar) {
      const width = 16 * Math.max(0, entity.hp / entity.maxHp);
      parts.bar.width = width;
      parts.bar.x = -8 + width / 2;
    }
  }

  function createProjectileView(projectile) {
    const container = new PIXI.Container();
    const glow = new PIXI.Sprite(pixi.glowTexture);
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = projectile.color;
    glow.width = glow.height = projectile.size * 8;
    glow.alpha = 0.58;
    const core = new PIXI.Sprite(pixi.coreTexture);
    core.anchor.set(0.5);
    core.tint = projectile.color;
    core.width = core.height = projectile.size * 1.8;
    container.addChild(glow, core);
    pixi.projectileLayer.addChild(container);
    return container;
  }

  function createEffectView(effect) {
    const sprite = new PIXI.Sprite(effect.kind === 'nova' ? pixi.ringTexture : pixi.glowTexture);
    sprite.anchor.set(0.5);
    sprite.blendMode = 'add';
    sprite.tint = effect.color;
    pixi.effectLayer.addChild(sprite);
    return sprite;
  }

  function createDropView() {
    const container = new PIXI.Container();
    const glow = new PIXI.Sprite(pixi.glowTexture);
    glow.anchor.set(0.5);
    glow.blendMode = 'add';
    glow.tint = 0x54d8ff;
    glow.width = glow.height = 24;
    glow.alpha = 0.45;
    const gem = new PIXI.Sprite(pixiTexture(Sprites.gem ? 'gem' : 'crystal'));
    gem.anchor.set(0.5);
    gem.scale.set(1.7);
    container.addChild(glow, gem);
    pixi.dropLayer.addChild(container);
    return container;
  }

  function syncViewMap(map, items, create, update) {
    const live = new Set();
    for (const item of items) {
      live.add(item.id);
      let view = map.get(item.id);
      if (!view) { view = create(item); map.set(item.id, view); }
      update(view, item);
    }
    for (const [id, view] of map) {
      if (live.has(id)) continue;
      if (view.parent) view.parent.removeChild(view);
      view.destroy({ children: true });
      map.delete(id);
    }
  }

  function clearPixiDynamicViews() {
    for (const map of Object.values(pixiViews)) {
      for (const view of map.values()) {
        if (view.parent) view.parent.removeChild(view);
        view.destroy({ children: true });
      }
      map.clear();
    }
  }

  function resizePixi() {
    if (!pixi) return;
    const rect = pixiHost.getBoundingClientRect();
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    pixi.app.renderer.resize(width, height);
    pixi.scale = Math.min(width / WORLD_W, height / WORLD_H);
    pixi.baseX = (width - WORLD_W * pixi.scale) / 2;
    pixi.baseY = (height - WORLD_H * pixi.scale) / 2;
    pixi.flash.width = width;
    pixi.flash.height = height;
  }

  async function initPixi() {
    if (!window.PIXI) throw new Error('PIXI global missing');
    const app = new PIXI.Application();
    await app.init({
      background: GroundBg,
      antialias: false,
      autoDensity: true,
      resolution: Math.max(1, Math.min(2, window.devicePixelRatio || 1)),
      preference: 'webgl',
      powerPreference: 'high-performance',
      autoStart: false,
    });
    app.stop();
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    pixiHost.appendChild(app.canvas);

    const scene = new PIXI.Container();
    const background = new PIXI.Sprite(makeEnhancedGroundTexture());
    background.width = WORLD_W;
    background.height = WORLD_H;
    scene.addChild(background);

    const ambientLayer = new PIXI.Container();
    const decorLayer = new PIXI.Container();
    const dropLayer = new PIXI.Container();
    const unitLayer = new PIXI.Container();
    const projectileLayer = new PIXI.Container();
    const effectLayer = new PIXI.Container();
    unitLayer.sortableChildren = true;
    scene.addChild(ambientLayer, decorLayer, dropLayer, unitLayer, projectileLayer, effectLayer);
    app.stage.addChild(scene);

    const glowTexture = radialTexture(0.95);
    const shadowTexture = makeCanvasTexture((ctx, size) => {
      const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
      g.addColorStop(0, 'rgba(0,0,0,.85)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, size, size);
    });
    const coreTexture = makeCanvasTexture((ctx, size) => {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }, 16);
    const ringTexture = makeCanvasTexture((ctx, size) => {
      ctx.strokeStyle = 'rgba(255,255,255,.95)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size * 0.42, 0, Math.PI * 2);
      ctx.stroke();
    }, 128);
    const pixelTexture = makeCanvasTexture((ctx, size) => { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, size, size); }, 2);

    pixi = {
      app, scene, unitLayer, projectileLayer, effectLayer, dropLayer,
      ambientLayer, decorLayer, glowTexture, shadowTexture, coreTexture, ringTexture, pixelTexture,
      textures: new Map(), ambient: [], scale: 1, baseX: 0, baseY: 0,
      flash: null,
    };

    for (const item of decor) {
      const image = DecorSprites[item.sprite];
      if (!image) continue;
      const texture = PIXI.Texture.from(image);
      texture.source.scaleMode = 'nearest';
      const sprite = new PIXI.Sprite(texture);
      sprite.anchor.set(0.5, 1);
      sprite.position.set(item.x, item.y);
      sprite.scale.set(item.scale * 1.12);
      sprite.alpha = item.alpha * 0.9;
      decorLayer.addChild(sprite);
    }

    for (let i = 0; i < 24; i++) {
      const mote = new PIXI.Sprite(glowTexture);
      mote.anchor.set(0.5);
      mote.blendMode = 'add';
      mote.tint = i % 3 === 0 ? 0x9478ff : 0x77f0c9;
      mote.x = random() * WORLD_W;
      mote.y = random() * WORLD_H;
      mote.width = mote.height = 4 + random() * 7;
      mote.alpha = 0.06 + random() * 0.12;
      mote._phase = random() * 6.28;
      ambientLayer.addChild(mote);
      pixi.ambient.push(mote);
    }

    const flash = new PIXI.Sprite(pixelTexture);
    flash.tint = 0xb8fff2;
    flash.alpha = 0;
    flash.blendMode = 'add';
    app.stage.addChild(flash);
    pixi.flash = flash;

    resizePixi();
    new ResizeObserver(resizePixi).observe(pixiHost);
    const rendererName = app.renderer.gl ? 'WebGL' : 'GPU';
    $('renderer-badge').textContent = `PixiJS 8 · ${rendererName}`;
  }

  function syncPixi() {
    if (!pixi) return;
    const started = performance.now();
    const units = [state.player, ...state.summons, ...state.enemies];
    syncViewMap(pixiViews.units, units, createUnitView, updateUnitView);
    syncViewMap(pixiViews.projectiles, state.projectiles, createProjectileView, (view, item) => {
      view.position.set(item.x, item.y);
      view.rotation = Math.atan2(item.vy, item.vx);
    });
    syncViewMap(pixiViews.effects, state.effects, createEffectView, (view, item) => {
      const progress = item.age / item.life;
      view.position.set(item.x, item.y);
      view.alpha = Math.max(0, 1 - progress);
      const size = item.kind === 'nova' ? item.size * Math.min(1, progress * 1.25) * 2 : item.size * (3.2 - progress * 1.4);
      view.width = view.height = Math.max(1, size);
    });
    syncViewMap(pixiViews.drops, state.drops, createDropView, (view, item) => {
      view.position.set(item.x, item.y + Math.sin(item.bob) * 1.5);
      view.rotation = Math.sin(item.bob * 0.5) * 0.08;
    });

    for (const mote of pixi.ambient) {
      mote.y += 0.018 + (mote._phase % 0.02);
      if (mote.y > WORLD_H + 5) mote.y = -5;
      mote.alpha = 0.08 + (Math.sin(state.time * 1.2 + mote._phase) + 1) * 0.055;
    }
    const jitterX = Math.sin(state.time * 173) * state.shake * 4;
    const jitterY = Math.cos(state.time * 137) * state.shake * 3;
    pixi.scene.scale.set(pixi.scale);
    pixi.scene.position.set(pixi.baseX + jitterX * pixi.scale, pixi.baseY + jitterY * pixi.scale);
    pixi.flash.alpha = state.flash * 0.65;
    pixi.app.renderer.render(pixi.app.stage);
    perf.pixiMs = smooth(perf.pixiMs, performance.now() - started, 0.1);
  }

  const perf = { canvasMs: 0, pixiMs: 0, fps: 60, frames: 0, stamp: performance.now(), domStamp: 0 };

  function smooth(previous, next, amount) {
    return previous ? previous + (next - previous) * amount : next;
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
    const fps = Math.round(perf.fps);
    $('canvas-fps').textContent = fps;
    $('pixi-fps').textContent = pixi ? fps : '--';
    $('canvas-ms').textContent = perf.canvasMs.toFixed(2);
    $('pixi-ms').textContent = pixi ? perf.pixiMs.toFixed(2) : '--';
    $('canvas-count').textContent = `${state.enemies.length} 敌人`;
    $('pixi-count').textContent = `${state.enemies.length} 敌人`;
    const hp = `${Math.max(0, state.player.hp / state.player.maxHp * 100)}%`;
    $('canvas-hp').style.width = hp;
    $('pixi-hp').style.width = hp;
  }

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
    drawBaseline();
    syncPixi();
    updateMetrics(now);
    requestAnimationFrame(frame);
  }

  function setViewMode(mode) {
    const comparison = $('comparison');
    comparison.classList.remove('mode-split', 'mode-canvas', 'mode-pixi');
    comparison.classList.add(`mode-${mode}`);
    document.querySelectorAll('[data-view-mode]').forEach(button => {
      const active = button.dataset.viewMode === mode;
      button.classList.toggle('active', active);
      button.setAttribute('aria-pressed', String(active));
    });
    requestAnimationFrame(() => { resizeBaseline(); resizePixi(); });
  }

  document.querySelectorAll('[data-view-mode]').forEach(button => {
    button.addEventListener('click', () => setViewMode(button.dataset.viewMode));
  });
  $('pause-btn').addEventListener('click', () => {
    paused = !paused;
    $('pause-btn').textContent = paused ? '继续' : '暂停';
    $('sync-label').textContent = paused ? '同步演示已暂停' : '同步演示运行中';
    document.querySelector('.sync-state').classList.toggle('paused', paused);
  });
  $('restart-btn').addEventListener('click', resetSimulation);
  window.addEventListener('keydown', event => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(event.code)) event.preventDefault();
    keys.add(event.code);
    manualUntil = performance.now() + 1200;
  });
  window.addEventListener('keyup', event => keys.delete(event.code));
  window.addEventListener('resize', resizeBaseline);
  new ResizeObserver(resizeBaseline).observe(canvas);

  resetSimulation();
  resizeBaseline();
  initPixi().catch(error => {
    console.error('[battle-render-comparison] Pixi init failed:', error);
    $('renderer-badge').textContent = 'PixiJS 初始化失败';
    $('pixi-error').classList.remove('hidden');
  }).finally(() => requestAnimationFrame(frame));
})();
