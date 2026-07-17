// ===================== 本地存档（金币 / 商店 / 图鉴 / 纪录） =====================
const Save = (() => {
  const KEY = 'ss_save_v1';
  let data = { gold: 0, shop: {}, codex: [], bestTime: 0, bestKills: 0, mastery: {}, stageClear: [], endlessBest: {}, starters: ['skeleton', 'firesprite', 'wolf'], achievements: [], totalGoblins: 0, mutationBest: {}, version: 1, counters: {}, unlocks: [], quests: [], pets: {}, artMode: null };
  let _rawSave = null;   // 保留原始 JSON 供 v1→v2 备份
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      _rawSave = raw;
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
  // v1→v2：个体资质档案 + 晋升/觉醒持久化
  // 迁移前先把 v1 原始 JSON 备份到 localStorage（只备份一次），之后新增 pets 字段
  if (data.version < 2) {
    let bakExists = true; // 存储不可用时跳过备份，不能让存档模块初始化整个崩掉
    try { bakExists = !!localStorage.getItem(KEY + '_bak_v1'); } catch (e) {}
    if (_rawSave && !bakExists) {
      try { localStorage.setItem(KEY + '_bak_v1', _rawSave); } catch (e) {}
    }
    if (!data.pets) data.pets = {};
    // 旧 mastery[key]（生涯击杀）直接作为初始 promoXp（晋升经验 = 生涯击杀口径，向后兼容）
    // mastery 字段保留不动（任务板还在读）
    if (data.mastery) {
      for (const k in data.mastery) {
        if (!data.pets[k]) data.pets[k] = { promoXp: 0, awakens: [], bond: 0, bondXp: 0, soulMarks: [] };
        data.pets[k].promoXp = data.mastery[k];
      }
    }
    data.version = 2;
    migrated = true;
  }

  // 延迟合并写入：捡金币等高频改动 1 秒内只落盘一次，避免手机上频繁同步写卡顿
  let dirty = false, timer = null, writeWarned = false;
  function write() {
    timer = null; dirty = false;
    try {
      localStorage.setItem(KEY, JSON.stringify(data));
    } catch (e) {
      // 配额满/隐私模式导致写失败：提示一次，游戏继续（进度只留内存）
      if (!writeWarned) {
        writeWarned = true;
        console.warn('[Save] 存档写入失败，本次进度可能无法保存', e);
        if (typeof banner === 'function') banner('⚠ 存档不可用，本次进度不会被保存', 1);
      }
    }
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
    get artMode() {
      return data.artMode === 'pixel' ? 'pixel' : 'illustrated';
    },
    setArtMode(mode) {
      if (mode !== 'pixel' && mode !== 'illustrated') return false;
      data.artMode = mode;
      store();
      return true;
    },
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
    get starters() { return data.starters || ['skeleton', 'firesprite', 'wolf']; },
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
    // ---- P3.2/P3.3 个体资质档案 + 晋升/觉醒 ----
    // 返回该随从的 pet 记录（懒初始化：不存在则创建并落盘）
    pet(key) {
      if (!data.pets) data.pets = {};
      if (!data.pets[key]) {
        data.pets[key] = { promoXp: 0, awakens: [], bond: 0, bondXp: 0, soulMarks: [] };
        store();
      }
      return data.pets[key];
    },
    // 累加晋升经验
    addPromoXp(key, n) {
      if (!n) return;
      const p = this.pet(key);
      p.promoXp = (p.promoXp || 0) + n;
      store();
    },
    // 设置觉醒词条（idx 0-4，wordId 为词条 id）
    setAwaken(key, idx, wordId) {
      const p = this.pet(key);
      while (p.awakens.length <= idx) p.awakens.push(null);
      p.awakens[idx] = wordId;
      store();
    },
    // 返回整个 pets 只读引用（档案馆用）
    petData() {
      if (!data.pets) data.pets = {};
      return data.pets;
    },
    // ---- P3.4 魂印背包（全局，data.souls = {id:count}，懒初始化）----
    soulInv() {
      if (!data.souls) data.souls = {};
      return data.souls;
    },
    addSoul(id) {
      if (!data.souls) data.souls = {};
      data.souls[id] = (data.souls[id] || 0) + 1;
      store();
    },
    consumeSoul(id) {
      if (!data.souls) data.souls = {};
      if ((data.souls[id] || 0) <= 0) return false;
      data.souls[id]--;
      if (data.souls[id] <= 0) delete data.souls[id];
      store();
      return true;
    },
    // ---- P3.5 亲密度（bond/bondXp，懒初始化在 pet() 中已有空字段）----
    // 累加亲密度经验，自动升级 bond 等级（0-5）
    addBondXp(key, n) {
      if (!n) return;
      const p = this.pet(key);
      p.bondXp = (p.bondXp || 0) + n;
      const th = (typeof BOND_THRESHOLDS !== 'undefined') ? BOND_THRESHOLDS : [30, 90, 200, 400, 700];
      const maxB = (typeof BOND_MAX !== 'undefined') ? BOND_MAX : 5;
      let lvl = 0;
      for (let i = 0; i < th.length; i++) { if (p.bondXp >= th[i]) lvl = i + 1; else break; }
      p.bond = Math.min(maxB, lvl);
      store();
    },
    // 镶嵌魂印到随从（slot 0-1，id 为魂印 id）；返回 true 成功
    setSoulMark(key, slot, id) {
      const p = this.pet(key);
      if (!p.soulMarks) p.soulMarks = [];
      while (p.soulMarks.length <= slot) p.soulMarks.push(null);
      // 替换：退回旧魂印到背包
      if (p.soulMarks[slot]) this.addSoul(p.soulMarks[slot]);
      p.soulMarks[slot] = id;
      store();
      return true;
    },
    // 卸下魂印（退回背包）
    removeSoulMark(key, slot) {
      const p = this.pet(key);
      if (!p.soulMarks) p.soulMarks = [];
      if (p.soulMarks[slot]) {
        this.addSoul(p.soulMarks[slot]);
        p.soulMarks[slot] = null;
        store();
      }
    },
    // ---- P5.1 金蛋（召唤师本体无限长线，懒初始化）----
    // data.goldenEggs = { count:0, stats:{axis:count,...} }
    // statKey 可选；未指定则随机抽一个轴（轴列表由 data.js EGG_AXES 提供）
    addEgg(statKey) {
      if (!data.goldenEggs) data.goldenEggs = { count: 0, stats: {} };
      let axis = statKey;
      if (!axis) {
        const axes = (typeof EGG_AXES !== 'undefined') ? EGG_AXES.map(a => a.key) : ['hp','spd','cdr','pickup','armor','crit'];
        axis = axes[Math.floor(Math.random() * axes.length)];
      }
      data.goldenEggs.count = (data.goldenEggs.count || 0) + 1;
      data.goldenEggs.stats[axis] = (data.goldenEggs.stats[axis] || 0) + 1;
      store();
      return axis;
    },
    eggCount() {
      return (data.goldenEggs && data.goldenEggs.count) || 0;
    },
    eggStat(axis) {
      return (data.goldenEggs && data.goldenEggs.stats && data.goldenEggs.stats[axis]) || 0;
    },
    // ---- P5.3 无尽排行榜（本地，懒初始化）----
    // data.endlessRecords = [{stage,time,kills,mutations,date},...]（按 time 降序，保留 top 20）
    addEndlessRecord(r) {
      if (!data.endlessRecords) data.endlessRecords = [];
      data.endlessRecords.push(r);
      data.endlessRecords.sort((a, b) => b.time - a.time);
      const topN = (BALANCE && BALANCE.p5 && BALANCE.p5.mutation && BALANCE.p5.mutation.recordTopN) || 20;
      if (data.endlessRecords.length > topN) data.endlessRecords.length = topN;
      store();
    },
    endlessRecords() {
      if (!data.endlessRecords) data.endlessRecords = [];
      return data.endlessRecords;
    },
    // ---- P5.5 每日挑战（懒初始化）----
    // data.daily = { lastDate:'', completed:[], streak:0, lastStreakDate:'' }
    dailyData() {
      if (!data.daily) data.daily = { lastDate: '', completed: [], streak: 0, lastStreakDate: '' };
      if (!data.daily.completed) data.daily.completed = [];
      return data.daily;
    },
    // 今日是否已完成
    dailyDone(dateStr) {
      const d = this.dailyData();
      return d.completed.indexOf(dateStr) >= 0;
    },
    // 当前连续天数
    dailyStreak() {
      return (this.dailyData().streak) || 0;
    },
    // 完成每日挑战：标记日期完成，处理连续天数逻辑，发放金币
    // 返回 { base, streakBonus, newStreak, streakCompleted } 供 UI 显示
    completeDaily(dateStr, baseGold) {
      const d = this.dailyData();
      if (d.completed.indexOf(dateStr) >= 0) {
        // 今天已完成，不重复发奖
        return { base: 0, streakBonus: 0, newStreak: d.streak || 0, streakCompleted: false, alreadyDone: true };
      }
      d.completed.push(dateStr);
      // 连续天数逻辑：以挑战日期 dateStr 推算前一天（跨午夜也正确），若 lastStreakDate 是 dateStr 的前一天则 streak++，否则重置为 1
      let prevDay = '';
      try { const d0 = new Date(dateStr + 'T00:00:00'); d0.setDate(d0.getDate() - 1); prevDay = d0.getFullYear() + '-' + String(d0.getMonth()+1).padStart(2,'0') + '-' + String(d0.getDate()).padStart(2,'0'); } catch(e) {}
      if (d.lastStreakDate === prevDay) {
        d.streak = (d.streak || 0) + 1;
      } else {
        d.streak = 1;
      }
      d.lastStreakDate = dateStr;
      d.lastDate = dateStr;
      // 发奖：基础金币 + 连续7天达成时额外金币
      const reward = baseGold || (typeof DAILY_REWARD_BASE !== 'undefined' ? DAILY_REWARD_BASE : 100);
      let streakBonus = 0;
      let streakCompleted = false;
      const target = (typeof DAILY_STREAK_TARGET !== 'undefined') ? DAILY_STREAK_TARGET : 7;
      const streakReward = (typeof DAILY_REWARD_STREAK !== 'undefined') ? DAILY_REWARD_STREAK : 500;
      if (d.streak > 0 && d.streak % target === 0) {
        streakBonus = streakReward;
        streakCompleted = true;
      }
      this.addGold(reward + streakBonus);
      store();
      return { base: reward, streakBonus, newStreak: d.streak, streakCompleted, alreadyDone: false };
    },
  };
})();
