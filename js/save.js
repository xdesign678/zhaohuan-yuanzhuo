// ===================== 本地存档（金币 / 商店 / 图鉴 / 纪录） =====================
const Save = (() => {
  const KEY = 'ss_save_v1';
  let data = { gold: 0, shop: {}, codex: [], bestTime: 0, bestKills: 0, mastery: {}, stageClear: [], endlessBest: {}, starters: ['skeleton', 'firesprite', 'wolf'], achievements: [], totalGoblins: 0, mutationBest: {} };
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) data = Object.assign(data, JSON.parse(raw));
  } catch (e) { /* 存档损坏则重置 */ }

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
