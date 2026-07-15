// ===================== 功能开关 =====================
// bonds2=false 时系别阶梯羁绊完全不生效（连携技 14 条保留，因为是原有机制的扩容）
// talentTree=false 时走旧 COMBAT_SKILLS 二选一逻辑（保留旧数据与旧代码路径，运行时按开关分流）
// branchEvo=false 时恢复旧自动进化（直接进化成 A 形态，不弹选择）
const FEATURES = { bonds2: true, talentTree: true, branchEvo: true, sacrifice: true, arcana: true, union: true };

// ===================== 召唤物定义 =====================
// 等级 1-4，满级且持有对应被动(pair)后可进化
// 每只随从带双维标签：clan（系别）+ role（定位）
const SUMMON_DEFS = {
  skeleton: {
    name: '骷髅兵', icon: 'skeleton', evoIcon: 'skelgeneral', pair: 'horn',
    clan: 'undead', role: 'vanguard',
    desc: '忠诚的白骨战士，近身劈砍敌人',
    evoName: '骷髅将军', evoDesc: '统领骨潮！+2 骷髅，周期性全军冲锋',
    upDesc: ['', '+1 骷髅兵', '+1 骷髅兵，伤害提升', '伤害与攻速大幅提升'],
    evoBName: '骸骨巨像', evoBIcon: 'skelgiant', evoBDesc: '单体巨兽流！数量减半，单体巨大化，伤害×2.5，攻击附带击退',
    evoBranches: { a: ['legion', 'cleave'], b: ['burst'] },
  },
  firesprite: {
    name: '火精灵', icon: 'firesprite', evoIcon: 'flamedemon', pair: 'banner',
    clan: 'infernal', role: 'ranger',
    desc: '漂浮的小火苗，向敌人投掷火球',
    evoName: '炎魔', evoDesc: '火球爆炸+穿透，并周期性喷吐扇形烈焰',
    upDesc: ['', '攻速提升', '火球可穿透，伤害提升', '+1 火精灵，攻速提升'],
    evoBName: '焚天火灵', evoBIcon: 'flameember', evoBDesc: '灼烧扩散流！火球不爆炸但留下移动火海，灼烧伤害翻倍',
    evoBranches: { a: ['boom', 'multi'], b: ['burn'] },
  },
  hawk: {
    name: '雷隼', icon: 'hawk', evoIcon: 'stormlord', pair: 'drum',
    clan: 'storm', role: 'ranger',
    desc: '盘旋的雷电之鸟，闪电链跳劈多个敌人',
    evoName: '风暴之主', evoDesc: '闪电链强化，并召唤全屏风暴落雷',
    upDesc: ['', '+1 跳劈目标，攻速提升', '+1 跳劈目标，伤害提升', '+1 跳劈目标，攻速提升'],
    evoBName: '雷霆审判者', evoBIcon: 'stormjudge', evoBDesc: '增压收割流！闪电链跳劈减半但每击伤害翻倍，附加印记增伤',
    evoBranches: { a: ['chain', 'nova'], b: ['amp'] },
  },
  turtle: {
    name: '冰龟', icon: 'turtle', evoIcon: 'glacier', pair: 'amulet',
    clan: 'frost', role: 'support',
    desc: '寒冰守护兽，光环减速并撞击近敌',
    evoName: '冰川巨兽', evoDesc: '光环巨大化，周期性冻结敌人并附带冰刺伤害',
    upDesc: ['', '光环扩大，伤害提升', '光环扩大，伤害提升', '光环扩大，减速更强'],
    evoBName: '寒冰守护者', evoBIcon: 'iceguardian', evoBDesc: '守护反甲流！光环缩小但范围内玩家减伤50%，冰刺反伤强化',
    evoBranches: { a: ['erode', 'wide'], b: ['guard'] },
  },
  wolf: {
    name: '影狼', icon: 'wolf', evoIcon: 'wolfking', pair: 'boots',
    clan: 'storm', role: 'vanguard',
    desc: '暗影猎手，高速突袭撕咬敌人',
    evoName: '狼群之王', evoDesc: '+2 影狼，冲刺留下灼伤暗影轨迹',
    upDesc: ['', '+1 影狼', '伤害与突袭频率提升', '+1 影狼，伤害提升'],
    evoBName: '暗影猎手', evoBIcon: 'wolfhunter', evoBDesc: '单体突袭流！只有1只巨型影狼，突袭伤害×3，连环突袭无冷却',
    evoBranches: { a: ['pack'], b: ['dash', 'bleed'] },
  },
  butterfly: {
    name: '圣光蝶', icon: 'butterfly', evoIcon: 'angel', pair: 'magnet',
    clan: 'holy', role: 'support',
    desc: '治愈之灵，持续回血并加速全体随从',
    evoName: '大天使', evoDesc: '强力治疗+扫射圣光激光，死亡时复活你一次',
    upDesc: ['', '治疗与光环提升', '治疗与光环提升', '治疗与光环大幅提升'],
    evoBName: '圣光审判者', evoBIcon: 'lightjudge', evoBDesc: '圣光弹幕流！治疗减半但持续发射圣光弹幕，附带眩晕光环',
    evoBranches: { a: ['heal', 'guard'], b: ['light'] },
  },
  orbitblade: {
    name: '环刃幽灵', icon: 'orbitblade', evoIcon: 'orbitblade2', pair: 'drum',
    clan: 'undead', role: 'control',
    desc: '灵体飞剑环绕你旋转，切碎靠近的敌人',
    evoName: '剑魂风暴', evoDesc: '+2 金色巨剑，周期性向外扩张绞杀一切',
    upDesc: ['', '+1 飞剑', '伤害提升', '+1 飞剑，转速提升'],
    evoBName: '万剑之灵', evoBIcon: 'bladeaura', evoBDesc: '剑气穿透流！飞剑减半但每把巨大化，持续射出穿透剑气',
    evoBranches: { a: ['storm', 'spin'], b: ['blade'] },
  },
  golem: {
    name: '石魔像', icon: 'golem', evoIcon: 'golem2', pair: 'amulet',
    clan: 'frost', role: 'vanguard',
    desc: '岩石巨人，嘲讽敌人并震地猛击',
    evoName: '远古巨像', evoDesc: '巨大化！震地范围翻倍，被嘲讽的敌人更久且被震晕',
    upDesc: ['', '震地伤害提升', '震地更快，嘲讽更广', '震地伤害与范围提升'],
    evoBName: '磐岩堡垒', evoBIcon: 'rockfortress', evoBDesc: '嘲讽堡垒流！体型更大但移速极慢，嘲讽范围巨大，持续为玩家充能护盾',
    evoBranches: { a: ['slam', 'rock'], b: ['taunt'] },
  },
  frog: {
    name: '毒蛙', icon: 'frog', evoIcon: 'toadking', pair: 'magnet',
    clan: 'venom', role: 'control',
    desc: '吐出毒弹，留下腐蚀毒池持续伤害',
    evoName: '瘟疫蟾王', evoDesc: '毒池巨大化并减速敌人，周期性喷发瘟疫毒雾',
    upDesc: ['', '毒池更大，伤害提升', '吐毒更快', '毒池更大，伤害提升'],
    evoBName: '蚀骨毒蟾', evoBIcon: 'toadvenom', evoBDesc: '浓毒处决流！毒池减半但伤害×3，中毒的残血敌人直接毒发身亡',
    evoBranches: { a: ['spread'], b: ['potent', 'twin'] },
  },
  reaper: {
    name: '镰灵', icon: 'reaper', evoIcon: 'reaper2', pair: 'banner',
    clan: 'undead', role: 'caster',
    desc: '挥舞死镰横扫，处决残血敌人',
    evoName: '冥府收割者', evoDesc: '处决线提升至 15%，收割灵魂为你回复生命',
    upDesc: ['', '伤害提升', '横扫更快更广', '处决线与伤害提升'],
    evoBName: '死神印记师', evoBIcon: 'reapermark', evoBDesc: '印记引爆流！处决线降低但横扫附加印记，印记引爆造成范围伤害',
    evoBranches: { a: ['reap', 'slash'], b: ['mark'] },
  },
  queenbee: {
    name: '蜂后', icon: 'queenbee', evoIcon: 'hivelord', pair: 'horn',
    clan: 'venom', role: 'ranger',
    desc: '放出追踪蜂兵，叮咬远处敌人',
    evoName: '蜂巢之主', evoDesc: '蜂兵连绵不绝，蜂针涂满剧毒',
    upDesc: ['', '+1 蜂兵', '蜂兵伤害提升', '放蜂更快'],
    evoBName: '蜂王刺客', evoBIcon: 'beeassassin', evoBDesc: '穿透追踪流！蜂兵减半但可穿透3敌且速度翻倍，命中附加麻痹',
    evoBranches: { a: ['stun', 'venom'], b: ['pierce'] },
  },
  // —— P3.1 第一批新随从（7 只）——
  flameguard: {
    name: '烈焰守卫', icon: 'flameguard', evoIcon: 'lavawall', pair: 'armor',
    clan: 'infernal', role: 'vanguard',
    desc: '手持焰盾的炎狱卫士，在身前升起火焰墙灼烧穿过的敌人',
    evoName: '熔岩壁垒', evoDesc: '墙更长更厚，嘲讽敌人撞向火墙，为玩家充能护盾',
    upDesc: ['', '火墙更长', '火墙灼烧伤害提升', '火墙持续更久'],
    evoBName: '烈焰刑官', evoBIcon: 'flamejudge', evoBDesc: '移动火域流！墙化为跟随的火焰领域，持续灼烧周围敌人',
    evoBranches: { a: ['wall', 'burn'], b: ['fortress'] },
  },
  pyromancer: {
    name: '焚天术士', icon: 'pyromancer', evoIcon: 'pyromaster', pair: 'crit',
    clan: 'infernal', role: 'caster',
    desc: '给敌人挂延迟引爆标记，2 秒后爆炸并波及周围',
    evoName: '爆炎宗师', evoDesc: '爆炸范围翻倍，同时标记更多敌人',
    upDesc: ['', '标记更多敌人', '爆炸伤害提升', '引爆更快'],
    evoBName: '烬烬灾主', evoBIcon: 'ashlord', evoBDesc: '连锁爆炸流！被引爆击杀的敌人向周围扩散新标记',
    evoBranches: { a: ['mark', 'boom'], b: ['chain'] },
  },
  stormseer: {
    name: '雷纹先知', icon: 'stormseer', evoIcon: 'stormweaver', pair: 'cdr',
    clan: 'storm', role: 'caster',
    desc: '在多个敌人间连接激光（最多4个），持续电击',
    evoName: '雷网织者', evoDesc: '连接数+2，激光更粗，附带麻痹',
    upDesc: ['', '连接数+1', '激光伤害提升', '连接范围更广'],
    evoBName: '天劫预言', evoBIcon: 'doomprophecy', evoBDesc: '天罚收割流！连接数减半但每束激光伤害翻倍并眩晕敌人',
    evoBranches: { a: ['web', 'surge'], b: ['judge'] },
  },
  frostarcher: {
    name: '霜羽射手', icon: 'frostarcher', evoIcon: 'polarhunter', pair: 'area',
    clan: 'frost', role: 'ranger',
    desc: '发射穿透直线冰锥，命中减速敌人',
    evoName: '极地游侠', evoDesc: '冰锥穿透更多，发射速度提升，附带冻结',
    upDesc: ['', '冰锥穿透+1', '冰锥伤害提升', '射速提升'],
    evoBName: '凛冬神射', evoBIcon: 'wintergod', evoBDesc: '单体神射流！只射1发巨型冰锥，穿透无限且冻结敌人',
    evoBranches: { a: ['pierce', 'frost'], b: ['hunter'] },
  },
  templar: {
    name: '圣堂武士', icon: 'templar', evoIcon: 'holyfortress', pair: 'reviva',
    clan: 'holy', role: 'vanguard',
    desc: '嘲讽周围敌人，被攻击时反弹伤害',
    evoName: '圣光堡垒', evoDesc: '嘲讽范围巨大化，反伤翻倍，为玩家持续充能护盾',
    upDesc: ['', '嘲讽范围提升', '反伤伤害提升', '嘲讽更持久'],
    evoBName: '审判骑士', evoBIcon: 'judgeknight', evoBDesc: '审判光环流！嘲讽同时释放圣光审判光环，持续伤害周围敌人',
    evoBranches: { a: ['taunt', 'reflect'], b: ['judge'] },
  },
  plaguewitch: {
    name: '瘟疫巫医', icon: 'plaguewitch', evoIcon: 'plaguemother', pair: 'curse',
    clan: 'venom', role: 'caster',
    desc: '给敌人挂腐蚀护甲 debuff，使其受到全队伤害递增',
    evoName: '疫病之母', evoDesc: '腐蚀扩散，敌人死亡时传染周围，增伤更深',
    upDesc: ['', '腐蚀增伤提升', '腐蚀持续更久', '可同时腐蚀更多敌人'],
    evoBName: '腐蚀女王', evoBIcon: 'rotqueen', evoBDesc: '腐烂 DoT 流！腐蚀同时造成持续腐烂伤害',
    evoBranches: { a: ['corrode', 'plague'], b: ['rot'] },
  },
  bonearcher: {
    name: '骨弓手', icon: 'bonearcher', evoIcon: 'bonesniper', pair: 'swarm',
    clan: 'undead', role: 'ranger',
    desc: '吞食附近尸体永久提升伤害，远程射出骨箭',
    evoName: '白骨神射', evoDesc: '射速飞升，多发骨箭齐射，吞尸范围扩大',
    upDesc: ['', '吞尸伤害加成提升', '射速提升', '+1 骨箭齐射'],
    evoBName: '亡灵猎手', evoBIcon: 'undeadhunter', evoBDesc: '追踪穿透流！骨箭穿透3敌且追踪，吞尸伤害翻倍',
    evoBranches: { a: ['feast', 'hunter'], b: ['legion'] },
  },
  // —— P3.1 第二批新随从（6 只，含 2 只隐藏）——
  lightpriest: {
    name: '圣光祭司', icon: 'lightpriest', evoIcon: 'lightoracle', pair: 'reviva',
    clan: 'holy', role: 'caster',
    desc: '镜像玩家路径：记录玩家近 3 秒移动轨迹，在轨迹上生成圣光地雷',
    evoName: '圣光先知', evoDesc: '轨迹更长更密，地雷爆炸附带眩晕，引爆后留圣光残焰',
    upDesc: ['', '地雷伤害提升', '轨迹记录更长', '地雷爆炸范围提升'],
    evoBName: '轨迹裁决者', evoBIcon: 'pathjudge', evoBDesc: '连锁引爆流！地雷连锁引爆，残血敌人直接裁决',
    evoBranches: { a: ['trail', 'mine'], b: ['chain'] },
  },
  icegolem: {
    name: '冰晶傀儡', icon: 'icegolem', evoIcon: 'glacierpull', pair: 'armor',
    clan: 'frost', role: 'control',
    desc: '牵引锁链：发射锁链把远敌人拉向自身，聚集后冰封',
    evoName: '冰川牵引者', evoDesc: '锁链拉更多敌人，聚集后大范围冰封并碎裂伤害',
    upDesc: ['', '锁链射程提升', '冰封伤害提升', '锁链可拉更多敌人'],
    evoBName: '寒铁处刑人', evoBIcon: 'iceexecutioner', evoBDesc: '处刑收割流！拉来的敌人直接处刑，残血即杀',
    evoBranches: { a: ['pull', 'freeze'], b: ['execute'] },
  },
  windsong: {
    name: '风灵歌者', icon: 'windsong', evoIcon: 'windmaiden', pair: 'cdr',
    clan: 'storm', role: 'support',
    desc: '风之祝福：全队移速+15%闪避光环，周期性释放风刃',
    evoName: '风之圣女', evoDesc: '光环扩大，风刃更密更远，闪避率提升',
    upDesc: ['', '光环范围提升', '风刃伤害提升', '闪避率提升'],
    evoBName: '风暴歌者', evoBIcon: 'stormsinger', evoBDesc: '风暴输出流！闪避降为5%但风刃化为风暴，持续绞杀周围',
    evoBranches: { a: ['blessing', 'blade'], b: ['storm'] },
  },
  corruptbeast: {
    name: '腐化巨兽', icon: 'corruptbeast', evoIcon: 'corrupttyrant', pair: 'scount',
    clan: 'venom', role: 'vanguard',
    desc: '吞尸成长坦克：吞噬附近死亡敌人位置，永久+体型+HP，嘲讽',
    evoName: '腐化暴君', evoDesc: '吞噬更快更多，体型巨大化，嘲讽范围翻倍',
    upDesc: ['', '吞噬速度提升', '吞噬加成提升', '嘲讽范围提升'],
    evoBName: '疫源巨像', evoBIcon: 'plaguecolossus', evoBDesc: '毒雾巨像流！吞噬后释放毒雾，体型无上限增长',
    evoBranches: { a: ['devour', 'taunt'], b: ['plague'] },
  },
  deathcleric: {
    name: '亡灵牧师', icon: 'deathcleric', evoIcon: 'bonepriest', pair: 'swarm',
    clan: 'undead', role: 'support', hidden: true,
    desc: '连接治疗链：在随从间连治疗链（最多4个），溢出治疗转护盾',
    evoName: '骨之祭司', evoDesc: '治疗链更长更多，溢出护盾上限提升',
    upDesc: ['', '治疗量提升', '连接数+1', '护盾转化率提升'],
    evoBName: '亡灵大祭司', evoBIcon: 'deathhighpriest', evoBDesc: '亡灵灌注流！治疗链同时灌注亡灵能量，连接者攻速+20%',
    evoBranches: { a: ['chain', 'shield'], b: ['infuse'] },
  },
  emberbound: {
    name: '焰缚之灵', icon: 'emberbound', evoIcon: 'flamewarden', pair: 'greed',
    clan: 'infernal', role: 'support', hidden: true,
    desc: '献祭增益光环：献祭回报+30%，光环内随从攻速+10%',
    evoName: '烈焰庇护者', evoDesc: '光环扩大，攻速加成提升，周期性灼烧周围敌人',
    upDesc: ['', '光环范围提升', '攻速加成提升', '献祭回报提升'],
    evoBName: '焰魂守护', evoBIcon: 'embervessel', evoBDesc: '焰魂共鸣流！光环内随从获得焰甲，受击时反弹火焰',
    evoBranches: { a: ['aura', 'sacrifice'], b: ['ward'] },
  },
  // —— P2.5 Union 合体超随从（6 只，hidden:true，仅合体获得）——
  union_deathguard: {
    name: '亡灵护卫', icon: 'union_deathguard', evoIcon: 'union_deathguard', pair: 'horn',
    clan: 'undead', role: 'vanguard', hidden: true, union: true,
    desc: '骸骨军团与死神合体，统领亡灵大军收割全场',
    evoName: '亡灵护卫', evoDesc: '', upDesc: ['', '', '', ''],
    evoBName: '亡灵护卫', evoBIcon: 'union_deathguard', evoBDesc: '', evoBranches: { a: [], b: [] },
  },
  union_stormfire: {
    name: '雷火焚天', icon: 'union_stormfire', evoIcon: 'union_stormfire', pair: 'banner',
    clan: 'infernal', role: 'caster', hidden: true, union: true,
    desc: '炎魔与风暴之主合体，雷火交织焚尽万物',
    evoName: '雷火焚天', evoDesc: '', upDesc: ['', '', '', ''],
    evoBName: '雷火焚天', evoBIcon: 'union_stormfire', evoBDesc: '', evoBranches: { a: [], b: [] },
  },
  union_glacialwall: {
    name: '冰岩壁垒', icon: 'union_glacialwall', evoIcon: 'union_glacialwall', pair: 'amulet',
    clan: 'frost', role: 'vanguard', hidden: true, union: true,
    desc: '冰川巨兽与远古巨像合体，冰封坚壁不可撼动',
    evoName: '冰岩壁垒', evoDesc: '', upDesc: ['', '', '', ''],
    evoBName: '冰岩壁垒', evoBIcon: 'union_glacialwall', evoBDesc: '', evoBranches: { a: [], b: [] },
  },
  union_swarmhunt: {
    name: '蜂狼围猎', icon: 'union_swarmhunt', evoIcon: 'union_swarmhunt', pair: 'horn',
    clan: 'storm', role: 'vanguard', hidden: true, union: true,
    desc: '狼群之王与蜂巢之主合体，围猎本能无物不破',
    evoName: '蜂狼围猎', evoDesc: '', upDesc: ['', '', '', ''],
    evoBName: '蜂狼围猎', evoBIcon: 'union_swarmhunt', evoBDesc: '', evoBranches: { a: [], b: [] },
  },
  union_lifedeath: {
    name: '生死轮回', icon: 'union_lifedeath', evoIcon: 'union_lifedeath', pair: 'magnet',
    clan: 'venom', role: 'support', hidden: true, union: true,
    desc: '瘟疫蟾王与大天使合体，毒与愈的生死轮回',
    evoName: '生死轮回', evoDesc: '', upDesc: ['', '', '', ''],
    evoBName: '生死轮回', evoBIcon: 'union_lifedeath', evoBDesc: '', evoBranches: { a: [], b: [] },
  },
  union_holyblade: {
    name: '圣剑裁决', icon: 'union_holyblade', evoIcon: 'union_holyblade', pair: 'drum',
    clan: 'holy', role: 'control', hidden: true, union: true,
    desc: '剑魂风暴与圣光堡垒合体，圣剑审判一切',
    evoName: '圣剑裁决', evoDesc: '', upDesc: ['', '', '', ''],
    evoBName: '圣剑裁决', evoBIcon: 'union_holyblade', evoBDesc: '', evoBranches: { a: [], b: [] },
  },
};
const SUMMON_MAX_LV = 4;
const MAX_SUMMON_SLOTS = 5;

// ===================== 双维标签：系别（6 系）+ 定位（5 类）=====================
// 系别用颜色 + 图标字符编码，全链路可见（菜单卡 / 升级卡 / 随从条 / HUD 羁绊面板）
const CLAN_DEFS = {
  undead:  { id: 'undead',  name: '亡灵', color: '#a8c0d0', icon: '☠' },
  infernal:{ id: 'infernal',name: '炎狱', color: '#ff6a2a', icon: '🔥' },
  storm:   { id: 'storm',   name: '风雷', color: '#6ea8ff', icon: '⚡' },
  frost:   { id: 'frost',   name: '冰霜', color: '#6ee7ff', icon: '❄' },
  holy:    { id: 'holy',    name: '圣光', color: '#ffe680', icon: '✦' },
  venom:   { id: 'venom',   name: '剧毒', color: '#7ec850', icon: '☣' },
};
const CLAN_ORDER = ['undead', 'infernal', 'storm', 'frost', 'holy', 'venom'];

const ROLE_DEFS = {
  vanguard: { id: 'vanguard', name: '前锋', desc: '近身作战，承伤突进' },
  ranger:   { id: 'ranger',   name: '射手', desc: '远程输出，持续火力' },
  caster:   { id: 'caster',   name: '术法', desc: '法术爆发，处决收割' },
  support:  { id: 'support',  name: '辅助', desc: '治疗增益，团队续航' },
  control:  { id: 'control',  name: '控场', desc: '减速冻结，限制敌人' },
};
const ROLE_ORDER = ['vanguard', 'ranger', 'caster', 'support', 'control'];

// ===================== 集中数值表（P4.5）=====================
// xpNeed / hpScale / cxpNeed 的魔法数字统一迁入此处；羁绊 2.0 新增数值也集中于此。
// game.js 新写羁绊代码一律从 BALANCE 读取，禁止散落魔法数字。
const BALANCE = {
  // 召唤师升级经验：xpNeed(lvl) = floor(base + (lvl-1)*lin + pow(lvl-1, powExp)*powMul)
  xp:   { base: 6, lin: 4, powExp: 1.65, powMul: 2 },
  // 敌人血量随时间成长：hpScale(t) = 1 + (t/linT)*linMul + pow(t/powT, powExp)
  hp:   { linT: 60, linMul: 0.32, powT: 420, powExp: 2.2 },
  // 战斗等级经验表（index=等级，[0]占位）
  cxp:  [0, 120, 300, 650, 1200, 2200, 3800, 5800, 8200, 11000],
  // 系别阶梯羁绊数值（6 系 ×2 档）
  bonds: {
    undead:   { skelChance: 0.15, skelDur: 8, skelDurT3: 12, skelDmgMulT3: 1.5,
                skelDmg: 10, skelMax: 5, skelR: 8, skelSpd: 130, skelAtkR: 28 },
    infernal: { boomR: 36, boomDmg: 22, igniteDur: 2, igniteDps: 4 },
    storm:    { atkMul: 1.15, boltChance: 0.20, boltDmg: 14, boltR: 40 },
    frost:    { slowChance: 0.25, slowDur: 2, slowAmt: 0.4, dmgMul: 1.2 },
    holy:     { healMul: 1.3, shieldInterval: 10, shieldAmt: 12 },
    venom:    { dmgReduction: 0.15, spreadR: 70, spreadDur: 3 },
  },
  // —— P2.3 随从专属天赋树 ——
  // masteryBonus：同分支 3 连点（专精）→ 该随从 cMul ×(1+masteryBonus)
  // n：33 个新节点的关键数值（迁移的旧节点沿用原硬编码，不在此重复）
  // ult：11 只随从 × 3 分支的大招变体数值
  talents: {
    masteryBonus: 0.15,
    n: {
      // skeleton
      sk_reinforce: 1,    // +1 骷髅
      sk_charge: 0.20,    // 移速 +20%
      sk_warcryProb: 0.20, sk_warcryR: 30,   // 独立横扫：概率/范围
      // firesprite
      fs_concuss: 14,     // 火球小溅射半径
      fs_salvo: 1,        // +1 火球
      fs_ember: 0.50,     // 灼烧持续 +50%
      // hawk
      hk_overload: 1,     // +1 跳劈
      hk_static: 0.15,    // 闪电伤害 +15%
      hk_surge: 0.15,     // 攻速 +15%
      // turtle
      tt_iceage: 0.40,    // 冰蚀伤害 +40%
      tt_glacier: 0.25,   // 光环范围 +25%
      tt_ward: 0.10,      // 光环内减伤 10%
      // wolf
      wf_swift: 0.20,     // 突袭冷却 -20%
      wf_howl: 1,         // +1 影狼
      wf_alpha: 0.12,     // 每只影狼增伤 +12%
      // butterfly
      bf_sanc: 0.30,      // 治疗 +30%
      bf_aegis: 40,       // 护盾上限提升至 40
      bf_ray: 6,          // 圣光光环伤害/拍
      // orbitblade
      ob_tempest: 0.30,   // 外扩伤害 +30%
      ob_swift: 0.15,     // 转速 +15%
      ob_edge: 0.15,      // 飞剑伤害 +15%
      // golem
      gl_provoke: 0.25,   // 嘲讽范围 +25%
      gl_slam: 0.20,      // 震地伤害 +20%
      gl_crater: 2,       // 飞石 +2
      // frog
      fg_acid: 0.50,      // 毒池持续 +50%
      fg_spread: 0.15,    // 毒弹范围 +15%
      fg_swarm: 1,        // +1 毒弹
      // reaper
      rp_hex: 0.20,       // 印记增伤 +20%
      rp_curse: 6,        // 处决后自增伤持续 6 秒
      rp_curseMul: 1.2,   // 处决后自增伤倍率
      rp_reap: 0.15,      // 横扫伤害 +15%
      // queenbee
      qb_toxin: 0.30,     // 中毒伤害 +30%
      qb_toxicswarm: 0.50, // 中毒持续 +50%
      qb_hive: 0.20,      // 蜂兵速度 +20%
      // flameguard
      fg_wall: 0.30,      // 火墙长度 +30%
      fg_ember: 0.50,     // 火墙灼烧持续 +50%
      fg_provoke: 0.25,   // 嘲讽范围 +25%
      fg_wide: 0.25,      // 火墙更长 +25%
      fg_burn: 0.30,      // 火墙伤害 +30%
      fg_ward: 0.10,      // 火墙内减伤 10%
      fg_rampart: 0.50,   // 火墙持续 +50%
      fg_inferno: 0.40,   // 火墙伤害 +40%
      fg_bastion: 15,     // 火墙为玩家充能护盾 15
      // pyromancer
      py_rapid: 0.5,      // 引爆时间 -0.5s
      py_radius: 0.25,    // 爆炸半径 +25%
      py_spread: 0.30,    // 标记扩散范围
      py_multi: 1,        // 同时标记 +1
      py_power: 0.30,     // 爆炸伤害 +30%
      py_chain: 0.25,     // 连锁概率/范围
      py_frenzy: 0.30,    // 标记频率 +30%
      py_devastate: 0.50, // 爆炸伤害 +50%
      py_legion: 1,       // 连锁 +1
      // stormseer
      ss_link: 1,         // 连接 +1
      ss_voltage: 0.20,   // 激光伤害 +20%
      ss_paralyze: 0.15,  // 激光附带麻痹概率
      ss_wide: 0.25,      // 连接范围 +25%
      ss_overload: 0.30,  // 伤害 +30%
      ss_judge: 0.20,     // 激光末端落雷伤害 +20%
      ss_mesh: 1,         // 连接 +1
      ss_storm: 0.40,     // 伤害 +40%
      ss_doom: 0.15,      // 连接敌人受全队伤害 +15%
      // frostarcher
      fa_pierce: 1,       // 穿透 +1
      fa_chill: 0.50,     // 减速效果 +50%
      fa_aim: 0.15,       // 暴击率 +15%
      fa_multi: 1,        // 多射 +1
      fa_freeze: 1.0,     // 冻结持续 1 秒
      fa_power: 0.30,     // 伤害 +30%
      fa_rail: 2,         // 穿透 +2
      fa_glacier: 1,      // 冰锥留冰池
      fa_sniper: 0.30,    // 残血增伤 +30%
      // templar
      tp_provoke: 0.30,   // 嘲讽范围 +30%
      tp_thorn: 0.50,     // 反伤 +50%
      tp_smite: 6,        // 光环伤害 6/拍
      tp_hold: 0.50,      // 嘲讽持续 +50%
      tp_aegis: 0.20,     // 反伤触发率 +20%
      tp_judge: 0.30,     // 光环伤害 +30%
      tp_fortress: 0.50,  // 嘲讽范围 +50%
      tp_mirror: 2.0,     // 反伤翻倍
      tp_crusade: 0.50,   // 光环伤害 +50% 且附带眩晕
      // plaguewitch
      pw_corrode: 0.10,   // 腐蚀增伤 +10%
      pw_spread: 0.30,    // 腐蚀扩散范围
      pw_rot: 4,          // 腐蚀附带 DoT 4/s
      pw_deep: 0.15,      // 腐蚀增伤 +15%
      pw_epidemic: 0.25,  // 死亡扩散概率
      pw_decay: 0.50,     // DoT +50%
      pw_shatter: 0.20,   // 腐蚀增伤 +20%
      pw_pandemic: 0.30,  // 扩散范围 +30%
      pw_blight: 2.0,     // DoT 翻倍
      // bonearcher
      ba_feast: 0.20,     // 吞尸伤害 +20%
      ba_pierce: 1,       // 穿透 +1
      ba_rapid: 0.15,     // 攻速 +15%
      ba_hunger: 0.30,    // 吞尸范围 +30%
      ba_hunter: 0.15,    // 箭矢追踪力 +15%
      ba_twin: 1,         // 多射 +1
      ba_gluttony: 0.40,  // 吞尸伤害 +40%
      ba_railgun: 2,      // 穿透 +2
      ba_skeleton: 0.20,  // 箭矢击杀召唤临时骷髅概率
      // lightpriest（圣光祭司）
      lp_trail: 1.0,      // 轨迹记录时长 +1s
      lp_mine: 0.30,      // 地雷伤害 +30%
      lp_density: 0.25,   // 地雷密度 +25%
      lp_stun: 1.0,       // 地雷爆炸眩晕 1s
      lp_boom: 0.30,      // 爆炸范围 +30%
      lp_chain: 0.30,     // 连锁引爆范围 +30%
      lp_execute: 0.15,   // 残血裁决阈值 +15%
      // icegolem（冰晶傀儡）
      ig_range: 0.30,     // 锁链射程 +30%
      ig_freeze: 1.5,     // 冰封持续 +1.5s
      ig_pull: 1,         // 锁链可拉 +1 个敌人
      ig_shatter: 0.30,   // 碎裂伤害 +30%
      ig_mass: 0.25,      // 聚集范围 +25%
      ig_execute: 0.15,   // 处刑阈值 +15%
      // windsong（风灵歌者）
      ws_aura: 0.25,      // 光环范围 +25%
      ws_blade: 0.30,     // 风刃伤害 +30%
      ws_evade: 0.10,     // 闪避率 +10%
      ws_speed: 0.05,     // 移速加成额外 +5%
      ws_rapid: 0.20,     // 风刃频率 +20%
      ws_storm: 0.40,     // 风暴伤害 +40%
      // corruptbeast（腐化巨兽）
      cb_devour: 0.30,    // 吞噬速度 +30%
      cb_growth: 0.50,    // 吞噬加成 +50%
      cb_taunt: 0.30,     // 嘲讽范围 +30%
      cb_hp: 20,          // 每次吞噬 +HP
      cb_plague: 4,       // 毒雾持续 4s
      cb_colossus: 0.50,  // 毒雾伤害 +50%
      // deathcleric（亡灵牧师·隐藏）
      dc_heal: 0.30,      // 治疗量 +30%
      dc_link: 1,         // 连接数 +1
      dc_shield: 0.50,    // 护盾转化率 +50%
      dc_radius: 0.25,    // 治疗链范围 +25%
      dc_infuse: 0.20,    // 灌注攻速 +20%
      dc_ward: 15,        // 灌注者获得护盾 15
      // emberbound（焰缚之灵·隐藏）
      eb_aura: 0.25,      // 光环范围 +25%
      eb_atk: 0.05,       // 攻速加成额外 +5%
      eb_sac: 0.10,       // 献祭回报额外 +10%
      eb_burn: 6,         // 光环灼烧伤害 6/s
      eb_ward: 0.30,      // 焰甲反伤 +30%
      eb_ember: 0.40,     // 焰甲持续灼烧 +40%
    },
    ult: {
      skeleton:   { burst: { tmpMul: 1.5 }, legion: { count: 12 }, cleave: { chargeT: 6 } },
      firesprite: { boom: { boomR: 54 }, multi: { count: 20 }, burn: { dotDur: 5, poolDps: 6 } },
      hawk:       { chain: { chains: 5 }, amp: { dmg: 45 }, nova: { stun: 2.2 } },
      turtle:     { erode: { dmg: 40 }, wide: { freeze: 4 }, guard: { shield: 40 } },
      wolf:       { dash: { frenzy: 12 }, pack: { dmgMul: 1.5, dur: 8 }, bleed: { bleedDps: 6, bleedDur: 3 } },
      butterfly:  { heal: { shield: 90 }, guard: { iframes: 5 }, light: { stunR: 220, dmg: 20 } },
      orbitblade: { storm: { pulse: 2.4 }, spin: { blades: 24 }, blade: {} },
      golem:      { taunt: { stun: 3 }, slam: { dmgMul: 1.5 }, rock: { rocks: 6 } },
      frog:       { potent: { dmgMul: 1.5 }, spread: { pools: 11 }, twin: { dotDur: 6 } },
      reaper:     { reap: { thresh: 0.45 }, mark: { vulnT: 5 }, slash: { dmgMul: 2 } },
      queenbee:   { stun: { stunAlways: true }, venom: { poisonMul: 1.5 }, pierce: { count: 36 } },
      // —— P3.1 第一批新随从大招变体 ——
      flameguard: { wall: { wallR: 130, wallDur: 6, taunt: true }, burn: { poolDps: 10, poolDur: 5 }, fortress: { shield: 40 } },
      pyromancer: { mark: { count: 20 }, boom: { boomR: 60, dmgMul: 1.5 }, chain: { chainR: 80, chainDmg: 30 } },
      stormseer:  { web: { links: 8 }, surge: { dmg: 50 }, judge: { stun: 3, dmg: 35 } },
      frostarcher:{ pierce: { count: 24 }, frost: { freeze: 4 }, hunter: { count: 12, dmgMul: 2 } },
      templar:    { taunt: { dur: 5, tauntR: 320 }, reflect: { reflectMul: 3 }, judge: { dmg: 40, judgeR: 220 } },
      plaguewitch:{ corrode: { vuln: 0.5, dur: 8 }, plague: { spread: true }, rot: { dotDps: 12, dotDur: 5 } },
      bonearcher: { feast: { dmgBoost: 2.0 }, hunter: { count: 20, pierce: 99 }, legion: { skelCount: 8 } },
      // —— P3.1 第二批新随从大招变体 ——
      lightpriest:  { trail: { mineN: 24, boomR: 70, stun: 2 }, mine: { boomR: 60, dmgMul: 1.5 }, chain: { chainR: 100, executeThresh: 0.20 } },
      icegolem:     { pull: { pullR: 400, freeze: 4 }, freeze: { dmg: 50, freezeR: 200 }, execute: { thresh: 0.25, dmgMul: 3 } },
      windsong:     { blessing: { evade: 0.5, dur: 8 }, blade: { bladeN: 32, dmgMul: 2 }, storm: { stormR: 300, dmg: 40 } },
      corruptbeast: { devour: { devN: 30, heal: 80 }, taunt: { tauntR: 400, dur: 5 }, plague: { poolN: 8, dotDps: 15 } },
      deathcleric:  { chain: { heal: 120, shield: 60 }, shield: { shield: 100, dur: 6 }, infuse: { atkBoost: 0.50, dur: 10 } },
      emberbound:   { aura: { atkBoost: 0.30, dur: 10 }, sacrifice: { sacBoost: 0.50, heal: 60 }, ward: { wardDmg: 30, wardR: 200 } },
      // —— P2.5 Union 合体超随从大招（两 parent 大招连发）——
      union_deathguard:  { burst: {} },
      union_stormfire:   { burst: {} },
      union_glacialwall: { burst: {} },
      union_swarmhunt:   { burst: {} },
      union_lifedeath:   { burst: {} },
      union_holyblade:   { burst: {} },
    },
  },
  // —— P2.4 分支进化 B 形态数值 ——
  // 所有 B 形态的数值差异集中于此，禁止散落到 SUMMON_CLASSES 硬编码。
  evoB: {
    skeleton:   { countMul: 0.5, countFloor: 1, dmgMul: 2.5, sizeMul: 1.8, knockback: 120 },
    firesprite: { noBoom: true, poolDps: 6, poolR: 22, poolDur: 3, burnMul: 2.0 },
    hawk:       { chainMul: 0.5, chainFloor: 2, dmgMul: 2.0, markT: 5 },
    turtle:     { radiusMul: 0.65, pDmgReduce: 0.50, thornMul: 2.0 },
    wolf:       { countFixed: 1, sizeMul: 1.6, dmgMul: 3.0, dashCdMul: 0.5, noTrail: false },
    butterfly:  { healMul: 0.5, boltR: 200, boltDmg: 14, boltInterval: 3, stunR: 120 },
    orbitblade: { countMul: 0.5, countFloor: 2, sizeMul: 1.5, waveInterval: 2.5, waveDmgMul: 1.2 },
    golem:      { sizeMul: 1.3, spdMul: 0.45, tauntMul: 1.8, shieldInterval: 5, shieldAmt: 15, noSlam: false },
    frog:       { poolMul: 0.5, poolFloor: 1, dmgMul: 3.0, executeThresh: 0.15 },
    reaper:     { threshMul: 0.6, markExplosionR: 50, markExplosionDmg: 25 },
    queenbee:   { beeMul: 0.5, beeFloor: 1, pierce: 3, spdMul: 2.0, stunAlways: true },
    // —— P3.1 第一批新随从 B 形态数值 ——
    flameguard: { movingWall: true, wallR: 52, wallDps: 8, wallDur: 5, dmgMul: 1.5 },
    pyromancer: { chainR: 64, chainDmg: 20, markSpread: true, dmgMul: 1.3 },
    stormseer:  { linkMul: 0.5, linkFloor: 2, dmgMul: 2.0, stun: true, stunDur: 1.0 },
    frostarcher:{ singleShot: true, pierce: 99, dmgMul: 2.5, freeze: true, freezeDur: 1.5 },
    templar:    { judgeR: 64, judgeDmg: 8, judgeInterval: 0.5, tauntMul: 1.3 },
    plaguewitch:{ rotDps: 6, rotDur: 3, corrodeMul: 1.5 },
    bonearcher: { pierce: 3, home: true, dmgMul: 1.8, feastMul: 2.0 },
    // —— P3.1 第二批新随从 B 形态数值 ——
    lightpriest:  { chainR: 80, chainDmg: 25, executeThresh: 0.20, dmgMul: 1.3 },
    icegolem:     { executeThresh: 0.25, executeDmg: 50, dmgMul: 1.5 },
    windsong:     { stormR: 90, stormDps: 8, evadeMul: 0.05, dmgMul: 1.4 },
    corruptbeast: { plagueDps: 8, plagueDur: 4, plagueR: 50, growthNoCap: true, dmgMul: 1.3 },
    deathcleric:  { infuseAtk: 0.20, infuseShield: 15, dmgMul: 1.2 },
    emberbound:   { wardDmg: 12, wardR: 60, burnDps: 6, dmgMul: 1.3 },
  },
  // —— P2.7 随从 AI 三档指令 ——
  // searchMul：索敌半径乘数；followMul：跟随距离乘数；turtleAuraMul：冰龟护卫档光环加成
  stance: {
    aggressive: { searchMul: 1.6, followMul: 1.5, label: '前锋', icon: '⚔' },
    follow:     { searchMul: 1.0, followMul: 1.0, label: '跟随', icon: '➤' },
    guard:      { searchMul: 0.5, followMul: 0.4, turtleAuraMul: 1.2, label: '护卫', icon: '🛡' },
  },
  // —— P2.7 新增法术数值 ——
  spells: {
    swap:     { dist: 999, iframes: 1.0 },
    taunt:    { radius: 280, duration: 3 },
    detonate: { hpCostPct: 0.10, dmgMul: 2.5 },
  },
  // —— P2.6 献祭机制 ——
  sacrifice: {
    burstDmgMul: 1.4,    // b 档：全队伤害 +40%
    burstAtkMul: 1.4,    // b 档：全队攻速 +40%
    burstDur: 20,        // b 档：持续秒数
    slotDmgPct: 0.03,    // c 档：每级 3% 永久伤害
    pillarT: 1.2,        // 告别光柱持续
    flashT: 0.5,         // 全屏柔光
  },
  // —— P2.8 数量 vs 质量取舍轴 ——
  tradeoff: {
    legionDmgPenalty: 0.10,   // 军团之路：全队伤害 -10%
    eliteDmgBonus: 0.25,      // 精锐之路：在场随从 +25% 伤害
    eliteMinSlots: 4,         // 精锐之路：最少 4 槽
    soloSizeMul: 1.5,         // 独宠之路：体型 +50%
    soloDmgMul: 2.2,          // 独宠之路：伤害 ×2.2
    soloAtkBonus: 0.30,       // 独宠之路：攻速 +30%
  },
  // —— P3.1b 新增被动数值 ——
  passives: {
    crit:   { chancePerLvl: 0.08, dmgMul: 2.0 },     // 暴击率 +8%/级，暴击 ×2
    cdr:    { cdRedPerLvl: 0.08, cdMin: 0.35 },      // 冷却 -8%/级，最低 65% 原冷却
    scount: { addPerLvl: 1 },                        // 数量 +1/级
    area:   { mulPerLvl: 0.10 },                     // 范围 +10%/级
    curse:  { eliteDmgPerLvl: 0.05 },                // 精英受伤 +5%/级（占位）
    reviva: { reviveHpPct: 0.30, maxCharges: 1 },    // 复活 30% 血量，1 次
    armor:  { drPerLvl: 0.06, drMax: 0.50 },         // 减伤 6%/级，上限 50%
    greed:  { goldPerLvl: 0.20 },                    // 金币 +20%/级
    swarm:  { dmgPerLvl: 0.05, atkPerLvl: 0.05 },    // 召唤伤害/攻速各 +5%/级
  },
  // —— P2.10 稀有度运气轴 ——
  // G.luck 越高，稀有及以上概率越高；common 权重随 luck 递减
  rarityLuck: { commonDec: 1.5, rareInc: 1.0, epicInc: 0.45, legendaryInc: 0.15 },
  // —— P2.10 升级加权：升级类选项权重倍率 ——
  upgradeWeight: { bias: 1.5 },   // 已持有项升级（sup/pup/evolve）权重 ×1.5
  // —— P2.10 全满级供给：金币数额提升倍率 ——
  supplyGoldBoost: 2.0,
  // —— P2.5 Union 合体机制 ——
  // FEATURES.union=false 时合体符不掉落、不触发；超随从占 1 槽、腾出 1 空位
  union: {
    powerMul: 1.3,          // 超随从数值倍率（伤害/治疗 ×1.3）
    bossDropChance: 0.35,   // 普通 Boss 掉落合体符概率
    eliteDropChance: 0.04,  // 精英小概率掉落
    requireEvolved: true,   // 配对双方必须已进化
  },
  // —— P4 局内节奏与压力曲线重铸 ——
  p4: {
    // P4.0 诅咒档（0-5 级）
    curse: {
      maxLevel: 5,              // 最高可选等级
      spawnMulPerLvl: 0.20,     // 每级刷怪率 +20%（复用 G.curse 通道）
      hpMulPerLvl: 0.15,        // 每级敌人 HP +15%
      xpMulPerLvl: 0.15,        // 每级 XP +15%
      goldMulPerLvl: 0.15,      // 每级金币 +15%
      eliteAffixBonus: { 3: 1, 5: 1 }, // 3 级/5 级各 +1 精英词缀
    },
    // P4.1 死神机制
    reaper: {
      firstSpawnOffset: 30,     // 胜利后 30 秒生成首只死神（即 15:30）
      spawnInterval: 30,        // 每 30 秒再生成一只
      speedMul: 1.4,            // 追击移速 = 玩家移速 ×1.4
      r: 14,                    // 碰撞半径
      maxAlive: 8,              // 同屏死神上限
    },
    // P4.2 Hyper 档
    hyper: {
      enemySpdMul: 1.20,        // 敌人移速 +20%
      spawnMul: 1.40,           // 刷怪率 +40%
      goldMul: 1.50,            // 金币 +50%
      xpMul: 1.50,              // XP +50%
    },
    // P4.3 深渊档
    abyss: {
      duration: 1800,           // 30 分钟
      bossTime: 1680,           // 28:00 Boss 出现
      reaperOffset: 30,         // 30:00 后 30 秒起刷死神（30:30）
      chestCount: 3,            // 远古宝匣数量
      chestMinDist: 1500,       // 宝匣距玩家最小距离
      chestMaxDist: 2500,       // 宝匣距玩家最大距离
    },
    // P4.4 Boss 战升级
    boss: {
      phase2HpPct: 0.66,        // 66% 血量转阶段 2
      phase3HpPct: 0.33,        // 33% 血量转阶段 3
      phaseInvulnT: 1.0,        // 转阶段无敌时间（秒）
      phaseFlashT: 0.4,         // 全屏警示闪光持续
      phaseAddsCount: 10,       // 转阶段召唤小怪数量
      evoChestDropChance: 1.0,  // Boss 击杀必掉进化宝箱
      evoChestTokenChance: 0.30, // 进化宝箱额外掉 union_token 概率
    },
    // P4.5 敌人护甲轴
    armor: {
      startTime: 600,           // 10 分钟后新刷敌人开始有护甲
      perMin: 0.02,             // 每分钟护甲 +2%
      cap: 0.35,                // 护甲上限 35%
      corrodeReduction: 0.50,   // 腐蚀效果削减护甲 50%
    },
  },
  // —— P5 长线元系统（金蛋 / 突破 / 无尽深化）——
  p5: {
    // P5.1 金蛋：每轴每颗 +微量，无上限；数值集中于此
    egg: {
      dropChance: 0.25,          // 无尽周期 Boss 击杀掉金蛋概率
      merchantPrice: 300,        // 商人天价出售 1 颗
      axes: {
        hp:     { per: 3,    name: '生命',   desc: '生命上限 +3',         icon: 'heart' },
        spd:    { per: 0.02, name: '移速',   desc: '移动速度 +2%',        icon: 'icon_boots' },
        cdr:    { per: 0.01, name: '冷却',   desc: '法术冷却 -1%',        icon: 'icon_drum' },
        pickup: { per: 0.04, name: '拾取',   desc: '拾取范围 +4%',        icon: 'icon_magnet' },
        armor:  { per: 0.01, name: '护甲',   desc: '伤害减免 +1%',        icon: 'icon_amulet' },
        crit:   { per: 0.01, name: '暴击',   desc: '暴击率 +1%',          icon: 'icon_banner' },
      },
    },
    // P5.2 Limit Break（随从突破）
    lb: {
      unlockKills: 1000,         // 累计 1000 击杀解锁
      decay: 0.95,               // 第 N 层效果 ×0.95^N（防膨胀）
      milestoneInterval: 5,      // 每 5 层 1 次机制强化
      breakWeight: 12,           // 突破卡在升级池中的权重（满级随从出突破卡的偏向由此实现）
    },
    // P5.3 无尽模式深化
    mutation: {
      pickThreshold: 5,          // 累计 5 个因子后，第 6 个起三选一
      recordTopN: 20,            // 排行榜保留条数
    },
  },
  // —— P3.2/P3.3 个体资质 + 晋升 + 觉醒 ——
  p3: {
    // 资质 → 成长曲线乘子：apt(dim) = aptBase + 资质值 / aptDiv
    //   40→0.96、95→1.18；影响成长曲线而非绝对值
    apt: { base: 0.8, div: 250 },
    // luck 资质折算：在场随从 luck 资质均值 × luckScale 折算进 G.luck（+0~5）
    luck: { scale: 0.05, max: 5 },
    // 晋升等级 1-10
    promo: {
      perLvlMul: 0.015,     // 每级全属性 +1.5%（dmg/hp 通用乘子），10 级满 +15%
      maxLvl: 10,
      surviveBonus: 50,     // 存活完局 +50 晋升经验
      vanguardTank: 30,     // 前锋类每局承伤代理 +30 晋升经验
    },
    // 觉醒词条
    awaken: {
      maxCount: 5,          // 最多觉醒 5 次
      rerollCost: 200,      // 三选一重选花费
      echoDur: 3,           // aw_echo：大招后攻速加成持续秒数
      echoAtkBonus: 0.20,   // aw_echo：攻速 +20%
      manaChance: 0.15,     // aw_mana：击杀回能概率
      manaCdRed: 1,         // aw_mana：法术冷却 -1s
      startClvl: 2,         // aw_start：开局直接 2 级
      guardDur: 5,          // aw_guard：玩家受击后伤害加成持续秒数
      guardDmgBonus: 0.25,  // aw_guard：伤害 +25%
      goldChance: 0.05,     // aw_gold：击杀掉金币概率
      swiftSpdBonus: 0.15,  // aw_swift：护卫/跟随档移速 +15%
      rageAtkBonus: 0.30,   // aw_rage：玩家 HP<30% 时攻速 +30%
      rageHpThresh: 0.30,   // aw_rage：触发血线
      healChance: 0.10,     // aw_heal：击杀回血概率
      healAmt: 1,           // aw_heal：玩家回 1 HP
      critBonus: 0.08,      // aw_crit：该随从暴击率 +8%
      areaBonus: 0.12,      // aw_area：范围类效果 +12%
      ultCd: 3,             // aw_ult：大招充能 +1 的冷却秒数
      bondBonus: 0.10,      // aw_bond：同系≥2只时效果 +10%
    },
  },
};

// ===================== 战斗等级（局内成长，类似道士宝宝） =====================
// 召唤物靠伤害/击杀获取经验（全队按比例共享），1~10 级，3/5/7 级二选一解锁专属技能
const CLVL_MAX = 10;
function cxpNeed(lvl) {
  return BALANCE.cxp[lvl] || 99999;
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
  // —— P3.1 第一批新随从大招 ——
  flameguard: { name: '烈焰长城', desc: '升起环绕玩家的巨型火墙，灼烧一切穿行者' },
  pyromancer: { name: '爆炎天罚', desc: '标记全屏敌人并同步引爆' },
  stormseer:  { name: '雷网天罗', desc: '在所有敌人间织出毁灭激光网' },
  frostarcher:{ name: '凛冬风暴', desc: '向四面八方射出穿透冰锥风暴' },
  templar:    { name: '圣光审判', desc: '嘲讽全屏敌人并爆发圣光审判' },
  plaguewitch:{ name: '疫病降临', desc: '腐蚀全屏敌人，护甲崩溃' },
  bonearcher: { name: '亡灵大军', desc: '吞食全场尸体并射出骨箭洪流' },
  // —— P3.1 第二批新随从大招 ——
  lightpriest:  { name: '圣光轨迹', desc: '在玩家走过的全屏路径上铺满圣光地雷并连锁引爆' },
  icegolem:     { name: '绝对冰牢', desc: '锁链拉拢全屏敌人至中心，冰封后碎裂处决' },
  windsong:     { name: '风暴圣歌', desc: '全队闪避飙升，释放全屏风暴风刃绞杀' },
  corruptbeast: { name: '吞噬万物', desc: '吞噬全场尸体巨量成长，毒雾覆盖大地' },
  deathcleric:  { name: '亡灵链疗', desc: '全队治疗链满溢护盾，灌注亡灵狂暴' },
  emberbound:   { name: '焰魂献祭', desc: '全队攻速飙升，焰甲反弹灼烧一切来犯' },
  // —— P2.5 Union 合体超随从大招（两 parent 大招连发）——
  union_deathguard:  { name: '亡灵终焉', desc: '骸骨军团冲锋 + 死神收割连发' },
  union_stormfire:   { name: '雷火灭世', desc: '焚天火雨 + 雷神之怒交织' },
  union_glacialwall: { name: '冰岩崩天', desc: '绝对零度 + 天崩地裂共振' },
  union_swarmhunt:   { name: '围猎终局', desc: '狼魂狂猎 + 蜂群末日齐发' },
  union_lifedeath:   { name: '轮回终焉', desc: '毒海漫灌 + 神圣庇护共生' },
  union_holyblade:   { name: '圣剑天诛', desc: '万剑归宗 + 圣光审判齐发' },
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

// ===================== 随从专属天赋树（P2.3）=====================
// 每只随从一棵 3 分支 × 3 层小树；战斗等级 3/5/7 各解锁一层，每层三选一。
//   branches：3 个玩法流派，各有 id / 名称 / 一句话定位 / 固定颜色
//   3 / 5 / 7：该层三个选项（顺序对应 branches[0..2]），每项 = { branch, id, name, desc }
// 现有 COMBAT_SKILLS 的 6 个技能（每随从 3 档×2 选项）全部迁移进树，id/效果不改，
//   SUMMON_CLASSES 里的 has('xx') 调用点零改动；每随从再补 3 个新节点填满 9 格。
// FEATURES.talentTree=false 时走旧 COMBAT_SKILLS 二选一逻辑（保留旧数据与旧代码路径）。
const TALENT_TREES = {
  skeleton: {
    branches: [
      { id: 'burst',  name: '重击流', tagline: '单体爆发，击晕暴击巨大化', color: '#ff5a3a' },
      { id: 'legion', name: '军团流', tagline: '数量压制，投掷增援亡者唤醒', color: '#7ec850' },
      { id: 'cleave', name: '横扫流', tagline: '范围横扫，冲锋劈砍群体', color: '#6ea8ff' },
    ],
    3: [
      { branch: 'burst',  id: 'sk_stun',   name: '碎骨重击', desc: '攻击有 20% 概率击晕敌人' },
      { branch: 'legion', id: 'sk_bone',   name: '白骨投掷', desc: '每个骷髅定期投掷骨刀远程攻击' },
      { branch: 'cleave', id: 'sk_charge', name: '碎骨冲锋', desc: '移动速度 +20%，更快接敌' },
    ],
    5: [
      { branch: 'burst',  id: 'sk_crit',       name: '白骨利刃', desc: '20% 概率造成 2 倍暴击' },
      { branch: 'legion', id: 'sk_reinforce',  name: '骨潮增援', desc: '骷髅兵数量 +1' },
      { branch: 'cleave', id: 'sk_cleave',     name: '横扫劈砍', desc: '攻击 15% 概率劈出范围伤害' },
    ],
    7: [
      { branch: 'burst',  id: 'sk_giant',  name: '骸骨巨兵', desc: '骷髅巨大化，伤害大幅提升' },
      { branch: 'legion', id: 'sk_revive', name: '亡者唤醒', desc: '击杀时 25% 概率唤起临时骷髅' },
      { branch: 'cleave', id: 'sk_warcry', name: '战吼横扫', desc: '攻击 20% 概率劈出大范围伤害' },
    ],
  },
  firesprite: {
    branches: [
      { id: 'boom',  name: '爆裂流', tagline: '火球爆炸，范围溅射', color: '#ff5a2a' },
      { id: 'multi', name: '多弹流', tagline: '数量压制，多发覆盖', color: '#ffa84a' },
      { id: 'burn',  name: '灼烧流', tagline: '持续灼烧，DoT 消耗', color: '#ff8c4a' },
    ],
    3: [
      { branch: 'boom',  id: 'fs_concuss', name: '爆裂溅射', desc: '火球命中小范围溅射' },
      { branch: 'multi', id: 'fs_rapid',   name: '速射', desc: '攻击速度 +18%' },
      { branch: 'burn',  id: 'fs_burn',    name: '引燃', desc: '火球点燃敌人持续灼烧' },
    ],
    5: [
      { branch: 'boom',  id: 'fs_boom',  name: '爆裂火球', desc: '火球命中后爆炸' },
      { branch: 'multi', id: 'fs_twin',  name: '双联火球', desc: '每次发射 2 颗火球' },
      { branch: 'burn',  id: 'fs_ember', name: '余烬灼烧', desc: '火球附带灼烧，持续 +50%' },
    ],
    7: [
      { branch: 'boom',  id: 'fs_rain',  name: '流星火雨', desc: '每 9 秒火雨轰炸多个敌人' },
      { branch: 'multi', id: 'fs_salvo', name: '连珠火球', desc: '每次发射额外 1 颗火球' },
      { branch: 'burn',  id: 'fs_soul',  name: '烈焰之魂', desc: '灼烧伤害翻倍，火球伤害 +20%' },
    ],
  },
  hawk: {
    branches: [
      { id: 'chain', name: '连锁流', tagline: '跳劈连射，末端落雷', color: '#6ea8ff' },
      { id: 'amp',   name: '增压流', tagline: '烙印超导，增伤收割', color: '#b08aff' },
      { id: 'nova',  name: '新星流', tagline: '范围麻痹，电环爆发', color: '#ffe94a' },
    ],
    3: [
      { branch: 'chain', id: 'hk_chain',  name: '增压电弧', desc: '闪电链 +1 跳劈目标' },
      { branch: 'amp',   id: 'hk_mark',   name: '静电烙印', desc: '被闪电击中的敌人受到伤害 +15%' },
      { branch: 'nova',  id: 'hk_static', name: '静电充能', desc: '闪电链伤害 +15%' },
    ],
    5: [
      { branch: 'chain', id: 'hk_double', name: '连环雷暴', desc: '25% 概率追加一轮闪电链' },
      { branch: 'amp',   id: 'hk_super',  name: '超导', desc: '对冰冻/眩晕的敌人伤害 ×1.5' },
      { branch: 'nova',  id: 'hk_surge',  name: '电涌加速', desc: '攻击速度 +15%' },
    ],
    7: [
      { branch: 'chain', id: 'hk_overload', name: '超载电弧', desc: '闪电链 +1 跳劈目标' },
      { branch: 'amp',   id: 'hk_judge',    name: '天罚落雷', desc: '闪电链末端轰下范围落雷' },
      { branch: 'nova',  id: 'hk_nova',     name: '雷霆新星', desc: '每 8 秒释放麻痹电环' },
    ],
  },
  turtle: {
    branches: [
      { id: 'erode', name: '冰蚀流', tagline: '光环持续冰蚀伤害', color: '#6ee7ff' },
      { id: 'wide',  name: '扩域流', tagline: '光环扩大减速增强', color: '#6ea8ff' },
      { id: 'guard', name: '守护流', tagline: '减伤反甲冰霜庇护', color: '#bfe6ff' },
    ],
    3: [
      { branch: 'erode', id: 'tt_erode', name: '寒气侵蚀', desc: '光环内敌人持续受到冰蚀伤害' },
      { branch: 'wide',  id: 'tt_wide',  name: '寒域扩张', desc: '光环范围 +20%' },
      { branch: 'guard', id: 'tt_ward',  name: '冰霜护佑', desc: '光环内你受到的伤害 -10%' },
    ],
    5: [
      { branch: 'erode', id: 'tt_iceage', name: '冰河时代', desc: '光环冰蚀伤害 +40%' },
      { branch: 'wide',  id: 'tt_deep',   name: '深寒', desc: '光环减速效果大幅增强' },
      { branch: 'guard', id: 'tt_guard',  name: '冰霜庇护', desc: '你在光环内受到的伤害 -15%' },
    ],
    7: [
      { branch: 'erode', id: 'tt_nova',   name: '极寒新星', desc: '每 10 秒冻结光环内敌人' },
      { branch: 'wide',  id: 'tt_glacier', name: '冰川扩张', desc: '光环范围 +25%' },
      { branch: 'guard', id: 'tt_thorns', name: '冰棘反甲', desc: '光环内敌人攻击你时被冰刺反伤' },
    ],
  },
  wolf: {
    branches: [
      { id: 'dash',  name: '突袭流', tagline: '连击收割，嗜血狂怒', color: '#b08aff' },
      { id: 'pack',  name: '群狼流', tagline: '数量增伤，头狼威压', color: '#ff5a3a' },
      { id: 'bleed', name: '撕裂流', tagline: '流血 DoT，残血猎杀', color: '#d8b0ff' },
    ],
    3: [
      { branch: 'dash',  id: 'wf_swift', name: '迅捷突袭', desc: '突袭冷却 -20%' },
      { branch: 'pack',  id: 'wf_pack',  name: '群狼战术', desc: '每只在场影狼提供 +6% 伤害' },
      { branch: 'bleed', id: 'wf_hunt',  name: '猎杀本能', desc: '对残血敌人伤害翻倍' },
    ],
    5: [
      { branch: 'dash',  id: 'wf_chain', name: '连环突袭', desc: '突袭击杀后立即再次突袭' },
      { branch: 'pack',  id: 'wf_howl',  name: '狼嚎召唤', desc: '影狼数量 +1' },
      { branch: 'bleed', id: 'wf_bleed', name: '撕裂利爪', desc: '突袭命中造成流血' },
    ],
    7: [
      { branch: 'dash',  id: 'wf_rage',    name: '嗜血狂怒', desc: '突袭击杀回复你生命并进入狂怒' },
      { branch: 'pack',  id: 'wf_alpha',   name: '头狼威压', desc: '每只影狼再增伤 +12%' },
      { branch: 'bleed', id: 'wf_phantom', name: '月影爪击', desc: '突袭结束时爆发范围爪击' },
    ],
  },
  butterfly: {
    branches: [
      { id: 'heal',  name: '治愈流', tagline: '治疗增益，鼓舞全队', color: '#7dff9a' },
      { id: 'guard', name: '守护流', tagline: '护盾庇护，挡下致命', color: '#6ea8ff' },
      { id: 'light', name: '圣光流', tagline: '圣光攻击，眩晕弹幕', color: '#fff6cf' },
    ],
    3: [
      { branch: 'heal',  id: 'bf_heal',   name: '治愈强化', desc: '治疗效果 +40%' },
      { branch: 'guard', id: 'bf_shield', name: '圣光护盾', desc: '溢出治疗转化为护盾' },
      { branch: 'light', id: 'bf_ray',    name: '圣光光环', desc: '周期性灼伤周围敌人' },
    ],
    5: [
      { branch: 'heal',  id: 'bf_inspire', name: '鼓舞光环', desc: '全体随从攻速光环额外 +8%' },
      { branch: 'guard', id: 'bf_aegis',   name: '神盾守护', desc: '护盾上限提升，转化效率增强' },
      { branch: 'light', id: 'bf_flash',   name: '圣光闪耀', desc: '每 7 秒眩晕周围敌人' },
    ],
    7: [
      { branch: 'heal',  id: 'bf_sanc',  name: '圣域加持', desc: '治疗效果 +30%' },
      { branch: 'guard', id: 'bf_guard', name: '天使守护', desc: '每 30 秒挡下一次致命伤' },
      { branch: 'light', id: 'bf_bolt',  name: '圣光弹幕', desc: '每 6 秒发射 3 枚追踪圣光弹' },
    ],
  },
  orbitblade: {
    branches: [
      { id: 'storm', name: '风暴流', tagline: '外扩绞杀，剑气外放', color: '#bfe6ff' },
      { id: 'spin',  name: '旋速流', tagline: '转速飞剑，定身数量', color: '#6ea8ff' },
      { id: 'blade', name: '剑气流', tagline: '锋锐流血，双环剑阵', color: '#d8b0ff' },
    ],
    3: [
      { branch: 'storm', id: 'ob_storm', name: '剑刃风暴', desc: '每 7 秒飞剑短暂外扩绞杀' },
      { branch: 'spin',  id: 'ob_spin',  name: '加速旋转', desc: '飞剑转速 +25%' },
      { branch: 'blade', id: 'ob_edge',  name: '锋锐剑刃', desc: '飞剑伤害 +15%' },
    ],
    5: [
      { branch: 'storm', id: 'ob_wave',  name: '剑气外放', desc: '飞剑命中有概率射出剑气' },
      { branch: 'spin',  id: 'ob_swift', name: '疾旋', desc: '飞剑转速 +15%' },
      { branch: 'blade', id: 'ob_bleed', name: '裂伤', desc: '飞剑命中可造成流血' },
    ],
    7: [
      { branch: 'storm', id: 'ob_tempest', name: '暴风绞杀', desc: '外扩绞杀伤害 +30%' },
      { branch: 'spin',  id: 'ob_five',    name: '御剑天势', desc: '+1 飞剑，命中可定身敌人' },
      { branch: 'blade', id: 'ob_dual',    name: '双环剑阵', desc: '外圈追加 2 把远轨飞剑' },
    ],
  },
  golem: {
    branches: [
      { id: 'taunt', name: '嘲讽流', tagline: '嘲讽控制，护盾充能', color: '#a0a0b0' },
      { id: 'slam',  name: '震地流', tagline: '震地余震，地裂蔓延', color: '#d8a060' },
      { id: 'rock',  name: '岩爆流', tagline: '破绽飞石，弹坑迸射', color: '#ff7030' },
    ],
    3: [
      { branch: 'taunt', id: 'gl_taunt', name: '坚岩威慑', desc: '嘲讽范围 +30%' },
      { branch: 'slam',  id: 'gl_slam',  name: '重震', desc: '震地伤害 +20%' },
      { branch: 'rock',  id: 'gl_vuln',  name: '破绽打击', desc: '被嘲讽的敌人受到伤害 +15%' },
    ],
    5: [
      { branch: 'taunt', id: 'gl_provoke', name: '威慑扩张', desc: '嘲讽范围 +25%' },
      { branch: 'slam',  id: 'gl_after',   name: '余震', desc: '震地后追加一次二段震击' },
      { branch: 'rock',  id: 'gl_rock',    name: '飞石四溅', desc: '震地迸出飞石射击敌人' },
    ],
    7: [
      { branch: 'taunt', id: 'gl_shield',  name: '不动如山', desc: '震地范围更大并为你充能护盾' },
      { branch: 'slam',  id: 'gl_fissure', name: '地裂', desc: '震地留下减速灼伤的裂地带' },
      { branch: 'rock',  id: 'gl_crater',  name: '弹坑飞石', desc: '飞石数量 +2，伤害提升' },
    ],
  },
  frog: {
    branches: [
      { id: 'potent', name: '浓毒流', tagline: '毒池伤害，剧毒处决', color: '#7ec850' },
      { id: 'spread', name: '蔓延流', tagline: '毒池扩散，减速蛙跳', color: '#9be84a' },
      { id: 'twin',   name: '双腺流', tagline: '双弹覆盖，数量压制', color: '#5ab83a' },
    ],
    3: [
      { branch: 'potent', id: 'fg_potent', name: '浓缩毒素', desc: '毒池伤害 +30%' },
      { branch: 'spread', id: 'fg_splash', name: '毒液飞溅', desc: '中毒敌人死亡时炸出毒池' },
      { branch: 'twin',   id: 'fg_spread', name: '扩散毒弹', desc: '毒弹命中范围 +15%' },
    ],
    5: [
      { branch: 'potent', id: 'fg_acid',  name: '酸蚀', desc: '毒池持续时间 +50%' },
      { branch: 'spread', id: 'fg_sticky', name: '黏稠毒液', desc: '毒池使敌人减速' },
      { branch: 'twin',   id: 'fg_twin',  name: '双毒腺', desc: '每次吐出 2 颗毒弹' },
    ],
    7: [
      { branch: 'potent', id: 'fg_execute', name: '剧毒蔓延', desc: '中毒的残血敌人直接毒发身亡' },
      { branch: 'spread', id: 'fg_leap',    name: '毒王蛙跳', desc: '每 8 秒跃入敌群炸出大毒池' },
      { branch: 'twin',   id: 'fg_swarm',   name: '毒弹群射', desc: '每次吐出额外 1 颗毒弹' },
    ],
  },
  reaper: {
    branches: [
      { id: 'reap',  name: '收割流', tagline: '处决收割，灵魂虹吸', color: '#b9a8e8' },
      { id: 'mark',  name: '印记流', tagline: '死神印记，诅咒增伤', color: '#d8b0ff' },
      { id: 'slash', name: '连斩流', tagline: '横扫连斩，灵魂风暴', color: '#9f8ad8' },
    ],
    3: [
      { branch: 'reap',  id: 'rp_siphon', name: '灵魂虹吸', desc: '处决敌人时为你回复生命' },
      { branch: 'mark',  id: 'rp_mark',   name: '死神印记', desc: '横扫使敌人受到伤害 +15%' },
      { branch: 'slash', id: 'rp_reap',   name: '收割利刃', desc: '横扫伤害 +15%' },
    ],
    5: [
      { branch: 'reap',  id: 'rp_whisper', name: '死神低语', desc: '处决线提升，横扫更广' },
      { branch: 'mark',  id: 'rp_hex',     name: '印记加深', desc: '印记敌人受镰灵伤害 +20%' },
      { branch: 'slash', id: 'rp_double',  name: '二连斩', desc: '每次横扫追加一刀半伤' },
    ],
    7: [
      { branch: 'reap',  id: 'rp_doom',  name: '死亡宣告', desc: '每 12 秒收割至多 3 个残血敌人' },
      { branch: 'mark',  id: 'rp_curse', name: '灵魂诅咒', desc: '处决后镰灵伤害 +20%，持续 6 秒' },
      { branch: 'slash', id: 'rp_storm', name: '灵魂风暴', desc: '每处决 5 个敌人爆发镰刃风暴' },
    ],
  },
  queenbee: {
    branches: [
      { id: 'stun',   name: '麻痹流', tagline: '麻痹控制，铺场爆发', color: '#ffd23f' },
      { id: 'venom',  name: '淬毒流', tagline: '剧毒蜂针，持续中毒', color: '#7ec850' },
      { id: 'pierce', name: '穿透流', tagline: '蜂兵穿透，速度卫队', color: '#ffa84a' },
    ],
    3: [
      { branch: 'stun',   id: 'qb_stun',   name: '麻痹蜂毒', desc: '蜂针可麻痹敌人' },
      { branch: 'venom',  id: 'qb_venom',  name: '淬毒蜂针', desc: '蜂针附带中毒' },
      { branch: 'pierce', id: 'qb_hive',   name: '蜂群提速', desc: '蜂兵速度 +20%' },
    ],
    5: [
      { branch: 'stun',   id: 'qb_extra',  name: '一窝蜂', desc: '每波 +1 只蜂兵' },
      { branch: 'venom',  id: 'qb_toxin',  name: '剧毒腺体', desc: '蜂针中毒伤害 +30%' },
      { branch: 'pierce', id: 'qb_pierce', name: '穿刺蜂针', desc: '蜂兵可穿透 1 个敌人' },
    ],
    7: [
      { branch: 'stun',   id: 'qb_burst',       name: '蜂群狂怒', desc: '每 10 秒爆发 10 只蜂兵' },
      { branch: 'venom',  id: 'qb_toxicswarm',  name: '毒蜂群', desc: '蜂针中毒持续 +50%' },
      { branch: 'pierce', id: 'qb_guard',       name: '蜂巢卫队', desc: '3 只护卫蜂环绕你撞击敌人' },
    ],
  },
  // —— P3.1 第一批新随从天赋树 ——
  flameguard: {
    branches: [
      { id: 'wall',     name: '召墙流', tagline: '火墙更长，灼烧更久', color: '#ff5a2a' },
      { id: 'burn',     name: '灼烧流', tagline: '火墙伤害，持续消耗', color: '#ff8c4a' },
      { id: 'fortress', name: '堡垒流', tagline: '嘲讽控制，护盾充能', color: '#d8a060' },
    ],
    3: [
      { branch: 'wall',     id: 'fg_wall',    name: '延展火墙', desc: '火墙长度 +30%' },
      { branch: 'burn',     id: 'fg_ember',   name: '余烬灼烧', desc: '火墙灼烧持续 +50%' },
      { branch: 'fortress', id: 'fg_provoke', name: '焰盾威慑', desc: '嘲讽范围 +25%' },
    ],
    5: [
      { branch: 'wall',     id: 'fg_wide',  name: '长城', desc: '火墙长度再 +25%' },
      { branch: 'burn',     id: 'fg_burn',  name: '烈焰', desc: '火墙灼烧伤害 +30%' },
      { branch: 'fortress', id: 'fg_ward',  name: '焰盾庇护', desc: '火墙内你受到的伤害 -10%' },
    ],
    7: [
      { branch: 'wall',     id: 'fg_rampart', name: '永燃壁垒', desc: '火墙持续时间 +50%' },
      { branch: 'burn',     id: 'fg_inferno', name: '炼狱', desc: '火墙灼烧伤害 +40%' },
      { branch: 'fortress', id: 'fg_bastion', name: '不动堡垒', desc: '火墙为你充能护盾' },
    ],
  },
  pyromancer: {
    branches: [
      { id: 'mark',  name: '标记流', tagline: '多发标记，快速引爆', color: '#ff5a2a' },
      { id: 'boom',  name: '爆炸流', tagline: '范围爆炸，毁灭波及', color: '#ffa84a' },
      { id: 'chain', name: '连锁流', tagline: '连锁引爆，尸体传播', color: '#ff7030' },
    ],
    3: [
      { branch: 'mark',  id: 'py_rapid',  name: '速燃', desc: '引爆时间缩短 0.5 秒' },
      { branch: 'boom',  id: 'py_radius', name: '扩爆', desc: '爆炸半径 +25%' },
      { branch: 'chain', id: 'py_spread', name: '标记扩散', desc: '爆炸波及敌人有概率被标记' },
    ],
    5: [
      { branch: 'mark',  id: 'py_multi', name: '多发标记', desc: '同时标记 +1 个敌人' },
      { branch: 'boom',  id: 'py_power', name: '爆炎强化', desc: '爆炸伤害 +30%' },
      { branch: 'chain', id: 'py_chain', name: '连锁反应', desc: '爆炸触发额外标记' },
    ],
    7: [
      { branch: 'mark',  id: 'py_frenzy',     name: '标记狂热', desc: '标记频率 +30%' },
      { branch: 'boom',  id: 'py_devastate',  name: '毁灭引爆', desc: '爆炸伤害 +50%' },
      { branch: 'chain', id: 'py_legion',     name: '连锁军团', desc: '连锁引爆 +1 层' },
    ],
  },
  stormseer: {
    branches: [
      { id: 'web',   name: '雷网流', tagline: '更多连接，天罗地网', color: '#6ea8ff' },
      { id: 'surge', name: '电涌流', tagline: '激光强化，伤害爆发', color: '#b08aff' },
      { id: 'judge', name: '天劫流', tagline: '麻痹落雷，审判增伤', color: '#ffe94a' },
    ],
    3: [
      { branch: 'web',   id: 'ss_link',     name: '增链', desc: '激光连接 +1' },
      { branch: 'surge', id: 'ss_voltage',  name: '高压', desc: '激光伤害 +20%' },
      { branch: 'judge', id: 'ss_paralyze', name: '麻痹电场', desc: '激光有概率麻痹敌人' },
    ],
    5: [
      { branch: 'web',   id: 'ss_wide',    name: '广域连接', desc: '连接范围 +25%' },
      { branch: 'surge', id: 'ss_overload', name: '过载', desc: '激光伤害 +30%' },
      { branch: 'judge', id: 'ss_judge',   name: '末端落雷', desc: '激光末端轰下范围落雷' },
    ],
    7: [
      { branch: 'web',   id: 'ss_mesh',  name: '天罗网', desc: '激光连接再 +1' },
      { branch: 'surge', id: 'ss_storm', name: '雷暴', desc: '激光伤害 +40%' },
      { branch: 'judge', id: 'ss_doom',  name: '天劫宣告', desc: '被连接敌人受全队伤害 +15%' },
    ],
  },
  frostarcher: {
    branches: [
      { id: 'pierce', name: '穿透流', tagline: '冰锥穿透，横扫一线', color: '#6ee7ff' },
      { id: 'frost',  name: '冰霜流', tagline: '减速冻结，冰池留痕', color: '#bfe6ff' },
      { id: 'hunter', name: '神射流', tagline: '暴击精瞄，残血猎杀', color: '#ffe94a' },
    ],
    3: [
      { branch: 'pierce', id: 'fa_pierce', name: '穿甲冰锥', desc: '冰锥穿透 +1' },
      { branch: 'frost',  id: 'fa_chill',  name: '深寒', desc: '冰锥减速效果 +50%' },
      { branch: 'hunter', id: 'fa_aim',    name: '瞄准', desc: '冰锥暴击率 +15%' },
    ],
    5: [
      { branch: 'pierce', id: 'fa_multi',  name: '多重冰锥', desc: '同时发射 +1 根冰锥' },
      { branch: 'frost',  id: 'fa_freeze', name: '冰封', desc: '冰锥命中附带短暂冻结' },
      { branch: 'hunter', id: 'fa_power',  name: '聚力', desc: '冰锥伤害 +30%' },
    ],
    7: [
      { branch: 'pierce', id: 'fa_rail',   name: '贯穿', desc: '冰锥穿透再 +2' },
      { branch: 'frost',  id: 'fa_glacier', name: '冰川', desc: '冰锥命中留冰池减速' },
      { branch: 'hunter', id: 'fa_sniper', name: '神射', desc: '对残血敌人伤害 +30%' },
    ],
  },
  templar: {
    branches: [
      { id: 'taunt',   name: '嘲讽流', tagline: '嘲讽控制，聚怪引火', color: '#ffe680' },
      { id: 'reflect', name: '反伤流', tagline: '反伤反弹，荆棘甲', color: '#fff6cf' },
      { id: 'judge',   name: '审判流', tagline: '圣光光环，审判伤害', color: '#ffd866' },
    ],
    3: [
      { branch: 'taunt',   id: 'tp_provoke', name: '威慑扩张', desc: '嘲讽范围 +30%' },
      { branch: 'reflect', id: 'tp_thorn',   name: '荆棘甲', desc: '反伤伤害 +50%' },
      { branch: 'judge',   id: 'tp_smite',   name: '圣光惩戒', desc: '光环持续灼伤周围敌人' },
    ],
    5: [
      { branch: 'taunt',   id: 'tp_hold',  name: '坚壁', desc: '嘲讽持续时间 +50%' },
      { branch: 'reflect', id: 'tp_aegis', name: '神盾', desc: '反伤触发率提升' },
      { branch: 'judge',   id: 'tp_judge', name: '审判强化', desc: '光环伤害 +30%' },
    ],
    7: [
      { branch: 'taunt',   id: 'tp_fortress', name: '圣光堡垒', desc: '嘲讽范围 +50%' },
      { branch: 'reflect', id: 'tp_mirror',   name: '镜反', desc: '反伤伤害翻倍' },
      { branch: 'judge',   id: 'tp_crusade',  name: '十字军', desc: '光环伤害 +50% 且附带眩晕' },
    ],
  },
  plaguewitch: {
    branches: [
      { id: 'corrode', name: '腐蚀流', tagline: '护甲崩溃，增伤收割', color: '#7ec850' },
      { id: 'plague',  name: '瘟疫流', tagline: '死亡传染，扩散蔓延', color: '#9be84a' },
      { id: 'rot',     name: '腐烂流', tagline: '持续腐烂，DoT 消耗', color: '#5ab83a' },
    ],
    3: [
      { branch: 'corrode', id: 'pw_corrode', name: '腐蚀护甲', desc: '腐蚀增伤 +10%' },
      { branch: 'plague',  id: 'pw_spread',  name: '瘟疫扩散', desc: '腐蚀可传染附近敌人' },
      { branch: 'rot',     id: 'pw_rot',     name: '腐烂', desc: '腐蚀附带持续伤害' },
    ],
    5: [
      { branch: 'corrode', id: 'pw_deep',     name: '深度腐蚀', desc: '腐蚀增伤再 +15%' },
      { branch: 'plague',  id: 'pw_epidemic', name: '疫病传播', desc: '腐蚀敌人死亡时扩散' },
      { branch: 'rot',     id: 'pw_decay',    name: '加剧腐烂', desc: '腐烂 DoT +50%' },
    ],
    7: [
      { branch: 'corrode', id: 'pw_shatter',  name: '护甲破碎', desc: '腐蚀增伤再 +20%' },
      { branch: 'plague',  id: 'pw_pandemic', name: '大流行', desc: '扩散范围 +30%' },
      { branch: 'rot',     id: 'pw_blight',   name: '枯萎', desc: '腐烂 DoT 翻倍' },
    ],
  },
  bonearcher: {
    branches: [
      { id: 'feast',  name: '吞尸流', tagline: '吞噬成长，永久增伤', color: '#a8c0d0' },
      { id: 'hunter', name: '猎手流', tagline: '追踪穿透，精准猎杀', color: '#bfe6ff' },
      { id: 'legion', name: '军团流', tagline: '多发齐射，亡灵唤醒', color: '#7ec850' },
    ],
    3: [
      { branch: 'feast',  id: 'ba_feast',  name: '吞噬', desc: '吞尸伤害加成 +20%' },
      { branch: 'hunter', id: 'ba_pierce', name: '穿骨箭', desc: '骨箭穿透 +1' },
      { branch: 'legion', id: 'ba_rapid',  name: '速射', desc: '攻速 +15%' },
    ],
    5: [
      { branch: 'feast',  id: 'ba_hunger', name: '饥饿', desc: '吞尸范围 +30%' },
      { branch: 'hunter', id: 'ba_hunter', name: '猎手', desc: '骨箭附带追踪' },
      { branch: 'legion', id: 'ba_twin',   name: '双射', desc: '同时发射 +1 根骨箭' },
    ],
    7: [
      { branch: 'feast',  id: 'ba_gluttony', name: '暴食', desc: '吞尸伤害加成 +40%' },
      { branch: 'hunter', id: 'ba_railgun',  name: '贯穿骨箭', desc: '骨箭穿透再 +2' },
      { branch: 'legion', id: 'ba_skeleton', name: '亡者之箭', desc: '箭矢击杀有概率召唤临时骷髅' },
    ],
  },
  // —— P3.1 第二批新随从天赋树 ——
  lightpriest: {
    branches: [
      { id: 'trail', name: '轨迹流', tagline: '轨迹更长，地雷更密', color: '#ffe680' },
      { id: 'mine',  name: '地雷流', tagline: '爆炸更强，附带眩晕', color: '#fff6cf' },
      { id: 'chain', name: '连锁流', tagline: '连锁引爆，残血裁决', color: '#ffd866' },
    ],
    3: [
      { branch: 'trail', id: 'lp_trail',  name: '轨迹延伸', desc: '轨迹记录时长 +1 秒' },
      { branch: 'mine',  id: 'lp_mine',   name: '圣光强化', desc: '地雷伤害 +30%' },
      { branch: 'chain', id: 'lp_density', name: '密集布雷', desc: '地雷密度 +25%' },
    ],
    5: [
      { branch: 'trail', id: 'lp_stun',  name: '圣光眩晕', desc: '地雷爆炸附带 1 秒眩晕' },
      { branch: 'mine',  id: 'lp_boom',  name: '扩爆', desc: '爆炸范围 +30%' },
      { branch: 'chain', id: 'lp_chain', name: '连锁范围', desc: '连锁引爆范围 +30%' },
    ],
    7: [
      { branch: 'trail', id: 'lp_trail',  name: '圣光轨迹', desc: '轨迹记录时长再 +1 秒' },
      { branch: 'mine',  id: 'lp_boom',   name: '圣光裁决', desc: '爆炸范围再 +30%' },
      { branch: 'chain', id: 'lp_execute', name: '裁决', desc: '连锁引爆对残血敌人直接裁决' },
    ],
  },
  icegolem: {
    branches: [
      { id: 'pull',    name: '牵引流', tagline: '锁链射程，聚怪冰封', color: '#6ee7ff' },
      { id: 'freeze',  name: '冰封流', tagline: '大范围冰封，碎裂伤害', color: '#bfe6ff' },
      { id: 'execute', name: '处刑流', tagline: '拉来即杀，残血处刑', color: '#6ea8ff' },
    ],
    3: [
      { branch: 'pull',    id: 'ig_range',   name: '锁链延伸', desc: '锁链射程 +30%' },
      { branch: 'freeze',  id: 'ig_freeze',  name: '深冻', desc: '冰封持续 +1.5 秒' },
      { branch: 'execute', id: 'ig_shatter', name: '碎裂', desc: '碎裂伤害 +30%' },
    ],
    5: [
      { branch: 'pull',    id: 'ig_pull',   name: '锁链多拽', desc: '锁链可拉 +1 个敌人' },
      { branch: 'freeze',  id: 'ig_mass',   name: '聚集范围', desc: '聚集范围 +25%' },
      { branch: 'execute', id: 'ig_execute', name: '处刑阈值', desc: '处刑残血阈值 +15%' },
    ],
    7: [
      { branch: 'pull',    id: 'ig_range',   name: '锁链天网', desc: '锁链射程再 +30%' },
      { branch: 'freeze',  id: 'ig_freeze',  name: '绝对冰牢', desc: '冰封持续再 +1.5 秒' },
      { branch: 'execute', id: 'ig_shatter', name: '寒铁处刑', desc: '碎裂伤害再 +30%' },
    ],
  },
  windsong: {
    branches: [
      { id: 'blessing', name: '祝福流', tagline: '光环扩大，闪避移速', color: '#6ea8ff' },
      { id: 'blade',    name: '风刃流', tagline: '风刃伤害，频率提升', color: '#9fd8ff' },
      { id: 'storm',    name: '风暴流', tagline: '风暴绞杀，持续输出', color: '#b08aff' },
    ],
    3: [
      { branch: 'blessing', id: 'ws_aura',  name: '风域扩张', desc: '光环范围 +25%' },
      { branch: 'blade',    id: 'ws_blade', name: '风刃强化', desc: '风刃伤害 +30%' },
      { branch: 'storm',    id: 'ws_rapid', name: '疾风', desc: '风刃频率 +20%' },
    ],
    5: [
      { branch: 'blessing', id: 'ws_evade', name: '风之闪避', desc: '闪避率 +10%' },
      { branch: 'blade',    id: 'ws_blade', name: '锋刃', desc: '风刃伤害再 +30%' },
      { branch: 'storm',    id: 'ws_storm', name: '风暴', desc: '风暴伤害 +40%' },
    ],
    7: [
      { branch: 'blessing', id: 'ws_speed', name: '风速', desc: '移速加成额外 +5%' },
      { branch: 'blade',    id: 'ws_rapid', name: '风刃风暴', desc: '风刃频率再 +20%' },
      { branch: 'storm',    id: 'ws_storm', name: '风暴歌者', desc: '风暴伤害再 +40%' },
    ],
  },
  corruptbeast: {
    branches: [
      { id: 'devour', name: '吞噬流', tagline: '吞噬成长，体型HP', color: '#7ec850' },
      { id: 'taunt',  name: '嘲讽流', tagline: '聚怪引火，坦克承伤', color: '#9be84a' },
      { id: 'plague', name: '毒雾流', tagline: '吞噬释毒，巨像扩散', color: '#5ab83a' },
    ],
    3: [
      { branch: 'devour', id: 'cb_devour', name: '贪婪吞噬', desc: '吞噬速度 +30%' },
      { branch: 'taunt',  id: 'cb_taunt',  name: '腐臭威慑', desc: '嘲讽范围 +30%' },
      { branch: 'plague', id: 'cb_plague', name: '疫毒', desc: '吞噬后释放毒雾 4 秒' },
    ],
    5: [
      { branch: 'devour', id: 'cb_growth', name: '成长', desc: '吞噬加成 +50%' },
      { branch: 'taunt',  id: 'cb_taunt',  name: '威压', desc: '嘲讽范围再 +30%' },
      { branch: 'plague', id: 'cb_colossus', name: '疫源', desc: '毒雾伤害 +50%' },
    ],
    7: [
      { branch: 'devour', id: 'cb_hp',     name: '腐化体质', desc: '每次吞噬额外 +HP' },
      { branch: 'taunt',  id: 'cb_growth', name: '暴君', desc: '吞噬加成再 +50%' },
      { branch: 'plague', id: 'cb_colossus', name: '疫源巨像', desc: '毒雾伤害再 +50%' },
    ],
  },
  deathcleric: {
    branches: [
      { id: 'chain',  name: '链疗流', tagline: '治疗链更多，溢出护盾', color: '#a8c0d0' },
      { id: 'shield', name: '护盾流', tagline: '护盾转化，减伤续航', color: '#bfe6ff' },
      { id: 'infuse', name: '灌注流', tagline: '亡灵灌注，攻速加成', color: '#7ec850' },
    ],
    3: [
      { branch: 'chain',  id: 'dc_heal',   name: '治疗强化', desc: '治疗量 +30%' },
      { branch: 'shield', id: 'dc_shield', name: '护盾转化', desc: '溢出治疗护盾转化率 +50%' },
      { branch: 'infuse', id: 'dc_infuse', name: '亡灵灌注', desc: '连接者攻速 +20%' },
    ],
    5: [
      { branch: 'chain',  id: 'dc_link',   name: '增链', desc: '治疗链连接 +1' },
      { branch: 'shield', id: 'dc_radius', name: '链域扩张', desc: '治疗链范围 +25%' },
      { branch: 'infuse', id: 'dc_ward',   name: '灌注护盾', desc: '灌注者获得护盾' },
    ],
    7: [
      { branch: 'chain',  id: 'dc_heal',   name: '亡灵链疗', desc: '治疗量再 +30%' },
      { branch: 'shield', id: 'dc_shield', name: '护盾大师', desc: '护盾转化率再 +50%' },
      { branch: 'infuse', id: 'dc_infuse', name: '亡灵狂暴', desc: '灌注攻速再 +20%' },
    ],
  },
  emberbound: {
    branches: [
      { id: 'aura',      name: '光环流', tagline: '光环扩大，攻速加成', color: '#ff6a2a' },
      { id: 'sacrifice', name: '献祭流', tagline: '献祭回报，增益强化', color: '#ff8c4a' },
      { id: 'ward',      name: '焰甲流', tagline: '焰甲反弹，灼烧来犯', color: '#ff5a3a' },
    ],
    3: [
      { branch: 'aura',      id: 'eb_aura', name: '焰域扩张', desc: '光环范围 +25%' },
      { branch: 'sacrifice', id: 'eb_sac',  name: '献祭增益', desc: '献祭回报额外 +10%' },
      { branch: 'ward',      id: 'eb_burn', name: '焰甲', desc: '光环灼烧周围敌人' },
    ],
    5: [
      { branch: 'aura',      id: 'eb_atk',  name: '攻速加成', desc: '光环攻速加成额外 +5%' },
      { branch: 'sacrifice', id: 'eb_sac',  name: '增益强化', desc: '献祭回报额外再 +10%' },
      { branch: 'ward',      id: 'eb_ward', name: '焰甲反伤', desc: '焰甲反伤 +30%' },
    ],
    7: [
      { branch: 'aura',      id: 'eb_aura', name: '焰域笼罩', desc: '光环范围再 +25%' },
      { branch: 'sacrifice', id: 'eb_sac',  name: '焰魂献祭', desc: '献祭回报额外再 +10%' },
      { branch: 'ward',      id: 'eb_ember', name: '焰魂守护', desc: '焰甲持续灼烧 +40%' },
    ],
  },
};

// 天赋树辅助：取分支定义 / 取某层三选项
function talentBranchDef(summonKey, branchId) {
  const t = TALENT_TREES[summonKey];
  if (!t) return null;
  return t.branches.find(b => b.id === branchId) || null;
}
function talentOptions(summonKey, tier) {
  const t = TALENT_TREES[summonKey];
  return (t && t[tier]) ? t[tier] : null;
}

// ===================== 系别阶梯羁绊（P2.2）=====================
// 同系随从在场 2 只激活一档(tier1)、3 只激活二档(tier2)。效果偏"改规则/乘区"。
// 数值（概率/倍率/持续时间）集中在 BALANCE.bonds；此处只放描述。
// FEATURES.bonds2=false 时阶梯完全不生效（连携技 14 条保留）。
const CLAN_BOND_DEFS = {
  undead: {
    tier1: { name: '亡灵·一档', desc: '己方击杀有 15% 概率生成临时骷髅（8 秒）' },
    tier2: { name: '亡灵·二档', desc: '临时骷髅伤害 +50% 且存活 12 秒' },
  },
  infernal: {
    tier1: { name: '炎狱·一档', desc: '灼烧状态的敌人死亡时小范围爆炸' },
    tier2: { name: '炎狱·二档', desc: '爆炸会点燃波及的敌人' },
  },
  storm: {
    tier1: { name: '风雷·一档', desc: '风雷系随从攻速 +15%' },
    tier2: { name: '风雷·二档', desc: '风雷系攻击 20% 概率追加一道小闪电' },
  },
  frost: {
    tier1: { name: '冰霜·一档', desc: '冰霜系攻击 25% 概率减速敌人 2 秒' },
    tier2: { name: '冰霜·二档', desc: '被减速/冻结的敌人受全队伤害 +20%' },
  },
  holy: {
    tier1: { name: '圣光·一档', desc: '全体治疗量 +30%' },
    tier2: { name: '圣光·二档', desc: '召唤师每 10 秒获得一层小护盾' },
  },
  venom: {
    tier1: { name: '剧毒·一档', desc: '中毒的敌人造成的伤害 -15%' },
    tier2: { name: '剧毒·二档', desc: '中毒敌人死亡时毒素扩散到周围 1 个敌人' },
  },
};

// ===================== 羁绊连携技（6 → 14 条）=====================
// 两只召唤物同时在场且战斗等级都 ≥5 时自动觉醒。
// 前 6 条为原有化学反应；后 8 条为"A 铺垫 + B 收割"式乘区协同扩容。
const COMBO_DEFS = [
  { id: 'thunderfire', a: 'firesprite', b: 'hawk',       name: '雷火引爆', desc: '灼烧中的敌人被闪电命中会爆炸' },
  { id: 'shatterice',  a: 'turtle',     b: 'orbitblade', name: '碎冰共鸣', desc: '被冻结的敌人受到飞剑伤害 ×2' },
  { id: 'deadlegion',  a: 'skeleton',   b: 'reaper',     name: '亡灵军团', desc: '处决的敌人有几率化为临时骷髅' },
  { id: 'huntmark',    a: 'wolf',       b: 'queenbee',   name: '围猎本能', desc: '被蜂针标记的敌人受影狼伤害 +30%' },
  { id: 'toxicbloom',  a: 'frog',       b: 'butterfly',  name: '腐生之愈', desc: '你站在毒池中会持续回血' },
  { id: 'frostquake',  a: 'golem',      b: 'turtle',     name: '震土封冰', desc: '魔像震地会冻结命中的敌人' },
  // —— 连携技扩容（A 铺垫 + B 收割）——
  { id: 'lavabog',    a: 'frog',       b: 'firesprite', name: '烈焰毒沼', desc: '毒池中被点燃的敌人灼烧伤害 ×1.5' },
  { id: 'resoblade',   a: 'hawk',       b: 'orbitblade', name: '雷刃共振', desc: '被闪电命中的敌人 2 秒内受飞剑伤害 +40%' },
  { id: 'shieldcharge',a: 'golem',      b: 'skeleton',   name: '掩护冲锋', desc: '震地震晕的敌人受骷髅兵伤害 ×2' },
  { id: 'salvation',   a: 'reaper',     b: 'butterfly',  name: '超度',     desc: '镰灵处决时圣光蝶立即治疗全队' },
  { id: 'frostvenom',  a: 'turtle',     b: 'frog',       name: '冻毒凝滞', desc: '减速敌人中毒持续时间 ×2' },
  { id: 'scorchedraid',a: 'firesprite', b: 'wolf',       name: '燎原突袭', desc: '影狼突袭灼烧中的敌人伤害 ×1.5' },
  { id: 'beesthunder', a: 'queenbee',   b: 'hawk',       name: '蜂雷天罗', desc: '被蜂针标记的敌人被闪电链优先索敌' },
  { id: 'rockblade',   a: 'golem',      b: 'orbitblade', name: '磐石剑阵', desc: '魔像嘲讽期间飞剑转速 +50%' },
  // —— P3.1 新随从连携技（A 铺垫 + B 收割）——
  { id: 'icefirewall', a: 'flameguard', b: 'turtle',     name: '冰火壁垒', desc: '穿过火墙的敌人受冰霜系攻击冻结' },
  { id: 'deathblast',  a: 'pyromancer', b: 'reaper',     name: '死爆连锁', desc: '被死神印记标记的敌人引爆伤害 ×2' },
  { id: 'laserblade',  a: 'stormseer',  b: 'orbitblade', name: '雷剑天网', desc: '被激光连接的敌人受飞剑伤害 +40%' },
  { id: 'frosthunt',   a: 'frostarcher',b: 'wolf',       name: '冰原追猎', desc: '减速敌人受影狼突袭伤害 +50%' },
  { id: 'holycharge',  a: 'templar',    b: 'skeleton',   name: '圣骨冲锋', desc: '被嘲讽的敌人受骷髅兵伤害 ×2' },
  { id: 'corrospoison',a: 'plaguewitch',b: 'frog',       name: '腐蚀毒沼', desc: '腐蚀的敌人在毒池中受伤害 ×2' },
  { id: 'bonereap',    a: 'bonearcher', b: 'reaper',     name: '亡灵收割', desc: '骨弓手吞尸时镰灵处决冷却减半' },
  { id: 'fireinferno', a: 'flameguard', b: 'firesprite', name: '炎狱共鸣', desc: '火墙灼烧的敌人受火精灵伤害 +30%' },
  { id: 'dualstorm',   a: 'stormseer',  b: 'hawk',       name: '双雷共振', desc: '被激光连接的敌人被闪电链优先索敌' },
  { id: 'holybless',   a: 'templar',    b: 'butterfly',  name: '圣光庇佑', desc: '圣堂武士嘲讽期间圣光蝶治疗 +50%' },
  // —— P3.1 第二批新随从连携技（A 铺垫 + B 收割）——
  { id: 'lightmine',   a: 'lightpriest',  b: 'frostarcher', name: '圣光冰雷', desc: '圣光地雷上的敌人受冰锥伤害 ×2' },
  { id: 'chainfreeze', a: 'icegolem',     b: 'stormseer',   name: '锁链雷网', desc: '被锁链拉来的敌人受激光伤害 +40%' },
  { id: 'windblades',  a: 'windsong',     b: 'hawk',        name: '风雷共振', desc: '风灵光环内风雷系随从攻速额外 +15%' },
  { id: 'corruptdevour', a: 'corruptbeast', b: 'bonearcher', name: '腐化吞尸', desc: '腐化巨兽吞噬时骨弓手也获得伤害加成' },
  { id: 'deathheal',   a: 'deathcleric',  b: 'reaper',      name: '亡灵共生', desc: '亡灵牧师治疗链连接镰灵时处决冷却减半' },
  { id: 'emberburn',   a: 'emberbound',   b: 'pyromancer',  name: '焰缚引爆', desc: '焰缚光环内被标记的敌人引爆伤害 ×1.5' },
  { id: 'lightjudge',  a: 'lightpriest',  b: 'templar',     name: '圣光审判', desc: '圣光地雷上的被嘲讽敌人受伤害 +50%' },
  { id: 'icecorrupt',  a: 'icegolem',     b: 'plaguewitch', name: '冰腐处刑', desc: '被冰封的敌人腐蚀增伤效果翻倍' },
];

// ===================== P2.5 Union 合体配方 =====================
// 6 组指定"双进化随从"可通过合体符合体成超随从。
// 合成表在图鉴打问号展示（配方发现文化）；合体过后 result 进图鉴。
// FEATURES.union=false 时合体符不掉落、不触发。
const UNION_RECIPES = [
  { id: 'r_deathguard',  a: 'skeleton',   b: 'reaper',     result: 'union_deathguard',  name: '亡灵护卫', desc: '骸骨军团 × 死神收割 = 亡灵大军横扫全场' },
  { id: 'r_stormfire',   a: 'firesprite', b: 'hawk',       result: 'union_stormfire',   name: '雷火焚天', desc: '炎魔之火 × 风暴之雷 = 雷火交织焚尽万物' },
  { id: 'r_glacialwall', a: 'turtle',     b: 'golem',      result: 'union_glacialwall', name: '冰岩壁垒', desc: '冰川巨兽 × 远古巨像 = 冰封坚壁不可撼动' },
  { id: 'r_swarmhunt',   a: 'wolf',       b: 'queenbee',   result: 'union_swarmhunt',   name: '蜂狼围猎', desc: '狼群之王 × 蜂巢之主 = 围猎本能无物不破' },
  { id: 'r_lifedeath',   a: 'frog',       b: 'butterfly',  result: 'union_lifedeath',   name: '生死轮回', desc: '瘟疫蟾王 × 大天使 = 毒与愈的生死轮回' },
  { id: 'r_holyblade',   a: 'orbitblade', b: 'templar',    result: 'union_holyblade',   name: '圣剑裁决', desc: '剑魂风暴 × 圣光堡垒 = 圣剑审判一切' },
];

// ===================== 跨局熟练度（生涯击杀养成） =====================
const MASTERY_TIERS = [100, 400, 1000];
const MASTERY_TITLES = ['', '老练', '精锐', '传奇'];
// 加成：T1 开局自带 60 战斗经验；T2 开局直接 2 级；每档伤害 +2%

// ===================== P3.2 个体资质档案（5 维雷达图） =====================
// 24 只常规随从每只 5 维资质 { atk, spd, vit, domain, luck }，取值 40-95。
// 按随从定位定基准：前锋 vit 高、射手 atk/spd 高、术法 atk/domain 高、辅助 domain/luck 高、控场 domain 高。
// Union 超随从不需要资质（合体数值由 powerMul 统一放大）。
// 资质影响成长曲线而非绝对值：apt(dim) = 0.8 + 资质/250（40→0.96、95→1.18）
const APTITUDE_DEFS = {
  // —— 前锋（vanguard）：vit 高，atk/spd 适中 ——
  skeleton:     { atk: 60, spd: 65, vit: 88, domain: 50, luck: 55 },
  wolf:         { atk: 72, spd: 82, vit: 70, domain: 48, luck: 60 },
  golem:        { atk: 55, spd: 42, vit: 95, domain: 58, luck: 45 },
  flameguard:   { atk: 58, spd: 50, vit: 90, domain: 65, luck: 50 },
  templar:      { atk: 62, spd: 48, vit: 92, domain: 60, luck: 52 },
  corruptbeast: { atk: 65, spd: 52, vit: 85, domain: 55, luck: 48 },
  // —— 射手（ranger）：atk/spd 高，vit 较低 ——
  firesprite:   { atk: 85, spd: 78, vit: 50, domain: 60, luck: 62 },
  hawk:         { atk: 82, spd: 90, vit: 45, domain: 55, luck: 58 },
  queenbee:     { atk: 75, spd: 85, vit: 48, domain: 52, luck: 65 },
  frostarcher:  { atk: 88, spd: 80, vit: 52, domain: 65, luck: 55 },
  bonearcher:   { atk: 80, spd: 75, vit: 55, domain: 58, luck: 60 },
  // —— 术法（caster）：atk/domain 高，vit 较低 ——
  reaper:       { atk: 85, spd: 70, vit: 52, domain: 78, luck: 55 },
  pyromancer:   { atk: 82, spd: 65, vit: 48, domain: 88, luck: 50 },
  stormseer:    { atk: 78, spd: 68, vit: 50, domain: 90, luck: 52 },
  plaguewitch:  { atk: 70, spd: 62, vit: 55, domain: 85, luck: 58 },
  lightpriest:  { atk: 65, spd: 60, vit: 58, domain: 82, luck: 68 },
  // —— 辅助（support）：domain/luck 高，atk 较低 ——
  turtle:       { atk: 48, spd: 52, vit: 75, domain: 80, luck: 70 },
  butterfly:    { atk: 52, spd: 60, vit: 65, domain: 78, luck: 82 },
  windsong:     { atk: 55, spd: 72, vit: 58, domain: 75, luck: 85 },
  deathcleric:  { atk: 58, spd: 58, vit: 62, domain: 82, luck: 78 },
  emberbound:   { atk: 60, spd: 55, vit: 68, domain: 80, luck: 72 },
  // —— 控场（control）：domain 高 ——
  orbitblade:   { atk: 68, spd: 65, vit: 60, domain: 85, luck: 55 },
  frog:         { atk: 62, spd: 58, vit: 65, domain: 88, luck: 52 },
  icegolem:     { atk: 58, spd: 45, vit: 82, domain: 90, luck: 50 },
};

// ===================== P3.3 晋升等级 1-10 =====================
// promoXp 累积到对应阈值即晋升 1 级；10 级满后可觉醒。
// 累计阈值（index 0 = 升到 2 级所需，index 9 = 升到 10 级/满级所需）
const PROMO_THRESHOLDS = [100, 250, 500, 900, 1500, 2400, 3600, 5200, 7200, 10000];

// ===================== P3.3 觉醒词条池（≥12 条） =====================
// 晋升满 10 级后可觉醒，最多 5 次。每次三选一（从池里随机 3 条不重复已选）。
// 每条 = { id, name, desc }；效果是小机制不是大数值，在 game.js 事件钩子里判定。
const AWAKEN_WORD_DEFS = [
  { id: 'aw_echo',  name: '突袭残影', desc: '随从大招后 3 秒内攻速 +20%' },
  { id: 'aw_mana',  name: '击杀回能', desc: '该随从击杀时 15% 概率给召唤师法术冷却 -1s' },
  { id: 'aw_start', name: '先锋觉醒', desc: '开局该随从直接 2 级（clvl 起始 2）' },
  { id: 'aw_guard', name: '守护本能', desc: '玩家受击后该随从 5 秒伤害 +25%' },
  { id: 'aw_gold',  name: '拾金鼠',   desc: '该随从击杀 5% 概率掉 1 金币' },
  { id: 'aw_swift', name: '迅捷血脉', desc: '护卫/跟随档下移速 +15%' },
  { id: 'aw_rage',  name: '濒死狂怒', desc: '玩家 HP<30% 时该随从攻速 +30%' },
  { id: 'aw_heal',  name: '生命链接', desc: '该随从击杀时 10% 概率玩家回 1 HP' },
  { id: 'aw_crit',  name: '会心觉醒', desc: '该随从暴击率 +8%（仅该随从）' },
  { id: 'aw_area',  name: '领域扩张', desc: '该随从范围类效果 +12%' },
  { id: 'aw_ult',   name: '大招蓄能', desc: '该随从击杀给全队大招充能 +1（每 3 秒最多 1 次）' },
  { id: 'aw_bond',  name: '羁绊共鸣', desc: '该随从在场时，其系别羁绊阶梯需求视作 -0，但同系 ≥2 只时效果 +10%' },
];

// 初始可选
const STARTER_KEYS = ['skeleton', 'firesprite', 'wolf'];

// ===================== 召唤师主动技（开局三选一，全程可用，按钮/Shift/K 施放） =====================
const SPELL_DEFS = {
  rally: { name: '集结号令', icon: 'icon_horn',  cd: 9, desc: '召回全部随从聚拢护身，并短暂狂暴 5 秒' },
  blink: { name: '暗影闪现', icon: 'icon_boots', cd: 6, desc: '朝移动方向瞬移一段，并获得短暂无敌' },
  nova:  { name: '亡魂冲击', icon: 'bomb',       cd: 8, desc: '以自身为中心爆发冲击波，击退并震晕周围敌人' },
  // —— P2.7 新增法术（3→6）——
  swap:     { name: '换位术',   icon: 'icon_boots', cd: 10, desc: '与最近的随从瞬间交换位置，双方获得 1 秒无敌' },
  taunt:    { name: '嘲讽领域', icon: 'icon_horn',  cd: 14, desc: '召唤师周围大范围敌人被强制吸引 3 秒' },
  detonate: { name: '献祭引爆', icon: 'bomb',       cd: 16, desc: '牺牲当前 10% 生命，令全体随从下次攻击伤害 ×2.5' },
};
const SPELL_KEYS = ['rally', 'blink', 'nova', 'swap', 'taunt', 'detonate'];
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
  // —— P3.1b 新增 9 个被动（7→16）——
  crit:   { name: '致命一击', icon: 'icon_charm',  max: 5, desc: '暴击率 +8%，暴击造成 2 倍伤害' },
  cdr:    { name: '冷却缩减', icon: 'icon_boots',  max: 5, desc: '召唤师法术冷却 -8%' },
  scount: { name: '召唤精通', icon: 'icon_horn',   max: 2, desc: '全体有数量概念的随从 +1（稀有）' },
  area:   { name: '范围扩张', icon: 'icon_magnet', max: 5, desc: '全体随从攻击/光环范围 +10%' },
  curse:  { name: '诅咒水晶', icon: 'icon_charm',  max: 3, desc: '精英词缀敌人受到伤害 +5%（诅咒档联动待 P4.0）' },
  reviva: { name: '复活护符', icon: 'icon_amulet', max: 1, desc: '召唤师死亡时复活 1 次，恢复 30% 生命（传说）' },
  armor:  { name: '护甲',     icon: 'icon_banner', max: 5, desc: '受到伤害减免 +6%' },
  greed:  { name: '贪婪之眼', icon: 'icon_magnet', max: 5, desc: '金币掉落 +20%' },
  swarm:  { name: '蜂群之心', icon: 'icon_horn',   max: 5, desc: '召唤系专属：随从伤害 +5%、攻速 +5%' },
};
const MAX_PASSIVE_SLOTS = 4;

// ===================== 奥义卡（Arcana，run 级规则改写）P2.9 =====================
// 每张卡"改规则"而非纯数值；开局选 1 + 第 6/11 分钟发光精英各选 1，单局最多 3 张。
const ARCANUM_DEFS = {
  bond_master:       { id: 'bond_master',       name: '羁绊大师',   icon: 'icon_horn',   desc: '系别羁绊激活所需随从数 -1（2 只即激活二档）', rules: 'bondThreshold' },
  sacrifice_empower: { id: 'sacrifice_empower', name: '献祭强化',   icon: 'icon_banner', desc: '献祭回报效果 +50%', rules: 'sacBoost' },
  union_power:       { id: 'union_power',       name: '合体之力',   icon: 'icon_drum',   desc: 'Union 合体随从不占用召唤槽位', rules: 'unionZero' },
  toxic_tide:        { id: 'toxic_tide',        name: '毒潮涌动',   icon: 'icon_magnet', desc: '所有毒池会缓慢移动，追踪附近敌人', rules: 'poolMove' },
  death_blossom:     { id: 'death_blossom',     name: '死亡绽放',   icon: 'icon_charm',  desc: '随从死亡（含临时单位）时引爆范围伤害', rules: 'deathBoom' },
  golden_bullets:    { id: 'golden_bullets',    name: '金币子弹',   icon: 'coin',        desc: '溢出金币自动转化为召唤师范围弹幕', rules: 'goldBullets' },
  swift_pact:        { id: 'swift_pact',        name: '迅捷契约',   icon: 'icon_boots',  desc: '恶魔契约代价 -50%', rules: 'pactDiscount' },
  treasure_sense:    { id: 'treasure_sense',    name: '寻宝直觉',   icon: 'icon_magnet', desc: '宝箱掉落率 +100%', rules: 'chestDrop' },
  overcharge:        { id: 'overcharge',        name: '过载',       icon: 'icon_horn',   desc: '召唤师法术可同时持有 2 个充能', rules: 'spellCharge' },
  last_stand:        { id: 'last_stand',        name: '背水一战',   icon: 'icon_banner', desc: '生命低于 30% 时全队伤害 ×2', rules: 'lowHpDmg' },
  vampiric:          { id: 'vampiric',          name: '吸血光环',   icon: 'icon_amulet', desc: '随从造成的伤害 5% 转化为召唤师生命', rules: 'lifesteal' },
  phoenix:           { id: 'phoenix',           name: '不死鸟',     icon: 'icon_charm',  desc: '首次死亡必定复活并全屏灼烧敌人', rules: 'phoenixRevive' },
};
const ARCANUM_ORDER = Object.keys(ARCANUM_DEFS);
const ARCANUM_MAX_PER_RUN = 3;
const ARCANUM_DROP_TIMES = [360, 660]; // 第 6 分钟、第 11 分钟（秒）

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
  // —— 第 7 关 无底深渊（深渊变体，复用虚空系敌人 + 专属 Boss）——
  boss_abyss: { hp: 22000, spd: 56, dmg: 62, xp: 0, r: 18, sprite: 'boss_v', color: '#9a4ad0', boss: true },
};

const ENEMY_NAMES = {
  bat: '蝙蝠', zombie: '僵尸', slime: '史莱姆', ghost: '幽灵', brute: '蛮兽', demon: '恶魔', boss: '死亡骑士', goblin: '财宝哥布林',
  archer: '暗影弓手', bomber: '自爆魔', splitter: '分裂史莱姆', splitling: '小史莱姆',
  bat_l: '炎蝠', slime_l: '熔岩史莱姆', zombie_l: '灰烬行尸', ghost_l: '焰魂', brute_l: '熔岩巨兽', boss_l: '炎狱魔君',
  bat_i: '冰蝠', slime_i: '寒冰史莱姆', zombie_i: '冻尸', ghost_i: '雪魄', brute_i: '霜原巨兽', boss_i: '寒冰君王',
  bat_p: '瘴蚊', slime_p: '毒沼史莱姆', zombie_p: '腐沼行尸', ghost_p: '瘴魂', brute_p: '沼泽巨蟾', boss_p: '毒瘴魔王',
  bat_d: '黄沙蝠', slime_d: '流沙怪', zombie_d: '古墓干尸', ghost_d: '沙魅', brute_d: '沙石巨像', boss_d: '沙暴领主',
  bat_v: '虚空蝠', slime_v: '虚空泥', zombie_v: '虚空行尸', ghost_v: '虚空怨魂', brute_v: '虚空巨魔', boss_v: '虚空君主',
  boss_abyss: '深渊君主',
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

// —— 第 7 关 无底深渊：30 分钟超大关卡，5 个里程碑节点 + 29:00 起狂暴 ——
const WAVES_ABYSS = [
  { t: 0,    types: ['bat_v'],                              rate: 2.0 },
  { t: 30,   types: ['bat_v', 'slime_v', 'zombie_v'],       rate: 2.6 },
  { t: 120,  types: ['zombie_v', 'slime_v', 'ghost_v'],     rate: 3.2 },
  { t: 240,  types: ['ghost_v', 'zombie_v', 'brute_v'],     rate: 3.8 },
  { t: 360,  types: ['brute_v', 'ghost_v', 'demon'],        rate: 4.4 },
  { t: 540,  types: ['demon', 'brute_v', 'ghost_v'],        rate: 5.0 },
  { t: 720,  types: ['demon', 'brute_v'],                   rate: 5.8 },
  { t: 900,  types: ['demon', 'brute_v', 'ghost_v'],        rate: 6.4 },
  { t: 1080, types: ['demon', 'brute_v'],                   rate: 7.2 },
  { t: 1260, types: ['demon', 'brute_v', 'ghost_v'],        rate: 8.0 },
  { t: 1440, types: ['demon', 'brute_v'],                   rate: 8.8 },
  { t: 1620, types: ['demon', 'brute_v', 'ghost_v'],        rate: 9.6 },
  { t: 1740, types: ['demon', 'brute_v'],                   rate: 10.4 },
];
const EVENTS_ABYSS = [
  // 5 个里程碑：0:30 / 6:00 / 11:00 / 21:00 / 25:00
  { t: 30,   kind: 'ring',  enemy: 'bat_v',    count: 50, msg: '深渊裂隙开启！' },
  { t: 360,  kind: 'mini',  enemy: 'brute_v',  name: '深渊守卫者' },
  { t: 660,  kind: 'horde', enemy: 'demon',    count: 40, msg: '深渊恶魔潮！' },
  { t: 1260, kind: 'mini',  enemy: 'ghost_v',  name: '深渊怨灵王' },
  { t: 1500, kind: 'ring',  enemy: 'demon',    count: 48, msg: '终末包围圈！' },
  // 中间波次填充
  { t: 120,  kind: 'horde', enemy: 'zombie_v', count: 30, msg: '深渊行尸潮！' },
  { t: 480,  kind: 'ring',  enemy: 'ghost_v',  count: 36, msg: '怨灵包围圈！' },
  { t: 780,  kind: 'horde', enemy: 'brute_v',  count: 24, msg: '巨魔踩踏！' },
  { t: 960,  kind: 'ring',  enemy: 'demon',    count: 38, msg: '恶魔包围圈！' },
  { t: 1140, kind: 'horde', enemy: 'demon',    count: 34, msg: '恶魔横扫！' },
  { t: 1380, kind: 'ring',  enemy: 'brute_v',  count: 30, msg: '巨魔包围圈！' },
  // 29:00 起狂暴冲刺
  { t: 1740, kind: 'horde', enemy: 'demon',    count: 50, msg: '深渊终焉冲锋！' },
  { t: 1770, kind: 'ring',  enemy: 'demon',    count: 56, msg: '最后的审判！' },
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
  abyss: {
    name: '无底深渊', sub: '超大关卡', icon: 'boss_abyss', theme: 'void', unlock: 'void',
    desc: '30 分钟超大关卡，远古宝匣散落深渊各处',
    waves: WAVES_ABYSS, events: EVENTS_ABYSS,
    boss: { type: 'boss_abyss', name: '深渊君主', adds: 'ghost_v' },
    mul: { hp: 2.0, dmg: 1.7, spd: 1.2 },
    duration: 1800,   // 30 分钟（其余关不写默认 900）
  },
};
const STAGE_ORDER = ['graveyard', 'lava', 'ice', 'swamp', 'desert', 'void', 'abyss'];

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

const GAME_DURATION = 900;      // 15 分钟胜利
const BOSS_TIME = 780;          // 13 分钟 Boss 现身
const ELITE_INTERVAL = 120;     // 每 2 分钟一只精英
const FRENZY_TIME = 720;        // 12 分钟起进入最终狂暴期
const ELITE_INTERVAL_FRENZY = 60;       // 狂暴期精英刷新加快
const ENDLESS_EVENT_INTERVAL = 45;      // 无尽模式：周期性重放事件
const ENDLESS_BOSS_INTERVAL = 150;      // 无尽模式：周期性再战 Boss

// 升到 lvl+1 所需经验（参数集中在 BALANCE.xp）
function xpNeed(lvl) {
  const p = BALANCE.xp;
  return Math.floor(p.base + (lvl - 1) * p.lin + Math.pow(lvl - 1, p.powExp) * p.powMul);
}

// 敌人血量随时间成长（参数集中在 BALANCE.hp）
function hpScale(t) {
  const p = BALANCE.hp;
  return 1 + (t / p.linT) * p.linMul + Math.pow(t / p.powT, p.powExp);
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
  abyss:     { rock: 6, voidrift: 8 },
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
  boss_abyss: ['radial', 'charge', 'bombard', 'summon', 'enrage'], // 深渊君主：全技能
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
  // —— P5.3 新增 6 种变异因子（8 → 14）——
  { id: 'inflation',    name: '金币贬值',   icon: '📉', color: '#c8a060', desc: '金币价值 -50%' },
  { id: 'half_pickup',  name: '拾取萎缩',   icon: '⊖', color: '#8a9fff', desc: '拾取范围减半' },
  { id: 'spell_lock',   name: '法术封印',   icon: '🔒', color: '#b08aff', desc: '法术冷却翻倍' },
  { id: 'boss_rush',    name: 'Boss急袭',   icon: '👾', color: '#ff5fa0', desc: '无尽 Boss 周期缩短一半' },
  { id: 'armor_up',     name: '护甲狂潮',   icon: '🛡', color: '#6ea8ff', desc: '敌人护甲更早出现且增长更快' },
  { id: 'flux',         name: '攻速波动',   icon: '🌊', color: '#6ee7ff', desc: '随从攻速周期性波动 ±25%' },
];
const MUTATION_INTERVAL = 120;   // 无尽模式每 120 秒叠加一个变异因子
const MUTATION_FIRST = 60;       // 进入无尽后首个变异因子延迟（秒）

// ===================== P5.1 金蛋（召唤师本体无限长线）=====================
// 金蛋掉落后随机 +1 一项召唤师微量属性（6 轴），无上限；数值集中在 BALANCE.p5.egg
const EGG_AXES = [
  { key: 'hp',     name: '生命', icon: 'heart',         desc: '生命上限 +3' },
  { key: 'spd',    name: '移速', icon: 'icon_boots',    desc: '移动速度 +2%' },
  { key: 'cdr',    name: '冷却', icon: 'icon_drum',     desc: '法术冷却 -1%' },
  { key: 'pickup', name: '拾取', icon: 'icon_magnet',   desc: '拾取范围 +4%' },
  { key: 'armor',  name: '护甲', icon: 'icon_amulet',   desc: '伤害减免 +1%' },
  { key: 'crit',   name: '暴击', icon: 'icon_banner',   desc: '暴击率 +1%' },
];

// ===================== P5.2 Limit Break（随从突破）=====================
// 满级（lvl>=SUMMON_MAX_LV）随从的三选一可继续出"突破升级"。
// 每只随从复用其定位（role）的通用突破池；每 5 层 1 次机制强化。
// 第 N 层效果 ×0.95^N 防膨胀（参数在 BALANCE.p5.lb.decay）。
const LIMIT_BREAK_DEFS = {
  vanguard: { name: '前锋突破', stats: { dmg: 0.08, hp: 0.06 },                desc: '+伤害 +生命' },
  ranger:   { name: '射手突破', stats: { dmg: 0.10, atk: 0.04 },               desc: '+伤害 +攻速' },
  caster:   { name: '术法突破', stats: { dmg: 0.10, range: 0.08 },             desc: '+伤害 +范围' },
  support:  { name: '辅助突破', stats: { atk: 0.08, range: 0.08, dmg: 0.04 },  desc: '+攻速 +范围 +伤害' },
  control:  { name: '控场突破', stats: { dmg: 0.08, range: 0.08 },             desc: '+伤害 +范围' },
};
// 每 5 层 1 次小机制强化（通用：伤害/攻速/范围，对所有随从生效）
const LIMIT_BREAK_MILESTONES = [
  { dmg: 0.05 },        // 第 5 层：+5% 伤害
  { range: 0.10 },      // 第 10 层：+10% 范围
  { atk: 0.05 },        // 第 15 层：+5% 攻速
  { dmg: 0.05 },        // 第 20 层：+5% 伤害
  { range: 0.10 },      // 第 25 层：+10% 范围
];

// ===================== P3.4 魂印系统（打书的去赌博版）=====================
// 局内 Boss 100% 掉 1 枚随机魂印，精英 5% 掉；局外镶嵌进随从 2 个魂印槽。
// 全部是永久小特效且透明可预览；替换可逆（退回背包）。
// icon 复用现有 sprite key；数值集中在 BALANCE.p3.souls。
const SOUL_MARK_DEFS = [
  { id: 'sm_splash',   name: '溅射之印', icon: 'icon_banner',  desc: '攻击 10% 概率溅射，对周围敌人造成 30% 伤害' },
  { id: 'sm_cdheal',   name: '回能之印', icon: 'icon_drum',    desc: '击杀时 8% 概率使召唤师法术冷却 -0.5s' },
  { id: 'sm_evobonus', name: '催化之印', icon: 'icon_horn',    desc: '进化所需配对被动等级 -1（下限 1 级）' },
  { id: 'sm_freeze',   name: '冰霜之印', icon: 'icon_magnet',  desc: '玩家受击时 10% 概率冰冻攻击者 1 秒' },
  { id: 'sm_ultcharge',name: '蓄能之印', icon: 'icon_charm',   desc: '大招充能速度 +10%' },
  { id: 'sm_shield',   name: '护盾之印', icon: 'icon_amulet',  desc: '每 30 秒为召唤师充能 10 点护盾' },
  { id: 'sm_gold',     name: '贪金之印', icon: 'coin',         desc: '金币拾取 +5%' },
  { id: 'sm_reroll',   name: '灵活之印', icon: 'gem',          desc: '开局免费获得 1 次重选' },
  { id: 'sm_elite',    name: '猎首之印', icon: 'bomb',         desc: '对精英敌人伤害 +10%' },
  { id: 'sm_aura',     name: '扩域之印', icon: 'icon_boots',   desc: '光环范围 +10%' },
];
const SOUL_MARK_IDS = SOUL_MARK_DEFS.map(d => d.id);

// ===================== P3.5 亲密度 5 级 =====================
// bondXp → bond 等级 0-5；阈值 [30, 90, 200, 400, 700]
// 奖励逐级：1 专属台词 / 2 待机小动画 / 3 图鉴小传第二章 / 4 可抚摸 / 5 +2% 全属性
const BOND_THRESHOLDS = [30, 90, 200, 400, 700];
const BOND_MAX = 5;
// 亲密度积累量：出战完局 +10、局内每 50 杀 +1、玩家濒死时该随从在场存活 10 秒 +5
const BOND_RUN_BONUS = 10;
const BOND_KILL_STEP = 50;
const BOND_KILL_BONUS = 1;
const BOND_SAVE_BONUS = 5;
const BOND_SAVE_HP_THRESH = 0.20;   // HP < 20%
const BOND_SAVE_TIME = 10;          // 存活 10 秒
// bond 5 级全属性加成
const BOND_MAX_STAT_BONUS = 0.02;   // +2% 全属性

// 每随从 1 条专属台词（24 条中文，贴随从性格）
const BOND_QUOTES = {
  skeleton:     '骨头虽凉，刀刃却热。主人，今日要砍谁？',
  firesprite:   '噼啪噼啪……我和你在一起时，火苗都跳得格外欢快呢。',
  hawk:         '风在耳边呼啸，但你的号令比雷鸣更清晰。',
  turtle:       '慢慢来，没关系。我会挡在你前面，直到冰化成水。',
  wolf:         '月圆之夜我才能放纵，但为你，随时都可以狂奔。',
  butterfly:    '你的伤口由我来弥合，就像晨光弥合黑夜一样自然。',
  orbitblade:   '飞剑绕你而转，我的心也是。从未偏离。',
  golem:        '我虽笨重，但你一声令下，地裂山崩也不在话下。',
  frog:         '咕呱……别嫌弃我的毒，它只伤敌人，不伤你。',
  reaper:       '我收割亡魂，却唯独舍不得收走你的命数。',
  queenbee:     '蜂群听我号令，而我听你的。你说往东，我绝不往西。',
  flameguard:   '火墙是我为你筑的城墙，谁都别想逾越半步。',
  pyromancer:   '爆炸是门艺术，而你是我最完美的引爆点。',
  stormseer:    '雷网织遍全场，却织不出一张能网住你目光的网。',
  frostarcher:  '冰锥可以穿透一切，但遇到你时，它总是忍不住减速。',
  templar:      '圣光指引我前行，而你指引圣光。我誓死追随。',
  plaguewitch:  '腐蚀万物是我的本事，唯独你，我舍不得碰坏半分。',
  bonearcher:   '吞尸越多我越强，但最想吞下的，是与你并肩战斗的时光。',
  lightpriest:  '你走过的路，我铺满圣光。哪怕黑暗，也有我照亮。',
  icegolem:     '锁链拉得回敌人，拉不住我奔向你的心。',
  windsong:     '风之祝福护你周全，而你是我歌声里唯一的旋律。',
  corruptbeast: '吞噬……成长……全为你。你是我变强的唯一理由。',
  deathcleric:  '亡灵归我管辖，但你的生命，我用全部力量守护。',
  emberbound:   '焰缚不是枷锁，是承诺。我以焰魂起誓，永不离弃。',
};

// bond≥3 解锁的图鉴小传第二章（每随从一句神秘有爱的中文短句）
const LORE_MORE = {
  skeleton:     '据说骸骨将军的头盔里，还藏着一枚主人给的铜币，从未掉落。',
  firesprite:   '火精灵熄灭时会化作一颗余烬，据说只有与它羁绊最深的人才能重新点燃。',
  hawk:         '雷隼在风暴眼中心筑巢，只为等待那个曾救它一命的人归来。',
  turtle:       '冰川巨兽的壳上刻满了划痕，每一条都是为主人挡下的致命一击。',
  wolf:         '影狼的嚎叫在月夜回荡，但只有它的主人知道，那是在说"我在"。',
  butterfly:    '大天使的羽翼沾满了治愈之光，但偶尔也会为一个人悄悄收起光芒，只是想被看见。',
  orbitblade:   '飞剑从不疲倦地旋转，就像它们的主人从不疲倦地战斗——为了同一个理由。',
  golem:        '远古巨像的岩石心脏深处，有一道裂缝，那里埋着一粒主人种下的花种。',
  frog:         '瘟疫蟾王的毒池之下藏着一汪清泉，只有它信任的人才能找到。',
  reaper:       '冥府收割者从不为任何人停下镰刀，直到遇见那个让它犹豫的魂魄。',
  queenbee:     '蜂巢之主的蜂巢深处，有一间只为一个人保留的蜜室，日夜不歇地酿着。',
  flameguard:   '熔岩壁垒的墙缝里长出了一株火莲，据说那是烈焰守卫为同伴留的信号。',
  pyromancer:   '爆炎宗师的标记从不失误，因为每一次引爆都精确到了某个人心跳的节拍。',
  stormseer:    '雷网织者把最温柔的那束电光藏了起来，只有特定时刻才为一个人释放。',
  frostarcher:  '极地游侠的冰锥在命中目标前总会微微偏转，据说那是它在留情。',
  templar:      '审判骑士的圣光堡垒里有一面空墙，等着挂上与同伴并肩作战的画像。',
  plaguewitch:  '疫病之母的腐蚀从不蔓延到一个人身边，那是她给自己留下的唯一净土。',
  bonearcher:   '白骨神射的箭壶底有一支特殊的箭，羽毛是金的——那是它最珍贵的收藏。',
  lightpriest:  '圣光先知的轨迹地雷排成了一个字，只有从高处看才能认出——是同伴的名字。',
  icegolem:     '冰川牵引者的锁链末端有一枚冰花，永不融化，像是一句没说出口的话。',
  windsong:     '风之圣女的歌声只在无人的夜晚响起，风带去了只有一个人听得懂的旋律。',
  corruptbeast: '腐化暴君的体内有一个不会被吞噬的角落，那里存着一块干粮——是同伴给的。',
  deathcleric:  '亡灵牧师的治疗链有一根看不见的丝线，永远连着一个人，无论多远。',
  emberbound:   '烈焰庇护者的焰甲在熄灭后会留下一丝暖意，像是一个不愿说再见的拥抱。',
};

// —— 扩展 BALANCE.p3：魂印数值 + 亲密度数值 ——
BALANCE.p3.souls = {
  splashChance: 0.10,     // sm_splash 触发概率
  splashDmgMul: 0.30,     // sm_splash 溅射伤害倍率
  splashR: 36,            // sm_splash 溅射半径
  cdHealChance: 0.08,     // sm_cdheal 触发概率
  cdHealAmt: 0.5,         // sm_cdheal 冷却减少秒数
  freezeChance: 0.10,     // sm_freeze 触发概率
  freezeDur: 1.0,         // sm_freeze 冰冻持续秒数
  ultChargeBonus: 0.10,   // sm_ultcharge 大招充能加成
  shieldInterval: 30,     // sm_shield 护盾间隔秒数
  shieldAmt: 10,          // sm_shield 护盾量
  goldBonus: 0.05,        // sm_gold 金币加成
  rerollBonus: 1,         // sm_reroll 额外重选次数
  eliteDmgBonus: 0.10,    // sm_elite 精英伤害加成
  auraBonus: 0.10,        // sm_aura 光环范围加成
  bossDropChance: 1.0,    // Boss 掉落魂印概率
  eliteDropChance: 0.05,  // 精英掉落魂印概率
};
BALANCE.p3.bond = {
  thresholds: BOND_THRESHOLDS,
  max: BOND_MAX,
  runBonus: BOND_RUN_BONUS,
  killStep: BOND_KILL_STEP,
  killBonus: BOND_KILL_BONUS,
  saveBonus: BOND_SAVE_BONUS,
  saveHpThresh: BOND_SAVE_HP_THRESH,
  saveTime: BOND_SAVE_TIME,
  maxStatBonus: BOND_MAX_STAT_BONUS,
};

// ===================== P5.4 冒险模式（Adventures，3 条脚本化战役）=====================
// 每条 = { id, name, desc, icon, stages:[stageKey序列], fixedStarters:[随从key数组],
//          rules:{ curse?, hyper?, forbiddenClans?:[], onlyClans?:[] },
//          reward:{ gold, egg?, unlockCodex?:[] } }
// 冒险解锁条件：通关对应系别的最后一关（用 Save.stageCleared 判断，不新建 unlock def）
const ADVENTURE_DEFS = [
  {
    id: 'adv_undead',
    name: '纯亡灵之路',
    desc: '只许亡灵系随从，穿越墓园→虚空→深渊三关考验',
    icon: 'skeleton',
    clan: 'undead',
    stages: ['graveyard', 'void', 'abyss'],
    fixedStarters: ['skeleton', 'reaper'],
    rules: { onlyClans: ['undead'] },
    reward: { gold: 500, egg: 2 },
  },
  {
    id: 'adv_infernal',
    name: '炎狱远征',
    desc: '只许炎狱系随从，穿越熔岩→黄沙→深渊三关考验',
    icon: 'firesprite',
    clan: 'infernal',
    stages: ['lava', 'desert', 'abyss'],
    fixedStarters: ['firesprite', 'flameguard'],
    rules: { onlyClans: ['infernal'] },
    reward: { gold: 500, egg: 2 },
  },
  {
    id: 'adv_holy',
    name: '圣光守护',
    desc: '只许圣光系随从，穿越冰封→毒沼→虚空三关考验',
    icon: 'butterfly',
    clan: 'holy',
    stages: ['ice', 'swamp', 'void'],
    fixedStarters: ['butterfly', 'templar'],
    rules: { onlyClans: ['holy'] },
    reward: { gold: 500, egg: 2 },
  },
];

// 冒险解锁条件：通关该冒险最后一关所需的关卡（stages 最后一个）
// 每条冒险的 unlockStage = stages[0]（通关第一关即可解锁该冒险，降低门槛）
function adventureUnlocked(adv) {
  return Save.stageCleared(adv.stages[0]);
}

// 冒险起始随从：优先用 fixedStarters（需已解锁），否则从初始3只里挑符合系别的
function adventureStarters(adv) {
  const result = [];
  for (const key of adv.fixedStarters) {
    if (Save.hasStarter(key) && Unlocks.contentAvailable('summon', key)) {
      result.push(key);
    }
  }
  if (result.length === 0) {
    // 回退：从初始3只里挑符合 onlyClans 的
    const clans = adv.rules.onlyClans || [];
    for (const key of STARTER_KEYS) {
      const d = SUMMON_DEFS[key];
      if (d && clans.indexOf(d.clan) >= 0) result.push(key);
    }
    // 若初始3只没有符合系别的，直接用初始3只第一只
    if (result.length === 0) result.push(STARTER_KEYS[0]);
  }
  return result;
}

// ===================== P5.5 每日挑战（日期种子同题）=====================
// dailySeed(dateStr)：日期字符串 → 32位整数种子（FNV-1a 变体，确定性）
function dailySeed(dateStr) {
  let h = 0x811c9dc5;
  for (let i = 0; i < dateStr.length; i++) {
    h ^= dateStr.charCodeAt(i);
    h = (h * 0x01000193) >>> 0;
  }
  return h >>> 0;
}

// 今日日期字符串（YYYY-MM-DD，本地时区）
function todayDateStr() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

// 昨日日期字符串
function yesterdayDateStr() {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return y + '-' + m + '-' + day;
}

// buildDailyChallenge(dateStr)：用种子确定性生成 { starter, stage, curse, mutations:[2], hyper }
// 禁止 Math.random，全程用 xorshift32 种子随机
function buildDailyChallenge(dateStr) {
  let state = dailySeed(dateStr);
  if (state === 0) state = 1;   // xorshift 种子不能为 0
  function srand() {
    state ^= state << 13; state >>>= 0;
    state ^= state >> 17;
    state ^= state << 5; state >>>= 0;
    return state / 0x100000000;
  }
  // 起始随从：从已解锁随从里挑（优先非隐藏）
  const starters = (Save.starters || STARTER_KEYS).filter(k => {
    const d = SUMMON_DEFS[k];
    return d && !d.union && !d.hidden && Unlocks.contentAvailable('summon', k);
  });
  const pool = starters.length > 0 ? starters : STARTER_KEYS;
  const starter = pool[Math.floor(srand() * pool.length)];
  // 关卡：从已解锁关卡里挑
  const stages = STAGE_ORDER.filter(k => Unlocks.contentAvailable('stage', k));
  const stagePool = stages.length > 0 ? stages : ['graveyard'];
  const stage = stagePool[Math.floor(srand() * stagePool.length)];
  // 诅咒等级（0-3，不超过已解锁的最高级）
  const maxCurse = Math.min(3, Save.counter('curseUnlocked'));
  const curse = Math.floor(srand() * (maxCurse + 1));
  // 2 个变异因子
  const mutPool = MUTATION_DEFS.map(m => m.id);
  const mutations = [];
  for (let i = 0; i < 2 && mutPool.length > 0; i++) {
    const idx = Math.floor(srand() * mutPool.length);
    mutations.push(mutPool[idx]);
    mutPool.splice(idx, 1);
  }
  // Hyper 开关
  const hyper = srand() > 0.5;
  return { starter, stage, curse, mutations, hyper, date: dateStr };
}

// 每日挑战奖励：完成得 100 金，连续7天额外 500 金
const DAILY_REWARD_BASE = 100;
const DAILY_REWARD_STREAK = 500;
const DAILY_STREAK_TARGET = 7;

// ===================== P6 手感与"赌场感"参数 =====================
// 六类时刻的 hitstop / shake / flash 分档数值集中于此。
// game.js 的反馈调用点一律从 BALANCE.p6 读取，禁止散落魔法数字。
BALANCE.p6 = {
  // hitstop（秒）：击中冻结时长，按事件分量分档
  hitstop: {
    crit:   0.040,   // 暴击：40ms
    elite:  0.050,   // 精英击杀：50ms
    boss:   0.110,   // Boss 击杀：110ms
    ult:    0.080,   // 大招：80ms
    levelup:0.080,   // 升级：80ms
    chest:  0.040,   // 开箱：40ms
    evo:    0.500,   // 进化仪式静默：500ms
    union:  0.500,   // 合体仪式静默：500ms
  },
  // screen shake（trauma 值，0-1）：越大抖动越强
  shake: {
    crit:   0.08,
    elite:  0.20,
    boss:   0.40,
    ult:    0.35,
    levelup:0.05,
    chest:  0.10,
    evo:    0.25,
    union:  0.30,
  },
  // 全屏闪光（秒持续）
  flash: {
    crit:   0,
    elite:  0,
    boss:   0.40,
    ult:    0.35,
    levelup:0.15,
    chest:  0.20,
    evo:    0.50,
    union:  0.50,
  },
  // 打击感表现参数：击退倍率影响敌人位移，其余纯视觉
  feel: {
    kbMul: 2.2,      // 击退倍率（作用于 damageEnemy 传入的击退向量）
    hitFlashT: 0.080,
    hitSquashT: 1 / 60,
    hitSquashY: 0.92,
    hitFlinchX: 3.5,
    hitFlinchY: 2,
    hitJitterX: 2.5,
    hitJitterY: 1.2,
    shakeMaxAmp: 14,
    shakeTailFreqX: 173,
    shakeTailFreqY: 137,
    traumaDecay: 3.2,
    reducedMotionShakeMul: 0.5,
    pickupBaseSpeed: 120,
    pickupAccel: 720,
    pickupMaxSpeed: 840,
    pickupFlashT: 0.12,
    pickupFlashR: 4,
    levelupFlashAlpha: 0.18,
    cameraImpulsePx: 3.5,
    cameraImpulseDecay: 10,
    bossZoomStart: 0.92,
    bossZoomDuration: 1.2,
    damageText: {
      normal: { color: '#e4d5ab', size: 5.5 },
      crit: { color: '#eaa42b', size: 8.25, overshoot: 1.18 },
      dot: { color: '#b8a4d8', size: 5 },
      heal: { color: '#74dcc4', size: 5.5 },
      rise: 24,
      popStart: 0.72,
      popPeakAt: 0.35,
    },
  },
  // P6.2 开箱 reel-spin
  reel: {
    spinStart: 0.050,   // 初始切换间隔（秒），快速滚动
    spinEnd:   0.220,   // 最终切换间隔（秒），减速到停
    duration:  0.750,   // 总滚动时长（秒）
    comboChance: 0.12,  // 触发多连爆概率
    comboCounts: [1, 3, 5], // 连爆次数池
    coinFountainN: 8,   // 金币喷泉粒子数
  },
  // P6.3 进化仪式
  evo: {
    silenceT:   0.50,   // 全屏静默时长
    flashT:     0.25,   // 闪光持续
    scaleMul:   1.50,   // 新形态放大倍率
    bounceT:    0.60,   // 回弹动画时长
    haloT:      0.80,   // 光环扩散时长
    haloMaxR:   80,     // 光环最大半径
  },
  // P6.4 音效节流
  sfx: {
    hitThrottle: 0.050, // 同种打击音效 50ms 内只响一次
  },
  // P6.4 音效系统升级：分层/限声/duck/每关 BGM 变奏
  audio: {
    layerVol: { hit: 1.0, pickup: 0.9, ui: 1.0, music: 1.0, ambient: 0.14 },
    maxVoices: { hit: 6, pickup: 4, ui: 5, ambient: 4 }, // 每层同时发声上限，防爆音
    duck: { amount: 0.30, attack: 0.04, hold: 0.35, release: 0.60 }, // 关键时刻音乐压低
    ambient: { windVol: 0.032, minDelay: 30000, maxDelay: 90000 },
    // 每关 BGM 程序化变奏：移调半音 / BPM / 旋律与低音波形
    variations: {
      graveyard: { transpose: 0,  bpm: 132, lead: 'triangle', bass: 'square' },
      lava:      { transpose: -3, bpm: 142, lead: 'sawtooth', bass: 'square' },
      ice:       { transpose: 4,  bpm: 118, lead: 'sine',     bass: 'triangle' },
      swamp:     { transpose: -5, bpm: 124, lead: 'triangle', bass: 'sawtooth' },
      desert:    { transpose: 2,  bpm: 138, lead: 'square',   bass: 'square' },
      void:      { transpose: -7, bpm: 128, lead: 'sawtooth', bass: 'triangle' },
      abyss:     { transpose: -9, bpm: 148, lead: 'sawtooth', bass: 'sawtooth' },
    },
  },
  // P6.5 可读性
  readability: {
    dmgJitterY:  3,     // 伤害飘字 y 偏移随机 ±3px
    dmgJitterSz: 0.5,   // 伤害飘字大小随机 ±0.5
    enemyTextThresh: 200, // >200 敌人减飘字
    enemyPartThresh: 300, // >300 敌人减粒子
    enemyDeepThresh: 400, // >400 敌人再降
  },
  // P6.6 新手引导
  guide: {
    steps: [
      { id: 'move',   text: '拖动屏幕或按 WASD 移动你的召唤师', done: false },
      { id: 'levelup',text: '升级时从三张卡牌中选一张强化随从', done: false },
      { id: 'spell',  text: '点击右下法术按钮释放召唤师法术',   done: false },
    ],
  },
};
