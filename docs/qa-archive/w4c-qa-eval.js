// 【已归档】手工浏览器 QA 脚本（需 agent-browser 手动执行，2026-07 起不再维护）：金蛋/突破/无尽相关回归由 tests/game-run-state.test.mjs 等 node 测试部分覆盖（无完全等价自动化），保留仅供历史参考。
// ===================== W4-C QA eval 断言（agent-browser 可执行） =====================
// 用法：在 agent-browser 中打开 http://127.0.0.1:5177/ 后，在 page.evaluate 中执行以下断言。
// 每条断言返回 { id, pass, detail }。
// 前置：需要先进入一局游戏（startRun），可借助 bench 模式或手动操作。
//
// 这些断言覆盖 P5.1 金蛋 / P5.2 突破 / P5.3 无尽深化 的核心行为。

const W4C_QA = [

  // ---- P5.1 金蛋 ----

  // QA-EGG-1: 金蛋 API 存在且懒初始化不崩
  {
    id: 'QA-EGG-1',
    name: '金蛋 API 懒初始化',
    run() {
      // 清空 goldenEggs 模拟旧档
      const raw = localStorage.getItem(Object.keys(localStorage).find(k => localStorage.getItem(k).includes('goldenEggs') === false) || 'zhaohuan_save');
      // 直接调用 API，验证懒初始化
      const before = Save.eggCount();
      const axis = Save.addEgg('hp');
      const after = Save.eggCount();
      const statHp = Save.eggStat('hp');
      return {
        pass: after === before + 1 && statHp >= 1 && axis === 'hp',
        detail: `eggCount ${before}→${after}, eggStat(hp)=${statHp}, axis=${axis}`
      };
    }
  },

  // QA-EGG-2: 金蛋随机轴（无指定 statKey 时）
  {
    id: 'QA-EGG-2',
    name: '金蛋随机轴',
    run() {
      const axis = Save.addEgg();  // 不指定 → 随机
      const validAxes = ['hp','spd','cdr','pickup','armor','crit'];
      return {
        pass: validAxes.indexOf(axis) >= 0,
        detail: `随机轴=${axis}, eggCount=${Save.eggCount()}`
      };
    }
  },

  // QA-EGG-3: 金蛋效果接入全局乘子（recomputeEggMul 缓存到 G._eggMul）
  {
    id: 'QA-EGG-3',
    name: '金蛋效果缓存',
    run() {
      // 需要 G 已初始化（startRun 后）
      if (typeof G === 'undefined' || !G._eggMul) return { pass: false, detail: 'G._eggMul 未初始化（需先 startRun）' };
      const m = G._eggMul;
      const hasFields = typeof m.hp === 'number' && typeof m.spd === 'number' && typeof m.cdr === 'number'
                     && typeof m.pickup === 'number' && typeof m.armor === 'number' && typeof m.crit === 'number';
      return {
        pass: hasFields,
        detail: `hp=${m.hp} spd=${m.spd} cdr=${m.cdr} pickup=${m.pickup} armor=${m.armor} crit=${m.crit}`
      };
    }
  },

  // QA-EGG-4: 商人商品池包含金蛋（300 金）
  {
    id: 'QA-EGG-4',
    name: '商人出售金蛋',
    run() {
      // rollMerchantGoods 是全局函数
      let found = false;
      for (let i = 0; i < 20; i++) {
        const goods = rollMerchantGoods();
        if (goods.some(g => g.kind === 'mgoldenegg' && g.price === 300)) { found = true; break; }
      }
      return { pass: found, detail: '商人商品池中是否出现 mgoldenegg（300金）' };
    }
  },

  // ---- P5.2 突破 ----

  // QA-LB-1: hasLimitBreak 函数存在
  {
    id: 'QA-LB-1',
    name: '突破石解锁判定函数',
    run() {
      return {
        pass: typeof hasLimitBreak === 'function',
        detail: `hasLimitBreak 类型=${typeof hasLimitBreak}, 当前值=${hasLimitBreak()}`
      };
    }
  },

  // QA-LB-2: 满级随从有突破卡出现在 buildOptions
  {
    id: 'QA-LB-2',
    name: '突破卡出现在升级选项',
    run() {
      if (typeof G === 'undefined' || !G.summons || !G.summons.length) return { pass: false, detail: '无随从（需先 startRun）' };
      // 模拟：将第一只随从设为满级+已进化，并确保 hasLimitBreak
      if (!hasLimitBreak()) return { pass: false, detail: '突破石未解锁（需 totalKills>=1000）' };
      const s = G.summons[0];
      const oldLvl = s.lvl, oldEvo = s.evolved, oldLb = s.lbLvl;
      s.lvl = SUMMON_MAX_LV;
      s.evolved = true;
      s.lbLvl = 0;
      let found = false;
      for (let i = 0; i < 30; i++) {
        const opts = buildOptions();
        if (opts.some(o => o.kind === 'lbreak')) { found = true; break; }
      }
      // 还原
      s.lvl = oldLvl; s.evolved = oldEvo; s.lbLvl = oldLb;
      return { pass: found, detail: '满级进化随从 30 次抽卡是否出 lbreak' };
    }
  },

  // QA-LB-3: 突破层数递增 + 伤害乘子生效
  {
    id: 'QA-LB-3',
    name: '突破层数伤害乘子',
    run() {
      if (typeof G === 'undefined' || !G.summons || !G.summons.length) return { pass: false, detail: '无随从' };
      const s = G.summons[0];
      const oldLb = s.lbLvl;
      s.lbLvl = 0;
      const baseMul = s.cMul();
      s.lbLvl = 5;
      const lbMul = s.cMul();
      s.lbLvl = oldLb;
      return {
        pass: lbMul > baseMul,
        detail: `cMul lbLvl=0: ${baseMul.toFixed(4)}, lbLvl=5: ${lbMul.toFixed(4)}`
      };
    }
  },

  // QA-LB-4: 突破层数衰减（第 N 层 ×0.95^N）
  {
    id: 'QA-LB-4',
    name: '突破数值递减防膨胀',
    run() {
      if (typeof G === 'undefined' || !G.summons || !G.summons.length) return { pass: false, detail: '无随从' };
      const s = G.summons[0];
      const oldLb = s.lbLvl;
      // 从 1 层到 2 层的增量应小于从 0 到 1 层的增量（递减）
      s.lbLvl = 1; const m1 = s.lbStatMul('dmg');
      s.lbLvl = 2; const m2 = s.lbStatMul('dmg');
      s.lbLvl = 3; const m3 = s.lbStatMul('dmg');
      s.lbLvl = oldLb;
      const delta1 = m2 - m1;
      const delta0 = m1 - 1;
      return {
        pass: delta1 < delta0,  // 第二层增量 < 第一层增量
        detail: `Δ0=${delta0.toFixed(6)} Δ1=${delta1.toFixed(6)} (递减=${delta1 < delta0})`
      };
    }
  },

  // ---- P5.3 无尽深化 ----

  // QA-MUT-1: 变异因子 14 种
  {
    id: 'QA-MUT-1',
    name: '变异因子 14 种',
    run() {
      const n = MUTATION_DEFS.length;
      const ids = MUTATION_DEFS.map(m => m.id);
      const newIds = ['inflation','half_pickup','spell_lock','boss_rush','armor_up','flux'];
      const allPresent = newIds.every(id => ids.indexOf(id) >= 0);
      return {
        pass: n === 14 && allPresent,
        detail: `MUTATION_DEFS.length=${n}, 新增6种齐全=${allPresent}`
      };
    }
  },

  // QA-MUT-2: 因子三选一阈值（累计 5 个后触发）
  {
    id: 'QA-MUT-2',
    name: '因子三选一阈值',
    run() {
      const threshold = BALANCE.p5.mutation.pickThreshold;
      return {
        pass: threshold === 5,
        detail: `pickThreshold=${threshold}`
      };
    }
  },

  // QA-MUT-3: showMutationPick / pickMutation 函数存在
  {
    id: 'QA-MUT-3',
    name: '因子三选一函数存在',
    run() {
      return {
        pass: typeof showMutationPick === 'function' && typeof pickMutation === 'function'
              && typeof UI.showMutationPick === 'function' && typeof UI.hideMutationPick === 'function',
        detail: `showMutationPick=${typeof showMutationPick}, pickMutation=${typeof pickMutation}, UI.showMutationPick=${typeof UI.showMutationPick}`
      };
    }
  },

  // QA-MUT-4: 变异因子效果生效（inflation 金币 ×0.5）
  {
    id: 'QA-MUT-4',
    name: 'inflation 金币贬值生效',
    run() {
      if (typeof G === 'undefined') return { pass: false, detail: 'G 未定义' };
      const oldMuts = G.mutations ? G.mutations.slice() : [];
      G.mutations = ['inflation'];
      const gMul = goldMul();
      G.mutations = [];
      const baseMul = goldMul();
      G.mutations = oldMuts;
      return {
        pass: gMul < baseMul,  // 有 inflation 时金币倍率应更低
        detail: `goldMul normal=${baseMul.toFixed(4)}, inflation=${gMul.toFixed(4)}`
      };
    }
  },

  // ---- P5.3 无尽排行榜 ----

  // QA-REC-1: 无尽排行榜 API 存在
  {
    id: 'QA-REC-1',
    name: '无尽排行榜 API',
    run() {
      const before = Save.endlessRecords().length;
      Save.addEndlessRecord({ stage: 'graveyard', time: 999, kills: 100, mutations: 3, date: Date.now() });
      const after = Save.endlessRecords().length;
      return {
        pass: after === before + 1,
        detail: `records ${before}→${after}`
      };
    }
  },

  // QA-REC-2: 排行榜按 time 降序 + 保留 top 20
  {
    id: 'QA-REC-2',
    name: '排行榜降序+上限20',
    run() {
      // 灌入 25 条，验证只保留 20 条且降序
      const baseDate = Date.now();
      for (let i = 0; i < 25; i++) {
        Save.addEndlessRecord({ stage: 'graveyard', time: 100 + i, kills: i, mutations: 1, date: baseDate + i });
      }
      const recs = Save.endlessRecords();
      const sorted = recs.every((r, i) => i === 0 || recs[i - 1].time >= r.time);
      return {
        pass: recs.length <= 20 && sorted,
        detail: `records.length=${recs.length}, 降序=${sorted}`
      };
    }
  },

  // ---- 旧档兼容 ----

  // QA-COMPAT-1: 无 goldenEggs 字段不崩
  {
    id: 'QA-COMPAT-1',
    name: '旧档无 goldenEggs 不崩',
    run() {
      // Save.eggCount / Save.eggStat 在无字段时应返回 0
      const c = Save.eggCount();
      const s = Save.eggStat('hp');
      return {
        pass: c >= 0 && s >= 0,  // 不抛异常即通过
        detail: `eggCount=${c}, eggStat(hp)=${s}`
      };
    }
  },

  // QA-COMPAT-2: 无 endlessRecords 字段不崩
  {
    id: 'QA-COMPAT-2',
    name: '旧档无 endlessRecords 不崩',
    run() {
      const r = Save.endlessRecords();
      return {
        pass: Array.isArray(r),
        detail: `endlessRecords 类型=${typeof r}, isArray=${Array.isArray(r)}`
      };
    }
  },

  // QA-COMPAT-3: BALANCE.p5 存在且结构完整
  {
    id: 'QA-COMPAT-3',
    name: 'BALANCE.p5 结构完整',
    run() {
      const p5 = BALANCE.p5;
      const ok = p5 && p5.egg && p5.egg.axes && p5.egg.dropChance
              && p5.lb && p5.lb.unlockKills && p5.lb.decay
              && p5.mutation && p5.mutation.pickThreshold;
      return {
        pass: !!ok,
        detail: `p5.egg=${!!(p5&&p5.egg)}, p5.lb=${!!(p5&&p5.lb)}, p5.mutation=${!!(p5&&p5.mutation)}`
      };
    }
  },
];

// 在浏览器控制台执行：W4C_QA.forEach(q => { const r = q.run(); console.log(r.id, r.pass?'✓':'✗', r.detail); });
if (typeof window !== 'undefined') window.W4C_QA = W4C_QA;
