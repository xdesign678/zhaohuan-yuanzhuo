// ===================== 召唤物定义 =====================
// 等级 1-4，满级且持有对应被动(pair)后可进化
const SUMMON_DEFS = {
  skeleton: {
    name: '骷髅兵', icon: 'skeleton', evoIcon: 'skelgeneral', pair: 'horn',
    desc: '忠诚的白骨战士，近身劈砍敌人',
    evoName: '骷髅将军', evoDesc: '统领骨潮！+2 骷髅，周期性全军冲锋',
    upDesc: ['', '+1 骷髅兵', '+1 骷髅兵，伤害提升', '伤害与攻速大幅提升'],
  },
  firesprite: {
    name: '火精灵', icon: 'firesprite', evoIcon: 'flamedemon', pair: 'banner',
    desc: '漂浮的小火苗，向敌人投掷火球',
    evoName: '炎魔', evoDesc: '火球爆炸+穿透，并周期性喷吐扇形烈焰',
    upDesc: ['', '攻速提升', '火球可穿透，伤害提升', '+1 火精灵，攻速提升'],
  },
  hawk: {
    name: '雷隼', icon: 'hawk', evoIcon: 'stormlord', pair: 'drum',
    desc: '盘旋的雷电之鸟，闪电链跳劈多个敌人',
    evoName: '风暴之主', evoDesc: '闪电链强化，并召唤全屏风暴落雷',
    upDesc: ['', '+1 跳劈目标，攻速提升', '+1 跳劈目标，伤害提升', '+1 跳劈目标，攻速提升'],
  },
  turtle: {
    name: '冰龟', icon: 'turtle', evoIcon: 'glacier', pair: 'amulet',
    desc: '寒冰守护兽，光环减速并撞击近敌',
    evoName: '冰川巨兽', evoDesc: '光环巨大化，周期性冻结敌人并附带冰刺伤害',
    upDesc: ['', '光环扩大，伤害提升', '光环扩大，伤害提升', '光环扩大，减速更强'],
  },
  wolf: {
    name: '影狼', icon: 'wolf', evoIcon: 'wolfking', pair: 'boots',
    desc: '暗影猎手，高速突袭撕咬敌人',
    evoName: '狼群之王', evoDesc: '+2 影狼，冲刺留下灼伤暗影轨迹',
    upDesc: ['', '+1 影狼', '伤害与突袭频率提升', '+1 影狼，伤害提升'],
  },
  butterfly: {
    name: '圣光蝶', icon: 'butterfly', evoIcon: 'angel', pair: 'magnet',
    desc: '治愈之灵，持续回血并加速全体随从',
    evoName: '大天使', evoDesc: '强力治疗+扫射圣光激光，死亡时复活你一次',
    upDesc: ['', '治疗与光环提升', '治疗与光环提升', '治疗与光环大幅提升'],
  },
  orbitblade: {
    name: '环刃幽灵', icon: 'orbitblade', evoIcon: 'orbitblade2', pair: 'drum',
    desc: '灵体飞剑环绕你旋转，切碎靠近的敌人',
    evoName: '剑魂风暴', evoDesc: '+2 金色巨剑，周期性向外扩张绞杀一切',
    upDesc: ['', '+1 飞剑', '伤害提升', '+1 飞剑，转速提升'],
  },
  golem: {
    name: '石魔像', icon: 'golem', evoIcon: 'golem2', pair: 'amulet',
    desc: '岩石巨人，嘲讽敌人并震地猛击',
    evoName: '远古巨像', evoDesc: '巨大化！震地范围翻倍，被嘲讽的敌人更久且被震晕',
    upDesc: ['', '震地伤害提升', '震地更快，嘲讽更广', '震地伤害与范围提升'],
  },
  frog: {
    name: '毒蛙', icon: 'frog', evoIcon: 'toadking', pair: 'magnet',
    desc: '吐出毒弹，留下腐蚀毒池持续伤害',
    evoName: '瘟疫蟾王', evoDesc: '毒池巨大化并减速敌人，周期性喷发瘟疫毒雾',
    upDesc: ['', '毒池更大，伤害提升', '吐毒更快', '毒池更大，伤害提升'],
  },
  reaper: {
    name: '镰灵', icon: 'reaper', evoIcon: 'reaper2', pair: 'banner',
    desc: '挥舞死镰横扫，处决残血敌人',
    evoName: '冥府收割者', evoDesc: '处决线提升至 15%，收割灵魂为你回复生命',
    upDesc: ['', '伤害提升', '横扫更快更广', '处决线与伤害提升'],
  },
  queenbee: {
    name: '蜂后', icon: 'queenbee', evoIcon: 'hivelord', pair: 'horn',
    desc: '放出追踪蜂兵，叮咬远处敌人',
    evoName: '蜂巢之主', evoDesc: '蜂兵连绵不绝，蜂针涂满剧毒',
    upDesc: ['', '+1 蜂兵', '蜂兵伤害提升', '放蜂更快'],
  },
};
const SUMMON_MAX_LV = 4;
const MAX_SUMMON_SLOTS = 5;

// ===================== 战斗等级（局内成长，类似道士宝宝） =====================
// 召唤物靠伤害/击杀获取经验（全队按比例共享），1~10 级，3/5/7 级二选一解锁专属技能
const CLVL_MAX = 10;
function cxpNeed(lvl) {
  return [0, 120, 300, 650, 1200, 2200, 3800, 5800, 8200, 11000][lvl] || 99999;
}
// 团队经验共享：任一随从赚到战斗经验时，其余随从同享该比例
const CXP_SHARE = 0.22;

// ===================== 终极爆发（10 级大招） =====================
// 随从战斗等级到 10 解锁专属大招；全队击杀攒满怒气后手动施放（按钮/空格），
// 所有 10 级随从同时打出各自的招牌大招
const ULT_KILLS = 60;   // 攒满怒气所需击杀数
const ULT_DEFS = {
  skeleton:   { name: '白骨天军', desc: '召起 8 名骸骨武士并全军冲锋' },
  firesprite: { name: '焚天火雨', desc: '流星烈焰轰炸全屏敌人' },
  hawk:       { name: '雷神之怒', desc: '万雷齐落，麻痹大片敌人' },
  turtle:     { name: '绝对零度', desc: '冻结屏幕上所有敌人 3 秒' },
  wolf:       { name: '狼魂狂猎', desc: '狼群狂怒 8 秒并立即连续突袭' },
  butterfly:  { name: '神圣庇护', desc: '完全治愈+巨型护盾+短暂无敌' },
  orbitblade: { name: '万剑归宗', desc: '剑阵外扩并向四面八方射出剑气' },
  golem:      { name: '天崩地裂', desc: '全屏震地，眩晕并重创敌人' },
  frog:       { name: '毒海漫灌', desc: '大地化为剧毒之海' },
  reaper:     { name: '死神降临', desc: '即刻收割全屏残血敌人' },
  queenbee:   { name: '蜂群末日', desc: '放出 24 只剧毒麻痹蜂兵' },
};
// 满级后溢出经验每攒满该值，触发一次溢出爆发
const OVERFLOW_XP = 4000;

// 每个 tier 给两个技能选项，升到对应等级时弹出二选一
const COMBAT_SKILLS = {
  skeleton: {
    3: [{ id: 'sk_stun',   name: '碎骨重击', desc: '攻击有 20% 概率击晕敌人' },
        { id: 'sk_bone',   name: '白骨投掷', desc: '每个骷髅定期投掷骨刀远程攻击' }],
    5: [{ id: 'sk_crit',   name: '白骨利刃', desc: '20% 概率造成 2 倍暴击' },
        { id: 'sk_cleave', name: '横扫劈砍', desc: '攻击 15% 概率劈出范围伤害' }],
    7: [{ id: 'sk_revive', name: '亡者唤醒', desc: '击杀时 25% 概率唤起临时骷髅' },
        { id: 'sk_giant',  name: '骸骨巨兵', desc: '骷髅巨大化，伤害大幅提升' }],
  },
  firesprite: {
    3: [{ id: 'fs_burn',  name: '引燃', desc: '火球点燃敌人持续灼烧' },
        { id: 'fs_rapid', name: '速射', desc: '攻击速度 +18%' }],
    5: [{ id: 'fs_boom',  name: '爆裂火球', desc: '火球命中后爆炸' },
        { id: 'fs_twin',  name: '双联火球', desc: '每次发射 2 颗火球' }],
    7: [{ id: 'fs_rain',  name: '流星火雨', desc: '每 9 秒火雨轰炸多个敌人' },
        { id: 'fs_soul',  name: '烈焰之魂', desc: '灼烧伤害翻倍，火球伤害 +20%' }],
  },
  hawk: {
    3: [{ id: 'hk_mark',   name: '静电烙印', desc: '被闪电击中的敌人受到伤害 +15%' },
        { id: 'hk_chain',  name: '增压电弧', desc: '闪电链 +1 跳劈目标' }],
    5: [{ id: 'hk_double', name: '连环雷暴', desc: '25% 概率追加一轮闪电链' },
        { id: 'hk_super',  name: '超导', desc: '对冰冻/眩晕的敌人伤害 ×1.5' }],
    7: [{ id: 'hk_nova',   name: '雷霆新星', desc: '每 8 秒释放麻痹电环' },
        { id: 'hk_judge',  name: '天罚落雷', desc: '闪电链末端轰下范围落雷' }],
  },
  turtle: {
    3: [{ id: 'tt_erode',  name: '寒气侵蚀', desc: '光环内敌人持续受到冰蚀伤害' },
        { id: 'tt_wide',   name: '寒域扩张', desc: '光环范围 +20%' }],
    5: [{ id: 'tt_guard',  name: '冰霜庇护', desc: '你在光环内受到的伤害 -15%' },
        { id: 'tt_deep',   name: '深寒', desc: '光环减速效果大幅增强' }],
    7: [{ id: 'tt_nova',   name: '极寒新星', desc: '每 10 秒冻结光环内敌人' },
        { id: 'tt_thorns', name: '冰棘反甲', desc: '光环内敌人攻击你时被冰刺反伤' }],
  },
  wolf: {
    3: [{ id: 'wf_hunt',    name: '猎杀本能', desc: '对残血敌人伤害翻倍' },
        { id: 'wf_pack',    name: '群狼战术', desc: '每只在场影狼提供 +6% 伤害' }],
    5: [{ id: 'wf_chain',   name: '连环突袭', desc: '突袭击杀后立即再次突袭' },
        { id: 'wf_bleed',   name: '撕裂利爪', desc: '突袭命中造成流血' }],
    7: [{ id: 'wf_rage',    name: '嗜血狂怒', desc: '突袭击杀回复你生命并进入狂怒' },
        { id: 'wf_phantom', name: '月影爪击', desc: '突袭结束时爆发范围爪击' }],
  },
  butterfly: {
    3: [{ id: 'bf_shield',  name: '圣光护盾', desc: '溢出治疗转化为护盾' },
        { id: 'bf_heal',    name: '治愈强化', desc: '治疗效果 +40%' }],
    5: [{ id: 'bf_flash',   name: '圣光闪耀', desc: '每 7 秒眩晕周围敌人' },
        { id: 'bf_inspire', name: '鼓舞光环', desc: '全体随从攻速光环额外 +8%' }],
    7: [{ id: 'bf_guard',   name: '天使守护', desc: '每 30 秒挡下一次致命伤' },
        { id: 'bf_bolt',    name: '圣光弹幕', desc: '每 6 秒发射 3 枚追踪圣光弹' }],
  },
  orbitblade: {
    3: [{ id: 'ob_storm', name: '剑刃风暴', desc: '每 7 秒飞剑短暂外扩绞杀' },
        { id: 'ob_spin',  name: '加速旋转', desc: '飞剑转速 +25%' }],
    5: [{ id: 'ob_bleed', name: '裂伤', desc: '飞剑命中可造成流血' },
        { id: 'ob_wave',  name: '剑气外放', desc: '飞剑命中有概率射出剑气' }],
    7: [{ id: 'ob_five',  name: '御剑天势', desc: '+1 飞剑，命中可定身敌人' },
        { id: 'ob_dual',  name: '双环剑阵', desc: '外圈追加 2 把远轨飞剑' }],
  },
  golem: {
    3: [{ id: 'gl_vuln',    name: '破绽打击', desc: '被嘲讽的敌人受到伤害 +15%' },
        { id: 'gl_taunt',   name: '坚岩威慑', desc: '嘲讽范围 +30%' }],
    5: [{ id: 'gl_rock',    name: '飞石四溅', desc: '震地迸出飞石射击敌人' },
        { id: 'gl_after',   name: '余震', desc: '震地后追加一次二段震击' }],
    7: [{ id: 'gl_shield',  name: '不动如山', desc: '震地范围更大并为你充能护盾' },
        { id: 'gl_fissure', name: '地裂', desc: '震地留下减速灼伤的裂地带' }],
  },
  frog: {
    3: [{ id: 'fg_splash',  name: '毒液飞溅', desc: '中毒敌人死亡时炸出毒池' },
        { id: 'fg_potent',  name: '浓缩毒素', desc: '毒池伤害 +30%' }],
    5: [{ id: 'fg_twin',    name: '双毒腺', desc: '每次吐出 2 颗毒弹' },
        { id: 'fg_sticky',  name: '黏稠毒液', desc: '毒池使敌人减速' }],
    7: [{ id: 'fg_execute', name: '剧毒蔓延', desc: '中毒的残血敌人直接毒发身亡' },
        { id: 'fg_leap',    name: '毒王蛙跳', desc: '每 8 秒跃入敌群炸出大毒池' }],
  },
  reaper: {
    3: [{ id: 'rp_siphon',  name: '灵魂虹吸', desc: '处决敌人时为你回复生命' },
        { id: 'rp_mark',    name: '死神印记', desc: '横扫使敌人受到伤害 +15%' }],
    5: [{ id: 'rp_whisper', name: '死神低语', desc: '处决线提升，横扫更广' },
        { id: 'rp_double',  name: '二连斩', desc: '每次横扫追加一刀半伤' }],
    7: [{ id: 'rp_doom',    name: '死亡宣告', desc: '每 12 秒收割至多 3 个残血敌人' },
        { id: 'rp_storm',   name: '灵魂风暴', desc: '每处决 5 个敌人爆发镰刃风暴' }],
  },
  queenbee: {
    3: [{ id: 'qb_stun',   name: '麻痹蜂毒', desc: '蜂针可麻痹敌人' },
        { id: 'qb_venom',  name: '淬毒蜂针', desc: '蜂针附带中毒' }],
    5: [{ id: 'qb_extra',  name: '一窝蜂', desc: '每波 +1 只蜂兵' },
        { id: 'qb_pierce', name: '穿刺蜂针', desc: '蜂兵可穿透 1 个敌人' }],
    7: [{ id: 'qb_burst',  name: '蜂群狂怒', desc: '每 10 秒爆发 10 只蜂兵' },
        { id: 'qb_guard',  name: '蜂巢卫队', desc: '3 只护卫蜂环绕你撞击敌人' }],
  },
};

// ===================== 羁绊连携技 =====================
// 两只召唤物同时在场且战斗等级都 ≥5 时自动觉醒
const COMBO_DEFS = [
  { id: 'thunderfire', a: 'firesprite', b: 'hawk',       name: '雷火引爆', desc: '灼烧中的敌人被闪电命中会爆炸' },
  { id: 'shatterice',  a: 'turtle',     b: 'orbitblade', name: '碎冰共鸣', desc: '被冻结的敌人受到飞剑伤害 ×2' },
  { id: 'deadlegion',  a: 'skeleton',   b: 'reaper',     name: '亡灵军团', desc: '处决的敌人有几率化为临时骷髅' },
  { id: 'huntmark',    a: 'wolf',       b: 'queenbee',   name: '围猎本能', desc: '被蜂针标记的敌人受影狼伤害 +30%' },
  { id: 'toxicbloom',  a: 'frog',       b: 'butterfly',  name: '腐生之愈', desc: '你站在毒池中会持续回血' },
  { id: 'frostquake',  a: 'golem',      b: 'turtle',     name: '震土封冰', desc: '魔像震地会冻结命中的敌人' },
];

// ===================== 跨局熟练度（生涯击杀养成） =====================
const MASTERY_TIERS = [100, 400, 1000];
const MASTERY_TITLES = ['', '老练', '精锐', '传奇'];
// 加成：T1 开局自带 60 战斗经验；T2 开局直接 2 级；每档伤害 +2%

// 初始可选
const STARTER_KEYS = ['skeleton', 'firesprite', 'wolf'];

// ===================== 召唤师主动技（开局三选一，全程可用，按钮/Shift/K 施放） =====================
const SPELL_DEFS = {
  rally: { name: '集结号令', icon: 'icon_horn',  cd: 9, desc: '召回全部随从聚拢护身，并短暂狂暴 5 秒' },
  blink: { name: '暗影闪现', icon: 'icon_boots', cd: 6, desc: '朝移动方向瞬移一段，并获得短暂无敌' },
  nova:  { name: '亡魂冲击', icon: 'bomb',       cd: 8, desc: '以自身为中心爆发冲击波，击退并震晕周围敌人' },
};
const SPELL_KEYS = ['rally', 'blink', 'nova'];
const DEFAULT_SPELL = 'rally';

// ===================== 成就（结算时检测，达成发放永久金币奖励） =====================
const ACHIEVEMENT_DEFS = [
  { id: 'firstwin',  name: '初战告捷', icon: '🏆', gold: 200, desc: '通关任意关卡一次',         check: s => s.win },
  { id: 'kill1000',  name: '千军斩',   icon: '☠',  gold: 150, desc: '单局击杀达到 1000',        check: s => s.kills >= 1000 },
  { id: 'survive10', name: '坚守十分', icon: '⏱',  gold: 150, desc: '单局存活满 10 分钟',        check: s => s.time >= 600 },
  { id: 'level20',   name: '位面强者', icon: '✦',  gold: 120, desc: '单局召唤师等级达到 20',     check: s => s.level >= 20 },
  { id: 'fullteam',  name: '召唤大军', icon: '👥', gold: 120, desc: '单局同时拥有 6 个随从',     check: s => s.summons >= 6 },
  { id: 'combo3',    name: '羁绊大师', icon: '🔗', gold: 150, desc: '单局激活 3 个组合羁绊',     check: s => s.combos >= 3 },
  { id: 'spell20',   name: '法术宗师', icon: '✨', gold: 120, desc: '单局施放召唤师法术 20 次',  check: s => s.spellCasts >= 20 },
  { id: 'goblin10',  name: '财宝猎人', icon: '◆',  gold: 200, desc: '累计击杀 10 只财宝哥布林',   check: s => s.totalGoblins >= 10 },
  { id: 'endless15', name: '无尽试炼', icon: '∞',  gold: 300, desc: '无尽模式存活 15 分钟',       check: s => s.endless && s.time >= 900 },
  { id: 'clearall',  name: '世界征服', icon: '🌍', gold: 500, desc: '通关全部 3 个关卡',         check: s => s.allStagesClear },
  // ---- 成就扩容（v2.0 解锁引擎）：以下新增 52 条，共 62 条 ----
  // 检测字段沿用 endRun 的 astats；新增字段（stageKey/chestsOpened/elitesKilled/pactsSigned/
  //   shrinesUsed/ults/goblinKills/summonArr/evolvedAny）由 game.js 钩子注入（见 p1-integration.md）。
  // 存活与通关
  { id: 'survive1',   name: '初出茅庐', icon: '⏱', gold: 50,  desc: '单局存活 1 分钟',        check: s => s.time >= 60 },
  { id: 'survive3',   name: '站稳脚跟', icon: '⏱', gold: 80,  desc: '单局存活 3 分钟',        check: s => s.time >= 180 },
  { id: 'survive5',   name: '渐入佳境', icon: '⏱', gold: 100, desc: '单局存活 5 分钟',        check: s => s.time >= 300 },
  { id: 'survive8',   name: '稳如磐石', icon: '⏱', gold: 150, desc: '单局存活 8 分钟',        check: s => s.time >= 480 },
  { id: 'survive12',  name: '持久战神', icon: '⏱', gold: 200, desc: '单局存活 12 分钟',       check: s => s.time >= 720 },
  { id: 'wingrave',   name: '墓园征服', icon: '🌱', gold: 100, desc: '通关暗夜墓园',           check: s => s.win && s.stageKey === 'graveyard' },
  { id: 'winlava',    name: '熔岩征服', icon: '🔥', gold: 150, desc: '通关熔岩洞窟',           check: s => s.win && s.stageKey === 'lava' },
  { id: 'winice',     name: '冰封征服', icon: '❄', gold: 200, desc: '通关冰封王座',           check: s => s.win && s.stageKey === 'ice' },
  { id: 'winswamp',   name: '毒沼征服', icon: '☠', gold: 250, desc: '通关毒沼禁地',           check: s => s.win && s.stageKey === 'swamp' },
  { id: 'windesert',  name: '黄沙征服', icon: '🏜', gold: 300, desc: '通关黄沙战场',           check: s => s.win && s.stageKey === 'desert' },
  { id: 'winvoid',    name: '虚空征服', icon: '🌌', gold: 500, desc: '通关虚空深渊',           check: s => s.win && s.stageKey === 'void' },
  { id: 'endless5',   name: '无尽初涉', icon: '∞', gold: 100, desc: '无尽模式存活 5 分钟',     check: s => s.endless && s.time >= 300 },
  // 击杀与精英
  { id: 'kill50',     name: '小试牛刀', icon: '☠', gold: 30,  desc: '单局击杀 50',            check: s => s.kills >= 50 },
  { id: 'kill200',    name: '百夫长',   icon: '☠', gold: 60,  desc: '单局击杀 200',           check: s => s.kills >= 200 },
  { id: 'kill500',    name: '五百斩',   icon: '☠', gold: 100, desc: '单局击杀 500',           check: s => s.kills >= 500 },
  { id: 'kill1500',   name: '千五百斩', icon: '☠', gold: 200, desc: '单局击杀 1500',          check: s => s.kills >= 1500 },
  { id: 'kill3000',   name: '三千斩',   icon: '☠', gold: 400, desc: '单局击杀 3000',          check: s => s.kills >= 3000 },
  { id: 'elite1',     name: '初猎精英', icon: '⚔', gold: 50,  desc: '单局击杀 1 只精英',      check: s => (s.elitesKilled || 0) >= 1 },
  { id: 'elite5',     name: '精英克星', icon: '⚔', gold: 100, desc: '单局击杀 5 只精英',      check: s => (s.elitesKilled || 0) >= 5 },
  { id: 'elite10',    name: '精英猎手', icon: '⚔', gold: 200, desc: '单局击杀 10 只精英',     check: s => (s.elitesKilled || 0) >= 10 },
  { id: 'elite20',    name: '精英终结', icon: '⚔', gold: 350, desc: '单局击杀 20 只精英',     check: s => (s.elitesKilled || 0) >= 20 },
  // 法术 / 契约 / 祭坛 / 宝箱
  { id: 'spell5',     name: '初诵咒文', icon: '✨', gold: 40,  desc: '单局施放 5 次法术',      check: s => s.spellCasts >= 5 },
  { id: 'spell10',    name: '咒术师',   icon: '✨', gold: 60,  desc: '单局施放 10 次法术',     check: s => s.spellCasts >= 10 },
  { id: 'spell30',    name: '咒文倾泻', icon: '✨', gold: 150, desc: '单局施放 30 次法术',     check: s => s.spellCasts >= 30 },
  { id: 'pact1',      name: '初次交易', icon: '👹', gold: 60,  desc: '单局签订 1 次恶魔契约',  check: s => (s.pactsSigned || 0) >= 1 },
  { id: 'pact2',      name: '双契之人', icon: '👹', gold: 120, desc: '单局签订 2 次恶魔契约',  check: s => (s.pactsSigned || 0) >= 2 },
  { id: 'pact3',      name: '三契赌徒', icon: '👹', gold: 200, desc: '单局签订 3 次恶魔契约',  check: s => (s.pactsSigned || 0) >= 3 },
  { id: 'shrine3',    name: '祭坛常客', icon: '🔶', gold: 60,  desc: '单局激活 3 座祭坛',      check: s => (s.shrinesUsed || 0) >= 3 },
  { id: 'shrine8',    name: '祭坛狂热', icon: '🔶', gold: 150, desc: '单局激活 8 座祭坛',      check: s => (s.shrinesUsed || 0) >= 8 },
  { id: 'chest3',     name: '寻宝初体验', icon: '🎁', gold: 50, desc: '单局开启 3 个宝箱',     check: s => (s.chestsOpened || 0) >= 3 },
  { id: 'chest8',     name: '宝箱收割', icon: '🎁', gold: 150, desc: '单局开启 8 个宝箱',      check: s => (s.chestsOpened || 0) >= 8 },
  // 羁绊 / 随从 / 等级 / 进化
  { id: 'combo1',     name: '初鸣羁绊', icon: '🔗', gold: 50,  desc: '单局激活 1 个组合羁绊',  check: s => s.combos >= 1 },
  { id: 'combo2',     name: '双重羁绊', icon: '🔗', gold: 80,  desc: '单局激活 2 个组合羁绊',  check: s => s.combos >= 2 },
  { id: 'combo5',     name: '羁绊交响', icon: '🔗', gold: 200, desc: '单局激活 5 个组合羁绊',  check: s => s.combos >= 5 },
  { id: 'team4',      name: '小队集结', icon: '👥', gold: 60,  desc: '单局同时拥有 4 个随从',  check: s => s.summons >= 4 },
  { id: 'team5',      name: '大军集结', icon: '👥', gold: 100, desc: '单局同时拥有 5 个随从',  check: s => s.summons >= 5 },
  { id: 'variety3',   name: '百花齐放', icon: '👥', gold: 100, desc: '单局拥有 3 种不同随从',  check: s => (s.summonArr || []).length >= 3 },
  { id: 'evolve1',    name: '初次进化', icon: '⭐', gold: 120, desc: '完成任意一次随从进化',   check: s => !!s.evolvedAny },
  { id: 'evolve3',    name: '三段进化', icon: '⭐', gold: 250, desc: '单局完成 3 次随从进化',  check: s => ((s.summonArr || []).filter(x => x.evolved).length >= 3) },
  { id: 'level5',     name: '初阶召唤', icon: '✦', gold: 30,  desc: '召唤师达到 5 级',         check: s => s.level >= 5 },
  { id: 'level10',    name: '进阶召唤', icon: '✦', gold: 60,  desc: '召唤师达到 10 级',        check: s => s.level >= 10 },
  { id: 'level15',    name: '高阶召唤', icon: '✦', gold: 100, desc: '召唤师达到 15 级',        check: s => s.level >= 15 },
  { id: 'level25',    name: '巅峰召唤', icon: '✦', gold: 250, desc: '召唤师达到 25 级',        check: s => s.level >= 25 },
  // 哥布林 / 无尽 / 大招
  { id: 'goblin1',    name: '初见哥布林', icon: '◆', gold: 30, desc: '单局击杀 1 只财宝哥布林', check: s => (s.goblinKills || 0) >= 1 },
  { id: 'goblin3',    name: '哥布林猎手', icon: '◆', gold: 80, desc: '单局击杀 3 只财宝哥布林', check: s => (s.goblinKills || 0) >= 3 },
  { id: 'goblin5',    name: '哥布林终结', icon: '◆', gold: 120, desc: '单局击杀 5 只财宝哥布林', check: s => (s.goblinKills || 0) >= 5 },
  { id: 'goblin25',   name: '哥布林梦魇', icon: '◆', gold: 250, desc: '累计击杀 25 只财宝哥布林', check: s => s.totalGoblins >= 25 },
  { id: 'endless10',  name: '无尽勇者', icon: '∞', gold: 200, desc: '无尽模式存活 10 分钟',    check: s => s.endless && s.time >= 600 },
  { id: 'endless20',  name: '无尽传奇', icon: '∞', gold: 400, desc: '无尽模式存活 20 分钟',    check: s => s.endless && s.time >= 1200 },
  { id: 'ult1',       name: '初次爆发', icon: '💥', gold: 80,  desc: '单局施放 1 次终极大招',   check: s => (s.ults || 0) >= 1 },
  { id: 'ult3',       name: '连环爆发', icon: '💥', gold: 200, desc: '单局施放 3 次终极大招',   check: s => (s.ults || 0) >= 3 },
  { id: 'ult5',       name: '爆发狂潮', icon: '💥', gold: 350, desc: '单局施放 5 次终极大招',   check: s => (s.ults || 0) >= 5 },
];

// ===================== 被动定义 =====================
const PASSIVE_DEFS = {
  horn:   { name: '集结号角', icon: 'icon_horn',   max: 3, desc: '骷髅/火精灵/影狼 数量 +1' },
  banner: { name: '战旗',     icon: 'icon_banner', max: 5, desc: '随从伤害 +12%' },
  drum:   { name: '战鼓',     icon: 'icon_drum',   max: 5, desc: '随从攻速 +10%' },
  boots:  { name: '疾风之靴', icon: 'icon_boots',  max: 5, desc: '移动速度 +8%' },
  magnet: { name: '秘银磁石', icon: 'icon_magnet', max: 5, desc: '拾取范围 +30%' },
  amulet: { name: '生命护符', icon: 'icon_amulet', max: 5, desc: '生命上限 +25，缓慢回血' },
  charm:  { name: '诱惑之光', icon: 'icon_charm',  max: 3, desc: '攻击残血敌人有几率魅惑其倒戈 15 秒' },
};
const MAX_PASSIVE_SLOTS = 4;

// ===================== 局外商店（金币永久强化） =====================
const SHOP_DEFS = {
  hp:     { name: '生命勋章', desc: '初始生命上限 +10', max: 5, base: 20, icon: 'icon_amulet' },
  dmg:    { name: '力量徽记', desc: '随从伤害 +5%',     max: 5, base: 30, icon: 'icon_banner' },
  spd:    { name: '轻羽护符', desc: '移动速度 +3%',     max: 5, base: 20, icon: 'icon_boots' },
  gold:   { name: '黄金兔脚', desc: '金币获取 +10%',    max: 5, base: 25, icon: 'coin' },
  magnet: { name: '吸附水晶', desc: '拾取范围 +15%',    max: 3, base: 20, icon: 'icon_magnet' },
  xp:     { name: '智慧之眼', desc: '经验获取 +5%',     max: 5, base: 25, icon: 'gem' },
};
function shopCost(key, lvl) { return SHOP_DEFS[key].base * (lvl + 1); }

// ===================== 敌人定义 =====================
const ENEMY_DEFS = {
  bat:    { hp: 8,    spd: 72, dmg: 5,  xp: 1, r: 6,  sprite: 'bat',    color: '#6a4ba0' },
  zombie: { hp: 22,   spd: 34, dmg: 9,  xp: 2, r: 7,  sprite: 'zombie', color: '#6f9a4a' },
  slime:  { hp: 16,   spd: 46, dmg: 7,  xp: 2, r: 7,  sprite: 'slime',  color: '#4ad0a0' },
  ghost:  { hp: 26,   spd: 55, dmg: 11, xp: 3, r: 7,  sprite: 'ghost',  color: '#cfd6ee', ghost: true },
  brute:  { hp: 110,  spd: 28, dmg: 20, xp: 7, r: 11, sprite: 'brute',  color: '#b06a3a' },
  demon:  { hp: 70,   spd: 60, dmg: 14, xp: 6, r: 9,  sprite: 'demon',  color: '#a02828' },
  boss:   { hp: 4200, spd: 42, dmg: 30, xp: 0, r: 16, sprite: 'boss',   color: '#6a5acd', boss: true },
  // —— 财宝哥布林：不攻击，会逃跑，击杀爆大量金币 ——
  goblin: { hp: 55,   spd: 104, dmg: 0,  xp: 0, r: 8,  sprite: 'goblin', color: '#4ec07a', flee: true },
  // —— 行为型敌人（三关通用，2.5 分钟后混入）——
  archer:    { hp: 30, spd: 42, dmg: 12, xp: 3, r: 7, sprite: 'archer',   color: '#8a6ad0', ranged: true },
  bomber:    { hp: 26, spd: 66, dmg: 22, xp: 3, r: 8, sprite: 'bomber',   color: '#d05a3a', bomber: true },
  splitter:  { hp: 44, spd: 42, dmg: 9,  xp: 2, r: 8, sprite: 'splitter', color: '#3ec0a0', splits: 2 },
  splitling: { hp: 12, spd: 62, dmg: 6,  xp: 1, r: 5, sprite: 'slime',    color: '#7ae0c0' },
  // —— 第 2 关 熔岩洞窟（炎系变体）——
  bat_l:    { hp: 11,   spd: 78, dmg: 6,  xp: 1, r: 6,  sprite: 'bat_l',    color: '#c0502a' },
  slime_l:  { hp: 22,   spd: 50, dmg: 9,  xp: 2, r: 7,  sprite: 'slime_l',  color: '#ff7a30' },
  zombie_l: { hp: 30,   spd: 37, dmg: 12, xp: 3, r: 7,  sprite: 'zombie_l', color: '#9a6a3a' },
  ghost_l:  { hp: 34,   spd: 58, dmg: 14, xp: 4, r: 7,  sprite: 'ghost_l',  color: '#ffc890', ghost: true },
  brute_l:  { hp: 150,  spd: 30, dmg: 25, xp: 8, r: 11, sprite: 'brute_l',  color: '#8a3a2a' },
  boss_l:   { hp: 5800, spd: 46, dmg: 36, xp: 0, r: 16, sprite: 'boss_l',   color: '#cd5a2a', boss: true },
  // —— 第 3 关 冰封王座（冰系变体）——
  bat_i:    { hp: 14,   spd: 84, dmg: 8,  xp: 2, r: 6,  sprite: 'bat_i',    color: '#4a7ac0' },
  slime_i:  { hp: 30,   spd: 54, dmg: 11, xp: 3, r: 7,  sprite: 'slime_i',  color: '#5ab8e8' },
  zombie_i: { hp: 40,   spd: 40, dmg: 15, xp: 4, r: 7,  sprite: 'zombie_i', color: '#6a8aa8' },
  ghost_i:  { hp: 46,   spd: 62, dmg: 17, xp: 5, r: 7,  sprite: 'ghost_i',  color: '#dff2ff', ghost: true },
  brute_i:  { hp: 200,  spd: 32, dmg: 30, xp: 10, r: 11, sprite: 'brute_i', color: '#5a7a9a' },
  boss_i:   { hp: 7800, spd: 50, dmg: 42, xp: 0, r: 16, sprite: 'boss_i',   color: '#5a8acd', boss: true },
  // —— 第 4 关 毒沼禁地（毒系变体）——
  bat_p:    { hp: 18,    spd: 80, dmg: 9,  xp: 2,  r: 6,  sprite: 'bat_p',    color: '#5a8a3a' },
  slime_p:  { hp: 38,    spd: 52, dmg: 13, xp: 3,  r: 7,  sprite: 'slime_p',  color: '#7ab83a' },
  zombie_p: { hp: 50,    spd: 40, dmg: 17, xp: 4,  r: 7,  sprite: 'zombie_p', color: '#6a8a4a' },
  ghost_p:  { hp: 56,    spd: 64, dmg: 19, xp: 5,  r: 7,  sprite: 'ghost_p',  color: '#b8e89a', ghost: true },
  brute_p:  { hp: 240,   spd: 32, dmg: 33, xp: 11, r: 11, sprite: 'brute_p',  color: '#4a6a2a' },
  boss_p:   { hp: 9000,  spd: 50, dmg: 46, xp: 0,  r: 16, sprite: 'boss_p',   color: '#9aff5a', boss: true },
  // —— 第 5 关 黄沙战场（沙系变体）——
  bat_d:    { hp: 22,    spd: 86, dmg: 11, xp: 2,  r: 6,  sprite: 'bat_d',    color: '#d8a850' },
  slime_d:  { hp: 46,    spd: 56, dmg: 15, xp: 3,  r: 7,  sprite: 'slime_d',  color: '#e0b860' },
  zombie_d: { hp: 60,    spd: 42, dmg: 19, xp: 4,  r: 7,  sprite: 'zombie_d', color: '#c0a060' },
  ghost_d:  { hp: 66,    spd: 66, dmg: 21, xp: 5,  r: 7,  sprite: 'ghost_d',  color: '#f0e0b0', ghost: true },
  brute_d:  { hp: 290,   spd: 34, dmg: 36, xp: 12, r: 11, sprite: 'brute_d',  color: '#b08840' },
  boss_d:   { hp: 11000, spd: 54, dmg: 50, xp: 0,  r: 16, sprite: 'boss_d',   color: '#ffd23f', boss: true },
  // —— 第 6 关 虚空深渊（虚空变体）——
  bat_v:    { hp: 28,    spd: 92, dmg: 13, xp: 3,  r: 6,  sprite: 'bat_v',    color: '#9a4ad0' },
  slime_v:  { hp: 56,    spd: 60, dmg: 17, xp: 4,  r: 7,  sprite: 'slime_v',  color: '#a85ae8' },
  zombie_v: { hp: 72,    spd: 44, dmg: 22, xp: 5,  r: 7,  sprite: 'zombie_v', color: '#7a5aa8' },
  ghost_v:  { hp: 80,    spd: 70, dmg: 24, xp: 6,  r: 7,  sprite: 'ghost_v',  color: '#e0c0ff', ghost: true },
  brute_v:  { hp: 360,   spd: 36, dmg: 40, xp: 14, r: 11, sprite: 'brute_v',  color: '#6a3a9a' },
  boss_v:   { hp: 13000, spd: 58, dmg: 56, xp: 0,  r: 16, sprite: 'boss_v',   color: '#ff6ee7', boss: true },
};

const ENEMY_NAMES = {
  bat: '蝙蝠', zombie: '僵尸', slime: '史莱姆', ghost: '幽灵', brute: '蛮兽', demon: '恶魔', boss: '死亡骑士', goblin: '财宝哥布林',
  archer: '暗影弓手', bomber: '自爆魔', splitter: '分裂史莱姆', splitling: '小史莱姆',
  bat_l: '炎蝠', slime_l: '熔岩史莱姆', zombie_l: '灰烬行尸', ghost_l: '焰魂', brute_l: '熔岩巨兽', boss_l: '炎狱魔君',
  bat_i: '冰蝠', slime_i: '寒冰史莱姆', zombie_i: '冻尸', ghost_i: '雪魄', brute_i: '霜原巨兽', boss_i: '寒冰君王',
  bat_p: '瘴蚊', slime_p: '毒沼史莱姆', zombie_p: '腐沼行尸', ghost_p: '瘴魂', brute_p: '沼泽巨蟾', boss_p: '毒瘴魔王',
  bat_d: '黄沙蝠', slime_d: '流沙怪', zombie_d: '古墓干尸', ghost_d: '沙魅', brute_d: '沙石巨像', boss_d: '沙暴领主',
  bat_v: '虚空蝠', slime_v: '虚空泥', zombie_v: '虚空行尸', ghost_v: '虚空怨魂', brute_v: '虚空巨魔', boss_v: '虚空君主',
};

// 波次表：t 秒之后使用该波配置
const WAVES = [
  { t: 0,   types: ['bat'],                       rate: 1.1 },
  { t: 30,  types: ['bat', 'zombie'],             rate: 1.5 },
  { t: 90,  types: ['zombie', 'slime', 'bat'],    rate: 1.9 },
  { t: 150, types: ['zombie', 'slime'],           rate: 2.4 },
  { t: 240, types: ['ghost', 'slime', 'zombie'],  rate: 2.8 },
  { t: 330, types: ['ghost', 'slime', 'bat'],     rate: 3.2 },
  { t: 420, types: ['brute', 'ghost', 'zombie'],  rate: 3.4 },
  { t: 540, types: ['demon', 'brute', 'ghost'],   rate: 3.8 },
  { t: 660, types: ['demon', 'brute'],            rate: 4.4 },
  { t: 780, types: ['demon', 'brute', 'ghost'],   rate: 5.0 },
];

// 定时事件：包围圈 / 尸潮 / 小 Boss
const EVENTS = [
  { t: 120, kind: 'ring',  enemy: 'bat',    count: 36, msg: '蝙蝠包围圈！' },
  { t: 180, kind: 'mini',  enemy: 'slime',  name: '史莱姆之王' },
  { t: 300, kind: 'horde', enemy: 'zombie', count: 26, msg: '尸潮来袭！' },
  { t: 390, kind: 'mini',  enemy: 'ghost',  name: '怨灵之主' },
  { t: 480, kind: 'ring',  enemy: 'ghost',  count: 28, msg: '怨灵包围圈！' },
  { t: 560, kind: 'mini',  enemy: 'brute',  name: '蛮兽酋长' },
  { t: 640, kind: 'horde', enemy: 'demon',  count: 22, msg: '恶魔横扫！' },
  { t: 730, kind: 'ring',  enemy: 'demon',  count: 30, msg: '恶魔包围圈！' },
  { t: 800, kind: 'horde', enemy: 'demon',  count: 26, msg: '恶魔大军压境！' },
  { t: 845, kind: 'ring',  enemy: 'brute',  count: 24, msg: '蛮兽包围圈！' },
  { t: 875, kind: 'horde', enemy: 'demon',  count: 30, msg: '最后的冲锋！' },
];

// —— 第 2 关 熔岩洞窟：节奏更快，强怪更早出现 ——
const WAVES_LAVA = [
  { t: 0,   types: ['bat_l'],                           rate: 1.3 },
  { t: 30,  types: ['bat_l', 'slime_l'],                rate: 1.7 },
  { t: 80,  types: ['slime_l', 'zombie_l', 'bat_l'],    rate: 2.1 },
  { t: 140, types: ['zombie_l', 'slime_l'],             rate: 2.6 },
  { t: 220, types: ['ghost_l', 'zombie_l', 'slime_l'],  rate: 3.0 },
  { t: 310, types: ['ghost_l', 'slime_l', 'bat_l'],     rate: 3.4 },
  { t: 400, types: ['brute_l', 'ghost_l', 'zombie_l'],  rate: 3.7 },
  { t: 520, types: ['demon', 'brute_l', 'ghost_l'],     rate: 4.1 },
  { t: 640, types: ['demon', 'brute_l'],                rate: 4.7 },
  { t: 760, types: ['demon', 'brute_l', 'ghost_l'],     rate: 5.4 },
];
const EVENTS_LAVA = [
  { t: 110, kind: 'ring',  enemy: 'bat_l',    count: 38, msg: '炎蝠包围圈！' },
  { t: 170, kind: 'mini',  enemy: 'slime_l',  name: '熔岩之核' },
  { t: 280, kind: 'horde', enemy: 'zombie_l', count: 28, msg: '灰烬行尸潮！' },
  { t: 370, kind: 'mini',  enemy: 'ghost_l',  name: '焰魂领主' },
  { t: 460, kind: 'ring',  enemy: 'ghost_l',  count: 30, msg: '焰魂包围圈！' },
  { t: 540, kind: 'mini',  enemy: 'brute_l',  name: '熔岩巨兽王' },
  { t: 620, kind: 'horde', enemy: 'demon',    count: 24, msg: '恶魔横扫！' },
  { t: 710, kind: 'ring',  enemy: 'demon',    count: 32, msg: '恶魔包围圈！' },
  { t: 800, kind: 'horde', enemy: 'brute_l',  count: 20, msg: '巨兽踩踏！' },
  { t: 845, kind: 'ring',  enemy: 'demon',    count: 34, msg: '炼狱包围圈！' },
  { t: 875, kind: 'horde', enemy: 'demon',    count: 32, msg: '最后的冲锋！' },
];

// —— 第 3 关 冰封王座：最高难度 ——
const WAVES_ICE = [
  { t: 0,   types: ['bat_i'],                           rate: 1.5 },
  { t: 25,  types: ['bat_i', 'slime_i'],                rate: 1.9 },
  { t: 70,  types: ['slime_i', 'zombie_i', 'bat_i'],    rate: 2.3 },
  { t: 130, types: ['zombie_i', 'slime_i'],             rate: 2.8 },
  { t: 200, types: ['ghost_i', 'zombie_i', 'slime_i'],  rate: 3.2 },
  { t: 290, types: ['ghost_i', 'slime_i', 'bat_i'],     rate: 3.6 },
  { t: 380, types: ['brute_i', 'ghost_i', 'zombie_i'],  rate: 4.0 },
  { t: 500, types: ['demon', 'brute_i', 'ghost_i'],     rate: 4.4 },
  { t: 620, types: ['demon', 'brute_i'],                rate: 5.0 },
  { t: 740, types: ['demon', 'brute_i', 'ghost_i'],     rate: 5.8 },
];
const EVENTS_ICE = [
  { t: 100, kind: 'ring',  enemy: 'bat_i',    count: 40, msg: '冰蝠包围圈！' },
  { t: 160, kind: 'mini',  enemy: 'slime_i',  name: '寒冰之核' },
  { t: 260, kind: 'horde', enemy: 'zombie_i', count: 30, msg: '冻尸潮！' },
  { t: 350, kind: 'mini',  enemy: 'ghost_i',  name: '雪魄女王' },
  { t: 440, kind: 'ring',  enemy: 'ghost_i',  count: 32, msg: '雪魄包围圈！' },
  { t: 520, kind: 'mini',  enemy: 'brute_i',  name: '霜原巨兽王' },
  { t: 600, kind: 'horde', enemy: 'demon',    count: 26, msg: '恶魔横扫！' },
  { t: 690, kind: 'ring',  enemy: 'demon',    count: 34, msg: '恶魔包围圈！' },
  { t: 780, kind: 'horde', enemy: 'brute_i',  count: 22, msg: '巨兽踩踏！' },
  { t: 835, kind: 'ring',  enemy: 'demon',    count: 36, msg: '极寒包围圈！' },
  { t: 870, kind: 'horde', enemy: 'demon',    count: 34, msg: '最后的冲锋！' },
];

// —— 第 4 关 毒沼禁地：剧毒大军，强怪更早压上 ——
const WAVES_POISON = [
  { t: 0,   types: ['bat_p'],                           rate: 1.6 },
  { t: 25,  types: ['bat_p', 'slime_p'],                rate: 2.0 },
  { t: 65,  types: ['slime_p', 'zombie_p', 'bat_p'],    rate: 2.4 },
  { t: 125, types: ['zombie_p', 'slime_p'],             rate: 2.9 },
  { t: 195, types: ['ghost_p', 'zombie_p', 'slime_p'],  rate: 3.3 },
  { t: 285, types: ['ghost_p', 'slime_p', 'bat_p'],     rate: 3.7 },
  { t: 375, types: ['brute_p', 'ghost_p', 'zombie_p'],  rate: 4.1 },
  { t: 490, types: ['demon', 'brute_p', 'ghost_p'],     rate: 4.6 },
  { t: 610, types: ['demon', 'brute_p'],                rate: 5.2 },
  { t: 730, types: ['demon', 'brute_p', 'ghost_p'],     rate: 6.0 },
];
const EVENTS_POISON = [
  { t: 95,  kind: 'ring',  enemy: 'bat_p',    count: 42, msg: '瘴蚊包围圈！' },
  { t: 155, kind: 'mini',  enemy: 'slime_p',  name: '剧毒之核' },
  { t: 255, kind: 'horde', enemy: 'zombie_p', count: 32, msg: '腐尸潮！' },
  { t: 345, kind: 'mini',  enemy: 'ghost_p',  name: '瘴气女妖' },
  { t: 435, kind: 'ring',  enemy: 'ghost_p',  count: 34, msg: '瘴魂包围圈！' },
  { t: 515, kind: 'mini',  enemy: 'brute_p',  name: '沼泽巨蟾王' },
  { t: 595, kind: 'horde', enemy: 'demon',    count: 28, msg: '恶魔横扫！' },
  { t: 685, kind: 'ring',  enemy: 'demon',    count: 36, msg: '恶魔包围圈！' },
  { t: 775, kind: 'horde', enemy: 'brute_p',  count: 24, msg: '巨蟾踩踏！' },
  { t: 830, kind: 'ring',  enemy: 'demon',    count: 38, msg: '剧毒包围圈！' },
  { t: 868, kind: 'horde', enemy: 'demon',    count: 36, msg: '最后的冲锋！' },
];

// —— 第 5 关 黄沙战场：节奏更急，钢铁古墓军团 ——
const WAVES_DESERT = [
  { t: 0,   types: ['bat_d'],                           rate: 1.7 },
  { t: 22,  types: ['bat_d', 'slime_d'],                rate: 2.1 },
  { t: 60,  types: ['slime_d', 'zombie_d', 'bat_d'],    rate: 2.6 },
  { t: 120, types: ['zombie_d', 'slime_d'],             rate: 3.1 },
  { t: 190, types: ['ghost_d', 'zombie_d', 'slime_d'],  rate: 3.5 },
  { t: 280, types: ['ghost_d', 'slime_d', 'bat_d'],     rate: 3.9 },
  { t: 370, types: ['brute_d', 'ghost_d', 'zombie_d'],  rate: 4.3 },
  { t: 480, types: ['demon', 'brute_d', 'ghost_d'],     rate: 4.8 },
  { t: 600, types: ['demon', 'brute_d'],                rate: 5.4 },
  { t: 720, types: ['demon', 'brute_d', 'ghost_d'],     rate: 6.2 },
];
const EVENTS_DESERT = [
  { t: 90,  kind: 'ring',  enemy: 'bat_d',    count: 44, msg: '黄沙蝠包围圈！' },
  { t: 150, kind: 'mini',  enemy: 'slime_d',  name: '流沙之核' },
  { t: 250, kind: 'horde', enemy: 'zombie_d', count: 34, msg: '古墓军团出击！' },
  { t: 340, kind: 'mini',  enemy: 'ghost_d',  name: '沙魅女王' },
  { t: 430, kind: 'ring',  enemy: 'ghost_d',  count: 36, msg: '沙魅包围圈！' },
  { t: 510, kind: 'mini',  enemy: 'brute_d',  name: '沙石巨像王' },
  { t: 590, kind: 'horde', enemy: 'demon',    count: 30, msg: '恶魔横扫！' },
  { t: 680, kind: 'ring',  enemy: 'demon',    count: 38, msg: '恶魔包围圈！' },
  { t: 770, kind: 'horde', enemy: 'brute_d',  count: 26, msg: '巨像踩踏！' },
  { t: 825, kind: 'ring',  enemy: 'demon',    count: 40, msg: '黄沙包围圈！' },
  { t: 865, kind: 'horde', enemy: 'demon',    count: 38, msg: '最后的冲锋！' },
];

// —— 第 6 关 虚空深渊：终极考验，怪潮最汹涌 ——
const WAVES_VOID = [
  { t: 0,   types: ['bat_v'],                           rate: 1.9 },
  { t: 20,  types: ['bat_v', 'slime_v'],                rate: 2.4 },
  { t: 55,  types: ['slime_v', 'zombie_v', 'bat_v'],    rate: 2.9 },
  { t: 115, types: ['zombie_v', 'slime_v'],             rate: 3.4 },
  { t: 185, types: ['ghost_v', 'zombie_v', 'slime_v'],  rate: 3.8 },
  { t: 275, types: ['ghost_v', 'slime_v', 'bat_v'],     rate: 4.2 },
  { t: 365, types: ['brute_v', 'ghost_v', 'zombie_v'],  rate: 4.6 },
  { t: 475, types: ['demon', 'brute_v', 'ghost_v'],     rate: 5.2 },
  { t: 600, types: ['demon', 'brute_v'],                rate: 5.8 },
  { t: 720, types: ['demon', 'brute_v', 'ghost_v'],     rate: 6.6 },
];
const EVENTS_VOID = [
  { t: 85,  kind: 'ring',  enemy: 'bat_v',    count: 46, msg: '虚空蝠包围圈！' },
  { t: 145, kind: 'mini',  enemy: 'slime_v',  name: '虚空之核' },
  { t: 245, kind: 'horde', enemy: 'zombie_v', count: 36, msg: '虚空行尸潮！' },
  { t: 335, kind: 'mini',  enemy: 'ghost_v',  name: '虚空妖后' },
  { t: 425, kind: 'ring',  enemy: 'ghost_v',  count: 38, msg: '虚空怨魂包围圈！' },
  { t: 505, kind: 'mini',  enemy: 'brute_v',  name: '虚空巨魔王' },
  { t: 585, kind: 'horde', enemy: 'demon',    count: 32, msg: '恶魔横扫！' },
  { t: 675, kind: 'ring',  enemy: 'demon',    count: 40, msg: '恶魔包围圈！' },
  { t: 765, kind: 'horde', enemy: 'brute_v',  count: 28, msg: '虚空践踏！' },
  { t: 820, kind: 'ring',  enemy: 'demon',    count: 42, msg: '虚空崩裂！' },
  { t: 860, kind: 'horde', enemy: 'demon',    count: 42, msg: '终焉之战！' },
];

// ===================== 关卡定义 =====================
const STAGE_DEFS = {
  graveyard: {
    name: '暗夜墓园', sub: '第 1 关', icon: 'zombie', theme: 'forest', unlock: null,
    desc: '经典战场，活过 15 分钟并击败死亡骑士',
    waves: WAVES, events: EVENTS,
    boss: { type: 'boss', name: '死亡骑士', adds: 'ghost' },
    mul: { hp: 1, dmg: 1, spd: 1 },
  },
  lava: {
    name: '熔岩洞窟', sub: '第 2 关', icon: 'slime_l', theme: 'lava', unlock: 'graveyard',
    desc: '炎系魔物更快更凶，强怪提前登场',
    waves: WAVES_LAVA, events: EVENTS_LAVA,
    boss: { type: 'boss_l', name: '炎狱魔君', adds: 'ghost_l' },
    mul: { hp: 1.15, dmg: 1.1, spd: 1.04 },
  },
  ice: {
    name: '冰封王座', sub: '第 3 关', icon: 'ghost_i', theme: 'ice', unlock: 'lava',
    desc: '极寒大军倾巢而出，终极考验',
    waves: WAVES_ICE, events: EVENTS_ICE,
    boss: { type: 'boss_i', name: '寒冰君王', adds: 'ghost_i' },
    mul: { hp: 1.3, dmg: 1.2, spd: 1.08 },
  },
  swamp: {
    name: '毒沼禁地', sub: '第 4 关', icon: 'slime_p', theme: 'swamp', unlock: 'ice',
    desc: '剧毒弥漫，腐沼大军悍不畏死',
    waves: WAVES_POISON, events: EVENTS_POISON,
    boss: { type: 'boss_p', name: '毒瘴魔王', adds: 'ghost_p' },
    mul: { hp: 1.42, dmg: 1.28, spd: 1.1 },
  },
  desert: {
    name: '黄沙战场', sub: '第 5 关', icon: 'brute_d', theme: 'desert', unlock: 'swamp',
    desc: '烈日黄沙，钢铁般的古墓军团',
    waves: WAVES_DESERT, events: EVENTS_DESERT,
    boss: { type: 'boss_d', name: '沙暴领主', adds: 'ghost_d' },
    mul: { hp: 1.6, dmg: 1.42, spd: 1.13 },
  },
  void: {
    name: '虚空深渊', sub: '第 6 关', icon: 'boss_v', theme: 'void', unlock: 'desert',
    desc: '世界尽头，与虚空君主决一死战',
    waves: WAVES_VOID, events: EVENTS_VOID,
    boss: { type: 'boss_v', name: '虚空君主', adds: 'ghost_v' },
    mul: { hp: 1.78, dmg: 1.55, spd: 1.18 },
  },
};
const STAGE_ORDER = ['graveyard', 'lava', 'ice', 'swamp', 'desert', 'void'];

const KILL_MILESTONES = [50, 100, 200, 300, 500, 750, 1000, 1500, 2000, 3000];

// 升级面板操作：每局基础的 洗牌 / 跳过 / 封禁 次数
const REROLLS_BASE = 3;
const SKIPS_BASE = 2;
const BANISH_BASE = 1;
const SKIP_GOLD = 12;           // 跳过升级的小额金币补偿

// 惊喜事件节奏
const GOBLIN_INTERVAL = 70;     // 约每 70 秒尝试刷一只财宝哥布林
const GOBLIN_COINS = 12;        // 财宝哥布林死亡爆出的金币堆数量
const SHRINE_INTERVAL = 55;     // 约每 55 秒在玩家附近生成一座祭坛
const CURSE_SPAWN_MUL = 0.22;   // 每层诅咒提升的刷怪速度比例

const GAME_DURATION = 900;      // 15 分钟胜利
const BOSS_TIME = 780;          // 13 分钟 Boss 现身
const ELITE_INTERVAL = 120;     // 每 2 分钟一只精英
const FRENZY_TIME = 720;        // 12 分钟起进入最终狂暴期
const ELITE_INTERVAL_FRENZY = 60;       // 狂暴期精英刷新加快
const ENDLESS_EVENT_INTERVAL = 45;      // 无尽模式：周期性重放事件
const ENDLESS_BOSS_INTERVAL = 150;      // 无尽模式：周期性再战 Boss

// 升到 lvl+1 所需经验
function xpNeed(lvl) {
  return Math.floor(6 + (lvl - 1) * 4 + Math.pow(lvl - 1, 1.65) * 2);
}

// 敌人血量随时间成长
function hpScale(t) {
  return 1 + (t / 60) * 0.32 + Math.pow(t / 420, 2.2);
}

// ===================== 关卡地形机制 =====================
// 地形类型定义（data-driven）；每局 startRun() 按关卡生成，无需持久化。
//   solid    : 阻挡移动，玩家与敌人被简单推出（圆-圆推挤）
//   blockProj: 同时挡住投射物（玩家与敌方弹丸）
//   dmg      : 每秒持续伤害（岩浆），对玩家与敌人都生效
//   slow     : 减速比例（泥沼），降低玩家与敌人移速
//   portal   : 传送门成对出现，踏入一个传送到配对的另一个（带冷却）
const TERRAIN_TYPES = {
  rock:      { name: '岩石障碍', solid: true,  blockProj: true,  dmg: 0, slow: 0,    portal: false, r: 17, color: '#8a8a96' },
  lava:      { name: '岩浆池',   solid: false, blockProj: false, dmg: 7, slow: 0,    portal: false, r: 30, color: '#ff7030' },
  mud:       { name: '减速泥沼', solid: false, blockProj: false, dmg: 0, slow: 0.45, portal: false, r: 34, color: '#6a4a2a' },
  portal:    { name: '传送门',   solid: false, blockProj: false, dmg: 0, slow: 0,    portal: true,  r: 15, color: '#9f6eff' },
  ice:       { name: '冰面',     solid: false, blockProj: false, dmg: 0, slow: 0,    portal: false, r: 30, color: '#bfe1ff', slide: true },
  quicksand: { name: '流沙',     solid: false, blockProj: false, dmg: 0, slow: 0.4,  portal: false, r: 32, color: '#e6be70', pull: 26 },
  voidrift:  { name: '虚空裂隙', solid: false, blockProj: false, dmg: 16, slow: 0,   portal: false, r: 28, color: '#c86eff',
               pulse: 4, pulseWind: 1.1, pulseR: 70 },
  tombstone: { name: '墓碑',     solid: true,  blockProj: false, dmg: 0, slow: 0,    portal: false, r: 13, color: '#7a7a88', sprite: 'tombstone' },
};
// 各关地形配置：类型 -> 数量（portal 的数量指「对数」，每对 = 2 个互传门）。
// 后关更密更险：graveyard 墓碑林 → lava 岩浆池 → ice 冰面滑行 → swamp 毒沼 → desert 流沙牵引 → void 虚空脉冲。
const STAGE_TERRAIN = {
  graveyard: { tombstone: 12 },
  lava:      { rock: 5, lava: 4 },
  ice:       { rock: 4, ice: 6 },
  swamp:     { rock: 4, mud: 7 },
  desert:    { rock: 5, quicksand: 6 },
  void:      { rock: 4, voidrift: 5 },
};

// ===================== 升级稀有度 =====================
// 升级选项随机获得稀有度，稀有度越高、数值加成越强。
//   common    普通(白)  基础权重最高，无加成
//   rare      稀有(蓝)  数值 ×1.4
//   epic      史诗(紫)  数值 ×1.8
//   legendary 传说(橙)  数值 ×2.5
// 玩家等级 / 后期关卡会缓慢抬高 rare+ 的权重（运气成长），详见 game.js rollRarity()。
// 进化 / 新随从 / 新被动 / 血怒等非数值选项保持原有金色或普通样式，不参与稀有度数值缩放。
const RARITY_DEFS = {
  common:    { id: 'common',    name: '普通', color: '#cfcfcf', weight: 70, mul: 1.0 },
  rare:      { id: 'rare',      name: '稀有', color: '#6ea8ff', weight: 22, mul: 1.4 },
  epic:      { id: 'epic',      name: '史诗', color: '#b08aff', weight:  7, mul: 1.8 },
  legendary: { id: 'legendary', name: '传说', color: '#ffb347', weight:  1, mul: 2.5 },
};
const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary'];
// 随从升级(sup)把稀有度倍率按此比例累加进该随从的伤害加成，避免多次传说叠加失控
const RARITY_SUP_SHARE = 0.4;

// ===================== 神秘商人 =====================
// 定时在玩家附近生成一名神秘商人 NPC，玩家靠近自动打开商店（暂停游戏）。
// 商店出售 3~4 件随机商品（回血/临时增益/高稀有度随机强化/生命上限等），用本局金币购买。
// 同时提供 1 个恶魔契约槽位（见 PACT_DEFS）。
const MERCHANT_FIRST = 70;        // 首次商人最早出现时间（秒）
const MERCHANT_INTERVAL = 100;    // 后续商人出现间隔（秒）
const MERCHANT_LIFETIME = 45;     // 商人停留时间，超时自动消失
const MERCHANT_PROXIMITY = 26;    // 玩家靠近此距离自动开店

// ===================== 恶魔契约 =====================
// 商人额外提供 1 个恶魔契约槽位：强大的本局永久增益，但伴随真实代价。
// 增益与代价必须在相关公式中实际生效（见 game.js applyPact / hasPact 及各公式钩子）。
// 契约为本局状态，存在 G.pacts，无需持久化到存档。
const PACT_DEFS = [
  {
    id: 'pact_power',
    name: '力量契约',
    icon: 'icon_banner',
    boon: '随从伤害 +40%',
    cost: '最大生命 -25%',
    desc: '以鲜血换取力量，伤害大幅提升但变得更加脆弱',
  },
  {
    id: 'pact_greed',
    name: '贪婪契约',
    icon: 'icon_magnet',
    boon: '拾取范围 +100%，金币获取翻倍',
    cost: '受到伤害 +30%',
    desc: '恶魔赐予财富之眼，但你更容易被打死',
  },
  {
    id: 'pact_frenzy',
    name: '狂热契约',
    icon: 'icon_drum',
    boon: '随从攻速 +35%',
    cost: '每升一级波次，最大生命 -1%',
    desc: '换取狂热的战斗节奏，但生命不断流失',
  },
];

// ===================== Boss 技能组 =====================
// 每个 Boss 拥有 ≥2 个主动技能，数据驱动。技能池：
//   radial  弹幕环射：短暂蓄力后向四周发射环形弹幕（敌方弹丸）
//   charge  冲锋：朝玩家方向画一条预警线，蓄力后高速冲刺，撞到玩家造成伤害
//   summon  召唤小怪：周期性召唤援军（与半血/濒血阶段召唤叠加）
//   bombard 范围轰炸：在玩家附近标记多个爆炸圈，延迟后引爆
//   enrage  狂暴：血量低于阈值时永久强化（速度/攻击提升 + 红色染色），被动触发无冷却
const BOSS_SKILLS = {
  radial:  { name: '弹幕环射', cd: 7,  telegraph: 0.5, count: 16, projSpd: 180 },
  charge:  { name: '冲锋',     cd: 9,  telegraph: 1.0, dashTime: 0.4, dashSpd: 520 },
  summon:  { name: '召唤援军', cd: 14, count: 6 },
  bombard: { name: '范围轰炸', cd: 8,  telegraph: 1.6, count: 5, r: 48 },
  enrage:  { name: '狂暴',     cd: 0,  trigger: 0.3 },
};
// 每个 Boss 的技能组合（不同 Boss 拥有不同搭配，均含 ≥2 个主动技能）
const BOSS_SKILL_SETS = {
  boss:   ['radial', 'summon', 'enrage'],            // 死亡骑士：弹幕 + 召唤 + 狂暴
  boss_l: ['radial', 'charge', 'bombard'],           // 炎狱魔君：弹幕 + 冲锋 + 轰炸
  boss_i: ['charge', 'bombard', 'enrage'],           // 寒冰君王：冲锋 + 轰炸 + 狂暴
  boss_p: ['radial', 'summon', 'bombard'],           // 毒瘴魔王：弹幕 + 召唤 + 轰炸
  boss_d: ['charge', 'radial', 'enrage'],            // 沙暴领主：冲锋 + 弹幕 + 狂暴
  boss_v: ['radial', 'charge', 'bombard', 'enrage'], // 虚空君主：全部主动 + 狂暴
};

// ===================== 精英词缀 =====================
// 精英敌人随机获得 1-2 个词缀，数据驱动。词缀池（≥5）：
//   swift     迅捷：移动速度 +50%
//   shield    护盾：周期性获得吸收伤害的护盾
//   explode   爆炸：死亡时在原地爆炸（有预警圈，延迟引爆）
//   lifesteal 吸血：攻击玩家时回复自身生命
//   split     分裂：死亡时分裂成 2 只小型同种敌人
//   magnet    磁力：吸引玩家 / 抵抗击退
const ELITE_AFFIXES = {
  swift:     { name: '迅捷', color: '#6ee7ff', desc: '移动速度大幅提升' },
  shield:    { name: '护盾', color: '#7de4ff', desc: '周期性获得伤害护盾' },
  explode:   { name: '爆炸', color: '#ff7030', desc: '死亡时引爆范围伤害' },
  lifesteal: { name: '吸血', color: '#ff5060', desc: '攻击时回复自身生命' },
  split:     { name: '分裂', color: '#7aff5a', desc: '死亡时分裂为两只小敌' },
  magnet:    { name: '磁力', color: '#c06eff', desc: '吸引玩家并抵抗击退' },
};
const ELITE_AFFIX_POOL = ['swift', 'shield', 'explode', 'lifesteal', 'split', 'magnet'];

// ===================== 无尽模式变异因子 =====================
// 仅无尽模式生效：每隔一段时间累计叠加一个随机变异因子，永久作用于本局。
// 因子池（≥6），数据驱动；效果在 game.js 各公式中通过 hasMutation() 实际生效。
//   frenzy       狂潮：刷怪速率 +30%
//   hardened     硬化：敌人生命 +25%
//   swift        迅猛：敌人移速 +15%
//   elite_revolt 精英暴动：精英刷新间隔减半，精英必出 2 词缀
//   bloodmoon    血月：敌人持续回血，玩家治疗效果 -30%
//   lavaland     熔岩之地：额外生成岩浆地形（复用 W2 地形系统）
//   affix_party  词缀狂欢：精英词缀数 +1
//   greed_curse  贪婪诅咒：金币 +50%，但敌人伤害 +15%
const MUTATION_DEFS = [
  { id: 'frenzy',       name: '狂潮',       icon: '🌀', color: '#ff6e6e', desc: '刷怪速率 +30%' },
  { id: 'hardened',     name: '硬化',       icon: '🛡', color: '#c0a060', desc: '敌人生命 +25%' },
  { id: 'swift',        name: '迅猛',       icon: '💨', color: '#6ee7ff', desc: '敌人移速 +15%' },
  { id: 'elite_revolt', name: '精英暴动',   icon: '⚔', color: '#ff5fa0', desc: '精英刷新加倍，必出 2 词缀' },
  { id: 'bloodmoon',    name: '血月',       icon: '🌙', color: '#ff4060', desc: '敌人持续回血，玩家治疗 -30%' },
  { id: 'lavaland',     name: '熔岩之地',   icon: '🔥', color: '#ff7030', desc: '额外岩浆地形涌出' },
  { id: 'affix_party',  name: '词缀狂欢',   icon: '✦', color: '#b08aff', desc: '精英词缀数 +1' },
  { id: 'greed_curse',  name: '贪婪诅咒',   icon: '◆', color: '#ffd866', desc: '金币 +50%，敌人伤害 +15%' },
];
const MUTATION_INTERVAL = 120;   // 无尽模式每 120 秒叠加一个变异因子
const MUTATION_FIRST = 60;       // 进入无尽后首个变异因子延迟（秒）
