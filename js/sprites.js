// 像素精灵图：用字符画定义，构建为小 canvas，绘制时放大保持像素感
const SPRITE_DEFS = {
  player: {
    p: { m:'#5b3fa8', f:'#f0c8a0', e:'#2a1a3a', P:'#7b54d4', A:'#ffd866', g:'#8a6d3b', o:'#6ee7ff', b:'#2c2440' },
    r: [
      '.....mmm..o.',
      '....mmmmm.o.',
      '...mmmmmmmg.',
      '....ffff..g.',
      '....fefe..g.',
      '....ffff..g.',
      '...PPPPPP.g.',
      '..PPPPPPPPg.',
      '..PAPPPPAPg.',
      '..PPPPPPPP..',
      '..PPPPPPPP..',
      '...PPPPPP...',
      '...PPPPPP...',
      '....bb.bb...',
    ]
  },
  skeleton: {
    p: { w:'#e8e8d8', r:'#ff5050', d:'#b8b8a8' },
    r: [
      '...wwww...',
      '..wwwwww..',
      '..wrwwrw..',
      '..wwwwww..',
      '...wddw...',
      '..wwwwww..',
      '.w.wwww.w.',
      '...wwww...',
      '...wddw...',
      '...w..w...',
      '...w..w...',
      '..ww..ww..',
    ]
  },
  skelgeneral: {
    p: { c:'#cc3333', w:'#f0f0e0', r:'#ff3030', A:'#ffd866', d:'#c0c0b0' },
    r: [
      '......cc......',
      '......cc......',
      '....wwwwww....',
      '...wwwwwwww...',
      '...wrwwwwrw...',
      '...wwwwwwww...',
      '....wwddww....',
      '..AAwwwwwwAA..',
      '.AAwwwwwwwwAA.',
      '.A..wwwwww..A.',
      '....w.dd.w....',
      '....wwwwww....',
      '....w....w....',
      '...ww....ww...',
    ]
  },
  firesprite: {
    p: { r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', e:'#3a1000' },
    r: [
      '....r.....',
      '....rr....',
      '...rrr....',
      '..rrrrr...',
      '.rrOOOrr..',
      '.rOOOOOr..',
      '.rOeYeYO..',
      '.rOYYYYO..',
      '..OYYYY...',
      '...YYY....',
    ]
  },
  flamedemon: {
    p: { h:'#5a1208', r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', e:'#ffffff' },
    r: [
      '.h..........h.',
      '.hh........hh.',
      '..h.rrrrrr.h..',
      '...rrrrrrrr...',
      '..rrOOOOOOrr..',
      '..rOeOOOOeOr..',
      '..rOOOOOOOOr..',
      '..rrOYYYYOrr..',
      '...rOYYYYOr...',
      '..rrOOYYOOrr..',
      '.rr.OOOOOO.rr.',
      '....OO..OO....',
      '...YY....YY...',
    ]
  },
  hawk: {
    p: { b:'#3a6fd8', l:'#6ea8ff', e:'#ffffff', Y:'#ffd23f' },
    r: [
      '....ll......',
      '...lbbl.....',
      '...bebbY....',
      '.lbbbbbb....',
      'lbbbbbbbb...',
      '.llbbbbbbb..',
      '..lll..bbb..',
      '....bb......',
      '...b........',
    ]
  },
  stormlord: {
    p: { z:'#ffe94a', b:'#3a6fd8', l:'#6ea8ff', e:'#ffffff', Y:'#ffd23f' },
    r: [
      '.....zz.........',
      '....zz..........',
      '...zzz..........',
      '.....bb.........',
      '....bbbb........',
      '....bebbbY......',
      '..lbbbbbbb......',
      '.llbbbbbbbb.....',
      'llbbbbbbbbbb....',
      '.lllbbbbbbbbb...',
      '..lll...bbbb....',
      '....bbb..bb.....',
      '...bb...........',
    ]
  },
  turtle: {
    p: { S:'#4f8fd8', i:'#bfe6ff', g:'#7ec850', e:'#143018' },
    r: [
      '....SSSSS....',
      '...SSSSSSS...',
      '..SSiSSiSSS..',
      '..SSSSSSSSS..',
      '..SiSSSiSSS..',
      '...SSSSSSS.gg',
      '....ggggg.gge',
      '...gg...gg.gg',
    ]
  },
  glacier: {
    p: { S:'#4f8fd8', i:'#d8f2ff', g:'#7ec850', e:'#143018' },
    r: [
      '.....i..i..i....',
      '....iSi.iSi.....',
      '...SSSSSSSSSS...',
      '..SSiSSSSiSSS...',
      '.SSSSSiiSSSSSS..',
      '.SiSSSiiSSSSiS..',
      '.SSSSSSSSSSSSS..',
      '..SSSSSSSSSSS.gg',
      '...ggggg.ggg.gge',
      '..gg...gg..gg.gg',
    ]
  },
  wolf: {
    p: { e:'#3c2f55', G:'#ff4d4d', n:'#111111', l:'#5a4a7d' },
    r: [
      '..e.......e..',
      '..ee..eeeeee.',
      '...eeeeeeeee.',
      '...eeeeeGeee.',
      '...elleeeeen.',
      '....llleeee..',
      '....ee...ee..',
      '....e.....e..',
      '...ee....ee..',
    ]
  },
  wolfking: {
    p: { e:'#3c2f55', G:'#ff4d4d', n:'#111111', l:'#5a4a7d', c:'#ffd866', A:'#ffd866' },
    r: [
      '..e..cc....e....',
      '..ee.cc...ee....',
      '...eeeeeeeeee...',
      '...AeeeeeGeee...',
      '...Aeeeeeeeeen..',
      '...Aelleeeeee...',
      '....llleeeee....',
      '....ee....ee....',
      '....e......e....',
      '...ee.....ee....',
    ]
  },
  butterfly: {
    p: { w:'#fff0d8', p:'#ff9ad5', b:'#7a6a40' },
    r: [
      'ww..b..ww',
      'wpw.b.wpw',
      'www.b.www',
      '.ww.b.ww.',
      '..w.b.w..',
    ]
  },
  angel: {
    p: { h:'#ffe94a', f:'#f0c8a0', e:'#333333', G:'#fff6cf', w:'#cfe8ff' },
    r: [
      '....hhhh....',
      '....h..h....',
      '....ffff....',
      '....fefe....',
      'w...ffff...w',
      'ww.GGGGGG.ww',
      'www.GGGG.www',
      'wwwGGGGGGwww',
      'ww.GGGGGG.ww',
      'w..GGGGGG..w',
      '...GGGGGG...',
      '....GGGG....',
      '....f..f....',
    ]
  },
  // ------- 敌人 -------
  bat: {
    p: { W:'#6a4ba0', b:'#3a2a55', r:'#ff5050' },
    r: [
      'W.........W',
      'WW.......WW',
      'WWW.bbb.WWW',
      '.WWbbbbbWW.',
      '..WbrbrbW..',
      '...bbbbb...',
      '....b.b....',
    ]
  },
  zombie: {
    p: { g:'#6f9a4a', r:'#cc2222', d:'#54793a' },
    r: [
      '...gggg...',
      '..gggggg..',
      '..grggrg..',
      '..gggggg..',
      '...gddg...',
      '..gggggg..',
      '.g.gggg.g.',
      '.g.gggg.g.',
      '...gggg...',
      '...gggg...',
      '...g..g...',
      '...g..g...',
      '..gg..gg..',
    ]
  },
  slime: {
    p: { s:'#4ad0a0', i:'#bff5e0', e:'#0c3a2c' },
    r: [
      '...ssss...',
      '..sissss..',
      '.sissssss.',
      '.ssessess.',
      'ssssssssss',
      'ssssssssss',
      '.ssssssss.',
    ]
  },
  ghost: {
    p: { g:'#cfd6ee', e:'#22244a' },
    r: [
      '...gggg...',
      '..gggggg..',
      '.gggggggg.',
      '.ggeggegg.',
      '.gggggggg.',
      '.gggeegggg',
      '.gggggggg.',
      '.gggggggg.',
      '.g.gg.gg.g',
    ]
  },
  brute: {
    p: { o:'#b06a3a', r:'#ff4040', t:'#ffffff', d:'#8a5028' },
    r: [
      '..oooooooooo..',
      '.oooooooooooo.',
      '.oorooooooroo.',
      '.oooooooooooo.',
      '.ooooottooooo.',
      '..oooooooooo..',
      'oo.oooooooo.oo',
      'oo.odddddddo.o',
      '...oooooooo...',
      '...oooooooo...',
      '...ooo..ooo...',
      '...ooo..ooo...',
      '..oooo..oooo..',
    ]
  },
  demon: {
    p: { h:'#3a0d0d', d:'#a02828', r:'#ffe94a', w:'#ffffff' },
    r: [
      'h..........h',
      'hh........hh',
      '.h.dddddd.h.',
      '..dddddddd..',
      '..drddddrd..',
      '..dddddddd..',
      '..ddwwwwdd..',
      '...dddddd...',
      '..d.dddd.d..',
      '....dddd....',
      '....d..d....',
      '...dd..dd...',
    ]
  },
  boss: {
    p: { c:'#ff5050', k:'#2c2440', r:'#ff3030', A:'#6a5acd', s:'#9aa0b8', d:'#1c1630' },
    r: [
      '.cc..........cc.',
      '..cc........cc..',
      '...kkkkkkkkkk...',
      '..kkkkkkkkkkkk..',
      '..kkrkkkkkkrkk..',
      '..kkkkkkkkkkkk..',
      '...kkkkkkkkkk...',
      '..AAkkkkkkkkAA..',
      '.AAkkkkkkkkkkAA.',
      '.A.kkkkkkkkkk.A.',
      's..kkkkkkkkkk..s',
      's..kkk.dd.kkk..s',
      'ss.kkkkkkkkkk.ss',
      '.s.kkkkkkkkkk.s.',
      '...kkk....kkk...',
      '...kkk....kkk...',
      '..kkkk....kkkk..',
    ]
  },
  // ------- 物品/图标 -------
  heart: {
    p: { r:'#ff4060', i:'#ff8ca0' },
    r: [
      '.rr...rr.',
      'rirr.rrrr',
      'rrrrrrrrr',
      'rrrrrrrrr',
      '.rrrrrrr.',
      '..rrrrr..',
      '...rrr...',
      '....r....',
    ]
  },
  gem: {
    p: { b:'#3ad0ff', i:'#d6f6ff' },
    r: [
      '.bbbbb.',
      'biiibbb',
      'bbiibbb',
      '.bbbbb.',
      '..bbb..',
      '...b...',
    ]
  },
  icon_horn: {
    p: { g:'#ffd866', d:'#b8860b' },
    r: [
      '........gg',
      '.......ggg',
      '......gggg',
      '.....gggd.',
      'gg..gggd..',
      'gggggggd..',
      '.ggggg....',
      '..ggg.....',
    ]
  },
  icon_banner: {
    p: { p:'#8a6d3b', r:'#cc3344' },
    r: [
      'p.........',
      'prrrrrrr..',
      'prrrrrrrr.',
      'prrrrrrr..',
      'prrrrr....',
      'p.........',
      'p.........',
      'p.........',
    ]
  },
  icon_drum: {
    p: { w:'#f5e9c8', r:'#b03030', x:'#f5e9c8' },
    r: [
      '..wwwwww..',
      '.wwwwwwww.',
      '.rrrrrrrr.',
      '.rxrrrrxr.',
      '.rrxrrxrr.',
      '.rrrxxrrr.',
      '.rrrrrrrr.',
      '..rrrrrr..',
    ]
  },
  icon_boots: {
    p: { b:'#4ad0ff', w:'#ffffff' },
    r: [
      '..bb..w...',
      '..bb.ww...',
      '..bbww....',
      '..bbb.....',
      '..bbbb....',
      '..bbbbbb..',
      '.bbbbbbbb.',
      '.bbbbbbbb.',
    ]
  },
  icon_magnet: {
    p: { r:'#d04040', w:'#ffffff' },
    r: [
      '.ww....ww.',
      '.rr....rr.',
      '.rr....rr.',
      '.rr....rr.',
      '.rrr..rrr.',
      '.rrrrrrrr.',
      '..rrrrrr..',
    ]
  },
  icon_charm: {
    p: { r:'#ff6ab0', i:'#ffc0dd', y:'#ffe94a' },
    r: [
      'y...y....y',
      '.rr...rr..',
      'rirr.rrrr.',
      'rrrrrrrrr.',
      '.rrrrrrr.y',
      '..rrrrr...',
      'y..rrr....',
      '....r...y.',
    ]
  },
  icon_amulet: {
    p: { g:'#ffd866', r:'#ff4060' },
    r: [
      '...gggg...',
      '..g....g..',
      '.g......g.',
      '.g......g.',
      '..g....g..',
      '...g..g...',
      '....rr....',
      '...rrrr...',
      '...rrrr...',
      '....rr....',
    ]
  },
  // ------- 新召唤物 -------
  orbitblade: {
    p: { w:'#bfe6ff', i:'#ffffff', g:'#ffd866' },
    r: [
      '...i...',
      '..iwi..',
      '..www..',
      '..www..',
      '..www..',
      '..www..',
      '..www..',
      '..www..',
      '.ggggg.',
      '...g...',
      '..ggg..',
    ]
  },
  orbitblade2: {
    p: { w:'#ffe94a', i:'#ffffff', g:'#b8860b' },
    r: [
      '....i....',
      '...iwi...',
      '...www...',
      '...www...',
      '...www...',
      '...www...',
      '...www...',
      '...www...',
      '...www...',
      '.ggggggg.',
      '....g....',
      '...ggg...',
    ]
  },
  golem: {
    p: { s:'#8a8a96', B:'#7dd3ff', d:'#6a6a78' },
    r: [
      '..ssssssss..',
      '.ssssssssss.',
      '.sBssssssBs.',
      '.ssssssssss.',
      '..ssddssss..',
      'ssss.ss.ssss',
      'sss.ssss.sss',
      '.s.ssssss.s.',
      '...ssssss...',
      '...ss..ss...',
      '..sss..sss..',
    ]
  },
  golem2: {
    p: { s:'#7a7a88', B:'#7dd3ff', m:'#5fa052', d:'#5a5a68' },
    r: [
      '...ssssssssss...',
      '..ssssssssssss..',
      '..sBssssssssBs..',
      '..ssssmmssssss..',
      '...ssddssssss...',
      '.ssss.ssss.ssss.',
      '.sss.ssssss.sss.',
      '..s.ssssssss.s..',
      '....ssssssss....',
      '....sss..sss....',
      '...ssss..ssss...',
      '..sssss..sssss..',
    ]
  },
  frog: {
    p: { g:'#6ec24a', d:'#3f8a2a', e:'#101808', y:'#e0ee8a' },
    r: [
      '.gg.....gg.',
      '.geg...geg.',
      '.ggggggggg.',
      'ggggdgdggg.',
      'gyyyyyyyyg.',
      '.gyyyyyyg..',
      '..gg...gg..',
      '.gg.....gg.',
    ]
  },
  toadking: {
    p: { g:'#5fae3a', d:'#3c7a26', e:'#200a20', y:'#d8e85a', P:'#b05ad0', c:'#ffd866' },
    r: [
      '..c...cc...c..',
      '..cc..cc..cc..',
      '..gg......gg..',
      '..geg....geg..',
      '.gggggggggggg.',
      '.ggPggddggPgg.',
      'gggggggggggggg',
      'gyyyyyyyyyyyyg',
      '.gyyyyyyyyyyg.',
      '..ggg....ggg..',
      '.gg........gg.',
    ]
  },
  reaper: {
    p: { k:'#3a3a52', e:'#9fffec', s:'#c8c8d8', h:'#8a6d3b' },
    r: [
      '..ssssssss..',
      '.ss......h..',
      '.........h..',
      '..kkkk...h..',
      '.kkkkkk..h..',
      '.kekkek..h..',
      '.kkkkkk..h..',
      '..kkkkk..h..',
      '.kkkkkkk.h..',
      '.kkkkkkkkh..',
      '..kkkkk..h..',
      '...kkk......',
    ]
  },
  reaper2: {
    p: { k:'#2c2440', e:'#d966ff', s:'#e8e8f8', h:'#8a6d3b', A:'#ffd866' },
    r: [
      '..ssssssssss..',
      '.sss.......h..',
      '.ss........h..',
      '...kkkk....h..',
      '..kkkkkk...h..',
      '..kekkek...h..',
      '..kkkkkk...h..',
      '.AAkkkkkAA.h..',
      '.AkkkkkkkA.h..',
      '..kkkkkkkk.h..',
      '..kkkkkkkkkh..',
      '...kkkkk...h..',
      '....kkk.......',
      '.....k........',
    ]
  },
  queenbee: {
    p: { y:'#ffd23f', k:'#2a2118', w:'#dfeaff', e:'#1a1208' },
    r: [
      '.k......k.',
      '..k....k..',
      '.www..www.',
      '.wwwwwwww.',
      '..ykykyk..',
      '.yyekkeyy.',
      '.yyyyyyyy.',
      '..ykykyk..',
      '...yyyy...',
      '....kk....',
    ]
  },
  hivelord: {
    p: { y:'#ffd23f', k:'#2a2118', w:'#eef4ff', e:'#1a1208', c:'#fff0f0' },
    r: [
      '...c...cc...c..',
      '...cc..cc..cc..',
      '..k.........k..',
      '...k.......k...',
      '..wwww...wwww..',
      '.wwwwwwwwwwwww.',
      '..yykykykykyy..',
      '.yyyekk.kkeyyy.',
      '.yyyyyyyyyyyyy.',
      '..yykykykykyy..',
      '...yyyyyyyyy...',
      '.....ykyky.....',
      '......kkk......',
      '.......k.......',
    ]
  },
  // ------- P2.4 B 形态进化精灵（基于 A 形态改配色 + 轮廓差异）-------
  skelgiant: {
    p: { c:'#3aaa3a', w:'#d8e8d0', r:'#ff3030', A:'#7dff9a', d:'#a0c0a0', s:'#5a8a5a' },
    r: [
      '.......ss.......',
      '......sccs......',
      '......sccs......',
      '....wwwwwwww....',
      '...wwwwwwwwww...',
      '...wrwwwwwwrw...',
      '...wwwwwwwwww...',
      '....wwddddww....',
      '.AAAwwwwwwwwAAA.',
      'AAAAwwwwwwwwAAAA',
      '.AA.wwwwwwww.AA.',
      '....w.dddd.w....',
      '....wwwwwwww....',
      '....w......w....',
      '...ww......ww...',
      '..www......www..',
    ]
  },
  flameember: {
    p: { h:'#1a0a3a', r:'#9f3adf', O:'#d06eff', Y:'#ffd23f', e:'#ffffff', i:'#c06eff' },
    r: [
      '.h............h.',
      '..h..........h..',
      '..hh..iiii..hh..',
      '...hhrrrrrrhh...',
      '..rrrOOOOOOrrr..',
      '.rrOOOOOOOOOOrr.',
      '.rOeOOOOOOOOeOr.',
      '.rOOYYYYYYYYOOr.',
      '..OOYYYYYYYYOO..',
      '..rOOYYYYYYOOr..',
      '.rr.OOOOOOOO.rr.',
      '....OO.OO.OO....',
      '...YY..YY..YY...',
    ]
  },
  stormjudge: {
    p: { z:'#b06eff', b:'#4a3a8a', l:'#8a6ad0', e:'#ffe94a', Y:'#ffd23f', A:'#c06eff' },
    r: [
      '.....zz.........',
      '....zzz.........',
      '...zzzz.........',
      '....bbb.........',
      '...bbbbb........',
      '...bebAbAY......',
      '..lbbbbbbb......',
      '.llbbbbbbbb.....',
      'llbbbbbbbbbb....',
      '.lllbbbbbbbbb...',
      '..lll...bbbb....',
      '....bbb..bb.....',
      '...bb...........',
    ]
  },
  iceguardian: {
    p: { S:'#3a6a9a', i:'#bfe6ff', g:'#5a8a5a', e:'#0a2018', A:'#6ee7ff', d:'#2a4a6a' },
    r: [
      '....AA....',
      '...AAAA...',
      '..SSSSSS..',
      '.SSiSSiSS.',
      '.SSSSSSSS.',
      '.SiSSSiSS.',
      '.SSSSSSSS.',
      '..SSSSSS.A',
      '.Agggg.A.A',
      'Ag...gggAg',
      'A......g.A',
    ]
  },
  wolfhunter: {
    p: { e:'#2a1a4a', G:'#ff4d4d', n:'#000000', l:'#7a3acd', c:'#c06eff', A:'#ffd866', s:'#4a2a7a' },
    r: [
      '..e..sss...e....',
      '..ee.ss.ss.ee...',
      '...seeeeeeees...',
      '...AeeeeeGees...',
      '...Aeeeeeeeeesn.',
      '...Aelleeeeees..',
      '....llleeeees...',
      '....ee....ees...',
      '....e......es...',
      '...ee......ees..',
      '..eee.......ees.',
    ]
  },
  lightjudge: {
    p: { h:'#c06eff', f:'#f0c8a0', e:'#333333', G:'#fff6cf', w:'#e8c0ff', l:'#ffd23f' },
    r: [
      '....hhhh....',
      '....h..h....',
      '....ffff....',
      '....fefe....',
      'l...ffff...l',
      'll.GGGGGG.ll',
      'lll.GGGG.lll',
      'lllGGGGGGlll',
      'll.GGGGGG.ll',
      'l..GGGGGG..l',
      '...GGGGGG...',
      '....GGGG....',
      '....f..f....',
    ]
  },
  bladeaura: {
    p: { w:'#b06eff', i:'#ffffff', g:'#7a3acd', s:'#c06eff' },
    r: [
      '....i....',
      '...isi...',
      '...sws...',
      '...sws...',
      '...sws...',
      '...sws...',
      '...sws...',
      '...sws...',
      '...sws...',
      '.sssssss.',
      '.ggggggg.',
      '...gsg...',
      '..ssgss..',
    ]
  },
  rockfortress: {
    p: { s:'#5a5a68', B:'#6ee7ff', m:'#3a8a3a', d:'#4a4a58', A:'#ffd866', g:'#6a8a6a' },
    r: [
      '....AAAAAAAA....',
      '...ssssssssss...',
      '..ssssssssssss..',
      '.sBssssssssssBs.',
      '.ssssmmmmmmssss.',
      '.sssddddddddsss.',
      'ssss.ssss.ssssss',
      'sss.ssssss.sssss',
      'ss.ssssssss.ss.s',
      '..ssssssssssss..',
      '..sss....ssss...',
      '.ssss....sssss..',
      '.sssss..sssss..',
      'ssssss..ssssss..',
    ]
  },
  toadvenom: {
    p: { g:'#3a8a2a', d:'#1a4a18', e:'#0a1808', y:'#b8e84a', P:'#9f3adf', c:'#7dff9a', v:'#5ab83a' },
    r: [
      '..v...vv...v..',
      '..vv..vv..vv..',
      '..gg......gg..',
      '..geg....geg..',
      '.gggggggggggg.',
      '.ggPggddggPgg.',
      'gggggggggggggg',
      'gyyyyyyyyyyyyg',
      '.gyyyyyyyyyyg.',
      '..ggg....ggg..',
      '.gg........gg.',
      '.vv........vv.',
    ]
  },
  reapermark: {
    p: { k:'#1a0a2a', e:'#c06eff', s:'#d8c0ff', h:'#8a6d3b', A:'#ffd866', m:'#9f3adf' },
    r: [
      '..ssssssssss..',
      '.sss.......h..',
      '.ss....mm..h..',
      '...kkkk.mmm.h.',
      '..kkkkkk.mmmh.',
      '..kekkek...h..',
      '..kkkkkk...h..',
      '.AAkkkkkAA.h..',
      '.AkkkkkkkA.h..',
      '..kkkkkkkk.h..',
      '..kkkkkkkkkh..',
      '...kkkkk...h..',
      '....kkk.......',
      '.....k........',
    ]
  },
  beeassassin: {
    p: { y:'#c06eff', k:'#1a0e08', w:'#eef4ff', e:'#1a1208', c:'#ffd23f', s:'#9f3adf' },
    r: [
      '...s...ss...s..',
      '...ss..ss..ss..',
      '..k.........k..',
      '...k.......k...',
      '..wwww...wwww..',
      '.wwwwwwwwwwwww.',
      '..yykykykykyy..',
      '.yysekk.kkesyy.',
      '.yyyyyyyyyyyyy.',
      '..yykykykykyy..',
      '...yyyyyyyyy...',
      '.....ykyky.....',
      '......kkk......',
      '.......k.......',
    ]
  },
  // ------- 掉落物 -------
  chest: {
    p: { w:'#a8703c', W:'#8a5a2c', g:'#ffd866' },
    r: [
      '.wwwwwwwwww.',
      'wwggwwwwggww',
      'wwwwwggwwwww',
      'WWWWWggWWWWW',
      'WggWWggWWggW',
      'WWWWWggWWWWW',
      'WWWWWWWWWWWW',
      '.WWWWWWWWWW.',
    ]
  },
  coin: {
    p: { g:'#ffd866', d:'#b8860b' },
    r: [
      '.gggg.',
      'gggggg',
      'ggddgg',
      'ggddgg',
      'gggggg',
      '.gggg.',
    ]
  },
  bomb: {
    p: { b:'#2c2c38', i:'#6a6a80', s:'#ff9040' },
    r: [
      '......ss..',
      '.....s....',
      '....ss....',
      '...bbbb...',
      '..bbbbbb..',
      '.bbibbbbb.',
      '.bibbbbbb.',
      '.bbbbbbbb.',
      '..bbbbbb..',
      '...bbbb...',
    ]
  },
  chicken: {
    p: { m:'#c8853c', i:'#e0a050', w:'#fff5e0' },
    r: [
      '...mmmm...',
      '..mimmmm..',
      '.mimmmmmm.',
      '.mmmmmmm..',
      '..mmmmm...',
      '....ww....',
      '....ww....',
      '...w..w...',
    ]
  },
  // ------- 财宝哥布林（会逃跑，击杀爆金币）-------
  goblin: {
    p: { g:'#4ec07a', G:'#2f8a52', e:'#14240f', m:'#173a22', y:'#ffd866', Y:'#b8860b' },
    r: [
      '....g..g....',
      '....gggg....',
      '...gggggg...',
      '..ggeggegg..',
      '..gggggggg..',
      '...gmmmmg...',
      '..GGGGGGGG..',
      '.GGGGGGGGyy.',
      '.GG.GG.GYyy.',
      '..G..G..yY..',
      '..G..G..G...',
    ]
  },
  // ------- 暗影弓手（远程）-------
  archer: {
    p: { c:'#7a52c0', C:'#4a2f78', s:'#caa0ff', e:'#1f1030', w:'#d8c0ff' },
    r: [
      '....ccc.....',
      '...ccccc....',
      '..cCCCCCc...',
      '..cseese c..',
      '..cCCCCCc...',
      '...cCCCc.w..',
      '..wcCCCcww..',
      '.w.cCCCc.w..',
      '...cCCCc....',
      '...cC.Cc....',
      '..cc...cc...',
    ]
  },
  // ------- 自爆魔（贴近引爆）-------
  bomber: {
    p: { r:'#d05a3a', R:'#8a3320', s:'#ffd23f', e:'#2a0e08', y:'#ff9040' },
    r: [
      '.....s......',
      '....s.......',
      '...rrrr.....',
      '..rrrrrr....',
      '.rreyyerr...',
      '.rrrrrrrr...',
      '.rRrrrrRr...',
      '.RRrrrrRR...',
      '..RRRRRR....',
      '...RRRR.....',
    ]
  },
  // ------- 增益祭坛（神龛）-------
  shrine: {
    p: { s:'#bfe6ff', S:'#5a8acd', c:'#6ee7ff', b:'#3a3550', B:'#26223a', g:'#ffd866' },
    r: [
      '.....g......',
      '....ccc.....',
      '...csssc....',
      '...cSsSc....',
      '...cSsSc....',
      '...cSsSc....',
      '....csc.....',
      '.....c......',
      '...BBBBB....',
      '..bbbbbbb...',
      '..bBbBbBb...',
    ]
  },
  // ------- 墓碑障碍物（graveyard 关卡地形） -------
  tombstone: {
    p: { g:'#7a7a88', d:'#5a5a66', s:'#2a2a30', e:'#15151c' },
    r: [
      '..gggg..',
      '.gggggg.',
      '.gggggg.',
      '.gggggg.',
      'gggggggg',
      'gddggddg',
      'gggggggg',
      'gggggggg',
      'gssggssg',
      'ssssssss',
    ]
  },
  // ------- 神秘商人（NPC，兜帽行商，身背金币袋） -------
  merchant: {
    p: { h:'#7a5acd', H:'#4a3a7a', f:'#e8c8a0', e:'#2a1a3a', g:'#ffd866', d:'#b8860b', s:'#5a4a7a', b:'#6a5a3a', c:'#ffe94a' },
    r: [
      '....hhh....',
      '...hHHHh...',
      '..hHHHHHh..',
      '..hfffffh..',
      '..hfefe.fh.',
      '..hhhhhhh..',
      '.bssHHHssb.',
      'bsHHHgHHsb.',
      '.bHgggdgHb.',
      '.bHgdcdgHb.',
      '.bHgggggHb.',
      '..b.....b..',
      '..ss...ss..',
    ]
  },
  // —— P3.1 第一批新随从精灵 ——
  flameguard: {
    p: { s:'#8a3a1a', r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', f:'#f0c8a0', e:'#2a1008', d:'#5a2a18' },
    r: [
      '..ssssss..',
      '.ssOOOOss.',
      '.sOYYOOOs.',
      '.sOdddds..',
      'ssOOOYOss.',
      'ssdfffds..',
      '.sdfefd s.',
      '.sdfffd s.',
      '..s..s.s.',
      '..s..s.s.',
      '..ss.ss.s.',
    ]
  },
  lavawall: {
    p: { s:'#5a1a08', r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', f:'#f0c8a0', e:'#2a1008', d:'#8a3a1a', A:'#ffd866' },
    r: [
      '.ssssssssss.',
      '.sOOOOOOOOs.',
      'ssOYYYYYYOss',
      'sOddffffddOs',
      'sOAffffffAOs',
      'sOAfefeffAOs',
      'sOAffffffAOs',
      '.sddffffdds.',
      '..sss..sss..',
      '..sss..sss..',
      '..sss..sss..',
    ]
  },
  flamejudge: {
    p: { h:'#2a0a1a', r:'#9f3adf', O:'#d06eff', Y:'#ffd23f', f:'#f0c8a0', e:'#ffffff', d:'#5a1a3a', A:'#c06eff' },
    r: [
      '.h........h.',
      '.hh..AA..hh.',
      '..h.OOOO.h..',
      '..sOYYYYOs..',
      '.sOddffdds..',
      'sOAfffffAOs.',
      'sOAfefefAOs.',
      'sOAfffffAOs.',
      '.sddfffdds..',
      '..sss..sss..',
      '..sss..sss..',
    ]
  },
  pyromancer: {
    p: { k:'#2a1a0a', r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', e:'#ffffff', d:'#5a2a18', h:'#8a3a1a' },
    r: [
      '...kkkk...',
      '..khhhhk..',
      '.khddddhk.',
      '.kdffffdk.',
      '.kefefedk.',
      '.kdddddkk.',
      'kOOOOOOk..',
      'kOYYYYOk..',
      '.kOOOOk...',
      '..kkkk....',
    ]
  },
  pyromaster: {
    p: { k:'#1a0a04', r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', e:'#ffffff', d:'#8a3a1a', h:'#cd5a2a', A:'#ffd866' },
    r: [
      '..AAAAAAAA..',
      '..khhhhhhk..',
      '.khddddddhk.',
      '.kdffffffdk.',
      '.kefefefedk.',
      '.kdddddddk..',
      'kOOOOOOOOk..',
      'kOYYYYYYOk..',
      'kOOOOOOOOk..',
      '.kOOOOOOk...',
      '..kkkkkk....',
    ]
  },
  ashlord: {
    p: { k:'#1a0a1a', a:'#6a6a6a', r:'#9f3adf', O:'#d06eff', Y:'#ffd23f', e:'#ffffff', d:'#3a2a3a', A:'#c06eff' },
    r: [
      '..AAAAAAAA..',
      '..kkaaaakk..',
      '.kadddddak..',
      '.kdfffffdk..',
      '.kefefefedk.',
      '.kdddddddk..',
      'kOOOOOOOOk..',
      'kOYYYYYYOk..',
      'kOOOOOOOOk..',
      '.kOOOOOOk...',
      '..kkkkkk....',
    ]
  },
  stormseer: {
    p: { b:'#2a4a8a', l:'#6ea8ff', e:'#ffffff', Y:'#ffd23f', d:'#1a2a4a', s:'#bfe6ff' },
    r: [
      '..bbbbbb..',
      '.blllllb.',
      '.blelelb.',
      '.bllllllb',
      'bllddddllb',
      'blllssllb.',
      '.blllllb.',
      '..bb..bb..',
      '..bb..bb..',
      '..bb..bb..',
    ]
  },
  stormweaver: {
    p: { b:'#1a3a6a', l:'#6ea8ff', e:'#ffffff', Y:'#ffd23f', d:'#2a4a8a', s:'#bfe6ff', A:'#9fd8ff' },
    r: [
      '..AAAAAAAA..',
      '.bbllllllbb.',
      '.blellelb.',
      '.bllllllllb',
      'bllddddddllb',
      'bllssssllb..',
      '.blllllllb..',
      '..bbb..bbb..',
      '..bbb..bbb..',
      '..bbb..bbb..',
    ]
  },
  doomprophecy: {
    p: { b:'#2a1a4a', l:'#9f6eff', e:'#ffe94a', Y:'#ffd23f', d:'#1a0a2a', s:'#c06eff', A:'#ffd866' },
    r: [
      '..AAAAAAAA..',
      '.bbsllllsbb.',
      '.bsleleslb..',
      '.bsllllllsb.',
      'bslddddddlsb',
      'bsllsssslsb.',
      '.bslllllsb..',
      '..bbb..bbb..',
      '..bbb..bbb..',
      '..bbb..bbb..',
    ]
  },
  frostarcher: {
    p: { c:'#5ab8e8', i:'#dff5ff', w:'#ffffff', e:'#1a3a55', b:'#4a7ac0', y:'#bfe6ff' },
    r: [
      '...cccc...',
      '..ciiiic..',
      '.ciweewic.',
      '.ciiiiiic.',
      '..ciiwic..',
      '..cddddc..',
      '.ccddddcc.',
      'c.ccddcc.c',
      '..c....c..',
      '..c....c..',
      '..cc..cc..',
    ]
  },
  polarhunter: {
    p: { c:'#3a8ad8', i:'#dff5ff', w:'#ffffff', e:'#0a2a45', b:'#2a5a9a', y:'#bfe6ff', A:'#6ee7ff' },
    r: [
      '..AAAAAAAA..',
      '..cciiiicc..',
      '.ciweeweic..',
      '.ciiiiiiiic.',
      '..ciiwwic...',
      '..cdddddc...',
      '.ccdddddcc..',
      'c.ccd ddc.c.',
      '..c.....c...',
      '..c.....c...',
      '..cc...cc...',
    ]
  },
  wintergod: {
    p: { c:'#1a4a8a', i:'#dff5ff', w:'#ffffff', e:'#0a1a35', b:'#0a2a5a', y:'#bfe6ff', A:'#ffd866', g:'#6ee7ff' },
    r: [
      '..AAAAAAAA..',
      '..gcciiiicg.',
      '.gciweeweicg',
      '.ciiiiiiiic.',
      '..ciiwwiic..',
      '..cddddddc..',
      '.ccddddddcc.',
      'c.ccd..dcc.c',
      '..c......c..',
      '..c......c..',
      '..cc....cc..',
    ]
  },
  templar: {
    p: { a:'#ffd866', w:'#fff6cf', s:'#e8d8a0', e:'#5a4a1a', d:'#b8860b', f:'#f0c8a0', g:'#c8a83a' },
    r: [
      '..aaaaaa..',
      '.asassasa.',
      '.aSSSSSSa.',
      '.aSwwwwSa.',
      '.aSweewSa.',
      '.aSwwwwSa.',
      'aSSSggSSSa',
      'aSddddddSa',
      '.aSffffSa.',
      '.aSf..fSa.',
      '..aa..aa..',
    ]
  },
  holyfortress: {
    p: { a:'#ffd866', w:'#fff6cf', s:'#e8d8a0', e:'#5a4a1a', d:'#b8860b', f:'#f0c8a0', g:'#c8a83a', A:'#ffe94a', S:'#fff0d8' },
    r: [
      '..AAAAAAAA..',
      '.aSSSSSSSSa.',
      'aSSwwwwwwSSa',
      'aSweeeeeewSa',
      'aSwwwwwwwwSa',
      'aSSSggggSSSa',
      'aSSddddd dSSa',
      '.aSffffffSa.',
      '.aSf....fSa.',
      '..aa....aa..',
      '..aa....aa..',
    ]
  },
  judgeknight: {
    p: { a:'#ffd866', w:'#fff6cf', s:'#e8d8a0', e:'#5a4a1a', d:'#9f6eff', f:'#f0c8a0', g:'#c86eff', A:'#c06eff', S:'#fff0d8' },
    r: [
      '..AAAAAAAA..',
      '.aSSSSSSSSa.',
      'aSSwwwwwwSSa',
      'aSweeeeeewSa',
      'aSwwwwwwwwSa',
      'aSSSggggSSSa',
      'aSSddddd dSSa',
      '.aSffffffSa.',
      '.aSf....fSa.',
      '..aa....aa..',
      '..aa....aa..',
    ]
  },
  plaguewitch: {
    p: { g:'#5a8a3a', d:'#2a4a18', e:'#0a1808', y:'#b8e84a', P:'#9f3adf', c:'#7ec850', p:'#6a4a8a' },
    r: [
      '...pppp...',
      '..phhhhp..',
      '.pheeehp..',
      '.phegehp..',
      '.phggghp..',
      'ppggddggpp',
      '.pgyyyygp.',
      '..pggggp..',
      '..p....p..',
      '..p....p..',
      '..pp..pp..',
    ]
  },
  plaguemother: {
    p: { g:'#3a6a2a', d:'#1a3a18', e:'#0a1808', y:'#b8e84a', P:'#9f3adf', c:'#7ec850', p:'#5a3a7a', A:'#c06eff' },
    r: [
      '..AAAAAAAA..',
      '..pppppppp..',
      '.ppheeeeehpp.',
      '.phegegehp.',
      '.phggggghp.',
      'ppggddggpp.',
      'pgyyyyyypg.',
      '.pgyyyygp..',
      '..pggggp...',
      '..p....p...',
      '..pp..pp...',
    ]
  },
  rotqueen: {
    p: { g:'#2a5a1a', d:'#0a2a08', e:'#0a1808', y:'#9be84a', P:'#c06eff', c:'#5ab83a', p:'#7a3a9a', A:'#c06eff', s:'#d06eff' },
    r: [
      '..ssAAAAss..',
      '..pppppppp..',
      '.ppheeeeehpp.',
      '.phegegehp.',
      '.phggggghp.',
      'ppggddggpp.',
      'pgyyyyyypg.',
      '.pgyyyygp..',
      '..pggggp...',
      '..p....p...',
      '..pp..pp...',
    ]
  },
  bonearcher: {
    p: { w:'#e8e8d8', d:'#b8b8a8', e:'#1a1a1a', b:'#8a6d3b', r:'#ff5050', y:'#ffd866' },
    r: [
      '...wwww...',
      '..wwwwww..',
      '..weewew..',
      '..wwwwww..',
      '...wddw...',
      '..wwwwww..',
      'ww.www.ww.',
      'w..www..w.',
      '...wbw....',
      '...www....',
      '...w.w....',
      '...w.w....',
    ]
  },
  bonesniper: {
    p: { w:'#f0f0e0', d:'#c0c0b0', e:'#1a1a1a', b:'#b8860b', r:'#ff3030', y:'#ffd866', A:'#ffd866' },
    r: [
      '....AAAA....',
      '...wwwwww...',
      '..wwwwwwww..',
      '..weewewew..',
      '..wwwwwwww..',
      '...wddddw...',
      '..wwwwwwww..',
      'ww..wwww..ww',
      'w...wbw...w.',
      '....www.....',
      '....w.w.....',
      '....w.w.....',
    ]
  },
  undeadhunter: {
    p: { w:'#d8d8c8', d:'#a0a090', e:'#0a0a0a', b:'#8a6d3b', r:'#ff3030', y:'#c06eff', A:'#c06eff', s:'#9f3adf' },
    r: [
      '....ssss....',
      '...wwwwww...',
      '..wwwwwwww..',
      '..weewewew..',
      '..wwwwwwww..',
      '...wddddw...',
      '..wwwwwwww..',
      'ww..wwww..ww',
      'w...wbw...w.',
      '....www.....',
      '....w.w.....',
      '....w.w.....',
    ]
  },
  // —— P3.1 第二批新随从精灵 ——
  lightpriest: {
    p: { g:'#ffe680', w:'#fff6cf', y:'#ffd23f', e:'#ffffff', d:'#c0a040', A:'#ffd866' },
    r: [
      '...gggg...',
      '..gwwwwg..',
      '.gwewewg..',
      '.gwwwwwg..',
      '..gddddg..',
      '.AwwwwwwA.',
      '.AwewewwA.',
      '.AwwwwwwA.',
      '..g..g.g..',
      '..g..g.g..',
      '..gg.gg...',
    ]
  },
  lightoracle: {
    p: { g:'#ffd866', w:'#ffffff', y:'#ffd23f', e:'#ffe680', d:'#c0a040', A:'#fff6cf', s:'#ffe680' },
    r: [
      '..AAAAAAAA..',
      '..gwwwwwwg..',
      '.gwewewewg..',
      '.gwwwwwwwg..',
      '..gdddddg..',
      'AAwwwwwwwAA.',
      'AweweewewA..',
      'AAwwwwwwwAA.',
      '..g..g..g..',
      '..g..g..g..',
      '..gg.gg.g..',
    ]
  },
  pathjudge: {
    p: { g:'#c0a040', w:'#ffe680', y:'#ffd23f', e:'#ffffff', d:'#8a6a20', A:'#ffd866', s:'#ff9040' },
    r: [
      '..AAAAAAAA..',
      '..gssssssg..',
      '.gsewewesg..',
      '.gsssssssg..',
      '..gdddddg..',
      'AAwwwwwwwAA.',
      'AweweewewA..',
      'AAwwwwwwwAA.',
      '..s..s..s..',
      '..s..s..s..',
      '..ss.ss.s..',
    ]
  },
  icegolem: {
    p: { i:'#6ee7ff', b:'#bfe6ff', d:'#3a8acc', e:'#ffffff', w:'#dff2ff', s:'#6ea8ff' },
    r: [
      '..iiiiii..',
      '.ibbbbbbi.',
      '.ibebwebwi',
      '.ibbbbbbbi',
      'ibdddddbi.',
      'ibbssbbbi.',
      '.ibbbbbbi.',
      '..ii..ii..',
      '..ii..ii..',
      '..ii..ii..',
    ]
  },
  glacierpull: {
    p: { i:'#6ee7ff', b:'#dff2ff', d:'#2a6aaa', e:'#ffffff', w:'#ffffff', s:'#6ea8ff', A:'#bfe6ff' },
    r: [
      '..AAAAAAAA..',
      '.iiiiiiiiii.',
      '.ibbbbbbbbi.',
      'ibebwwwebi..',
      'ibbbbbbbbi..',
      'ibbssssbbi..',
      '.ibbbbbbi...',
      '..iii..iii..',
      '..iii..iii..',
      '..iii..iii..',
    ]
  },
  iceexecutioner: {
    p: { i:'#6ea8ff', b:'#bfe6ff', d:'#1a4a8a', e:'#ffffff', w:'#dff2ff', s:'#3a6acc', A:'#6ee7ff' },
    r: [
      '..AAAAAAAA..',
      '.iiiiiiiiii.',
      '.ibbbbbbbbi.',
      'ibebwwwebi..',
      'ibbdddddbi..',
      'ibssAAAAbi..',
      '.ibbbbbbi...',
      '..iii..iii..',
      '..iii..iii..',
      '..iii..iii..',
    ]
  },
  windsong: {
    p: { l:'#6ea8ff', b:'#bfe6ff', e:'#ffffff', w:'#dff2ff', d:'#3a6aaa', s:'#9fd8ff' },
    r: [
      '....ll....',
      '...lbbl...',
      '..lbewbl..',
      '..lbbbbl..',
      '.lbddddbl.',
      '.lbssssbl.',
      '..lbbbbl..',
      '...ll.ll..',
      '....l.l...',
      '....l.l...',
    ]
  },
  windmaiden: {
    p: { l:'#9fd8ff', b:'#dff2ff', e:'#ffffff', w:'#ffffff', d:'#4a8acc', s:'#bfe6ff', A:'#6ea8ff' },
    r: [
      '..AAAAAAAA..',
      '...llllll...',
      '..lbwwwwbl..',
      '..lbewebl...',
      '.lbdddddbl..',
      '.lbssssbl...',
      '..lbbbbbl...',
      '...ll.ll....',
      '....l.l.....',
      '....l.l.....',
    ]
  },
  stormsinger: {
    p: { l:'#6ea8ff', b:'#bfe6ff', e:'#ffffff', w:'#dff2ff', d:'#2a4a8a', s:'#b08aff', A:'#9fd8ff' },
    r: [
      '..AAAAAAAA..',
      '...llllll...',
      '..lbwwwwbl..',
      '..lbewebl...',
      '.lbdddddbl..',
      '.lbssssbl...',
      '..lbbbbbl...',
      '...ll.ll....',
      '....l.l.....',
      '....l.l.....',
    ]
  },
  corruptbeast: {
    p: { g:'#7ec850', d:'#4a8a2a', e:'#0a0a0a', b:'#5ab83a', o:'#9be84a', t:'#3a6a1a' },
    r: [
      '..gggggg..',
      '.gbbbbbbg.',
      '.gbebeebg.',
      '.gbbbbbbg.',
      'gbbddddbbg',
      'gbbotttobg',
      '.gbbbbbbg.',
      '..gg.gg..',
      '..gg.gg..',
      '..gg.gg..',
    ]
  },
  corrupttyrant: {
    p: { g:'#5ab83a', d:'#3a6a1a', e:'#0a0a0a', b:'#7ec850', o:'#9be84a', t:'#2a4a0a', A:'#c8ff4a' },
    r: [
      '.ggggggggg.',
      'gbbbbbbbb g',
      'gbebebeebg.',
      'gbbbbbbbb g',
      'gbbdddddb g',
      'gbbotttobg.',
      '.gbbbbbbg..',
      '..gg.gg.g..',
      '..gg.gg.g..',
      '..gg.gg.g..',
    ]
  },
  plaguecolossus: {
    p: { g:'#4a8a2a', d:'#2a4a0a', e:'#0a0a0a', b:'#5ab83a', o:'#7ec850', t:'#1a3a08', A:'#9be84a' },
    r: [
      'AAAAAAAAAAA',
      'gbbbbbbbbbg',
      'gbebebeebg.',
      'gbbbbbbbbbg',
      'gbbodddobg.',
      'gbboooobg..',
      '.gbbbbbbg..',
      '..gg.gg.g..',
      '..gg.gg.g..',
      '..gg.gg.g..',
    ]
  },
  deathcleric: {
    p: { w:'#a8c0d0', d:'#6a8a9a', e:'#0a0a0a', b:'#c0d0d8', y:'#c06eff', A:'#a8c0d0', s:'#7ec850' },
    r: [
      '...wwww...',
      '..wwwwww..',
      '..wewwew..',
      '..wwwwww..',
      '...wddw...',
      '.AwsssswA.',
      '.AweweewA.',
      '.AwwwwwwA.',
      '...w..w...',
      '...w..w...',
      '..ww..ww..',
    ]
  },
  bonepriest: {
    p: { w:'#c0d0d8', d:'#8aa0b0', e:'#0a0a0a', b:'#dff2ff', y:'#c06eff', A:'#bfe6ff', s:'#7ec850' },
    r: [
      '..AAAAAAAA..',
      '..wwwwwwww..',
      '.wwewwweww..',
      '.wwwwwwwwww.',
      '..wddddddw..',
      'AAwssssswAA.',
      'AAweweewAA..',
      'AAwwwwwwAA..',
      '...w..w.....',
      '...w..w.....',
      '..ww..ww....',
    ]
  },
  deathhighpriest: {
    p: { w:'#a8c0d0', d:'#5a7a8a', e:'#0a0a0a', b:'#c06eff', y:'#9f3adf', A:'#d8b0ff', s:'#7ec850' },
    r: [
      '..AAAAAAAA..',
      '..wwwwwwww..',
      '.wwewwweww..',
      '.wwwwwwwwww.',
      '..wddddddw..',
      'AAysssssyAA.',
      'AAyeweeyAA..',
      'AAyyyyyyAA..',
      '...w..w.....',
      '...w..w.....',
      '..ww..ww....',
    ]
  },
  emberbound: {
    p: { r:'#ff6a2a', O:'#ff8c4a', Y:'#ffd23f', e:'#ffffff', d:'#8a3a1a', f:'#f0c8a0', k:'#2a1008' },
    r: [
      '...kkkk...',
      '..krrrrk..',
      '.kreOerOk.',
      '.krrrrrrk.',
      '..kdddkk..',
      'kOOOOOOk..',
      'kOYfffYOk.',
      'kOffffoOk.',
      '.kOOOOk...',
      '..kkkk....',
    ]
  },
  flamewarden: {
    p: { r:'#ff6a2a', O:'#ff8c4a', Y:'#ffd23f', e:'#ffffff', d:'#8a3a1a', f:'#f0c8a0', k:'#1a0a04', A:'#ffd866' },
    r: [
      '..AAAAAAAA..',
      '..krrrrrrk..',
      '.kreOerOrk..',
      '.krrrrrrrk..',
      '..kdddddkk..',
      'kOOOOOOOOk..',
      'kOYffffYOk..',
      'kOfffffoOk..',
      '.kOOOOOOk...',
      '..kkkkkk....',
    ]
  },
  embervessel: {
    p: { r:'#9f3adf', O:'#d06eff', Y:'#ffd23f', e:'#ffffff', d:'#5a1a3a', f:'#f0c8a0', k:'#2a0a1a', A:'#c06eff' },
    r: [
      '..AAAAAAAA..',
      '..krrrrrrk..',
      '.kreOerOrk..',
      '.krrrrrrrk..',
      '..kdddddkk..',
      'kOOOOOOOOk..',
      'kOYffffYOk..',
      'kOYYYYYYOk..',
      '.kOOOOOOk...',
      '..kkkkkk....',
    ]
  },
  // —— P2.5 Union 合体超随从精灵（金色光环风格）——
  union_deathguard: {
    p: { w:'#e8e8d8', d:'#b8b8a8', e:'#0a0a0a', A:'#ffd866', r:'#ff3030', y:'#c06eff', s:'#5fe88a' },
    r: [
      '..AAAAAAAA..',
      '...wwwwww...',
      '..wewwewww..',
      '..wwwwwwww..',
      'AAwwddwwAA..',
      'AwsswwsswA..',
      'AwewwwwwA...',
      'AAwwwwwwAA..',
      '...w..w.....',
      '..ww..ww....',
    ]
  },
  union_stormfire: {
    p: { r:'#e3401f', O:'#ff8c1a', Y:'#ffd23f', e:'#ffffff', l:'#6ea8ff', A:'#ffd866', s:'#9fd8ff' },
    r: [
      '..AAAAAAAA..',
      '..rllllllr..',
      '.rlOOOOOOlr.',
      '.rleOYlOelr.',
      'rlOdddddolr.',
      'rlOOOOOOOlr.',
      '.rlYYYYYlr..',
      '..rllllllr..',
      '..rr..rr....',
      '..rr..rr....',
    ]
  },
  union_glacialwall: {
    p: { i:'#6ee7ff', b:'#bfe6ff', d:'#3a8acc', e:'#ffffff', w:'#dff2ff', s:'#6ea8ff', A:'#ffd866', g:'#8a8a96' },
    r: [
      '..AAAAAAAA..',
      '.iiiiiiiiii.',
      '.ibbbggbbbi.',
      'ibebwwwebgi.',
      'ibbdddddbi..',
      'ibbssssbbi..',
      '.ibbbbbbi...',
      '..iii..iii..',
      '..iii..iii..',
      '..iii..iii..',
    ]
  },
  union_swarmhunt: {
    p: { w:'#5a5a6a', d:'#3a3a4a', e:'#0a0a0a', r:'#ff6a2a', Y:'#ffd23f', A:'#ffd866', s:'#5fe88a', y:'#c06eff' },
    r: [
      '..AAAAAAAA..',
      '...wwwwww...',
      '..weywweyw..',
      '..wwwwwwww..',
      'AAwddddwwAA.',
      'AwsrrrrrswA.',
      'AweYYYYewA..',
      'AAwwwwwwAA..',
      '...w..w.....',
      '..ww..ww....',
    ]
  },
  union_lifedeath: {
    p: { g:'#7ec850', s:'#5ab83a', w:'#ffe680', e:'#ffffff', d:'#4a8a2a', A:'#ffd866', b:'#bfe6ff' },
    r: [
      '..AAAAAAAA..',
      '...gssgww...',
      '..gsewsgbw..',
      '..gssssgbw..',
      'AAgddddgbAA.',
      'AgsssssgbA..',
      'AgswwwsgbA..',
      'AAgsssggAA..',
      '...g..g.....',
      '..gg..gg....',
    ]
  },
  union_holyblade: {
    p: { w:'#e8e8d8', d:'#b8b8a8', e:'#0a0a0a', A:'#ffd866', g:'#ffe680', y:'#c06eff', s:'#5fe88a', b:'#fff6cf' },
    r: [
      '..AAAAAAAA..',
      '...wwwwww...',
      '..wbebwbgw..',
      '..wwwwwwww..',
      'AAwddwwdwAA.',
      'AwsswwsswA..',
      'AwbwwwwwbA..',
      'AAwwwwwwAA..',
      '...w..w.....',
      '..ww..ww....',
    ]
  },
};

// 关卡怪物变体：沿用像素形状，仅替换调色板
const SPRITE_VARIANTS = {
  // —— 熔岩洞窟（炎系）——
  bat_l:    ['bat',    { W:'#c0502a', b:'#6a2a18', r:'#ffe94a' }],
  slime_l:  ['slime',  { s:'#ff7a30', i:'#ffd9a0', e:'#5a1c08' }],
  zombie_l: ['zombie', { g:'#9a6a3a', r:'#ffe94a', d:'#714c28' }],
  ghost_l:  ['ghost',  { g:'#ffc890', e:'#6a2410' }],
  brute_l:  ['brute',  { o:'#8a3a2a', r:'#ffe94a', t:'#ffd9a0', d:'#5e2418' }],
  boss_l:   ['boss',   { c:'#ffe94a', k:'#40201a', r:'#ff9030', A:'#cd5a2a', s:'#d8a070', d:'#2a1208' }],
  // —— 冰封王座（冰系）——
  bat_i:    ['bat',    { W:'#4a7ac0', b:'#26406a', r:'#bfe6ff' }],
  slime_i:  ['slime',  { s:'#5ab8e8', i:'#dff5ff', e:'#103a55' }],
  zombie_i: ['zombie', { g:'#6a8aa8', r:'#bfe6ff', d:'#4c6a85' }],
  ghost_i:  ['ghost',  { g:'#dff2ff', e:'#1c3a5e' }],
  brute_i:  ['brute',  { o:'#5a7a9a', r:'#bfe6ff', t:'#ffffff', d:'#40586f' }],
  boss_i:   ['boss',   { c:'#bfe6ff', k:'#1c2a40', r:'#6ee7ff', A:'#5a8acd', s:'#b8cfe0', d:'#101c30' }],
  // —— 毒沼禁地（毒系）——
  bat_p:    ['bat',    { W:'#5a8a3a', b:'#2a4018', r:'#c8ff4a' }],
  slime_p:  ['slime',  { s:'#7ab83a', i:'#d8ff9a', e:'#1c3008' }],
  zombie_p: ['zombie', { g:'#6a8a4a', r:'#c8ff4a', d:'#3a5028' }],
  ghost_p:  ['ghost',  { g:'#b8e89a', e:'#244018' }],
  brute_p:  ['brute',  { o:'#4a6a2a', r:'#c8ff4a', t:'#d8ff9a', d:'#2a3a14' }],
  boss_p:   ['boss',   { c:'#c8ff4a', k:'#10200a', r:'#9aff5a', A:'#5a8a2a', s:'#a8c878', d:'#0a1404' }],
  // —— 黄沙战场（沙系）——
  bat_d:    ['bat',    { W:'#d8a850', b:'#8a6020', r:'#fff0a0' }],
  slime_d:  ['slime',  { s:'#e0b860', i:'#fff0c0', e:'#6a4818' }],
  zombie_d: ['zombie', { g:'#c0a060', r:'#fff0a0', d:'#8a6e3a' }],
  ghost_d:  ['ghost',  { g:'#f0e0b0', e:'#7a5a28' }],
  brute_d:  ['brute',  { o:'#b08840', r:'#fff0a0', t:'#fff0c0', d:'#705220' }],
  boss_d:   ['boss',   { c:'#fff0a0', k:'#3a2a10', r:'#ffd23f', A:'#c09040', s:'#e0c890', d:'#241808' }],
  // —— 虚空深渊（虚空）——
  bat_v:    ['bat',    { W:'#9a4ad0', b:'#4a1c6a', r:'#ff6ee7' }],
  slime_v:  ['slime',  { s:'#a85ae8', i:'#e8c0ff', e:'#2a0c40' }],
  zombie_v: ['zombie', { g:'#7a5aa8', r:'#ff6ee7', d:'#4a3868' }],
  ghost_v:  ['ghost',  { g:'#e0c0ff', e:'#3a1c5e' }],
  brute_v:  ['brute',  { o:'#6a3a9a', r:'#ff6ee7', t:'#e8c0ff', d:'#3a1c5a' }],
  boss_v:   ['boss',   { c:'#ff6ee7', k:'#1a0a2a', r:'#c06eff', A:'#7a3acd', s:'#c0a0e0', d:'#0e041a' }],
  // —— 诅咒祭坛：祭坛换血色，踩上去变强但刷怪加速 ——
  cursedshrine: ['shrine', { s:'#ff9ad5', S:'#a02860', c:'#ff5fa0', b:'#3a2535', B:'#2a1822', g:'#ff5050' }],
  // —— 分裂史莱姆：青绿史莱姆变体 ——
  splitter: ['slime', { s:'#3ec0a0', i:'#bff0e0', e:'#0c3a2c' }],
};
for (const name in SPRITE_VARIANTS) {
  const [src, p] = SPRITE_VARIANTS[name];
  SPRITE_DEFS[name] = { p, r: SPRITE_DEFS[src].r };
}

const Sprites = {};
const SpritesW = {}; // 受击白闪用的纯白变体
const SpritesO = {}; // 友方描边变体（区分敌我）
const SpriteSizeCache = Object.create(null);

function spriteDprBucket() {
  const dpr = typeof DPR === 'number' && DPR > 0 ? DPR : (window.devicePixelRatio || 1);
  return Math.max(1, Math.round(dpr * 100) / 100);
}

function spriteSource(name, variant) {
  if (variant === 'white') return SpritesW[name];
  if (variant === 'outline') return SpritesO[name];
  return Sprites[name];
}

function spriteAnchor(name, scale, variant, drawW, drawH) {
  if (variant === 'outline') {
    const base = Sprites[name];
    const bw = base ? base.width * scale : drawW;
    const bh = base ? base.height * scale : drawH;
    return { x: -bw / 2 - scale, y: -bh + bh * 0.25 - scale };
  }
  return { x: -drawW / 2, y: -drawH + drawH * 0.25 };
}

function buildSpriteSizeCache(name, scale = 1, variant = 'normal') {
  const src = spriteSource(name, variant);
  if (!src) return null;
  const dpr = spriteDprBucket();
  const s = Math.max(0.25, Math.round(scale * 100) / 100);
  const key = name + '|' + variant + '|' + s + '|' + dpr;
  let cached = SpriteSizeCache[key];
  if (cached) return cached;
  const drawW = src.width * s;
  const drawH = src.height * s;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(drawW * dpr));
  c.height = Math.max(1, Math.ceil(drawH * dpr));
  const x = c.getContext('2d', { alpha: true });
  x.imageSmoothingEnabled = false;
  x.drawImage(src, 0, 0, c.width, c.height);
  const anchor = spriteAnchor(name, s, variant, drawW, drawH);
  cached = SpriteSizeCache[key] = {
    img: c,
    w: c.width / dpr,
    h: c.height / dpr,
    dx: anchor.x,
    dy: anchor.y,
  };
  return cached;
}

function clearSpriteSizeCache() {
  for (const key in SpriteSizeCache) delete SpriteSizeCache[key];
}

function buildSprites() {
  for (const name in SPRITE_DEFS) {
    const def = SPRITE_DEFS[name];
    const h = def.r.length, w = Math.max(...def.r.map(s => s.length));
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d');
    for (let j = 0; j < h; j++) {
      const row = def.r[j];
      for (let i = 0; i < row.length; i++) {
        const ch = row[i];
        if (ch === '.' || ch === ' ') continue;
        const col = def.p[ch];
        if (!col) continue;
        x.fillStyle = col;
        x.fillRect(i, j, 1, 1);
      }
    }
    Sprites[name] = c;
    const wc = document.createElement('canvas');
    wc.width = w; wc.height = h;
    const wx = wc.getContext('2d');
    wx.drawImage(c, 0, 0);
    wx.globalCompositeOperation = 'source-in';
    wx.fillStyle = '#ffffff';
    wx.fillRect(0, 0, w, h);
    SpritesW[name] = wc;
    // 1px 荧绿描边（召唤物用）
    const oc = document.createElement('canvas');
    oc.width = w + 2; oc.height = h + 2;
    const ox = oc.getContext('2d');
    ox.drawImage(wc, 0, 1); ox.drawImage(wc, 2, 1);
    ox.drawImage(wc, 1, 0); ox.drawImage(wc, 1, 2);
    ox.globalCompositeOperation = 'source-in';
    ox.fillStyle = '#5fe88a';
    ox.fillRect(0, 0, oc.width, oc.height);
    SpritesO[name] = oc;
  }
}

// 给 UI 卡片用：把精灵放大成 dataURL
function spriteURL(name, px) {
  const s = Sprites[name];
  if (!s) return '';
  const c = document.createElement('canvas');
  c.width = px; c.height = px;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  const scale = Math.min(px / s.width, px / s.height);
  const w = s.width * scale, h = s.height * scale;
  x.drawImage(s, (px - w) / 2, (px - h) / 2, w, h);
  return c.toDataURL();
}

// 地面贴图：按关卡主题生成（吸血鬼幸存者风格的暗色平铺地面）
// night/nightBase/nightGain：光照层暗度参数；grade：全屏色调（soft-light 叠加）
const GROUND_THEMES = {
  forest: { bg:'#11160d', base:'#222e1b', spots:['#1d2817','#283621'], blades:'#33452a', dots:['#cfd0a8','#a8c8d8'], stem:'#3a4a2e',
            night:'#040a14', nightBase:0.08, nightGain:0.16, grade:'#8fcf7a' },
  lava:   { bg:'#160c09', base:'#2e1b14', spots:['#241310','#3a2218'], blades:'#4a2c1e', dots:['#ff9040','#ffd23f'], stem:'#552e1a',
            night:'#140502', nightBase:0.10, nightGain:0.12, grade:'#ffa060' },
  ice:    { bg:'#0a0f17', base:'#1b2433', spots:['#141c29','#222e42'], blades:'#2e4055', dots:['#dff2ff','#9fd8ff'], stem:'#3a4a60',
            night:'#020814', nightBase:0.09, nightGain:0.15, grade:'#8fb8ff' },
  swamp:  { bg:'#0a120a', base:'#18241a', spots:['#122016','#1e3024'], blades:'#2e4a30', dots:['#9aff5a','#c8d86a'], stem:'#3a5a2e',
            night:'#020c06', nightBase:0.10, nightGain:0.15, grade:'#90d888' },
  desert: { bg:'#171008', base:'#2e2412', spots:['#241c0e','#3a2e18'], blades:'#4a3a1e', dots:['#ffd23f','#e0b860'], stem:'#5a4424',
            night:'#100a02', nightBase:0.06, nightGain:0.13, grade:'#ffd898' },
  void:   { bg:'#0c0814', base:'#1a1230', spots:['#140c24','#241840'], blades:'#3a2a55', dots:['#ff6ee7','#9f6eff'], stem:'#4a2e70',
            night:'#060210', nightBase:0.14, nightGain:0.14, grade:'#bf9aff' },
};
let GroundTile = null;
let GroundTiles = [];
let GroundBg = '#11160d';
let GroundTheme = GROUND_THEMES.forest;
let DecorSprites = [];
function buildGroundVariant(T, seed0, tone) {
  const S = 160;
  const c = document.createElement('canvas');
  c.width = S; c.height = S;
  const x = c.getContext('2d');
  x.fillStyle = T.base;
  x.fillRect(0, 0, S, S);
  // 变体明暗微差：打破大面积平铺的重复感
  if (tone) {
    x.fillStyle = tone;
    x.fillRect(0, 0, S, S);
  }
  let seed = seed0;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 130; i++) {
    x.fillStyle = T.spots[rnd() < 0.5 ? 0 : 1];
    const px = (rnd() * S) | 0, py = (rnd() * S) | 0, sz = 2 + ((rnd() * 5) | 0);
    x.fillRect(px, py, sz, sz);
  }
  for (let i = 0; i < 40; i++) {
    x.fillStyle = T.blades;
    const px = (rnd() * S) | 0, py = (rnd() * S) | 0;
    x.fillRect(px, py, 1, 3);
  }
  for (let i = 0; i < 6; i++) {
    const px = (rnd() * S) | 0, py = (rnd() * S) | 0;
    x.fillStyle = T.dots[rnd() < 0.5 ? 0 : 1];
    x.fillRect(px, py, 2, 2);
    x.fillStyle = T.stem;
    x.fillRect(px, py + 2, 1, 2);
  }
  return c;
}
// 主题装饰物小精灵：草丛/花/石堆/蘑菇/白骨/水晶（不参与碰撞，纯点缀）
function buildDecorSprites(T) {
  const out = [];
  const mk = (w, h, draw) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'));
    out.push(c);
  };
  // 草丛
  mk(9, 7, x => {
    x.fillStyle = T.blades;
    x.fillRect(1, 2, 1, 5); x.fillRect(3, 0, 1, 7); x.fillRect(5, 1, 1, 6); x.fillRect(7, 3, 1, 4);
    x.fillStyle = T.stem;
    x.fillRect(2, 4, 1, 3); x.fillRect(6, 4, 1, 3);
  });
  // 小花两朵
  mk(10, 8, x => {
    x.fillStyle = T.stem;
    x.fillRect(2, 4, 1, 4); x.fillRect(7, 3, 1, 5);
    x.fillStyle = T.dots[0];
    x.fillRect(1, 2, 3, 2);
    x.fillStyle = T.dots[1];
    x.fillRect(6, 1, 3, 2);
  });
  // 石堆
  mk(10, 6, x => {
    x.fillStyle = '#565662';
    x.fillRect(1, 2, 4, 4); x.fillRect(5, 3, 4, 3);
    x.fillStyle = '#6e6e7c';
    x.fillRect(2, 2, 2, 2); x.fillRect(6, 3, 2, 1);
    x.fillStyle = '#3c3c48';
    x.fillRect(1, 5, 8, 1);
  });
  // 发光蘑菇（帽色取主题亮点色）
  mk(7, 8, x => {
    x.fillStyle = T.stem;
    x.fillRect(3, 4, 1, 4);
    x.fillStyle = T.dots[1];
    x.fillRect(1, 2, 5, 2); x.fillRect(2, 1, 3, 1);
    x.fillStyle = 'rgba(255,255,255,0.7)';
    x.fillRect(2, 2, 1, 1);
  });
  // 白骨
  mk(10, 5, x => {
    x.fillStyle = '#c8c8ba';
    x.fillRect(1, 2, 8, 1);
    x.fillRect(0, 1, 2, 3); x.fillRect(8, 1, 2, 3);
  });
  // 水晶簇
  mk(8, 8, x => {
    x.fillStyle = T.dots[1];
    x.fillRect(2, 1, 2, 6); x.fillRect(5, 3, 2, 4);
    x.fillStyle = 'rgba(255,255,255,0.65)';
    x.fillRect(2, 1, 1, 3); x.fillRect(5, 3, 1, 2);
    x.fillStyle = T.stem;
    x.fillRect(1, 6, 7, 1);
  });
  return out;
}
function buildGround(theme = 'forest') {
  const T = GROUND_THEMES[theme] || GROUND_THEMES.forest;
  GroundBg = T.bg;
  GroundTheme = T;
  GroundTiles = [
    buildGroundVariant(T, 12345, null),
    buildGroundVariant(T, 67891, 'rgba(0,0,0,0.04)'),
    buildGroundVariant(T, 24680, 'rgba(255,255,255,0.015)'),
    buildGroundVariant(T, 13579, 'rgba(0,0,0,0.07)'),
  ];
  GroundTile = GroundTiles[0];
  DecorSprites = buildDecorSprites(T);
}
