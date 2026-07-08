// ===================== 本地存档（金币 / 商店 / 图鉴 / 纪录） =====================
const Save = (() => {
  const KEY = 'ss_save_v1';
  let data = { gold: 0, shop: {}, codex: [], bestTime: 0, bestKills: 0, mastery: {}, stageClear: [], endlessBest: {}, starters: ['skeleton', 'firesprite', 'wolf'], achievements: [], totalGoblins: 0, mutationBest: {}, version: 1, counters: {}, unlocks: [], quests: [] };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      // v0 老档无 version 字段，若不显式置 0 会被默认值 version:1 掩盖，跳过迁移
      if (parsed && parsed.version === undefined) parsed.version = 0;
      data = Object.assign(data, parsed);
    }
  } catch (e) { /* 存档损坏则重置 */ }
  // ---- 字段归一化与版本迁移 ----
  let migrated = false;
  if (!data.counters) data.counters = {};
  if (!data.unlocks) data.unlocks = [];
  if (!data.quests) data.quests = [];
  if (!data.starters) data.starters = ['skeleton', 'firesprite', 'wolf'];
  // v0→v1：把旧数据映射进跨局计数器，供解锁引擎 type D 读取
  if (!data.version || data.version < 1) {
    const c = data.counters;
    if (data.totalGoblins && !c.totalGoblins) c.totalGoblins = data.totalGoblins;
    if (!c.totalRuns) c.totalRuns = (data.stageClear || []).length + (data.bestTime > 0 ? 1 : 0);
    if (!c.totalKills) c.totalKills = (data.bestKills || 0) * Math.max(1, c.totalRuns);
    if (!c.totalGold) c.totalGold = (data.gold || 0) * 3;
    if (!c.stageClears) c.stageClears = (data.stageClear || []).length;
    if (data.mastery) for (const k in data.mastery) if (!c['mastery_' + k]) c['mastery_' + k] = data.mastery[k];
    // 旧玩家曾可自由选全部法术、无尽模式；按已通关数粗估精英/宝箱/施法等
    const runs = Math.max(1, c.totalRuns);
    if (!c.totalElites) c.totalElites = (data.stageClear || []).length * 5;
    if (!c.totalChests) c.totalChests = (data.stageClear || []).length * 4 + runs;
    if (!c.totalSpells) c.totalSpells = runs * 8;
    if (!c.totalPacts) c.totalPacts = 0;
    if (!c.totalShrines) c.totalShrines = runs * 3;
    data.version = 1;
    migrated = true;
  }

  // 延迟合并写入：捡金币等高频改动 1 秒内只落盘一次，避免手机上频繁同步写卡顿
  let dirty = false, timer = null;
  function write() {
    timer = null; dirty = false;
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) {}
  }
  function store() {
    dirty = true;
    if (!timer) timer = setTimeout(write, 1000);
  }
  function flush() {
    if (!dirty) return;
    if (timer) { clearTimeout(timer); }
    write();
  }
  // 切后台 / 关页面前强制落盘，防止丢进度
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  // 迁移后立即落盘（此时 store/write 已定义，避免 TDZ）
  if (migrated) store();

  return {
    flush,
    get gold() { return data.gold; },
    addGold(v) { data.gold += v; store(); },
    spend(v) {
      if (data.gold < v) return false;
      data.gold -= v; store(); return true;
    },
    shopLvl(key) { return data.shop[key] || 0; },
    buyShop(key) {
      const lvl = data.shop[key] || 0;
      if (lvl >= SHOP_DEFS[key].max) return false;
      const cost = shopCost(key, lvl);
      if (!this.spend(cost)) return false;
      data.shop[key] = lvl + 1; store(); return true;
    },
    hasCodex(key) { return data.codex.includes(key); },
    unlockCodex(key) {
      if (!data.codex.includes(key)) { data.codex.push(key); store(); }
    },
    hasStarter(key) { return (data.starters || []).includes(key); },
    unlockStarter(key) {
      if (!data.starters) data.starters = ['skeleton', 'firesprite', 'wolf'];
      if (!data.starters.includes(key)) { data.starters.push(key); store(); }
    },
    masteryKills(key) { return (data.mastery && data.mastery[key]) || 0; },
    addMastery(key, kills) {
      if (!kills) return;
      if (!data.mastery) data.mastery = {};
      data.mastery[key] = (data.mastery[key] || 0) + kills;
      store();
    },
    stageCleared(key) { return (data.stageClear || []).includes(key); },
    setStageClear(key) {
      if (!data.stageClear) data.stageClear = [];
      if (!data.stageClear.includes(key)) { data.stageClear.push(key); store(); }
    },
    endlessBest(key) { return (data.endlessBest && data.endlessBest[key]) || 0; },
    setEndlessBest(key, t) {
      if (!data.endlessBest) data.endlessBest = {};
      if (t > (data.endlessBest[key] || 0)) { data.endlessBest[key] = t; store(); }
    },
    mutationBest(key) { return (data.mutationBest && data.mutationBest[key]) || 0; },
    setMutationBest(key, n) {
      if (!data.mutationBest) data.mutationBest = {};
      if (n > (data.mutationBest[key] || 0)) { data.mutationBest[key] = n; store(); }
    },
    hasAch(id) { return (data.achievements || []).includes(id); },
    unlockAch(id) {
      if (!data.achievements) data.achievements = [];
      if (!data.achievements.includes(id)) { data.achievements.push(id); store(); }
    },
    get totalGoblins() { return data.totalGoblins || 0; },
    addGoblins(n) { if (!n) return; data.totalGoblins = (data.totalGoblins || 0) + n; store(); },
    // ---- 跨局计数器（解锁引擎 type D / 任务板读取）----
    counter(name) { return (data.counters && data.counters[name]) || 0; },
    bump(name, n) {
      if (!n) return;
      if (!data.counters) data.counters = {};
      data.counters[name] = (data.counters[name] || 0) + n;
      store();
    },
    // ---- 解锁图状态 ----
    hasUnlock(id) { return (data.unlocks || []).includes(id); },
    unlock(id) {
      if (!data.unlocks) data.unlocks = [];
      if (!data.unlocks.includes(id)) { data.unlocks.push(id); store(); }
    },
    // ---- 任务板完成状态 ----
    hasQuest(id) { return (data.quests || []).includes(id); },
    completeQuest(id) {
      if (!data.quests) data.quests = [];
      if (!data.quests.includes(id)) { data.quests.push(id); store(); }
    },
    get bestTime() { return data.bestTime; },
    get bestKills() { return data.bestKills; },
    setBest(time, kills) {
      let ch = false;
      if (time > data.bestTime) { data.bestTime = time; ch = true; }
      if (kills > data.bestKills) { data.bestKills = kills; ch = true; }
      if (ch) store();
    },
  };
})();
