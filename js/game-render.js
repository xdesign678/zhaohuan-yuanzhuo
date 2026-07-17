// ===================== 渲染 =====================
const DamageTextAtlases = Object.create(null);
// 像素模式伤害数字整串贴图缓存：LRU + 上限。键含伤害数字文本，长局中不同数值会无限增生，
// 每个条目挂一个离屏 canvas，必须有界（超上限淘汰最久未使用项）。
const FLOATING_TEXT_CACHE_MAX = 128;
const FloatingTextCache = new Map();
const DamageGlyphs = '0123456789+-!';
function bakeDamageTextAtlas(color, size) {
  // 绘本档位把配置字号映射为 2x 字体像素，使 5.5→11、8.25→16.5，
  // 暴击稳定态严格为普通的 1.5x；像素模式沿用旧映射，保持旧观感。
  const px = illustratedReady() ? size * 2 : Math.ceil(size + 5);
  const key = color + '|' + px;
  let atlas = DamageTextAtlases[key];
  if (atlas) return atlas;
  const cellW = Math.ceil(px * 0.75) + 2;
  const cellH = Math.ceil(px + 4);
  const c = document.createElement('canvas');
  c.width = cellW * DamageGlyphs.length;
  c.height = cellH;
  const x = c.getContext('2d', { alpha: true });
  x.font = 'bold ' + px + 'px monospace';
  x.textAlign = 'center';
  x.textBaseline = 'alphabetic';
  x.fillStyle = color;
  for (let i = 0; i < DamageGlyphs.length; i++) {
    x.fillText(DamageGlyphs[i], i * cellW + cellW / 2, px + 1);
  }
  atlas = DamageTextAtlases[key] = { img: c, cellW, cellH, baseline: px + 1 };
  return atlas;
}
function drawDamageText(txt, x, y, color, size) {
  txt = String(txt);
  // 像素模式的暴击整串沿用旧 FloatingTextCache，避免新增 ! 图元改变字距与宽度。
  if (!illustratedReady() && txt.includes('!')) return false;
  for (let i = 0; i < txt.length; i++) {
    if (DamageGlyphs.indexOf(txt.charAt(i)) < 0) return false;
  }
  const atlas = bakeDamageTextAtlas(color, size);
  const totalW = atlas.cellW * txt.length;
  let dx = ((x - totalW / 2) | 0);
  const dy = ((y - atlas.baseline) | 0);
  for (let i = 0; i < txt.length; i++) {
    const idx = DamageGlyphs.indexOf(txt.charAt(i));
    ctx.drawImage(atlas.img, idx * atlas.cellW, 0, atlas.cellW, atlas.cellH, dx, dy, atlas.cellW, atlas.cellH);
    dx += atlas.cellW;
  }
  return true;
}
function damageTextPopScale(text) {
  if (!(text.overshoot > 1)) return 1;
  const damageText = BALANCE.p6?.feel?.damageText;
  const popStart = damageText?.popStart || 0.72;
  const popPeakAt = damageText?.popPeakAt || 0.35;
  const progress = Math.max(0, Math.min(1, 1 - text.t / Math.max(0.001, text.ttl)));
  if (progress < popPeakAt) {
    const phase = progress / popPeakAt;
    return popStart + (text.overshoot - popStart) * (1 - Math.pow(1 - phase, 3));
  }
  const settle = (progress - popPeakAt) / (1 - popPeakAt);
  return text.overshoot + (1 - text.overshoot) * (1 - Math.pow(1 - settle, 2));
}
function drawCachedFloatingText(txt, x, y, color, size) {
  txt = String(txt);
  const px = Math.ceil(size + 5);
  const key = txt + '|' + color + '|' + px;
  let cached = FloatingTextCache.get(key);
  if (cached) {
    // 命中刷新为最近使用
    FloatingTextCache.delete(key);
    FloatingTextCache.set(key, cached);
  }
  if (!cached) {
    const c = document.createElement('canvas');
    const m = c.getContext('2d', { alpha: true });
    m.font = 'bold ' + px + 'px monospace';
    const w = Math.ceil(m.measureText(txt).width) + 4;
    const h = px + 4;
    c.width = Math.max(1, w);
    c.height = h;
    const x2 = c.getContext('2d', { alpha: true });
    x2.font = 'bold ' + px + 'px monospace';
    x2.textAlign = 'center';
    x2.textBaseline = 'alphabetic';
    x2.fillStyle = color;
    x2.fillText(txt, w / 2, px + 1);
    cached = { img: c, w, h, baseline: px + 1 };
    FloatingTextCache.set(key, cached);
    if (FloatingTextCache.size > FLOATING_TEXT_CACHE_MAX) {
      FloatingTextCache.delete(FloatingTextCache.keys().next().value);
    }
  }
  ctx.drawImage(cached.img, (x - cached.w / 2) | 0, (y - cached.baseline) | 0, cached.w, cached.h);
}

// sy：纵向挤压拉伸（脚底锚定），用于走路弹跳/受击压扁/呼吸感
function drawSpriteCache(cached, x, y, flip, alpha, sy = 1) {
  const ix = x | 0, iy = y | 0;
  if (alpha < 1) ctx.globalAlpha = alpha;
  const h = sy === 1 ? cached.h : cached.h * sy;
  const dy = sy === 1 ? (cached.dy | 0) : ((cached.dy + cached.h - h) | 0);
  if (flip) {
    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(-1, 1);
    ctx.drawImage(cached.img, cached.dx | 0, dy, cached.w, h);
    ctx.restore();
  } else {
    ctx.drawImage(cached.img, (ix + cached.dx) | 0, iy + dy, cached.w, h);
  }
  if (alpha < 1) ctx.globalAlpha = 1;
}

function drawSprite(name, x, y, scale = 1, flip = false, alpha = 1, white = false, sy = 1, artEntity = null, artAction = null, artFrame = null, artTarget = null) {
  if (typeof IllustratedArt !== 'undefined') {
    const entity = artEntity || IllustratedArt.entityForSprite(name);
    const action = illustratedPresentationAction(artTarget, artAction || (white ? 'hit' : 'idle'));
    const animation = illustratedAnimationState(artTarget, action);
    const rasterScale = entity?.startsWith('enemy:') && G.enemies.length > 300 && !artTarget?.boss && !artTarget?.elite && !artTarget?.mini
      ? 0.5
      : 1;
    if (entity && IllustratedArt.draw({ ctx, entity, action, frame: artFrame, animKey: animation.animKey, actionStart: animation.actionStart, speed: animation.speed, time: G.time, stage: G.stageKey, x, y, scale, flip, alpha, sy, rasterScale, flash: white ? 1 : 0 })) return;
  }
  const cached = buildSpriteSizeCache(name, scale, white ? 'white' : 'normal');
  if (!cached) return;
  drawSpriteCache(cached, x, y, flip, alpha, sy);
}
// 友方绘制：带荧绿描边，和敌人一眼区分
function drawRainbowAllyMark(x, y, r) {
  if (!G.rainbowFx) return;
  const hue = (G.time * 120 + (x + y) * 0.5) % 360;
  ctx.strokeStyle = 'hsl(' + hue + ',90%,60%)';
  ctx.lineWidth = 1.5;
  ctx.globalAlpha = 0.7;
  ctx.beginPath();
  ctx.arc(x | 0, y | 0, r | 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.globalAlpha = 1;
}
let illustratedSummonAliases = null;
function illustratedSummonEntity(name) {
  if (!illustratedSummonAliases) {
    illustratedSummonAliases = new Map();
    for (const [key, definition] of Object.entries(SUMMON_DEFS)) {
      illustratedSummonAliases.set(key, key);
      if (definition.evoIcon) illustratedSummonAliases.set(definition.evoIcon, key);
      if (definition.evoBIcon) illustratedSummonAliases.set(definition.evoBIcon, key);
    }
  }
  const key = illustratedSummonAliases.get(name);
  return key ? `summon:${key}` : null;
}
function drawAlly(name, x, y, scale = 1, flip = false, alpha = 1, action = 'idle', artFrame = null, artTarget = null) {
  scale *= (G._curSoloMul || 1); // P2.8 独宠体型放大
  if (typeof IllustratedArt !== 'undefined') {
    action = illustratedPresentationAction(artTarget, illustratedMovementAction(artTarget, action));
    const entity = illustratedSummonEntity(name) || IllustratedArt.entityForSprite(name);
    const animation = illustratedAnimationState(artTarget, action);
    if (entity && IllustratedArt.draw({ ctx, entity, action, frame: artFrame, animKey: animation.animKey, actionStart: animation.actionStart, speed: animation.speed, time: G.time, stage: G.stageKey, x, y, scale, flip, alpha, sy: 1 })) {
      drawRainbowAllyMark(x, y, 17 * scale);
      return;
    }
  }
  const img = buildSpriteSizeCache(name, scale, 'normal');
  if (!img) return;
  const outline = buildSpriteSizeCache(name, scale, 'outline');
  // 轻微呼吸（相位取 x 坐标，避免全场同步呼吸）
  const sy = 1 + Math.sin(G.time * 3 + x * 0.08) * 0.035;
  if (flip) {
    ctx.save();
    const ix = x | 0, iy = y | 0;
    ctx.translate(ix, iy);
    ctx.scale(-1, 1);
    if (outline) {
      const oh = outline.h * sy;
      ctx.globalAlpha = alpha * 0.8;
      ctx.drawImage(outline.img, outline.dx | 0, (outline.dy + outline.h - oh) | 0, outline.w, oh);
    }
    const ih = img.h * sy;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img.img, img.dx | 0, (img.dy + img.h - ih) | 0, img.w, ih);
    ctx.restore();
    ctx.globalAlpha = 1;
    return;
  }
  if (outline) drawSpriteCache(outline, x, y, false, alpha * 0.8, sy);
  drawSpriteCache(img, x, y, false, alpha, sy);
  // P5.6 彩蛋2：彩虹描边效果（作弊码激活后一局生效）
  drawRainbowAllyMark(x, y, img.h * 0.5);
}
function blob(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
// 友方脚下标记：阴影 + 绿圈
function illustratedGroundRadius(entity, scale, fallback) {
  if (!illustratedReady() || !entity || typeof IllustratedArt.groundRadius !== 'function') return fallback;
  return IllustratedArt.groundRadius(entity, scale) || fallback;
}
function friendMark(x, y, r, entity = null, scale = 1) {
  const groundR = illustratedGroundRadius(entity, scale, r);
  shadow(x, y, groundR);
  const markR = illustratedReady() ? Math.max(r, groundR * 0.72) : r;
  ctx.strokeStyle = 'rgba(120,255,170,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.ellipse(x, y + 2, markR + 3, (markR + 3) * 0.45, 0, 0, Math.PI * 2); ctx.stroke();
}
// 召唤物头顶战斗等级
function drawSummonLevelAt(s, x, y, max) {
  if (illustratedReady()) return;
  const artTop = typeof IllustratedArt !== 'undefined'
    ? IllustratedArt.topOffset('summon:' + s.key, s._soloSizeMul || 1, G.stageKey)
    : 0;
  const labelY = artTop ? y - artTop - 3 : y - 18;
  if (max) blob(x, y + 1, 9, 'rgba(255,216,102,0.10)');  // 满级金辉
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillText('Lv' + s.clvl, (x + 0.5) | 0, (labelY + 0.5) | 0);
  ctx.fillStyle = max ? '#ffd866' : '#9fffc0';
  ctx.fillText('Lv' + s.clvl, x | 0, labelY | 0);
}
function drawSummonLevel(s) {
  if (s.key === 'orbitblade') return;
  const max = s.clvl >= CLVL_MAX;
  ctx.font = 'bold 5px monospace';
  ctx.textAlign = 'center';
  if (s.units) {
    for (let i = 0; i < s.units.length; i++) drawSummonLevelAt(s, s.units[i].x, s.units[i].y, max);
    return;
  }
  if (s.key === 'butterfly') {
    const p = G.player;
    drawSummonLevelAt(s, p.x + Math.cos(s.a) * 24, p.y - 18 + Math.sin(s.a) * 10, max);
    return;
  }
  if (s.x !== undefined && s.y !== undefined) drawSummonLevelAt(s, s.x, s.y, max);
}
let ShadowTex = null;
function shadow(x, y, r) {
  if (!ShadowTex) {
    ShadowTex = document.createElement('canvas');
    ShadowTex.width = 64; ShadowTex.height = 32;
    const s = ShadowTex.getContext('2d');
    s.save();
    s.translate(32, 16);
    s.scale(1, 0.35);
    const gradient = s.createRadialGradient(0, 0, 0, 0, 0, 30);
    gradient.addColorStop(0, 'rgba(0,0,0,0.34)');
    gradient.addColorStop(0.55, 'rgba(0,0,0,0.22)');
    gradient.addColorStop(1, 'rgba(0,0,0,0)');
    s.fillStyle = gradient;
    s.beginPath(); s.arc(0, 0, 30, 0, Math.PI * 2); s.fill();
    s.restore();
  }
  ctx.drawImage(ShadowTex, x - r, y - r * 0.4, r * 2, r);
}

// ===================== 画质增强：柔光/装饰/光照/暗角 =====================
// 坐标确定性哈希（地面变体与装饰物摆放，不随帧变化）
function tileHash(i, j) {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// 预烘焙径向柔光贴图（按颜色缓存），代替实心圆光晕，观感更柔性能更好
const GlowTexCache = Object.create(null);
function glowTex(rgb) {
  let t = GlowTexCache[rgb];
  if (t) return t;
  const S = 96;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, `rgba(${rgb},0.85)`);
  g.addColorStop(0.35, `rgba(${rgb},0.38)`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  t = GlowTexCache[rgb] = c;
  return t;
}
// 柔光绘制：rgb 形如 '255,216,102'，alpha 控制整体强度
function glow(x, y, r, rgb, alpha = 1) {
  const t = glowTex(rgb);
  const prev = ctx.globalCompositeOperation;
  ctx.globalCompositeOperation = 'lighter';
  if (alpha < 1) ctx.globalAlpha = alpha;
  ctx.drawImage(t, (x - r) | 0, (y - r) | 0, r * 2, r * 2);
  if (alpha < 1) ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = prev;
}

// 地面装饰物层：按 64px 网格哈希摆放主题小物件（草/花/石/蘑菇/骨/水晶）
function drawGroundDecor(cx, cy, hw, hh, stageKey = G.stageKey) {
  const perfStage = renderPerfStage();
  if (typeof IllustratedArt !== 'undefined') {
    IllustratedArt.drawDecals({
      ctx, stage: stageKey, cx, cy, hw, hh, perfStage,
    });
    if (IllustratedArt.drawDecor({
      ctx, stage: stageKey, cx, cy, hw, hh, layer: 'back',
    })) return;
  }
  if (!DecorSprites || !DecorSprites.length) return;
  if (perfStage >= 3) return;
  const C = 64;
  const x0 = Math.floor((cx - hw) / C), x1 = Math.floor((cx + hw) / C);
  const y0 = Math.floor((cy - hh) / C), y1 = Math.floor((cy + hh) / C);
  const n = DecorSprites.length;
  for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
    const h = tileHash(i * 3 + 17, j * 5 + 31);
    if ((h & 7) > 2) continue;
    const spr = DecorSprites[(h >>> 4) % n];
    const ox = 8 + ((h >>> 8) % 48), oy = 8 + ((h >>> 16) % 48);
    ctx.drawImage(spr, i * C + ox, j * C + oy);
  }
}

const MENU_DUST_LAYERS = Object.freeze([
  { count: 7, speed: 2.2, radius: 0.7, alpha: 0.08, drift: 5 },
  { count: 6, speed: 4.0, radius: 1.0, alpha: 0.11, drift: 8 },
  { count: 5, speed: 6.4, radius: 1.3, alpha: 0.14, drift: 12 },
]);
let MenuBackdropCache = null;

function menuBackgroundAnimated() {
  if (G.state !== 'menu') return false;
  const root = document.documentElement;
  return root.dataset.artMode === 'illustrated'
    && root.dataset.artState === 'ready'
    && !reducedMotionRequested();
}

function reducedMotionRequested() {
  return typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function cacheMenuBackdrop() {
  const cached = document.createElement('canvas');
  cached.width = canvas.width;
  cached.height = canvas.height;
  const cachedContext = cached.getContext('2d');
  if (!cachedContext) return;
  cachedContext.drawImage(canvas, 0, 0);
  MenuBackdropCache = cached;
}

function drawCachedMenuBackdrop(time) {
  if (!MenuBackdropCache
    || MenuBackdropCache.width !== canvas.width
    || MenuBackdropCache.height !== canvas.height) return false;
  const scale = 1.035 + Math.sin(time * 0.11) * 0.006;
  const width = VW * scale;
  const height = VH * scale;
  const driftX = Math.sin(time * 0.09) * 9;
  const driftY = Math.cos(time * 0.075) * 6;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(MenuBackdropCache,
    (VW - width) / 2 + driftX,
    (VH - height) / 2 + driftY,
    width,
    height);
  return true;
}

function drawMenuGrade() {
  const T = GroundTheme || {};
  if (T.grade) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = 0.14;
    ctx.fillStyle = T.grade;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
}

function drawMenuDust(time) {
  ctx.save();
  ctx.fillStyle = '#e8dfc7';
  for (let layerIndex = 0; layerIndex < MENU_DUST_LAYERS.length; layerIndex++) {
    const layer = MENU_DUST_LAYERS[layerIndex];
    ctx.globalAlpha = layer.alpha;
    for (let index = 0; index < layer.count; index++) {
      const seed = tileHash(index + layerIndex * 29, layerIndex * 47 + 11);
      const x0 = (seed & 0xffff) / 0xffff * VW;
      const y0 = ((seed >>> 16) & 0xffff) / 0xffff * VH;
      const x = (x0 + Math.sin(time * 0.18 + index * 1.7) * layer.drift + VW) % VW;
      const y = (y0 - time * layer.speed % (VH + 24) + VH + 24) % (VH + 24) - 12;
      ctx.beginPath();
      ctx.arc(x, y, layer.radius, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// 暗角贴图（随尺寸重建）
let VignetteTex = null, VignetteW = 0, VignetteH = 0, VignetteEdgeAlpha = 0;
let BossVignetteTex = null, BossVignetteW = 0, BossVignetteH = 0;
function drawVignette(edgeAlpha = 0.30) {
  if (!VignetteTex || VignetteW !== VW || VignetteH !== VH || VignetteEdgeAlpha !== edgeAlpha) {
    VignetteW = VW; VignetteH = VH; VignetteEdgeAlpha = edgeAlpha;
    const c = document.createElement('canvas');
    const s = 0.25;
    c.width = Math.max(2, (VW * s) | 0); c.height = Math.max(2, (VH * s) | 0);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.50,
      c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.74);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${edgeAlpha})`);
    x.fillStyle = g;
    x.fillRect(0, 0, c.width, c.height);
    VignetteTex = c;
  }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(VignetteTex, 0, 0, VW, VH);
  ctx.imageSmoothingEnabled = smooth;
}

function drawBossEntranceVignette(alpha) {
  if (!BossVignetteTex || BossVignetteW !== VW || BossVignetteH !== VH) {
    BossVignetteW = VW; BossVignetteH = VH;
    const c = document.createElement('canvas');
    c.width = Math.max(2, (VW * 0.25) | 0); c.height = Math.max(2, (VH * 0.25) | 0);
    const x = c.getContext('2d');
    const g = x.createRadialGradient(c.width / 2, c.height / 2, Math.min(c.width, c.height) * 0.54,
      c.width / 2, c.height / 2, Math.max(c.width, c.height) * 0.76);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.32)');
    x.fillStyle = g; x.fillRect(0, 0, c.width, c.height);
    BossVignetteTex = c;
  }
  const smooth = ctx.imageSmoothingEnabled;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(BossVignetteTex, 0, 0, VW, VH);
  ctx.restore();
  ctx.imageSmoothingEnabled = smooth;
}

function drawP4TransitionOverlay() {
  if (G._bossEntrance) {
    const elapsed = performance.now() - G._bossEntrance.startedAt;
    const progress = Math.min(1, elapsed / G._bossEntrance.durationMs);
    if (progress >= 1) G._bossEntrance = null;
    else drawBossEntranceVignette(1 - progress);
  }
  const transition = G._endTransition;
  if (!transition) return;
  const elapsed = Math.max(0, performance.now() - transition.startedAt);
  const progress = Math.min(1, elapsed / transition.durationMs);
  ctx.save();
  if (transition.win) {
    const pulse = Math.sin(progress * Math.PI);
    const radius = Math.max(VW, VH) * (0.35 + progress * 0.32);
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.28 * pulse;
    ctx.drawImage(glowTex('234,164,43'), VW / 2 - radius, VH / 2 - radius, radius * 2, radius * 2);
  } else {
    const slowProgress = Math.min(1, elapsed / Math.max(1, transition.slowMs));
    ctx.globalCompositeOperation = 'saturation';
    ctx.fillStyle = `rgba(128,128,128,${0.72 * slowProgress})`;
    ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(12,13,11,${0.30 * progress})`;
    ctx.fillRect(0, 0, VW, VH);
  }
  ctx.restore();
}

// P5-2 墓园墨雾：低分辨率缓存，只参与渲染，不消费玩法 RNG。
const ATMOSPHERE_FOG_SCALE = 0.125;
const ATMOSPHERE_FOG_LAYERS = Object.freeze([
  Object.freeze({
    alpha: 0.045, composite: 'multiply', speedX: 0.019, speedY: 0.014, phase: 0.4,
    blobs: Object.freeze([
      Object.freeze({ x: 0.18, y: 0.38, radius: 0.56, strength: 0.78 }),
      Object.freeze({ x: 0.72, y: 0.64, radius: 0.62, strength: 0.64 }),
    ]),
  }),
  Object.freeze({
    alpha: 0.032, composite: 'soft-light', speedX: -0.013, speedY: 0.011, phase: 2.1,
    blobs: Object.freeze([
      Object.freeze({ x: 0.78, y: 0.28, radius: 0.52, strength: 0.68 }),
      Object.freeze({ x: 0.32, y: 0.76, radius: 0.58, strength: 0.58 }),
    ]),
  }),
]);
let AtmosphereFogCache = null;

function illustratedGraveyardAtmosphereReady() {
  const artStatus = typeof IllustratedArt !== 'undefined' ? IllustratedArt.status() : null;
  return G.stageKey === 'graveyard' && artStatus?.mode === 'illustrated' && artStatus.state === 'ready';
}

function atmosphereFogLayers() {
  if (AtmosphereFogCache?.viewportWidth === VW && AtmosphereFogCache.viewportHeight === VH) {
    return AtmosphereFogCache.layers;
  }
  const width = Math.max(8, Math.ceil(VW * ATMOSPHERE_FOG_SCALE));
  const height = Math.max(8, Math.ceil(VH * ATMOSPHERE_FOG_SCALE));
  const layers = [];
  for (const definition of ATMOSPHERE_FOG_LAYERS) {
    const layer = document.createElement('canvas');
    layer.width = width; layer.height = height;
    const layerCtx = layer.getContext('2d');
    if (!layerCtx) return null;
    for (const blob of definition.blobs) {
      const radius = Math.max(width, height) * blob.radius;
      const x = width * blob.x, y = height * blob.y;
      const gradient = layerCtx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, `rgba(21,22,17,${blob.strength})`);
      gradient.addColorStop(0.56, `rgba(21,22,17,${blob.strength * 0.34})`);
      gradient.addColorStop(1, 'rgba(21,22,17,0)');
      layerCtx.fillStyle = gradient;
      layerCtx.fillRect(0, 0, width, height);
    }
    layers.push(layer);
  }
  AtmosphereFogCache = { viewportWidth: VW, viewportHeight: VH, layers };
  return layers;
}

function renderAtmosphereFog() {
  if (renderPerfStage() >= 2 || !illustratedGraveyardAtmosphereReady()) return;
  const layers = atmosphereFogLayers();
  if (!layers) return;
  const time = G.time || 0;
  const pad = 32;
  ctx.save();
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.imageSmoothingEnabled = true;
  for (let i = 0; i < layers.length; i++) {
    const definition = ATMOSPHERE_FOG_LAYERS[i];
    const driftX = Math.sin(time * definition.speedX + definition.phase) * 14;
    const driftY = Math.cos(time * definition.speedY + definition.phase) * 10;
    ctx.globalCompositeOperation = definition.composite;
    ctx.globalAlpha = definition.alpha;
    ctx.drawImage(layers[i], -pad + driftX, -pad + driftY, VW + pad * 2, VH + pad * 2);
  }
  ctx.restore();
}

// 光洞贴图：径向白->透明，配合 destination-out 在黑暗层上挖光圈
let LightHoleTex = null;
function lightHoleTex() {
  if (LightHoleTex) return LightHoleTex;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.7)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g;
  x.fillRect(0, 0, S, S);
  LightHoleTex = c;
  return c;
}

// 动态光照层：全场压暗 + 光源处挖洞，局内随时间渐进入夜
let LightCanvas = null, LightCtx = null;
const LIGHT_SCALE = 0.25; // 低分辨率光照层，放大绘制自然形成柔边
function atmosphereDarkness() {
  const T = GroundTheme || {};
  const base = T.nightBase || 0.10, gain = T.nightGain || 0.15;
  const k = Math.min(1, (G.time || 0) / 720); // 12 分钟渐进入夜
  return Math.min(0.4, base + gain * k);
}
function renderAtmosphere() {
  const T = GroundTheme || {};
  const stage = renderPerfStage();
  const illustratedGraveyard = illustratedGraveyardAtmosphereReady();
  // 主题色调层（soft-light 全屏一笔，低端档跳过）
  if (stage < 2 && T.grade) {
    ctx.save();
    ctx.globalCompositeOperation = 'soft-light';
    ctx.globalAlpha = illustratedGraveyard ? 0.12 : 0.22;
    ctx.fillStyle = T.grade;
    ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
  }
  // 光照层（最低档只保留暗角）
  if (stage < 3) {
    const lw = Math.max(2, (VW * LIGHT_SCALE) | 0), lh = Math.max(2, (VH * LIGHT_SCALE) | 0);
    if (!LightCanvas || LightCanvas.width !== lw || LightCanvas.height !== lh) {
      LightCanvas = document.createElement('canvas');
      LightCanvas.width = lw; LightCanvas.height = lh;
      LightCtx = LightCanvas.getContext('2d');
    }
    const lx = LightCtx;
    const dark = atmosphereDarkness() * (illustratedGraveyard ? 0.72 : 1);
    lx.globalCompositeOperation = 'source-over';
    lx.globalAlpha = 1;
    lx.clearRect(0, 0, lw, lh);
    lx.fillStyle = T.night || '#04081a';
    lx.globalAlpha = dark;
    lx.fillRect(0, 0, lw, lh);
    lx.globalAlpha = 1;
    // 挖光洞：世界坐标 -> 光照层坐标
    lx.globalCompositeOperation = 'destination-out';
    const z = G.camera.zoom, ccx = G.camera.x, ccy = G.camera.y;
    const hole = lightHoleTex();
    const s = LIGHT_SCALE;
    const punch = (wx, wy, wr, strength) => {
      const px = ((wx - ccx) * z + VW / 2) * s, py = ((wy - ccy) * z + VH / 2) * s;
      const pr = wr * z * s;
      if (px < -pr || px > lw + pr || py < -pr || py > lh + pr) return;
      if (strength !== undefined && strength < 1) lx.globalAlpha = strength;
      lx.drawImage(hole, px - pr, py - pr, pr * 2, pr * 2);
      if (strength !== undefined && strength < 1) lx.globalAlpha = 1;
    };
    const p = G.player;
    if (p) punch(p.x, p.y, 130 + Math.sin(G.time * 1.7) * 4);
    if (G.terrains) for (const t of G.terrains) {
      if (t.type === 'lava') punch(t.x, t.y, t.r * 2.0, 0.9);
      else if (t.type === 'portal' || t.type === 'voidrift') punch(t.x, t.y, t.r * 1.8, 0.7);
    }
    const maxSmall = stage >= 2 ? 12 : 48;
    let n = 0;
    if (G.flames) for (const f of G.flames) {
      if (n >= maxSmall) break;
      n++; punch(f.x, f.y, 26, 0.55);
    }
    if (n < maxSmall && G.projectiles) for (const pr of G.projectiles) {
      if (pr.kind === 'frost' || pr.kind === 'rock') continue;
      if (n >= maxSmall) break;
      n++; punch(pr.x, pr.y, 20, 0.45);
    }
    if (G.effects) for (const fx of G.effects) {
      if (n >= maxSmall) break;
      if (fx.type === 'boom') { n++; punch(fx.x, fx.y, fx.r * 1.6, 0.9); }
      else if (fx.type === 'bolt' || fx.type === 'holy' || fx.type === 'pillar') { n++; punch(fx.x, fx.y, 60, 0.8); }
    }
    if (G.items) for (const it of G.items) {
      if (it.type === 'chest' || it.type === 'shrine' || it.type === 'cursedshrine') punch(it.x, it.y, 34, 0.5);
    }
    if (G.merchant) punch(G.merchant.x, G.merchant.y, 44, 0.6);
    lx.globalCompositeOperation = 'source-over';
    const smooth = ctx.imageSmoothingEnabled;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(LightCanvas, 0, 0, VW, VH);
    // 玩家暖色光池：低透明度加色，营造"提灯赶路"氛围（随入夜渐强）
    if (p) {
      const px = (p.x - ccx) * z + VW / 2, py = (p.y - ccy) * z + VH / 2;
      const pr = 150 * z;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.05 + dark * 0.18;
      ctx.drawImage(glowTex('255,190,110'), px - pr, py - pr, pr * 2, pr * 2);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.imageSmoothingEnabled = smooth;
  }
  drawVignette(illustratedGraveyard ? 0.20 : 0.30);
  drawP4TransitionOverlay();
}

// P3-7/P4.1 死神程序化绘制：多层墨色斗篷、骨面、镰刀与雾化边缘。
function drawReaper(rp) {
  const x = rp.x, y = rp.y + Math.sin(rp.bob) * 2;
  const r = rp.r;
  const pulse = 0.5 + Math.sin(G.time * 3.2 + rp.bob) * 0.12;
  glow(x, y - r * 0.1, r + 14, '126,78,150', 0.34 + pulse * 0.16);
  shadow(x, y, r * 0.9);

  ctx.save();
  // 边缘亡雾：固定曲线，不消费玩法 RNG。
  ctx.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const side = i === 1 ? 1 : -1;
    const drift = Math.sin(G.time * (1.3 + i * 0.2) + i * 2.1) * 3;
    ctx.strokeStyle = `rgba(118,83,137,${0.18 - i * 0.025})`;
    ctx.lineWidth = 4 - i * 0.7;
    ctx.beginPath();
    ctx.moveTo(x + side * r * (0.45 + i * 0.1), y + r * 0.55);
    ctx.bezierCurveTo(
      x + side * (r + 8), y + r * 0.3 + drift,
      x + side * (r + 13), y - r * 0.5 - drift,
      x + side * (r + 5), y - r * 0.85,
    );
    ctx.stroke();
  }

  // 外斗篷：宽肩窄头、破碎下摆，暖黑粗描边。
  ctx.fillStyle = '#30243a';
  ctx.strokeStyle = '#151611';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, y - r * 1.05);
  ctx.bezierCurveTo(x - r * 0.78, y - r * 0.72, x - r * 0.9, y + r * 0.35, x - r * 0.78, y + r * 0.82);
  for (let i = 0; i <= 5; i++) {
    const px = x - r * 0.78 + i / 5 * r * 1.56;
    const py = y + r * (0.78 + (i % 2 ? 0.18 : 0.02)) + Math.sin(G.time * 3.5 + i) * 1.2;
    ctx.lineTo(px, py);
  }
  ctx.bezierCurveTo(x + r * 0.9, y + r * 0.35, x + r * 0.78, y - r * 0.72, x, y - r * 1.05);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 内斗篷与布褶，避免单块色斑。
  ctx.fillStyle = '#1f1a27';
  ctx.beginPath();
  ctx.moveTo(x, y - r * 0.45);
  ctx.bezierCurveTo(x - r * 0.34, y + r * 0.05, x - r * 0.38, y + r * 0.7, x - r * 0.16, y + r * 0.86);
  ctx.lineTo(x + r * 0.1, y + r * 0.83);
  ctx.bezierCurveTo(x + r * 0.32, y + r * 0.25, x + r * 0.24, y - r * 0.18, x, y - r * 0.45);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = 'rgba(111,89,125,0.55)';
  ctx.lineWidth = 1.1;
  for (const offset of [-0.3, 0.32]) {
    ctx.beginPath();
    ctx.moveTo(x + r * offset, y - r * 0.2);
    ctx.quadraticCurveTo(x + r * offset * 1.4, y + r * 0.35, x + r * offset * 0.8, y + r * 0.72);
    ctx.stroke();
  }

  // 深兜帽包裹骨面。
  ctx.fillStyle = '#15131a';
  ctx.strokeStyle = '#151611';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.48, r * 0.5, r * 0.58, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#b8ad91';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.23, y - r * 0.58);
  ctx.quadraticCurveTo(x, y - r * 0.78, x + r * 0.23, y - r * 0.58);
  ctx.lineTo(x + r * 0.17, y - r * 0.27);
  ctx.quadraticCurveTo(x, y - r * 0.15, x - r * 0.17, y - r * 0.27);
  ctx.closePath();
  ctx.fill();
  blob(x - r * 0.1, y - r * 0.5, 1.35, '#7d2338');
  blob(x + r * 0.1, y - r * 0.5, 1.35, '#7d2338');

  // 镰柄和实体刀刃。
  ctx.strokeStyle = '#6f5736';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.34, y + r * 0.68);
  ctx.lineTo(x + r * 0.92, y - r * 0.72);
  ctx.stroke();
  ctx.fillStyle = '#c9c4b5';
  ctx.strokeStyle = '#151611';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x + r * 0.86, y - r * 0.75);
  ctx.quadraticCurveTo(x + r * 1.5, y - r * 0.92, x + r * 1.45, y - r * 0.28);
  ctx.quadraticCurveTo(x + r * 1.18, y - r * 0.62, x + r * 0.83, y - r * 0.57);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = `rgba(150,102,167,${0.38 + pulse * 0.22})`;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.ellipse(x, y - r * 0.04, r * 0.86, r * 1.04, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

// ===================== 地形渲染 =====================
// 在地面层之上、实体之下绘制区域效果与障碍物
// 地形渲染：地面层之上、轨迹/毒池/实体之下
function renderTerrain() {
  if (!G.terrains || !G.terrains.length) return;
  // 先画非固体（岩浆/泥沼/传送门），再画固体岩石（盖在地面效果之上）
  for (const t of G.terrains) {
    if (t.def.solid) continue;
    const r = t.r, tt = G.time + t.bob;
    if (t.type === 'lava') {
      const pulse = 0.85 + Math.sin(tt * 3) * 0.15;
      const drewLavaArt = illustratedReady() && G.stageKey === 'graveyard'
        && typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
          ctx, entity: 'fx:fire_pool', action: 'idle',
          ...(renderPerfStage() >= 2 ? { frame: 0 } : illustratedAnimationState(t, 'idle')),
          stage: G.stageKey, x: t.x, y: t.y, scale: r * 2 / 30,
          anchor: { x: 0.5, y: 0.5 }, flip: false, alpha: 0.9, sy: 0.58,
        });
      if (!drewLavaArt) {
        glow(t.x, t.y, r * 1.5, '255,110,30', 0.35 * pulse);
        blob(t.x, t.y, r, `rgba(180,50,20,${0.5 * pulse})`);
        blob(t.x, t.y, r * 0.72, `rgba(255,110,40,${0.55 * pulse})`);
        blob(t.x, t.y, r * 0.4, `rgba(255,180,60,${0.45 * pulse})`);
      }
      // Canvas 仅保留玩法边界与轻量翻涌提示。
      ctx.strokeStyle = `rgba(255,140,50,${0.6 * pulse})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      // 翻涌火星气泡
      for (let i = 0; i < 3; i++) {
        const a = tt * 1.3 + i * 2.1, rr = r * 0.55;
        blob(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr * 0.7, 2.4, `rgba(255,210,120,${0.5 + 0.2 * Math.sin(tt * 3 + i)})`);
      }
    } else if (t.type === 'mud') {
      blob(t.x, t.y, r, 'rgba(60,42,24,0.55)');
      blob(t.x, t.y, r * 0.78, 'rgba(90,64,36,0.5)');
      // 缓慢涟漪
      const ripple = (tt * 0.12) % 1;
      ctx.strokeStyle = `rgba(120,90,50,${0.4 * (1 - ripple)})`; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, r * (0.4 + ripple * 0.6), 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = 'rgba(40,28,16,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      // 浑浊气泡
      for (let i = 0; i < 2; i++) {
        const a = tt * 0.8 + i * 2.6, rr = r * 0.5;
        blob(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr * 0.6, 1.8, `rgba(140,110,70,${0.4 + 0.2 * Math.sin(tt * 2 + i)})`);
      }
    } else if (t.type === 'portal') {
      const sp = tt * 4;
      blob(t.x, t.y, r, 'rgba(80,40,140,0.4)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const rr = r * (0.4 + i * 0.2) * (0.9 + Math.sin(sp + i) * 0.1);
        ctx.strokeStyle = `rgba(159,110,255,${0.5 - i * 0.12})`; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(t.x, t.y, rr, sp * (i + 1) * 0.5, sp * (i + 1) * 0.5 + Math.PI * 1.5); ctx.stroke();
      }
      blob(t.x, t.y, 3 + Math.sin(sp) * 1, 'rgba(220,180,255,0.8)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(120,80,200,0.4)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
    } else if (t.type === 'ice') {
      // 冰面：淡蓝半透明镜面 + 光泽高光 + 冰晶裂纹
      blob(t.x, t.y, r, 'rgba(180,225,255,0.45)');
      blob(t.x, t.y, r * 0.78, 'rgba(210,240,255,0.4)');
      const sh = 0.5 + Math.sin(tt * 1.5) * 0.12;
      blob(t.x - r * 0.25, t.y - r * 0.3, r * 0.35, `rgba(255,255,255,${0.32 * sh})`);
      ctx.strokeStyle = 'rgba(200,230,255,0.6)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      for (let i = 0; i < 3; i++) {
        const a = tt * 0.3 + i * 2.1, rr = r * 0.5;
        ctx.strokeStyle = `rgba(255,255,255,${0.22 + 0.1 * Math.sin(tt + i)})`; ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(t.x + Math.cos(a) * rr * 0.3, t.y + Math.sin(a) * rr * 0.3);
        ctx.lineTo(t.x + Math.cos(a) * rr, t.y + Math.sin(a) * rr);
        ctx.stroke();
      }
    } else if (t.type === 'quicksand') {
      // 流沙：黄沙旋涡 + 向心凹陷
      blob(t.x, t.y, r, 'rgba(200,170,90,0.5)');
      blob(t.x, t.y, r * 0.7, 'rgba(170,140,70,0.45)');
      const sw = tt * 1.5;
      for (let i = 0; i < 3; i++) {
        const phase = sw + i * 2.1, rr = r * (0.3 + i * 0.2);
        ctx.strokeStyle = `rgba(120,95,50,${0.4 - i * 0.08})`; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(t.x, t.y, rr, phase, phase + Math.PI * 1.3); ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(100,75,40,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      blob(t.x, t.y, r * 0.18, 'rgba(80,60,30,0.5)');
    } else if (t.type === 'voidrift') {
      // 虚空裂隙：紫色裂口 + 脉冲预警环（即将爆发时扩张）
      const ph = tt * 3;
      blob(t.x, t.y, r, 'rgba(120,50,180,0.4)');
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const rr = r * (0.4 + i * 0.2) * (0.9 + Math.sin(ph + i) * 0.12);
        ctx.strokeStyle = `rgba(200,110,255,${0.5 - i * 0.12})`; ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.arc(t.x, t.y, rr, ph * (i + 1) * 0.5, ph * (i + 1) * 0.5 + Math.PI * 1.5); ctx.stroke();
      }
      blob(t.x, t.y, 3 + Math.sin(ph) * 1.5, 'rgba(230,180,255,0.85)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(160,90,220,0.5)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
      if (t.pulseT !== undefined && t.pulseT <= t.def.pulseWind) {
        const k = 1 - t.pulseT / t.def.pulseWind;
        const wr = t.def.pulseR * k;
        ctx.strokeStyle = `rgba(255,80,220,${0.3 + 0.5 * k})`; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(t.x, t.y, wr, 0, Math.PI * 2); ctx.stroke();
        blob(t.x, t.y, wr, `rgba(200,110,255,${0.08 * k})`);
      }
    }
  }
  // 固体障碍（带阴影，压在地面效果之上）：墓碑用专属精灵，其余按岩石绘制
  for (const t of G.terrains) {
    if (!t.def.solid) continue;
    const r = t.r;
    shadow(t.x, t.y, r * 0.9);
    if (t.type === 'tombstone') {
      drawSprite('tombstone', t.x, t.y, 1.8);
      ctx.strokeStyle = 'rgba(40,40,50,0.5)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
    } else {
      blob(t.x, t.y, r, '#6a6a78');
      blob(t.x - r * 0.25, t.y - r * 0.3, r * 0.55, '#8a8a96');
      blob(t.x + r * 0.2, t.y + r * 0.15, r * 0.35, '#5a5a68');
      ctx.strokeStyle = 'rgba(40,40,50,0.55)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(t.x, t.y, r, 0, Math.PI * 2); ctx.stroke();
    }
  }
}

function drawFriendlyProjectiles(visible, denseBattle) {
  for (const pr of G.projectiles) {
    if (!visible(pr.x, pr.y, 24)) continue;
    const projectileEntity = illustratedProjectileEntity(pr);
    const drewProjectile = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: projectileEntity, action: 'move', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(pr, 'move'), stage: G.stageKey,
      x: pr.x, y: pr.y, scale: illustratedProjectileScale(pr),
      rotation: Math.atan2(pr.vy || 0, pr.vx || 1), anchor: { x: 0.5, y: 0.5 },
      flip: false, alpha: 1, sy: 1,
    });
    if (drewProjectile) continue;
    if (pr.kind === 'bee') {
      const wing = ((G.time * 20) | 0) % 2 === 0;
      blob(pr.x, pr.y - 2, wing ? 2 : 1.4, 'rgba(223,234,255,0.8)');
      blob(pr.x, pr.y, 2.4, '#ffd23f');
      blob(pr.x + 1, pr.y, 1.1, '#2a2118');
    } else if (pr.kind === 'glob') {
      blob(pr.x, pr.y, 3.5, '#6ec24a');
      blob(pr.x, pr.y, 2, '#b8e86a');
    } else if (pr.kind === 'rock') {
      blob(pr.x, pr.y, 3, '#8a8a96');
      blob(pr.x, pr.y, 1.5, '#a8a8b4');
    } else if (pr.kind === 'frost') {
      blob(pr.x, pr.y, 4, '#bfe6ff');
      blob(pr.x, pr.y, 2.5, '#dff5ff');
    } else {
      if (!G.perf.reduceParticles && !denseBattle) glow(pr.x, pr.y, 9, '255,140,26', 0.5);
      blob(pr.x, pr.y, 3.5, '#ff8c1a');
      blob(pr.x, pr.y, 2, '#ffd23f');
    }
  }
}

function drawFriendlyFlames(visible, denseBattle) {
  for (const f of G.flames) {
    if (!visible(f.x, f.y, 24)) continue;
    const fk = f.t / f.ttl;
    if (!G.perf.reduceParticles && !denseBattle) glow(f.x, f.y, 10 * fk + 3, '255,120,30', 0.45 * fk);
    const drewFlame = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'fx:flame', action: 'idle', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(f, 'idle'), stage: G.stageKey,
      x: f.x, y: f.y + 8, scale: 0.45 + fk * 0.25, flip: false, alpha: fk, sy: 1,
    });
    if (!drewFlame) {
      blob(f.x, f.y, 4.5 * fk + 1.5, `rgba(255,${120 + (135 * fk) | 0},40,${0.8 * fk})`);
    }
  }
}

function render(alpha = 1) {
  // F-001：渲染中途抛异常也必须恢复真实坐标，否则插值坐标会永久污染逻辑状态
  const gameplayTime = G.time;
  let interpolationStarted = false;
  if (G.state === 'ending' && G._endTransition && G._endTransition.slowMs > 0) {
    const elapsed = Math.min(G._endTransition.slowMs, Math.max(0, performance.now() - G._endTransition.startedAt));
    G.time = gameplayTime + elapsed / 1000 * 0.3;
  }
  try {
    beginInterpolatedRender(alpha);
    interpolationStarted = true;
    renderFrame(alpha);
  } finally {
    if (interpolationStarted) endInterpolatedRender();
    G.time = gameplayTime;
    G.renderFrameId = (G.renderFrameId + 1) >>> 0;
  }
}

function enemyIllustratedPose(e, player) {
  if (e.jit > 0) return 'hit';
  if (e.boss && e.phaseInvuln > 0) return 'phase';
  if (e.boss && e.warns) {
    const warning = e.warns.find(w => !w.fired);
    if (warning) return 'telegraph';
  }
  if (e.boss && e.skCd && Number.isFinite(e.skCd.summon)) {
    if (e.skCd.summon > 0 && e.skCd.summon <= 0.18) return 'cast';
    if (e.skCd.summon > BOSS_SKILLS.summon.cd - 0.18) return 'cast';
  }
  if (e.boss && e.charging > 0) return 'attack';
  if (e.def.bomber && e.fuse > 0) return 'attack';
  const contact = e.r + 9;
  if (!e.flee && dist2(e.x, e.y, player.x, player.y) < contact * contact) return 'idle';
  if (e.def.ranged) return 'idle';
  return 'move';
}

function renderFrame(alpha = 1) {
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = GroundBg;
  ctx.fillRect(0, 0, VW, VH);
  ctx.imageSmoothingEnabled = false;

  const menuIllustrated = menuBackgroundAnimated();
  const menuTime = menuIllustrated && !reducedMotionRequested() ? performance.now() / 1000 : 0;
  if (G.state === 'menu' && menuIllustrated && drawCachedMenuBackdrop(menuTime)) {
    drawMenuDust(menuTime);
    drawJoystick();
    return;
  }
  const z = menuIllustrated ? 1.035 : G.camera.zoom * (G.camZoom?.value || 1);
  let sx = 0, sy = 0;
  if (G.shake > 0) {
    const feel = BALANCE.p6?.feel;
    const trauma = Math.min(1, G.shake);
    const motionMul = reducedMotionRequested() ? (feel?.reducedMotionShakeMul || 0.5) : 1;
    const amp = trauma * trauma * (feel?.shakeMaxAmp || 14) * motionMul;
    if (G.shakeRngT > 0) {
      // 旧线性预算内仍恰好两次 rand()；总帧数与 dc11f0c 一致。
      sx = rand(-amp, amp);
      sy = rand(-amp, amp);
    } else {
      // 指数视觉尾部不再触碰共享玩法 RNG。
      const shakeTime = performance.now() / 1000;
      sx = Math.sin(shakeTime * (feel?.shakeTailFreqX || 173)) * amp;
      sy = Math.cos(shakeTime * (feel?.shakeTailFreqY || 137)) * amp;
    }
  }
  let bossFocusX = 0, bossFocusY = 0;
  if (G.state !== 'menu' && G._bossEntrance && G.bossRef) {
    const introProgress = Math.min(1, Math.max(0,
      (performance.now() - G._bossEntrance.startedAt) / G._bossEntrance.durationMs));
    const focusAmount = Math.sin(introProgress * Math.PI) * (reducedMotionRequested() ? 0.18 : 0.55);
    bossFocusX = (G.bossRef.x - G.camera.x) * focusAmount;
    bossFocusY = (G.bossRef.y - G.camera.y) * focusAmount;
  }
  const cx = menuIllustrated ? 0 : G.camera.x + sx + (G.camImpulse?.x || 0) + bossFocusX;
  const cy = menuIllustrated ? 0 : G.camera.y + sy + (G.camImpulse?.y || 0) + bossFocusY;
  const renderStage = menuIllustrated ? 'graveyard' : G.stageKey;
  const worldHalfWidth = VW / z / 2, worldHalfHeight = VH / z / 2;
  const viewLeft = cx - worldHalfWidth;
  const viewRight = cx + worldHalfWidth;
  const viewTop = cy - worldHalfHeight;
  const viewBottom = cy + worldHalfHeight;
  const visible = (x, y, margin = 32) => x >= viewLeft - margin && x <= viewRight + margin
    && y >= viewTop - margin && y <= viewBottom + margin;
  const denseBattle = G.enemies.length > (BALANCE.p6?.readability?.enemyPartThresh || 300);
  ctx.setTransform(DPR * z, 0, 0, DPR * z, DPR * (VW / 2 - cx * z), DPR * (VH / 2 - cy * z));

  // 地面（坐标哈希挑选变体贴图，打破平铺重复感）
  if (GroundTile) {
    const T = 160;
    const hw = worldHalfWidth, hh = worldHalfHeight;
    const x0 = Math.floor((cx - hw) / T), x1 = Math.floor((cx + hw) / T);
    const y0 = Math.floor((cy - hh) / T), y1 = Math.floor((cy + hh) / T);
    const nv = GroundTiles.length || 1;
    for (let i = x0; i <= x1; i++) for (let j = y0; j <= y1; j++) {
      const variant = tileHash(i, j) % nv;
      const drewIllustrated = typeof IllustratedArt !== 'undefined' && IllustratedArt.drawFloor({
        ctx, stage: renderStage, variant, x: i * T, y: j * T, size: T,
      });
      if (!drewIllustrated) ctx.drawImage(GroundTiles[variant] || GroundTile, i * T, j * T);
    }
    drawGroundDecor(cx, cy, hw, hh, renderStage);
  }

  if (G.state === 'menu') {
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    if (menuIllustrated) {
      drawMenuGrade();
      drawVignette(0.20);
      cacheMenuBackdrop();
      drawMenuDust(menuTime);
    }
    if (!menuIllustrated) drawVignette(0.30);
    drawJoystick();
    return;
  }

  const p = G.player;

  // 敌人死亡余韵贴花：地面装饰之上、危险预警与实体之下。
  drawDeathDecals(visible);

  // 地形（地面层之上、实体之下）
  renderTerrain();

  // 狼王轨迹
  for (const tr of G.trails) {
    if (visible(tr.x, tr.y, 12)) blob(tr.x, tr.y, 9, `rgba(150,80,255,${0.30 * tr.t / tr.ttl})`);
  }

  // 地面池（绿=毒池 / 橙=裂地带）
  for (const pl of G.pools) {
    if (!visible(pl.x, pl.y, pl.r + 8)) continue;
    const a = Math.min(1, pl.t / 0.6);
    const org = pl.hue === 'orange';
    if (pl._colorA !== a) {
      // pl.t 从 dur 倒数，a 在池体寿命内绝大多数时间恒为 1，仅最后 0.6s 淡出变化；
      // 按值缓存颜色串，稳态零拼接（hue 生成后不变，缓存挂在池对象上是安全的）
      pl._colorA = a;
      pl._fillCol = org ? `rgba(230,130,40,${0.14 * a})` : `rgba(110,200,60,${0.14 * a})`;
      pl._edgeCol = org ? `rgba(255,170,80,${0.34 * a})` : `rgba(140,230,90,${0.34 * a})`;
      pl._sparkCol = org ? `rgba(255,200,120,${0.5 * a})` : `rgba(180,240,120,${0.5 * a})`;
    }
    const poolEntity = org ? 'fx:fire_pool' : 'fx:poison_pool';
    const drewPoolArt = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: poolEntity, action: 'idle', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(pl, 'idle'), stage: G.stageKey,
      x: pl.x, y: pl.y, scale: pl.r * 2 / 30,
      anchor: { x: 0.5, y: 0.5 }, flip: false, alpha: 0.78 * a, sy: 0.58,
    });
    if (!drewPoolArt) {
      blob(pl.x, pl.y, pl.r, pl._fillCol);
    }
    // 保留一圈轻量边界提示，确保伤害范围始终可读。
    ctx.strokeStyle = pl._edgeCol;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(pl.x, pl.y, pl.r, 0, Math.PI * 2); ctx.stroke();
    const bx = pl.x + Math.sin(G.time * 3 + pl.r) * pl.r * 0.4;
    blob(bx, pl.y + Math.cos(G.time * 2.3 + pl.r) * pl.r * 0.3, 2, pl._sparkCol);
  }

  // 宝石
  for (const g of G.gems) {
    if (!visible(g.x, g.y, 16)) continue;
    const big = g.v >= 10;
    const img = Sprites.gem;
    const s = big ? 1.5 : 1;
    const drewIllustrated = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'pickup:gem', action: 'idle', frame: 0, stage: G.stageKey,
      x: g.x, y: g.y + 5, scale: big ? 1.25 : 0.75, flip: false, alpha: 1, sy: 1,
    });
    if (!drewIllustrated) ctx.drawImage(img, (g.x - img.width * s / 2) | 0, (g.y - img.height * s / 2) | 0, img.width * s, img.height * s);
  }
  // 掉落物
  for (const it of G.items) {
    if (!visible(it.x, it.y, 36)) continue;
    const bobY = Math.sin(G.time * 4 + it.bob) * 2;
    const isShrine = it.type === 'shrine' || it.type === 'cursedshrine';
    if (it.type === 'chest') glow(it.x, it.y, 16, '255,216,102', 0.4);
    else if (it.type === 'shrine') glow(it.x, it.y, 18 + Math.sin(G.time * 3) * 2, '110,231,255', 0.4);
    else if (it.type === 'cursedshrine') glow(it.x, it.y, 18 + Math.sin(G.time * 3) * 2, '255,95,160', 0.4);
    else if (it.type === 'union_token') {
      // 合体符：金色发光宝石
      glow(it.x, it.y, 18 + Math.sin(G.time * 4) * 2, '255,216,102', 0.45);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(it.x, it.y, 6, 'rgba(255,216,102,0.4)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,216,102,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(it.x, it.y, 8 + Math.sin(G.time * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    else if (it.type === 'soulmark') {
      // 魂印：紫色发光印记
      glow(it.x, it.y, 18 + Math.sin(G.time * 4) * 2, '176,138,255', 0.45);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(it.x, it.y, 6, 'rgba(176,138,255,0.4)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(176,138,255,0.5)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(it.x, it.y, 8 + Math.sin(G.time * 4) * 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    else if (it.type === 'goldeneggs') {
      // P5.1 金蛋：金色发光蛋形
      glow(it.x, it.y, 20 + Math.sin(G.time * 5) * 3, '255,216,102', 0.5);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      blob(it.x, it.y, 8, 'rgba(255,200,80,0.5)');
      ctx.restore();
      // 蛋形主体
      ctx.fillStyle = '#ffd866';
      ctx.beginPath();
      ctx.ellipse(it.x, it.y + bobY, 7, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff4c0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.ellipse(it.x, it.y + bobY, 7, 9, 0, 0, Math.PI * 2); ctx.stroke();
      // 高光
      ctx.fillStyle = 'rgba(255,255,220,0.7)';
      ctx.beginPath(); ctx.ellipse(it.x - 2, it.y + bobY - 3, 2, 3, 0, 0, Math.PI * 2); ctx.fill();
    }
    if (it.type !== 'union_token' && it.type !== 'soulmark' && it.type !== 'goldeneggs') drawSprite(it.type, it.x, it.y + (isShrine ? 0 : bobY), 1);
    if (it.type === 'union_token' && typeof IllustratedArt !== 'undefined') {
      IllustratedArt.draw({ ctx, entity: 'pickup:union_token', action: 'idle', frame: 0, stage: G.stageKey, x: it.x, y: it.y + bobY, scale: 1, flip: false, alpha: 1, sy: 1 });
    }
    // 魂印用 icon_banner 精灵渲染（紫色描边已由 blob 处理）
    if (it.type === 'soulmark') drawSprite('icon_banner', it.x, it.y + bobY, 1, false, 1, false, 1, 'pickup:soulmark', 'idle', 0);
  }

  // 隐藏随从神秘灵体（半透明幽灵态 + 柔光）
  if (G.tameSpirit) {
    const ts = G.tameSpirit;
    const tbob = Math.sin(G.time * 2.5 + ts.bob) * 2.5;
    glow(ts.x, ts.y, 20 + Math.sin(G.time * 2) * 3, '180,160,255', 0.4);
    ctx.save();
    ctx.globalAlpha = 0.55 + Math.sin(G.time * 3) * 0.15;
    drawAlly(ts.key, ts.x, ts.y + tbob, 1, false, 1, 'idle', null, ts);
    ctx.restore();
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(200,180,255,0.8)';
    ctx.fillText('?', ts.x, ts.y - 16 + Math.sin(G.time * 4) * 1.5);
  }

  // P4.3 深渊远古宝匣（未开启时绘制：金色发光宝箱 + ? 标记）
  if (G.ancientChests && G.ancientChests.length) {
    for (const ch of G.ancientChests) {
      if (ch.opened) continue;
      const cbob = Math.sin(G.time * 3 + ch.bob) * 2;
      glow(ch.x, ch.y, 24 + Math.sin(G.time * 2) * 3, '180,140,255', 0.4);
      shadow(ch.x, ch.y, 10);
      drawSprite('chest', ch.x, ch.y + cbob, 1.3);
      ctx.strokeStyle = 'rgba(200,160,255,0.6)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(ch.x, ch.y, 14 + Math.sin(G.time * 3) * 1.5, 0, Math.PI * 2); ctx.stroke();
      ctx.font = 'bold 8px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#d8b0ff';
      ctx.fillText('远古', ch.x, ch.y - 18 + Math.sin(G.time * 4) * 1.5);
    }
  }

  // 神秘商人 NPC
  if (G.merchant) {
    const m = G.merchant;
    const mbob = Math.sin(G.time * 3 + m.bob) * 1.5;
    // 光晕（吸引玩家靠近）
    glow(m.x, m.y, 22 + Math.sin(G.time * 2.5) * 2, '255,216,102', 0.4);
    shadow(m.x, m.y, 7);
    drawSprite('merchant', m.x, m.y + mbob, 1);
    // 头顶金币标记
    ctx.font = 'bold 7px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd866';
    ctx.fillText('◆', m.x, m.y - 14 + Math.sin(G.time * 4) * 1);
  }

  // 友方飞行物与持续火域属于低层战斗表现，不得覆盖危险预警或角色轮廓。
  drawFriendlyProjectiles(visible, denseBattle);
  drawFriendlyFlames(visible, denseBattle);
  const flameGuard = getSummon('flameguard');
  if (flameGuard?.drawGround) flameGuard.drawGround();

  // P5-2 atmosphere world layer：危险预警在其后绘制，始终保持清晰。
  renderAtmosphereFog();

  // Boss 技能预警 & 精英爆炸词缀预警（地面层，敌人之下）
  const artViewport = { cx, cy, hw: worldHalfWidth, hh: worldHalfHeight, margin: 64 };
  if (typeof IllustratedArt !== 'undefined') IllustratedArt.drawDeaths(ctx, G.stageKey, G.time, artViewport);
  if (typeof IllustratedArt !== 'undefined') IllustratedArt.drawFx(ctx, G.stageKey, G.time, artViewport);
  const illustratedWorldFxDrawn = new Set();
  for (const fx of G.effects) {
    if (!Number.isFinite(fx.x) || !Number.isFinite(fx.y)) continue;
    if (!visible(fx.x, fx.y, Math.max(48, fx.r || 0))) continue;
    if (drawIllustratedWorldFx(fx, denseBattle)) illustratedWorldFxDrawn.add(fx);
  }
  for (const e of G.enemies) {
    if (e.warns && e.warns.length) {
      for (const w of e.warns) {
        if (w.fired) continue;
        const k = Math.max(0, w.t / w.ttl);
        if (w.kind === 'radial') {
          ctx.strokeStyle = `rgba(255,80,40,${0.6 * (1 - k * 0.5)})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 8 + (1 - k) * 12, 0, Math.PI * 2); ctx.stroke();
        } else if (w.kind === 'charge') {
          const dx = w.tx - e.x, dy = w.ty - e.y, d = Math.hypot(dx, dy) || 1;
          const len = 400;
          ctx.strokeStyle = `rgba(255,80,40,${0.4 + 0.3 * (1 - k)})`;
          ctx.lineWidth = 2 + (1 - k) * 3;
          ctx.setLineDash([6, 4]);
          ctx.beginPath();
          ctx.moveTo(e.x, e.y);
          ctx.lineTo(e.x + dx / d * len, e.y + dy / d * len);
          ctx.stroke();
          ctx.setLineDash([]);
        } else if (w.kind === 'bombard') {
          ctx.strokeStyle = `rgba(255,100,40,${0.5 * k + 0.2})`;
          ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(w.x, w.y, BOSS_SKILLS.bombard.r, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = `rgba(255,80,30,${0.10 * k})`;
          ctx.fill();
        }
      }
    }
  }
  if (G.affixBooms && G.affixBooms.length) {
    for (const b of G.affixBooms) {
      if (b.fired) continue;
      const k = Math.max(0, b.t / b.ttl);
      ctx.strokeStyle = `rgba(255,100,40,${0.5 * k + 0.2})`;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = `rgba(255,80,30,${0.10 * k})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(255,160,60,${0.3 + 0.2 * Math.sin(G.time * 10)})`;
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r * (1 - k * 0.3), 0, Math.PI * 2); ctx.stroke();
    }
  }

  // 敌人（按 y 排序压个简单深度；原地排序避免每帧拷贝数组，逻辑不依赖顺序）
  G.enemies.sort((a, b) => a.y - b.y);
  for (const e of G.enemies) {
    if (!visible(e.x, e.y, 32)) continue;
    const hitFlashT = BALANCE.p6?.feel?.hitFlashT || 0.08;
    const jk = e.jit > 0 ? Math.min(1, e.jit / hitFlashT) : 0;
    const jx = jk ? rand(-1.5, 1.5) + (e._flinchX || 0) * jk : 0;
    const jy = jk ? (e._flinchY || 0) * jk : 0;
    const sc = e.mini ? 2.2 : e.elite ? 1.5 : 1;
    const illustratedEnemyEntity = typeof IllustratedArt !== 'undefined'
      ? (IllustratedArt.entityForSprite(e.def.sprite) || ('enemy:' + e.type))
      : ('enemy:' + e.type);
    const enemyShadowR = illustratedGroundRadius(illustratedEnemyEntity, sc, e.r * 0.9);
    if (e.charmT > 0) friendMark(e.x, e.y, e.r * 0.9 + 1, illustratedEnemyEntity, sc);
    else if (!denseBattle || e.boss || e.elite || e.mini) shadow(e.x, e.y, enemyShadowR);
    // Boss 狂暴染色
    if (e.boss && e.enraged) blob(e.x, e.y, e.r + 4, 'rgba(255,40,20,0.2)');
    const al = e.ghost ? 0.75 : 1;
    // 程序化动画：受击压扁 / Boss呼吸 / 小怪走路弹跳
    const esy = e._hitSquashFrame === G.renderFrameId ? (BALANCE.p6?.feel?.hitSquashY || 0.92)
      : (e.boss || e.mini) ? 1 + Math.sin(G.time * 2.2 + e.bob) * 0.035
      : 1 + Math.sin(e.bob * 2) * 0.05;
    const artAction = enemyIllustratedPose(e, p);
    const denseFrame = denseBattle && !e.boss && !e.elite && !e.mini ? 0 : null;
    drawSprite(e.def.sprite, e.x + jx, e.y + Math.sin(e.bob) * 1.2 + jy, sc, e.face < 0, al, e.jit > 0, esy, illustratedEnemyEntity, artAction, denseFrame, e);
    const illustratedTop = typeof IllustratedArt !== 'undefined'
      ? IllustratedArt.topOffset(illustratedEnemyEntity, sc, G.stageKey)
      : 0;
    const overhead = Math.max(e.r * 2.4, illustratedTop ? illustratedTop + 3 : 0);
    // P4.5 护甲轴：有护甲的敌人画淡蓝描边示意
    if (e.armor > 0) {
      ctx.strokeStyle = `rgba(150,200,255,${0.4 + e.armor * 0.8})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 1.5, 0, Math.PI * 2); ctx.stroke();
    }
    // P4.4 Boss 转阶段无敌：闪烁金色光环
    if (e.boss && (e.phaseInvuln || 0) > 0) {
      ctx.strokeStyle = `rgba(255,216,102,${0.5 + Math.sin(G.time * 20) * 0.3})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2); ctx.stroke();
    }
    // 精英词缀视觉：彩色描边 + 词缀名 + 护盾光环
    if (e.elite && e.affixes && e.affixes.length) {
      for (let i = 0; i < e.affixes.length; i++) {
        const af = ELITE_AFFIXES[e.affixes[i]];
        if (!af) continue;
        ctx.strokeStyle = af.color;
        ctx.lineWidth = 1.5;
        ctx.globalAlpha = 0.7;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 2 + i * 2, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = 1;
      }
      // 护盾词缀：护盾光环
      if (e.affixes.indexOf('shield') >= 0 && e.shieldHp > 0) {
        ctx.strokeStyle = 'rgba(125,228,255,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4, 0, Math.PI * 2); ctx.stroke();
      }
    }
    if (e.charmT > 0) {
      // 头顶粉心，剩 3 秒开始闪烁提示快清醒
      if (!(e.charmT < 3 && ((G.time * 6) | 0) % 2 === 0)) {
        ctx.font = 'bold 6px monospace';
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ff9ad5';
        ctx.fillText('♥', e.x, e.y - Math.max(e.r * 2 + 2, overhead) + Math.sin(G.time * 5) * 1);
      }
    }
    if (e.flee) {
      blob(e.x, e.y - e.r * 0.5, e.r + 3 + Math.sin(G.time * 6) * 1.5, 'rgba(255,216,102,0.16)');
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd866';
      ctx.fillText('◆', e.x, e.y - Math.max(e.r * 2 + 3, overhead) + Math.sin(G.time * 5));
    }
    if (e.frozen > 0) blob(e.x, e.y - e.r * 0.5, e.r + 2, 'rgba(150,220,255,0.4)');
    if (e.dotT > 0) blob(e.x + Math.sin(e.bob * 1.7) * 3, e.y - e.r * 1.8, 1.4, e.dotColor);
    if (e.boss || e.elite || e.mini) {
      const w = e.boss ? 40 : e.mini ? 32 : 24;
      const hudPalette = illustratedHudPalette();
      const hpRatio = Math.max(0, e.hp / e.maxhp);
      const fill = hudPalette
        ? (e.boss ? hudPalette.danger : e.mini ? hudPalette.spirit : hudPalette.crystal)
        : (e.boss ? '#ff3050' : '#ffd866');
      if (!hudPalette || !drawHUDPlaqueBar(e.x - w / 2, e.y - overhead, w, hpRatio, fill, e.boss ? 5 : 3)) {
        ctx.fillStyle = '#300';
        ctx.fillRect(e.x - w / 2, e.y - overhead, w, 3);
        ctx.fillStyle = fill;
        ctx.fillRect(e.x - w / 2, e.y - overhead, w * hpRatio, 3);
      }
    }
    // 精英词缀名（血条上方）
    if (e.elite && e.affixes && e.affixes.length) {
      ctx.font = 'bold 5px monospace';
      ctx.textAlign = 'center';
      for (let i = 0; i < e.affixes.length; i++) {
        const af = ELITE_AFFIXES[e.affixes[i]];
        if (!af) continue;
        const ty = e.y - overhead - 3 - i * 6;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillText(af.name, e.x + 0.5, ty + 0.5);
        ctx.fillStyle = af.color;
        ctx.fillText(af.name, e.x, ty);
      }
    }
    // P2.7：集火标记（头顶红色靶心图标）
    if (G.focusTarget === e && G.focusT > 0) {
      const fy = e.y - overhead - 8 + Math.sin(G.time * 6) * 1.5;
      const blink = G.focusT < 1.5 && ((G.time * 6) | 0) % 2 === 0;
      if (!blink) {
        ctx.strokeStyle = '#ff4040';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(e.x, fy, 4, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e.x - 6, fy); ctx.lineTo(e.x + 6, fy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(e.x, fy - 6); ctx.lineTo(e.x, fy + 6); ctx.stroke();
        blob(e.x, fy, 1.5, '#ff6060');
      }
    }
  }

  // 召唤物（脚下绿圈标记区分敌我）
  for (const s of G.summons) {
    G._curSoloMul = s._soloSizeMul || 1; // P2.8 独宠体型放大
    // P6.3：进化仪式入场动画（放大 1.5x → 回弹 1.0x），t 由 update 推进
    if (s._evoScaleT > 0 && BALANCE.p6 && BALANCE.p6.evo) {
      const EC = BALANCE.p6.evo;
      const k = Math.max(0, s._evoScaleT / EC.bounceT);
      G._curSoloMul *= 1 + (EC.scaleMul - 1) * k;
    }
    if (s.units) for (const u of s.units) friendMark(u.x, u.y, 5 * G._curSoloMul, 'summon:' + s.key, G._curSoloMul);
    else if (s.x !== undefined && s.y !== undefined) friendMark(s.x, s.y, 7 * G._curSoloMul, 'summon:' + s.key, G._curSoloMul);
    s.draw();
  }
  G._curSoloMul = 1;
  // 亡灵羁绊临时骷髅（无 skeleton 随从时的弱化单位）
  drawTempSkels();
  // 召唤物头顶战斗等级
  for (const s of G.summons) drawSummonLevel(s);

  // P4.1 死神渲染（程序化：镰刀+斗篷剪影 + 发光描边）
  if (G.reapers && G.reapers.length) {
    for (const rp of G.reapers) {
      if (rp.dead) continue;
      drawReaper(rp);
    }
  }

  // 玩家（受击时闪烁）
  if (!(p.iframes > 0 && ((G.time * 12) | 0) % 2 === 0)) {
    shadow(p.x, p.y, illustratedGroundRadius('player:default', 1, 6));
    // 移动时步伐弹跳，静止时轻微呼吸
    const psy = p.moving ? 1 + Math.sin(G.time * 12) * 0.06 : 1 + Math.sin(G.time * 2) * 0.02;
    const playerAction = p.iframes > 0
      ? 'hit'
      : (G.time < (p._artCastUntil || 0) ? 'cast' : (p.moving ? 'move' : 'idle'));
    drawSprite('player', p.x, p.y + (p.moving ? Math.sin(G.time * 12) * 1 : 0), 1, p.face < 0, 1, false, psy, 'player:default', playerAction, null, p);
  }
  // 玩家血条
  const playerTop = typeof IllustratedArt !== 'undefined'
    ? IllustratedArt.topOffset('player:default', 1, G.stageKey)
    : 0;
  const playerBarY = p.y - (playerTop ? playerTop + 3 : 19);
  const hudPalette = illustratedHudPalette();
  const playerHpRatio = Math.max(0, p.hp / p.maxhp);
  const playerHpColor = hudPalette
    ? (playerHpRatio > 0.35 ? hudPalette.spiritLight : hudPalette.danger)
    : (playerHpRatio > 0.35 ? '#5dde5d' : '#ff5050');
  if (!hudPalette || !drawHUDPlaqueBar(p.x - 11, playerBarY, 22, playerHpRatio, playerHpColor, 4)) {
    ctx.fillStyle = '#300';
    ctx.fillRect(p.x - 10, playerBarY, 20, 3);
    ctx.fillStyle = playerHpColor;
    ctx.fillRect(p.x - 10, playerBarY, 20 * playerHpRatio, 3);
  }
  // 护盾条
  if (p.shield > 0) {
    ctx.fillStyle = hudPalette ? hudPalette.shield : '#7de4ff';
    ctx.fillRect(p.x - 10, playerBarY - 2.5, 20 * Math.min(1, p.shield / 25), 1.5);
  }

  if (typeof IllustratedArt !== 'undefined') IllustratedArt.drawDecor({
    ctx, stage: G.stageKey, cx, cy, hw: worldHalfWidth, hh: worldHalfHeight, layer: 'front',
  });

  // 敌方弹丸
  for (const pr of G.eprojectiles) {
    if (!visible(pr.x, pr.y, 24)) continue;
    const drewEnemyProjectile = typeof IllustratedArt !== 'undefined' && IllustratedArt.draw({
      ctx, entity: 'fx:enemy_projectile', action: 'move', frame: denseBattle ? 0 : undefined,
      ...illustratedAnimationState(pr, 'move'), stage: G.stageKey,
      x: pr.x, y: pr.y, scale: 0.7,
      rotation: Math.atan2(pr.vy || 0, pr.vx || 1), anchor: { x: 0.5, y: 0.5 },
      flip: false, alpha: 1, sy: 1,
    });
    if (drewEnemyProjectile) continue;
    if (!G.perf.reduceParticles && !denseBattle) glow(pr.x, pr.y, pr.r + 6, '200,80,220', 0.5);
    else blob(pr.x, pr.y, pr.r + 1.5, 'rgba(180,60,200,0.35)');
    blob(pr.x, pr.y, pr.r, '#c84ad0');
    blob(pr.x, pr.y, pr.r * 0.5, '#ffd0ff');
  }
  // 特效
  for (const fx of G.effects) {
    if (Number.isFinite(fx.x) && Number.isFinite(fx.y) && !visible(fx.x, fx.y, Math.max(48, fx.r || 0))) continue;
    const k = fx.t / fx.ttl;
    const drewWorldFx = illustratedWorldFxDrawn.has(fx);
    if (fx.type === 'lightning') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(160,220,255,${k})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(fx.pts[0].x, fx.pts[0].y);
      for (let i = 1; i < fx.pts.length; i++) ctx.lineTo(fx.pts[i].x, fx.pts[i].y);
      ctx.stroke();
      ctx.restore();
    } else if (fx.type === 'bolt') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(200,235,255,${k})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(fx.x + rand(-3, 3), fx.y - 200);
      ctx.lineTo(fx.x + rand(-6, 6), fx.y - 100);
      ctx.lineTo(fx.x, fx.y);
      ctx.stroke();
      if (!drewWorldFx) blob(fx.x, fx.y, 18 * (1 - k) + 4, `rgba(180,225,255,${k * 0.6})`);
      ctx.restore();
    } else if (fx.type === 'slash' && !drewWorldFx) {
      ctx.strokeStyle = `rgba(255,255,255,${k})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(fx.x, fx.y, 8, fx.a - 0.7, fx.a + 0.7);
      ctx.stroke();
    } else if (fx.type === 'boom') {
      // 正式爆炸素材承担主体，细环继续提示实际作用范围。
      const er = fx.r * (1 - k);
      if (!drewWorldFx) {
        glow(fx.x, fx.y, fx.r * 0.9 * (0.6 + k * 0.4), '255,140,40', k * 0.8);
        blob(fx.x, fx.y, er * 0.55, `rgba(255,220,140,${k * 0.7})`);
        blob(fx.x, fx.y - (1 - k) * fx.r * 0.5, fx.r * 0.3 * (1.2 - k), `rgba(70,60,58,${k * 0.35})`);
      }
      ctx.strokeStyle = `rgba(255,190,90,${k * 0.8})`;
      ctx.lineWidth = 1.5 + k * 1.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, er, 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'freeze') {
      ctx.strokeStyle = `rgba(160,220,255,${k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k * 0.3), 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'poof' && !drewWorldFx) {
      blob(fx.x, fx.y, fx.r * (1.6 - k), `rgba(200,200,220,${k * 0.5})`);
    } else if (fx.type === 'spark' && !drewWorldFx) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const col = fx.col || '255,255,255';
      ctx.strokeStyle = `rgba(${col},${k})`;
      ctx.lineWidth = 1.4;
      const r1 = fx.r * (1 - k), r0 = r1 * 0.4;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + 0.5;
        ctx.beginPath();
        ctx.moveTo(fx.x + Math.cos(a) * r0, fx.y + Math.sin(a) * r0);
        ctx.lineTo(fx.x + Math.cos(a) * r1, fx.y + Math.sin(a) * r1);
        ctx.stroke();
      }
      blob(fx.x, fx.y, 2.5 * k + 0.5, `rgba(${col},${k})`);
      ctx.restore();
    } else if (fx.type === 'clevel') {
      // 战斗等级提升：金色光环升腾
      ctx.strokeStyle = `rgba(255,216,102,${k})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y - (1 - k) * 8, 4 + (1 - k) * 12, 0, Math.PI * 2); ctx.stroke();
      blob(fx.x, fx.y - (1 - k) * 14, 2.5 * k + 0.5, `rgba(255,233,140,${k})`);
    } else if (fx.type === 'enova') {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = `rgba(${fx.col || '255,233,74'},${k})`;
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k), 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (fx.type === 'charm') {
      ctx.font = 'bold 7px monospace';
      ctx.textAlign = 'center';
      ctx.globalAlpha = k;
      ctx.fillStyle = '#ff9ad5';
      ctx.fillText('♥', fx.x - 4, fx.y - (1 - k) * 14);
      ctx.fillText('♥', fx.x + 5, fx.y - (1 - k) * 10 - 3);
      ctx.globalAlpha = 1;
    } else if (fx.type === 'reapslash' && !drewWorldFx) {
      ctx.strokeStyle = `rgba(190,150,255,${k})`;
      ctx.lineWidth = 2;
      const sw = (1 - k) * Math.PI * 1.6;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r, sw - 0.9, sw + 0.9); ctx.stroke();
    } else if (fx.type === 'soul' && !drewWorldFx) {
      blob(fx.x, fx.y - (1 - k) * 16, 2.5, `rgba(190,140,255,${k * 0.8})`);
    } else if (fx.type === 'holy' && !drewWorldFx) {
      glow(fx.x, fx.y, 60 * (1 - k) + 10, '255,240,180', k * 0.7);
      ctx.strokeStyle = `rgba(255,246,200,${k * 0.5})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, (60 * (1 - k) + 10) * 0.8, 0, Math.PI * 2); ctx.stroke();
    } else if (fx.type === 'quake') {
      ctx.strokeStyle = `rgba(180,150,110,${k})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(fx.x, fx.y, fx.r * (1 - k * 0.6), 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3 + 0.4;
        ctx.beginPath();
        ctx.moveTo(fx.x + Math.cos(a) * 8, fx.y + Math.sin(a) * 8);
        ctx.lineTo(fx.x + Math.cos(a) * fx.r * (1 - k * 0.4), fx.y + Math.sin(a) * fx.r * (1 - k * 0.4));
        ctx.stroke();
      }
    } else if (fx.type === 'shatter' && !drewWorldFx) {
      ctx.fillStyle = fx.c;
      ctx.globalAlpha = k;
      for (const pt of fx.parts) ctx.fillRect(pt.x - 1, pt.y - 1, 2, 2);
      ctx.globalAlpha = 1;
    } else if (fx.type === 'pillar') {
      // P2.6 献祭告别光柱
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pw = 12 * (1 - k * 0.3);
      const ph = 80 * k + 20;
      const grad = ctx.createLinearGradient(fx.x, fx.y - ph, fx.x, fx.y);
      grad.addColorStop(0, `rgba(255,240,200,0)`);
      grad.addColorStop(0.5, `rgba(255,230,160,${k * 0.6})`);
      grad.addColorStop(1, `rgba(255,216,102,${k * 0.8})`);
      ctx.fillStyle = grad;
      ctx.fillRect(fx.x - pw / 2, fx.y - ph, pw, ph);
      blob(fx.x, fx.y - ph * 0.3, pw * 0.6 * k, `rgba(255,240,180,${k * 0.5})`);
      ctx.restore();
    }
  }

  // 飘字
  ctx.textAlign = 'center';
  const textStart = illustratedReady() ? Math.max(0, G.texts.length - 2) : 0;
  for (let textIndex = textStart; textIndex < G.texts.length; textIndex++) {
    const t = G.texts[textIndex];
    ctx.globalAlpha = Math.min(1, t.t / t.ttl * 2);
    const popScale = damageTextPopScale(t);
    if (popScale !== 1) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.scale(popScale, popScale);
      if (!drawDamageText(t.txt, 0, 0, t.color, t.size)) drawCachedFloatingText(t.txt, 0, 0, t.color, t.size);
      ctx.restore();
    } else if (!drawDamageText(t.txt, t.x, t.y, t.color, t.size)) {
      drawCachedFloatingText(t.txt, t.x, t.y, t.color, t.size);
    }
  }
  ctx.globalAlpha = 1;

  // 屏幕空间 UI
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // 氛围后处理：主题色调 + 动态光照层 + 暗角（在世界层之上、HUD 指示之下）
  renderAtmosphere();
  // P4.3 深渊远古宝匣：屏幕边缘箭头指向最近的未开宝匣
  if (G.ancientChests && G.ancientChests.length) {
    const unopened = G.ancientChests.filter(ch => !ch.opened);
    if (unopened.length && G.player) {
      // 找最近的未开宝匣
      let nearest = unopened[0], minD = Infinity;
      for (const ch of unopened) {
        const d = dist2(G.player.x, G.player.y, ch.x, ch.y);
        if (d < minD) { minD = d; nearest = ch; }
      }
      // 判断是否在屏幕外
      const z = G.camera.zoom;
      const hw = VW / z / 2 - 30, hh = VH / z / 2 - 30;
      const dx = nearest.x - G.camera.x, dy = nearest.y - G.camera.y;
      const sx = dx * z + VW / 2, sy = dy * z + VH / 2;
      if (sx < 20 || sx > VW - 20 || sy < 20 || sy > VH - 20) {
        // 屏幕外：在边缘画箭头
        const ang = Math.atan2(dy, dx);
        const margin = 28;
        let ax = Math.max(margin, Math.min(VW - margin, sx));
        let ay = Math.max(margin, Math.min(VH - margin, sy));
        // 钳制到边缘
        if (Math.abs(dx) > Math.abs(dy)) {
          ax = dx > 0 ? VW - margin : margin;
        } else {
          ay = dy > 0 ? VH - margin : margin;
        }
        ctx.save();
        ctx.translate(ax, ay);
        ctx.rotate(ang);
        ctx.fillStyle = 'rgba(200,160,255,0.85)';
        ctx.beginPath();
        ctx.moveTo(10, 0); ctx.lineTo(-6, -6); ctx.lineTo(-6, 6);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
    }
  }
  // 炸弹白闪
  for (const fx of G.effects) {
    if (fx.type === 'flash') {
      const remaining = fx.wallClock
        ? Math.max(0, 1 - (performance.now() - fx.startedAt) / (fx.ttl * 1000))
        : fx.t / fx.ttl;
      const flashAlpha = remaining * (illustratedReady() ? 0.12 : 0.55);
      ctx.fillStyle = `rgba(255,255,240,${flashAlpha})`;
      ctx.fillRect(0, 0, VW, VH);
    } else if (fx.type === 'levelup_flash' || fx.type === 'levelup_flash_pixel') {
      const remaining = fx.wallClock
        ? Math.max(0, 1 - (performance.now() - fx.startedAt) / (fx.ttl * 1000))
        : Math.max(0, fx.t / fx.ttl);
      if (fx.type === 'levelup_flash_pixel') {
        ctx.fillStyle = `rgba(255,255,240,${remaining * 0.55})`;
        ctx.fillRect(0, 0, VW, VH);
        continue;
      }
      const flashAlpha = Math.min(0.18, fx.maxAlpha || 0.18) * remaining;
      const radius = Math.max(VW, VH) * 0.72;
      const gradient = ctx.createRadialGradient(VW / 2, VH / 2, 0, VW / 2, VH / 2, radius);
      gradient.addColorStop(0, `rgba(255,221,150,${flashAlpha})`);
      gradient.addColorStop(0.55, `rgba(234,164,43,${flashAlpha * 0.5})`);
      gradient.addColorStop(1, 'rgba(234,164,43,0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, VW, VH);
    }
  }
  // 低血量红晕
  if (p.hp / p.maxhp < 0.3) {
    const a = 0.25 * (1 - p.hp / p.maxhp / 0.3);
    const grad = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.3, VW / 2, VH / 2, Math.max(VW, VH) * 0.7);
    grad.addColorStop(0, 'rgba(255,0,0,0)');
    grad.addColorStop(1, `rgba(255,0,0,${a})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VW, VH);
  }
  // 大招电影黑边（开头快速展开，结尾平滑收起）
  if (G.cine > 0) {
    const c = G.cine;
    const k = Math.min(1, (1 - c) / 0.12, c / 0.3);
    if (k > 0) {
      const bar = VH * 0.11 * k;
      ctx.fillStyle = 'rgba(0,0,0,0.9)';
      ctx.fillRect(0, 0, VW, bar);
      ctx.fillRect(0, VH - bar, VW, bar);
    }
  }
  drawJoystick();
}

function drawJoystick() {
  if (!Input.joy.active) return;
  const j = Input.joy;
  ctx.save();
  ctx.globalAlpha = 0.35;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(j.ox, j.oy, Input.RADIUS, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(j.ox + j.dx, j.oy + j.dy, 22, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
