// ===================== 统一解锁引擎（DAG）+ 任务板 =====================
// 数据驱动的解锁图：每条 UNLOCK_DEF = { id, name, desc, icon, cond, reward, requires? }
// 条件 5 种声明式模板：
//   A {type:'survive', stage?, endless?, seconds, win?}        单局存活时长 / 通关
//   B {type:'summonLevel', key, lvl?, evolved?:true}           某随从练到 X 级 / 完成进化
//   C {type:'runEvent', event, count}                          单局内事件计数
//   D {type:'total', counter, count}                           跨局累计计数
//   E 纯 requires 组合（cond 省略，仅靠前置解锁形成图路径节点）
// reward: {type:'summon'|'passive'|'spell'|'stage'|'gold'|'endless'|'cosmetic', key?, gold?}
// 任务 QUEST_DEFS 共用同一套 cond 模板，分四板：主线 / 随从专精 / 里程碑 / 隐藏。
// 跨局累计计数器统一存放于 Save.counters（见 save.js），局内计数由 game.js 钩子喂给。

const Unlocks = (() => {
  // ---- 初始内容（新玩家开局即有，无需解锁）----
  const INITIAL_SUMMONS = ['skeleton', 'firesprite', 'wolf'];
  const INITIAL_SPELL = 'rally';
  const INITIAL_STAGE = 'graveyard';

  // ===================== 解锁图定义 =====================
  // 设计目标：新玩家前 10 局几乎每局都能解锁至少一项（节奏见 p1-report.md）
  const UNLOCK_DEFS = [
    // ---- 随从（8 只，奖励 type=summon，授予后成为可选初始随从）----
    { id: 'u_hawk',       name: '雷隼',       desc: '单局存活 60 秒',         icon: 'hawk',         cond: { type: 'survive', seconds: 60 }, reward: { type: 'summon', key: 'hawk' } },
    { id: 'u_turtle',     name: '冰龟',       desc: '骷髅兵练到 3 级',         icon: 'turtle',       cond: { type: 'summonLevel', key: 'skeleton', lvl: 3 }, reward: { type: 'summon', key: 'turtle' } },
    { id: 'u_blink',      name: '暗影闪现',   desc: '单局存活 120 秒',        icon: 'icon_boots',   cond: { type: 'survive', seconds: 120 }, reward: { type: 'spell', key: 'blink' } },
    { id: 'u_butterfly',  name: '圣光蝶',     desc: '单局施放召唤师法术 5 次', icon: 'butterfly',    cond: { type: 'runEvent', event: 'spellCasts', count: 5 }, reward: { type: 'summon', key: 'butterfly' } },
    { id: 'u_orbitblade', name: '环刃幽灵',   desc: '累计击杀 200 个敌人',     icon: 'orbitblade',   cond: { type: 'total', counter: 'totalKills', count: 200 }, reward: { type: 'summon', key: 'orbitblade' } },
    { id: 'u_golem',      name: '石魔像',     desc: '火精灵练到 3 级',         icon: 'golem',        cond: { type: 'summonLevel', key: 'firesprite', lvl: 3 }, reward: { type: 'summon', key: 'golem' } },
    { id: 'u_frog',       name: '毒蛙',       desc: '单局开启 3 个宝箱',       icon: 'frog',         cond: { type: 'runEvent', event: 'chestsOpened', count: 3 }, reward: { type: 'summon', key: 'frog' } },
    { id: 'u_reaper',     name: '镰灵',       desc: '累计游玩 3 局',           icon: 'reaper',       cond: { type: 'total', counter: 'totalRuns', count: 3 }, reward: { type: 'summon', key: 'reaper' } },
    { id: 'u_queenbee',   name: '蜂后',       desc: '影狼练到满级(4 级)',      icon: 'queenbee',     cond: { type: 'summonLevel', key: 'wolf', lvl: 4 }, reward: { type: 'summon', key: 'queenbee' } },
    { id: 'u_nova',       name: '亡魂冲击',   desc: '单局击杀 3 只精英',       icon: 'bomb',         cond: { type: 'runEvent', event: 'elitesKilled', count: 3 }, reward: { type: 'spell', key: 'nova' } },
    // ---- P3.1 新随从（11 只常规，2 只隐藏走局内驯服，不在此列）----
    { id: 'u_flameguard',  name: '炎狱卫士',   desc: '完成火精灵进化',           icon: 'flameguard',  cond: { type: 'summonLevel', key: 'firesprite', evolved: true }, reward: { type: 'summon', key: 'flameguard' }, requires: ['u_golem'] },
    { id: 'u_pyromancer',  name: '烈焰法师',   desc: '单局击杀 500 个敌人',      icon: 'pyromancer',  cond: { type: 'runEvent', event: 'kills', count: 500 }, reward: { type: 'summon', key: 'pyromancer' }, requires: ['u_flameguard'] },
    { id: 'u_stormseer',   name: '雷暴先知',   desc: '雷隼练到满级(4 级)',       icon: 'stormseer',   cond: { type: 'summonLevel', key: 'hawk', lvl: 4 }, reward: { type: 'summon', key: 'stormseer' }, requires: ['u_hawk'] },
    { id: 'u_frostarcher', name: '霜羽射手',   desc: '完成冰龟进化',             icon: 'frostarcher', cond: { type: 'summonLevel', key: 'turtle', evolved: true }, reward: { type: 'summon', key: 'frostarcher' }, requires: ['u_turtle'] },
    { id: 'u_templar',     name: '圣殿骑士',   desc: '累计通关 2 个关卡',        icon: 'templar',     cond: { type: 'total', counter: 'stageClears', count: 2 }, reward: { type: 'summon', key: 'templar' } },
    { id: 'u_plaguewitch', name: '瘟疫女巫',   desc: '毒蛙练到 3 级',            icon: 'plaguewitch', cond: { type: 'summonLevel', key: 'frog', lvl: 3 }, reward: { type: 'summon', key: 'plaguewitch' }, requires: ['u_frog'] },
    { id: 'u_bonearcher',  name: '白骨弓手',   desc: '累计击杀 1000 个敌人',     icon: 'bonearcher',  cond: { type: 'total', counter: 'totalKills', count: 1000 }, reward: { type: 'summon', key: 'bonearcher' }, requires: ['u_orbitblade'] },
    { id: 'u_lightpriest', name: '圣光祭司',   desc: '完成圣光蝶进化',           icon: 'lightpriest', cond: { type: 'summonLevel', key: 'butterfly', evolved: true }, reward: { type: 'summon', key: 'lightpriest' }, requires: ['u_butterfly'] },
    { id: 'u_icegolem',    name: '冰晶傀儡',   desc: '石魔像练到满级(4 级)',     icon: 'icegolem',    cond: { type: 'summonLevel', key: 'golem', lvl: 4 }, reward: { type: 'summon', key: 'icegolem' }, requires: ['u_golem'] },
    { id: 'u_windsong',    name: '风灵歌者',   desc: '单局施放召唤师法术 15 次', icon: 'windsong',    cond: { type: 'runEvent', event: 'spellCasts', count: 15 }, reward: { type: 'summon', key: 'windsong' }, requires: ['u_butterfly'] },
    { id: 'u_corruptbeast', name: '腐化巨兽',  desc: '蜂后生涯击杀 100',         icon: 'corruptbeast', cond: { type: 'total', counter: 'mastery_queenbee', count: 100 }, reward: { type: 'summon', key: 'corruptbeast' }, requires: ['u_queenbee'] },
    // ---- 召唤师新法术（W3-A 法术 3→6）----
    { id: 'u_swap',     name: '灵魂换位',   desc: '单局存活 240 秒',       icon: 'icon_amulet', cond: { type: 'survive', seconds: 240 }, reward: { type: 'spell', key: 'swap' }, requires: ['u_blink'] },
    { id: 'u_taunt',    name: '嘲讽领域',   desc: '单局击杀 5 只精英',     icon: 'icon_charm',  cond: { type: 'runEvent', event: 'elitesKilled', count: 5 }, reward: { type: 'spell', key: 'taunt' }, requires: ['u_nova'] },
    { id: 'u_detonate', name: '献祭引爆',   desc: '单局完成 2 次随从进化', icon: 'bomb',        cond: { type: 'runEvent', event: 'evolvedCount', count: 2 }, reward: { type: 'spell', key: 'detonate' }, requires: ['u_nova'] },
    // ---- 关卡（5 关，奖励 type=stage；前置形成 DAG 链）----
    { id: 'u_lava',   name: '熔岩洞窟', desc: '通关暗夜墓园',     icon: 'slime_l',  cond: { type: 'survive', stage: 'graveyard', win: true }, reward: { type: 'stage', key: 'lava' },   requires: ['u_hawk'] },
    { id: 'u_ice',    name: '冰封王座', desc: '通关熔岩洞窟',     icon: 'ghost_i',  cond: { type: 'survive', stage: 'lava', win: true },      reward: { type: 'stage', key: 'ice' },    requires: ['u_lava'] },
    { id: 'u_swamp',  name: '毒沼禁地', desc: '通关冰封王座',     icon: 'slime_p',  cond: { type: 'survive', stage: 'ice', win: true },       reward: { type: 'stage', key: 'swamp' },  requires: ['u_ice'] },
    { id: 'u_desert', name: '黄沙战场', desc: '通关毒沼禁地',     icon: 'brute_d',  cond: { type: 'survive', stage: 'swamp', win: true },     reward: { type: 'stage', key: 'desert' }, requires: ['u_swamp'] },
    { id: 'u_void',   name: '虚空深渊', desc: '通关黄沙战场',     icon: 'boss_v',   cond: { type: 'survive', stage: 'desert', win: true },     reward: { type: 'stage', key: 'void' },   requires: ['u_desert'] },
    // ---- P4.3 深渊档（30 分钟超大关卡）----
    { id: 'u_abyss', name: '无底深渊', desc: '通关虚空深渊', icon: 'boss_v', cond: { type: 'survive', stage: 'void', win: true }, reward: { type: 'stage', key: 'abyss' }, requires: ['u_void'] },
    // ---- 无尽模式 ----
    { id: 'u_endless', name: '无尽模式', desc: '通关任意关卡一次', icon: 'boss',     cond: { type: 'survive', win: true }, reward: { type: 'endless' } },
    // ---- 金币 / 里程碑奖励节点（丰富解锁节奏）----
    { id: 'u_gold1',         name: '初露锋芒', desc: '累计获得 500 金币',     icon: 'coin', cond: { type: 'total', counter: 'totalGold', count: 500 }, reward: { type: 'gold', gold: 100 } },
    { id: 'u_gold2',         name: '财源广进', desc: '累计获得 2000 金币',    icon: 'coin', cond: { type: 'total', counter: 'totalGold', count: 2000 }, reward: { type: 'gold', gold: 300 }, requires: ['u_gold1'] },
    { id: 'u_evolve_master', name: '进化先驱', desc: '完成任意一次随从进化',  icon: 'gem',  cond: { type: 'runEvent', event: 'evolvedCount', count: 1 }, reward: { type: 'gold', gold: 200 } },
    { id: 'u_combo3',        name: '羁绊大师', desc: '单局激活 3 个组合羁绊', icon: 'icon_banner', cond: { type: 'runEvent', event: 'combos', count: 3 }, reward: { type: 'gold', gold: 200 }, requires: ['u_butterfly'] },
    { id: 'u_goblin10',      name: '财宝猎人', desc: '累计击杀 10 只财宝哥布林', icon: 'goblin', cond: { type: 'total', counter: 'totalGoblins', count: 10 }, reward: { type: 'gold', gold: 200 } },
    { id: 'u_killrun1000',   name: '千军斩',   desc: '单局击杀达到 1000',     icon: 'icon_drum', cond: { type: 'runEvent', event: 'kills', count: 1000 }, reward: { type: 'gold', gold: 300 } },
    { id: 'u_pact3',         name: '契约者',   desc: '累计签订 3 次恶魔契约',  icon: 'icon_charm', cond: { type: 'total', counter: 'totalPacts', count: 3 }, reward: { type: 'gold', gold: 150 } },
    { id: 'u_elite20',       name: '精英猎手', desc: '累计击杀 20 只精英',    icon: 'brute',  cond: { type: 'total', counter: 'totalElites', count: 20 }, reward: { type: 'gold', gold: 250 } },
    { id: 'u_ult_caster',    name: '终极爆发', desc: '单局施放一次终极大招',  icon: 'icon_horn', cond: { type: 'runEvent', event: 'ults', count: 1 }, reward: { type: 'gold', gold: 100 } },
    { id: 'u_stage_clear3',  name: '征途过半', desc: '累计通关 3 个关卡',     icon: 'boss_i', cond: { type: 'total', counter: 'stageClears', count: 3 }, reward: { type: 'gold', gold: 500 } },
    { id: 'u_endless15',     name: '无尽试炼', desc: '无尽模式存活 15 分钟',  icon: 'boss_l', cond: { type: 'survive', endless: true, seconds: 900 }, reward: { type: 'gold', gold: 400 }, requires: ['u_endless'] },
  ];

  // ===================== 任务板定义（四板，共 111 条）=====================
  // 任务与解锁共用同一套 cond 模板；完成发奖（金币为主），重复完成不重复发。
  const QUEST_DEFS = [];

  // ---- 主线板：每关 7 条 ----
  for (const sk of STAGE_ORDER) {
    const sd = STAGE_DEFS[sk];
    const base = 'q_main_' + sk + '_';
    QUEST_DEFS.push({ id: base + 1, board: 'main', stage: sk, name: sd.name + '·初阵', desc: '在' + sd.name + '存活 60 秒', icon: sd.icon, cond: { type: 'survive', stage: sk, seconds: 60 }, gold: 30 });
    QUEST_DEFS.push({ id: base + 2, board: 'main', stage: sk, name: sd.name + '·坚守', desc: '在' + sd.name + '存活 180 秒', icon: sd.icon, cond: { type: 'survive', stage: sk, seconds: 180 }, gold: 50 });
    QUEST_DEFS.push({ id: base + 3, board: 'main', stage: sk, name: sd.name + '·破百', desc: '在' + sd.name + '单局击杀 100', icon: sd.icon, cond: { type: 'runEvent', event: 'kills', count: 100 }, gold: 40, ctx: { stage: sk } });
    QUEST_DEFS.push({ id: base + 4, board: 'main', stage: sk, name: sd.name + '·猎手', desc: '在' + sd.name + '单局击杀 300', icon: sd.icon, cond: { type: 'runEvent', event: 'kills', count: 300 }, gold: 60, ctx: { stage: sk } });
    QUEST_DEFS.push({ id: base + 5, board: 'main', stage: sk, name: sd.name + '·成长', desc: '在' + sd.name + '召唤师达到 10 级', icon: sd.icon, cond: { type: 'runEvent', event: 'level', count: 10 }, gold: 50, ctx: { stage: sk } });
    QUEST_DEFS.push({ id: base + 6, board: 'main', stage: sk, name: sd.name + '·施法', desc: '在' + sd.name + '施放 10 次法术', icon: sd.icon, cond: { type: 'runEvent', event: 'spellCasts', count: 10 }, gold: 50, ctx: { stage: sk } });
    QUEST_DEFS.push({ id: base + 7, board: 'main', stage: sk, name: sd.name + '·征服', desc: '通关' + sd.name, icon: sd.icon, cond: { type: 'survive', stage: sk, win: true }, gold: 100 });
  }

  // ---- 随从专精板：每随从 4 条（生涯击杀 / 满级 / 进化 / 大招次数）----
  for (const key in SUMMON_DEFS) {
    const d = SUMMON_DEFS[key];
    if (d.union) continue; // Union 超随从不进专精板（合体获得，非常规养成对象）
    if (d.hidden && !(Save.hasStarter && Save.hasStarter(key))) continue; // 隐藏随从驯服前不泄露
    const base = 'q_spec_' + key + '_';
    QUEST_DEFS.push({ id: base + 1, board: 'spec', summon: key, name: d.name + '·熟练', desc: d.name + '生涯击杀 100', icon: d.icon, cond: { type: 'total', counter: 'mastery_' + key, count: 100 }, gold: 40 });
    QUEST_DEFS.push({ id: base + 2, board: 'spec', summon: key, name: d.name + '·满级', desc: d.name + '练到满级(4 级)', icon: d.icon, cond: { type: 'summonLevel', key: key, lvl: 4 }, gold: 60 });
    QUEST_DEFS.push({ id: base + 3, board: 'spec', summon: key, name: d.name + '·进化', desc: '完成' + d.evoName + '进化', icon: d.evoIcon, cond: { type: 'summonLevel', key: key, evolved: true }, gold: 80 });
    QUEST_DEFS.push({ id: base + 4, board: 'spec', summon: key, name: d.name + '·大招', desc: d.name + '施放终极大招 5 次', icon: d.evoIcon, cond: { type: 'total', counter: 'ult_' + key, count: 5 }, gold: 80 });
  }

  // ---- 里程碑板：累计类长线 15 条 ----
  const MILE = [
    ['kills500', '杀敌五百', '累计击杀 500', 'totalKills', 500, 100],
    ['kills2000', '斩将两千', '累计击杀 2000', 'totalKills', 2000, 200],
    ['kills5000', '万人敌', '累计击杀 5000', 'totalKills', 5000, 400],
    ['runs10', '老兵', '累计游玩 10 局', 'totalRuns', 10, 150],
    ['runs25', '百战', '累计游玩 25 局', 'totalRuns', 25, 300],
    ['gold1000', '小富', '累计获得 1000 金币', 'totalGold', 1000, 100],
    ['gold5000', '巨富', '累计获得 5000 金币', 'totalGold', 5000, 500],
    ['goblins25', '哥布林克星', '累计击杀 25 只财宝哥布林', 'totalGoblins', 25, 200],
    ['chests30', '寻宝者', '累计开启 30 个宝箱', 'totalChests', 30, 150],
    ['elites50', '精英杀手', '累计击杀 50 只精英', 'totalElites', 50, 250],
    ['spells100', '法术行者', '累计施放 100 次法术', 'totalSpells', 100, 200],
    ['pacts10', '契约大师', '累计签订 10 次契约', 'totalPacts', 10, 200],
    ['stage3', '过半征服', '累计通关 3 个关卡', 'stageClears', 3, 300],
    ['stage6', '世界征服', '通关全部 6 个关卡', 'stageClears', 6, 600],
    ['endless900', '无尽行者', '无尽模式存活 15 分钟', 'endlessBest', 900, 400],
  ];
  for (const m of MILE) {
    QUEST_DEFS.push({ id: 'q_mile_' + m[0], board: 'mile', name: m[1], desc: m[2], icon: 'coin',
      cond: m[0] === 'endless900' ? { type: 'survive', endless: true, seconds: 900 } : { type: 'total', counter: m[3], count: m[4] }, gold: m[5] });
  }

  // ---- 隐藏板：达成前显示 ???，共 10 条 ----
  QUEST_DEFS.push({ id: 'q_hidden_1',  board: 'hidden', hidden: true, name: '屠戮',   desc: '单局击杀 2000',           icon: 'reaper',    cond: { type: 'runEvent', event: 'kills', count: 2000 }, gold: 500 });
  QUEST_DEFS.push({ id: 'q_hidden_2',  board: 'hidden', hidden: true, name: '登峰',   desc: '召唤师达到 25 级',        icon: 'gem',       cond: { type: 'runEvent', event: 'level', count: 25 }, gold: 400 });
  QUEST_DEFS.push({ id: 'q_hidden_3',  board: 'hidden', hidden: true, name: '共鸣',   desc: '单局激活 5 个羁绊',       icon: 'icon_banner', cond: { type: 'runEvent', event: 'combos', count: 5 }, gold: 400 });
  QUEST_DEFS.push({ id: 'q_hidden_4',  board: 'hidden', hidden: true, name: '诵咒',   desc: '单局施放 30 次法术',      icon: 'icon_horn', cond: { type: 'runEvent', event: 'spellCasts', count: 30 }, gold: 300 });
  QUEST_DEFS.push({ id: 'q_hidden_5',  board: 'hidden', hidden: true, name: '开箱狂', desc: '单局开启 8 个宝箱',       icon: 'coin',      cond: { type: 'runEvent', event: 'chestsOpened', count: 8 }, gold: 300 });
  QUEST_DEFS.push({ id: 'q_hidden_6',  board: 'hidden', hidden: true, name: '精英猎人', desc: '单局击杀 10 只精英',    icon: 'brute',     cond: { type: 'runEvent', event: 'elitesKilled', count: 10 }, gold: 400 });
  QUEST_DEFS.push({ id: 'q_hidden_7',  board: 'hidden', hidden: true, name: '三契',   desc: '单局签订 3 次契约',       icon: 'icon_charm', cond: { type: 'runEvent', event: 'pactsSigned', count: 3 }, gold: 300 });
  QUEST_DEFS.push({ id: 'q_hidden_8',  board: 'hidden', hidden: true, name: '淘金',   desc: '累计击杀 50 只财宝哥布林', icon: 'goblin',   cond: { type: 'total', counter: 'totalGoblins', count: 50 }, gold: 500 });
  QUEST_DEFS.push({ id: 'q_hidden_9',  board: 'hidden', hidden: true, name: '全境',   desc: '通关全部 6 个关卡',       icon: 'boss_v',    cond: { type: 'total', counter: 'stageClears', count: 6 }, gold: 800 });
  QUEST_DEFS.push({ id: 'q_hidden_10', board: 'hidden', hidden: true, name: '不朽',   desc: '无尽模式存活 30 分钟',    icon: 'boss',      cond: { type: 'survive', endless: true, seconds: 1800 }, gold: 1000 });
  // ---- P4.0/P4.2 诅咒与 Hyper 专属任务 ----
  QUEST_DEFS.push({ id: 'q_hidden_curse1', board: 'hidden', hidden: true, name: '逆咒者',   desc: '以诅咒 1 级或更高通关任意关卡', icon: 'icon_charm', cond: { type: 'runEvent', event: 'curseWin', count: 1 }, gold: 300 });
  QUEST_DEFS.push({ id: 'q_hidden_curse3', board: 'hidden', hidden: true, name: '噬咒者',   desc: '以诅咒 3 级或更高通关任意关卡', icon: 'icon_charm', cond: { type: 'runEvent', event: 'curseWin', count: 3 }, gold: 600 });
  QUEST_DEFS.push({ id: 'q_hidden_curse5', board: 'hidden', hidden: true, name: '万咒之主', desc: '以诅咒 5 级通关任意关卡',       icon: 'icon_charm', cond: { type: 'runEvent', event: 'curseWin', count: 5 }, gold: 1200 });
  QUEST_DEFS.push({ id: 'q_hidden_hyper',  board: 'hidden', hidden: true, name: '极速征服', desc: '通关任意 Hyper 关卡',           icon: 'icon_boots', cond: { type: 'runEvent', event: 'hyperWin', count: 1 }, gold: 500 });

  // ===================== 条件求值 =====================
  // 局内 stats 字段：win, stageKey, endless, time, kills, level, summonArr[], combos,
  //   spellCasts, goblinKills, chestsOpened, elitesKilled, pactsSigned, shrinesUsed, ults, evolvedCount, goldRun
  //   注：astats.summons 仍是数量(旧成就用)，随从详情走 summonArr。
  function summonInRun(stats, key) {
    if (!stats || !stats.summonArr) return null;
    return stats.summonArr.find(s => s.key === key) || null;
  }

  function condMet(cond, stats) {
    if (!cond) return true; // 纯 requires 节点
    switch (cond.type) {
      case 'survive': {
        if (!stats) return false;
        if (cond.endless && !stats.endless) return false;
        if (cond.stage && stats.stageKey !== cond.stage) return false;
        if (cond.win && !stats.win) return false;
        if (cond.seconds != null && stats.time < cond.seconds) return false;
        return true;
      }
      case 'summonLevel': {
        const s = summonInRun(stats, cond.key);
        if (!s) return false;
        if (cond.evolved) return !!s.evolved;
        return s.lvl >= (cond.lvl || 1);
      }
      case 'runEvent': {
        const v = stats ? (stats[cond.event] || 0) : 0;
        return v >= cond.count;
      }
      case 'total': {
        return counterValue(cond.counter) >= cond.count;
      }
      default:
        return false;
    }
  }

  // 读取跨局计数器；mastery_/ult_/endlessBest 等做映射
  function counterValue(name) {
    if (name === 'totalGoblins') return Save.totalGoblins;
    if (name === 'stageClears') return (Save.stageCleared ? STAGE_ORDER.filter(k => Save.stageCleared(k)).length : 0);
    if (name && name.indexOf('mastery_') === 0) return Save.masteryKills(name.slice(8)); // 由 game.js addMastery 维护
    if (name && name.indexOf('endlessBest') === 0) {
      // endlessBest 无单值总数；用各关无尽最佳的最大值近似
      let m = 0;
      for (const k of STAGE_ORDER) { const b = Save.endlessBest(k); if (b > m) m = b; }
      return m;
    }
    return Save.counter(name);
  }

  // ---- 前置解锁检查（DAG）----
  function requiresMet(def) {
    if (!def.requires) return true;
    return def.requires.every(id => Save.hasUnlock(id));
  }

  // ---- 内容门控查询 ----
  function defByReward(kind, key) {
    return UNLOCK_DEFS.find(d => d.reward && d.reward.type === kind && d.reward.key === key) || null;
  }

  function contentAvailable(kind, key) {
    switch (kind) {
      case 'summon': return INITIAL_SUMMONS.indexOf(key) >= 0 || Save.hasStarter(key) || (defByReward('summon', key) && Save.hasUnlock(defByReward('summon', key).id));
      case 'spell':  return key === INITIAL_SPELL || (defByReward('spell', key) && Save.hasUnlock(defByReward('spell', key).id));
      case 'stage':  return key === INITIAL_STAGE || (defByReward('stage', key) && Save.hasUnlock(defByReward('stage', key).id));
      case 'endless': return Save.hasUnlock('u_endless');
      case 'passive': return true; // 全部 7 被动开局可用
      default: return true;
    }
  }

  // ---- 进度查询（用于 UI 进度条）----
  function progress(id) {
    const def = UNLOCK_DEFS.find(d => d.id === id) || QUEST_DEFS.find(d => d.id === id);
    if (!def || !def.cond) return null;
    const c = def.cond;
    // 关卡约束可能在 cond.stage（survive 类）或 def.ctx.stage（runEvent 类），统一取出防止进度串关卡
    const stageCtx = (def.ctx && def.ctx.stage) || c.stage || null;
    let cur = 0, max = 0;
    switch (c.type) {
      case 'survive':
        if (c.seconds != null) { max = c.seconds; cur = Math.min(max, lastRunStat(c, 'time', stageCtx)); }
        else { max = 1; cur = (lastStats && condMet(c, lastStats)) ? 1 : 0; }
        break;
      case 'runEvent': max = c.count; cur = Math.min(max, lastRunStat(c, c.event, stageCtx)); break;
      case 'total': max = c.count; cur = Math.min(max, counterValue(c.counter)); break;
      case 'summonLevel':
        // 进化类用 codex/生涯近似；等级类用该随从生涯击杀近似
        max = c.evolved ? 1 : (c.lvl || 1);
        cur = c.evolved ? (Save.hasCodex(c.key) ? 1 : 0) : Math.min(max, masteryProxyLvl(c.key));
        break;
      default: return null;
    }
    return { cur, max, pct: max ? Math.min(100, cur / max * 100) : 0 };
  }

  // 进度条用上一局 stats 缓存（由 onRunEnd 写入）
  let lastStats = null;
  function lastRunStat(cond, field, stage) {
    if (field === 'time') {
      if (lastStats) {
        if (stage && lastStats.stageKey !== stage) return 0;
        if (cond.endless && !lastStats.endless) return 0;
        return Math.min(lastStats.time || 0, cond.seconds || 0);
      }
      // 无局缓存时用生涯最佳近似
      if (cond.endless) { let m = 0; for (const k of STAGE_ORDER) { const b = Save.endlessBest(k); if (b > m) m = b; } return Math.min(m, cond.seconds || 0); }
      if (stage) return 0; // bestTime 不分关卡，有关卡约束时不可用作近似
      return Math.min(Save.bestTime, cond.seconds || 0);
    }
    if (lastStats && (!stage || lastStats.stageKey === stage)) {
      return lastStats[field] || 0;
    }
    return 0;
  }

  // 用生涯击杀近似"曾达到的随从等级"（粗略：100 击杀≈2级，400≈3级，1000≈4级）
  function masteryProxyLvl(key) {
    const v = Save.masteryKills(key);
    if (v >= 1000) return 4;
    if (v >= 400) return 3;
    if (v >= 100) return 2;
    if (v > 0) return 1;
    return 0;
  }

  // ===================== 引擎主入口：onRunEnd =====================
  // stats 由 game.js 钩子构造（见 p1-integration.md）。
  // 返回 { newUnlocks:[def...], newQuests:[def...], progress:[{id,def,delta}...] }
  function onRunEnd(stats) {
    lastStats = stats;
    const newUnlocks = [];
    const newQuests = [];

    // 1) 跨局累计计数器累加（本局贡献）
    if (stats) {
      Save.bump('totalRuns', 1);
      Save.bump('totalKills', stats.kills || 0);
      Save.bump('totalGold', stats.goldRun || 0);
      Save.bump('totalSpells', stats.spellCasts || 0);
      Save.bump('totalChests', stats.chestsOpened || 0);
      Save.bump('totalElites', stats.elitesKilled || 0);
      Save.bump('totalPacts', stats.pactsSigned || 0);
      Save.bump('totalShrines', stats.shrinesUsed || 0);
      // stageClears 不在此 bump：counterValue 走动态计算（通关不同关数），避免重复累加
      if (stats.ultCasts) for (const k in stats.ultCasts) Save.bump('ult_' + k, stats.ultCasts[k] || 0);
    }

    // 2) 解锁图：检查所有 def，前置满足且条件达成则解锁
    const beforeUnlocks = (Save.hasUnlock ? UNLOCK_DEFS.filter(d => Save.hasUnlock(d.id)).length : 0);
    for (const def of UNLOCK_DEFS) {
      if (Save.hasUnlock(def.id)) continue;
      if (!requiresMet(def)) continue;
      if (!condMet(def.cond, stats)) continue;
      Save.unlock(def.id);
      applyReward(def.reward);
      newUnlocks.push(def);
    }

    // 3) 任务板：检查所有 quest，条件达成且未完成则完成
    for (const q of QUEST_DEFS) {
      if (Save.hasQuest(q.id)) continue;
      // 主线任务需在同关卡完成（ctx.stage 限定）
      if (q.ctx && q.ctx.stage && stats && stats.stageKey !== q.ctx.stage) continue;
      if (!condMet(q.cond, stats)) continue;
      Save.completeQuest(q.id);
      if (q.gold) Save.addGold(q.gold);
      newQuests.push(q);
    }

    // 4) 进度条推进快照：取推进最快的 3 条未完成解锁 + 任务
    const progressSnaps = [];
    for (const def of UNLOCK_DEFS) {
      if (Save.hasUnlock(def.id)) continue;
      if (!requiresMet(def)) continue;
      const p = progress(def.id);
      if (p && p.cur > 0 && p.pct < 100) progressSnaps.push({ id: def.id, name: def.name, cur: p.cur, max: p.max, pct: p.pct });
    }
    for (const q of QUEST_DEFS) {
      if (Save.hasQuest(q.id)) continue;
      if (q.ctx && q.ctx.stage && stats && stats.stageKey !== q.ctx.stage) continue;
      if (q.hidden && !condMet(q.cond, stats)) continue; // 隐藏板未达成不显示进度
      const p = progress(q.id);
      if (p && p.cur > 0 && p.pct < 100) progressSnaps.push({ id: q.id, name: (q.hidden ? '???' : q.name), cur: p.cur, max: p.max, pct: p.pct });
    }
    progressSnaps.sort((a, b) => b.pct - a.pct);
    const topProgress = progressSnaps.slice(0, 3);

    Save.flush();
    return { newUnlocks, newQuests, topProgress, unlockCount: beforeUnlocks + newUnlocks.length };
  }

  // 发放解锁奖励
  function applyReward(reward) {
    if (!reward) return;
    switch (reward.type) {
      case 'summon': if (reward.key) Save.unlockStarter(reward.key); break;
      case 'spell': break; // 仅标记解锁，contentAvailable 查 hasUnlock
      case 'stage': break; // 仅标记解锁（不同于 stageClear 通关）
      case 'endless': break;
      case 'gold': if (reward.gold) Save.addGold(reward.gold); break;
      case 'passive': break;
      case 'cosmetic': break;
      default: break;
    }
  }

  // ===================== 查询 API =====================
  function isUnlocked(id) { return Save.hasUnlock(id); }
  function defById(id) { return UNLOCK_DEFS.find(d => d.id === id) || QUEST_DEFS.find(d => d.id === id) || null; }

  // 任务板分组（四板）+ 每条进度/状态
  function questBoard() {
    const boards = { main: [], spec: [], mile: [], hidden: [] };
    for (const q of QUEST_DEFS) {
      const done = Save.hasQuest(q.id);
      const p = progress(q.id);
      let name = q.name, desc = q.desc;
      // 隐藏任务达成前完全显示 ???，不泄露进度
      const hiddenPending = q.hidden && !done;
      if (hiddenPending) { name = '???'; desc = '隐藏任务，达成后揭晓'; }
      boards[q.board].push({ id: q.id, name, desc, icon: q.icon, gold: q.gold || 0, done,
        pct: hiddenPending ? 0 : (done ? 100 : (p ? p.pct : 0)),
        cur: hiddenPending ? 0 : (p ? p.cur : 0),
        max: hiddenPending ? 0 : (p ? p.max : 0),
        hidden: !!q.hidden });
    }
    return boards;
  }

  // ===================== 老存档迁移（自动补发应得解锁）=====================
  function migrate() {
    // 奖励直通车：老玩家已拥有的内容对应解锁直接补发
    for (const def of UNLOCK_DEFS) {
      if (Save.hasUnlock(def.id)) continue;
      let backfill = false;
      if (def.reward) {
        if (def.reward.type === 'summon' && Save.hasStarter(def.reward.key)) backfill = true;
        else if (def.reward.type === 'stage' && Save.stageCleared(def.reward.key)) backfill = true;
        else if (def.reward.type === 'endless' && STAGE_ORDER.some(k => Save.stageCleared(k))) backfill = true;
        else if (def.reward.type === 'spell') {
          // 旧版本法术全部可选：玩过至少一局即补发 blink，通关过任一关即补发 nova
          if (def.reward.key === 'blink' && (Save.bestTime > 0 || Save.bestKills > 0)) backfill = true;
          if (def.reward.key === 'nova' && STAGE_ORDER.some(k => Save.stageCleared(k))) backfill = true;
        }
      }
      if (!backfill && condBackfill(def.cond)) backfill = true;
      if (backfill && requiresMet(def)) {
        Save.unlock(def.id);
        if (def.reward && def.reward.type === 'gold') Save.addGold(def.reward.gold);
        // summon/stage 已拥有，不重复发
      }
    }
    // 任务板：按老数据补发显然已完成的任务
    for (const q of QUEST_DEFS) {
      if (Save.hasQuest(q.id)) continue;
      if (condBackfill(q.cond)) {
        // 主线任务需对应关卡有通关记录才补发
        if (q.ctx && q.ctx.stage && !Save.stageCleared(q.ctx.stage)) continue;
        Save.completeQuest(q.id);
        if (q.gold) Save.addGold(q.gold);
      }
    }
    Save.flush();
  }

  // 用持久化数据回溯判断条件是否早已达成（best-effort）
  function condBackfill(cond) {
    if (!cond) return true;
    switch (cond.type) {
      case 'survive':
        if (cond.win) return cond.stage ? Save.stageCleared(cond.stage) : STAGE_ORDER.some(k => Save.stageCleared(k));
        // 存活时长用生涯最佳近似（无尽类用无尽最佳）
        if (cond.endless) { let m = 0; for (const k of STAGE_ORDER) { const b = Save.endlessBest(k); if (b > m) m = b; } return m >= cond.seconds; }
        return Save.bestTime >= cond.seconds;
      case 'summonLevel':
        if (cond.evolved) return Save.hasCodex(cond.key);
        return masteryProxyLvl(cond.key) >= (cond.lvl || 1);
      case 'runEvent':
        return false; // 局内事件无历史记录，不补发（由 counters 迁移覆盖 type D）
      case 'total':
        return counterValue(cond.counter) >= cond.count;
      default:
        return false;
    }
  }

  // 启动时自动迁移老存档
  try { migrate(); } catch (e) { /* 迁移失败不影响游戏 */ }

  return {
    onRunEnd, isUnlocked, progress, contentAvailable, questBoard, defById, defByReward,
    migrate, condMet,
    UNLOCK_DEFS, QUEST_DEFS,
    INITIAL_SUMMONS, INITIAL_SPELL, INITIAL_STAGE,
  };
})();
