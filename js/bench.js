// P0 bench mode: loaded dynamically by main.js when URL contains ?bench=N.
(function () {
  const params = new URLSearchParams(location.search);
  const target = Math.max(1, Math.min(1200, parseInt(params.get('bench') || '400', 10) || 400));
  const durationMs = 60000;
  const enemyTypes = [];
  const summonLoadout = ['skeleton', 'firesprite', 'hawk', 'frog', 'queenbee'];
  let active = false;
  let startMs = 0;
  let peakEntities = 0;
  let peakEnemies = 0;
  let frames = [];
  let degradeEvents = [];
  let patchedSave = false;
  let savedGainXP = null;
  const savedMethods = {};
  const patchNames = ['flush', 'addGold', 'spend', 'buyShop', 'unlockCodex', 'unlockStarter',
    'addMastery', 'setStageClear', 'setEndlessBest', 'setMutationBest', 'unlockAch',
    'addGoblins', 'setBest'];

  function patchSave() {
    if (patchedSave || typeof Save === 'undefined') return;
    patchedSave = true;
    const noWrite = function () {};
    for (let i = 0; i < patchNames.length; i++) savedMethods[patchNames[i]] = Save[patchNames[i]];
    for (let i = 0; i < patchNames.length; i++) Save[patchNames[i]] = noWrite;
    Save.spend = function () { return true; };
    Save.buyShop = function () { return true; };
  }

  function restoreSave() {
    if (!patchedSave || typeof Save === 'undefined') return;
    for (let i = 0; i < patchNames.length; i++) Save[patchNames[i]] = savedMethods[patchNames[i]];
    patchedSave = false;
  }

  function patchProgression() {
    if (savedGainXP || typeof gainXP !== 'function') return;
    savedGainXP = gainXP;
    gainXP = function () {};
  }

  function restoreProgression() {
    if (!savedGainXP) return;
    gainXP = savedGainXP;
    savedGainXP = null;
  }

  function hideOverlays() {
    const overlays = document.querySelectorAll('.overlay');
    for (let i = 0; i < overlays.length; i++) overlays[i].classList.add('hidden');
    const hud = document.getElementById('hud');
    if (hud) hud.classList.remove('hidden');
    const banner = document.getElementById('banner');
    if (banner) banner.classList.add('hidden');
  }

  function buildEnemyList() {
    enemyTypes.length = 0;
    for (const key in ENEMY_DEFS) {
      const def = ENEMY_DEFS[key];
      if (!def || def.boss || def.flee) continue;
      enemyTypes.push(key);
    }
    if (!enemyTypes.length) enemyTypes.push('bat');
  }

  function maxSummon(s) {
    s.lvl = SUMMON_MAX_LV;
    s.evolved = true;
    s.clvl = CLVL_MAX;
    s.cxp = 0;
    s.rDmg = 1.35;
    const skills = COMBAT_SKILLS[s.key];
    if (skills) {
      for (const tier in skills) {
        if (skills[tier] && skills[tier][0]) s.sx[tier] = skills[tier][0].id;
      }
    }
  }

  function loadSummons() {
    G.summons.length = 0;
    const preloads = [];
    for (let i = 0; i < summonLoadout.length; i++) {
      const key = summonLoadout[i];
      if (!SUMMON_CLASSES[key]) continue;
      const s = new SUMMON_CLASSES[key]();
      maxSummon(s);
      G.summons.push(s);
      if (typeof preloadIllustratedSummon === 'function') preloads.push(preloadIllustratedSummon(key));
    }
    G.passives = {};
    for (const key in PASSIVE_DEFS) G.passives[key] = PASSIVE_DEFS[key].max || 5;
    G.ultCharge = ULT_KILLS;
    G.rageT = 9999;
    UI.updateSummonBar();
    return Promise.all(preloads);
  }

  function spawnBenchEnemy() {
    const p = G.player;
    const type = enemyTypes[(Math.random() * enemyTypes.length) | 0];
    const a = Math.random() * Math.PI * 2;
    const d = 90 + Math.random() * 260;
    const e = spawnEnemy(type, { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d });
    if (Math.random() < 0.08) {
      e.elite = true;
      e.r *= 1.3;
      e.hp *= 3;
      e.maxhp = e.hp;
    }
  }

  function maintain() {
    if (!active || G.state !== 'playing') return;
    G.player.hp = G.player.maxhp;
    G.player.shield = Math.max(G.player.shield, 9999);
    G.spawnAcc = 0;
    // Progression drops are outside the 400-enemy + barrage workload. Leaving
    // them uncollected makes the benchmark grow hundreds of gems/chests per
    // minute and measures pickup accumulation instead of combat throughput.
    G.gems.length = 0;
    G.items.length = 0;
    while (G.enemies.length < target) spawnBenchEnemy();
    if (G.enemies.length > target) G.enemies.length = target;
    if (G.projectiles.length > target * 2) G.projectiles.length = target * 2;
    if (G.eprojectiles.length > target) G.eprojectiles.length = target;
  }

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil(sorted.length * p) - 1));
    return sorted[idx];
  }

  function finish() {
    active = false;
    restoreSave();
    restoreProgression();
    G.bench = null;
    G.state = 'paused';
    if (typeof Music !== 'undefined') Music.stop();
    const sorted = frames.slice().sort((a, b) => a - b);
    let sum = 0;
    for (let i = 0; i < frames.length; i++) sum += frames[i];
    const result = {
      bench: target,
      seconds: Math.round((performance.now() - startMs) / 100) / 10,
      frames: frames.length,
      avgFrameMs: frames.length ? sum / frames.length : 0,
      p95FrameMs: percentile(sorted, 0.95),
      p99FrameMs: percentile(sorted, 0.99),
      peakEntities,
      peakEnemies,
      degradeEvents,
    };
    console.info('[P0 bench]', result);
    showResult(result);
  }

  function showResult(result) {
    let panel = document.getElementById('p0bench');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'p0bench';
      panel.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;z-index:9999;background:rgba(12,10,18,.92);color:#f5f0ff;border:1px solid rgba(255,255,255,.22);border-radius:8px;padding:12px;font:12px monospace;white-space:pre-wrap;';
      document.body.appendChild(panel);
    }
    panel.textContent =
      'P0 bench=' + result.bench + '\n' +
      'avg=' + result.avgFrameMs.toFixed(2) + 'ms  p95=' + result.p95FrameMs.toFixed(2) + 'ms  p99=' + result.p99FrameMs.toFixed(2) + 'ms\n' +
      'peakEntities=' + result.peakEntities + '  peakEnemies=' + result.peakEnemies + '\n' +
      'degrades=' + (result.degradeEvents.length ? JSON.stringify(result.degradeEvents) : 'none');
  }

  window.BenchMode = {
    async start() {
      if (active) return;
      patchSave();
      patchProgression();
      buildEnemyList();
      startRun('skeleton', 'graveyard', false, DEFAULT_SPELL);
      G.bench = { lockEnemies: true, target };
      G.player.maxhp = 999999;
      G.player.hp = G.player.maxhp;
      G.player.shield = 9999;
      G.bossSpawned = true;
      G.goblinTimer = 9999;
      G.shrineTimer = 9999;
      G.merchantTimer = 9999;
      await loadSummons();
      hideOverlays();
      frames = [];
      degradeEvents = [];
      peakEntities = 0;
      peakEnemies = 0;
      active = true;
      startMs = performance.now();
      maintain();
      console.info('[P0 bench] start target=' + target + ' duration=60s');
    },
    sample(ms, entities, stage) {
      if (!active) return;
      maintain();
      frames.push(ms);
      if (entities > peakEntities) peakEntities = entities;
      if (G.enemies.length > peakEnemies) peakEnemies = G.enemies.length;
      if (performance.now() - startMs >= durationMs) finish();
    },
    onDegrade(stage) {
      if (!active) return;
      degradeEvents.push({ t: Math.round((performance.now() - startMs) / 100) / 10, stage });
    },
    restore() {
      restoreSave();
      restoreProgression();
    }
  };
})();
