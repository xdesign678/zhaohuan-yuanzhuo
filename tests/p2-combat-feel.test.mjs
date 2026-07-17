import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

import { GAME_SOURCE as GAME } from './helpers/sources.mjs';
const DATA = fs.readFileSync(new URL('../js/data.js', import.meta.url), 'utf8');
const MAIN = fs.readFileSync(new URL('../js/main.js', import.meta.url), 'utf8');
const UI = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');

function between(source, start, end) {
  const from = source.indexOf(start);
  const to = source.indexOf(end, from);
  assert.notEqual(from, -1, `missing ${start}`);
  assert.notEqual(to, -1, `missing ${end}`);
  return source.slice(from, to);
}

function objectAfter(source, marker) {
  const markerIndex = source.indexOf(marker);
  assert.notEqual(markerIndex, -1, `missing ${marker}`);
  const start = source.indexOf('{', markerIndex);
  assert.notEqual(start, -1, `missing object after ${marker}`);
  let depth = 0;
  for (let i = start; i < source.length; i++) {
    if (source[i] === '{') depth++;
    if (source[i] === '}' && --depth === 0) {
      return vm.runInNewContext(`(${source.slice(start, i + 1)})`);
    }
  }
  assert.fail(`unterminated object after ${marker}`);
}

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message}: expected ${expected}, got ${actual}`);
}

function fakeNode(className = '') {
  const names = new Set(className.split(/\s+/).filter(Boolean));
  return {
    className,
    classList: {
      add: name => names.add(name),
      remove: name => names.delete(name),
      contains: name => names.has(name),
    },
    children: [],
    set innerHTML(value) {
      assert.equal(value, '');
      this.children = [];
    },
    appendChild(child) {
      this.children.push(child);
      return child;
    },
    addEventListener(type, listener) {
      if (type === 'click') this.click = listener;
    },
  };
}

test('P2 damage text tiers are centralized and preserve the 0.3s merge window', () => {
  const feel = between(DATA, '  feel: {', '  // P6.2');
  assert.match(feel, /normal: \{ color: '#e4d5ab', size: 5\.5 \}/);
  assert.match(feel, /crit: \{ color: '#eaa42b', size: 8\.25, overshoot: 1\.18 \}/);
  assert.match(feel, /dot: \{ color: '#b8a4d8', size: 5 \}/);
  assert.match(feel, /heal: \{ color: '#74dcc4', size: 5\.5 \}/);
  assert.match(feel, /popStart: 0\.72/);
  assert.match(feel, /popPeakAt: 0\.35/);
  assert.equal(8.25 / 5.5, 1.5);
  assert.match(GAME, /e\._dmgTextCd = 0\.3/);
  assert.match(GAME, /presentationKind = 'normal'/);
  assert.match(GAME, /true, 'dot'/);
  assert.match(GAME, /, 'heal'\)/);
  assert.match(GAME, /const eased = 1 - Math\.pow\(1 - progress, 3\)/);
  assert.match(GAME, /function damageTextPopScale\(text\)/);
});

test('P2 hit feedback config keeps an 80ms flash and one-frame 0.92 render squash', () => {
  assert.match(DATA, /hitFlashT: 0\.080/);
  assert.match(DATA, /hitSquashT: 1 \/ 60/);
  assert.match(DATA, /hitSquashY: 0\.92/);
  assert.match(DATA, /crit:\s+0\.040/);
  assert.match(DATA, /lightCooldown:\s+0\.180/);
  assert.match(DATA, /elite:\s+0\.050/);
  assert.match(DATA, /boss:\s+0\.110/);
});

test('light hitstops share one gate while heavy rituals can still override immediately', () => {
  const source = between(GAME, 'function hitStop(s)', 'function addTrauma(');
  const context = {
    G: { hitstop: 0, lightHitstopCd: 0 },
    BALANCE: { p6: { hitstop: { elite: 0.05, lightCooldown: 0.18 } } },
  };
  vm.runInNewContext(`${source}; this.hitStop = hitStop;`, context);

  assert.equal(context.hitStop(0.04), true);
  assert.equal(context.G.hitstop, 0.04);
  assert.equal(context.G.lightHitstopCd, 0.18);
  assert.equal(context.hitStop(0.05), false);
  assert.equal(context.G.hitstop, 0.04);
  assert.equal(context.hitStop(0.08), true);
  assert.equal(context.G.hitstop, 0.08);
});

test('critical feedback reuses the shared light-hitstop gate and its unscaled fixed time', () => {
  const trigger = between(GAME, 'function triggerCritFeedback()', 'function setCamZoom(');
  const calls = [];
  const context = {
    BALANCE: { p6: { hitstop: { crit: 0.04 }, shake: { crit: 0.08 } } },
    hitStop: value => { calls.push(['hitstop', value]); return calls.length === 1; },
    addTrauma: value => calls.push(['trauma', value]),
  };
  vm.runInNewContext(`${trigger}; this.trigger = triggerCritFeedback;`, context);

  context.trigger();
  context.trigger();
  assert.deepEqual(calls, [['hitstop', 0.04], ['trauma', 0.08], ['hitstop', 0.04]]);

  const fixedStep = between(MAIN, 'function fixedUpdateStep(dt)', 'function frame(now)');
  assert.match(fixedStep, /G\.lightHitstopCd - dt/);
  assert.ok(fixedStep.indexOf('G.lightHitstopCd - dt') < fixedStep.indexOf('update(dt * 0.05)'),
    'the feedback gate must expire in real fixed-step time, not hitstop-scaled gameplay time');
  assert.match(fixedStep, /captureSummonMovementStates\(\)/);
  // hitstop 默认值收在 freshRunState，startRun 通过 Object.assign 整体重置
  const fresh = between(GAME, 'function freshRunState()', 'const G = Object.assign(');
  assert.match(fresh, /hitstop: 0, lightHitstopCd: 0,/);
});

test('P2 trauma shake is squared, exponential, clamped, and motion-safe', () => {
  assert.match(DATA, /shakeMaxAmp: 14/);
  assert.match(DATA, /traumaDecay: 3\.2/);
  assert.match(DATA, /reducedMotionShakeMul: 0\.5/);
  assert.match(GAME, /G\.shake \*= Math\.exp\(-decay \* dt\)/);
  assert.match(GAME, /const trauma = Math\.min\(1, G\.shake\)/);
  assert.match(GAME, /const amp = trauma \* trauma \* \(feel\?\.shakeMaxAmp \|\| 14\) \* motionMul/);
  assert.match(GAME, /reducedMotionRequested\(\) \? \(feel\?\.reducedMotionShakeMul \|\| 0\.5\) : 1/);
});

test('P2 pickup pull uses ease-in acceleration and flashes once on collection', () => {
  assert.match(DATA, /pickupBaseSpeed: 120/);
  assert.match(DATA, /pickupAccel: 720/);
  assert.match(DATA, /pickupMaxSpeed: 840/);
  assert.match(DATA, /pickupFlashT: 0\.12/);
  assert.match(DATA, /pickupFlashR: 4/);
  const pull = between(GAME, 'function pullPickup(', 'let infernalChainDepth');
  assert.match(pull, /item\.pullAge \* item\.pullAge/);
  assert.match(pull, /Math\.min\(distance, speed \* dt\)/);
  const pickups = between(GAME, '// 宝石', '// 特效 & 文字');
  assert.match(pickups, /pullPickup\(g, dx, dy, d, dt\)/);
  assert.match(pickups, /spawnPickupFlash\(g\.x, g\.y\)/);
  assert.match(pickups, /pullPickup\(it, dx, dy, d, dt\)/);
  assert.match(pickups, /spawnPickupFlash\(it\.x, it\.y\)/);
});

test('P2 level-up feedback is 80ms, radial, capped, and deduplicated', () => {
  assert.match(DATA, /levelup:0\.080/);
  assert.match(DATA, /levelupFlashAlpha: 0\.18/);
  const trigger = between(GAME, '// 升级触发', '// 召唤物技能二选一触发');
  assert.match(trigger, /upsertScreenEffect\('levelup_flash'/);
  assert.match(trigger, /Math\.min\(0\.18, P6\.feel\?\.levelupFlashAlpha \|\| 0\.18\)/);
  assert.match(GAME, /function upsertScreenEffect\(type, duration, extra = \{\}\)/);
  assert.match(GAME, /ctx\.createRadialGradient\(VW \/ 2, VH \/ 2/);
  assert.match(GAME, /Math\.min\(0\.18, fx\.maxAlpha \|\| 0\.18\)/);
});

test('P2 camera impulse and boss zoom remain render-only', () => {
  assert.match(DATA, /cameraImpulsePx: 3\.5/);
  assert.match(DATA, /bossZoomStart: 0\.92/);
  assert.match(DATA, /bossZoomDuration: 1\.2/);
  assert.match(GAME, /function setCamZoom\(target, duration\)/);
  assert.match(GAME, /function kickCameraFrom\(attacker\)/);
  assert.match(GAME, /G\.camZoom\.value = feel\?\.bossZoomStart \|\| 0\.92/);
  assert.match(GAME, /setCamZoom\(1, feel\?\.bossZoomDuration \|\| 1\.2\)/);
  assert.match(GAME, /G\.camera\.zoom \* \(G\.camZoom\?\.value \|\| 1\)/);
  assert.match(GAME, /G\.camera\.x \+ sx \+ \(G\.camImpulse\?\.x \|\| 0\)/);
});

test('P2 DamageGlyphs draw at a 1.5x crit base before overshoot', () => {
  const damageText = objectAfter(DATA, 'damageText:');
  const drawCalls = [];
  const sandbox = {
    illustrated: true,
    BALANCE: { p6: { feel: { damageText } } },
    illustratedReady: () => sandbox.illustrated,
    document: {
      createElement(tag) {
        assert.equal(tag, 'canvas');
        const canvas = { width: 0, height: 0, font: '' };
        const context = {
          set font(value) { canvas.font = value; },
          get font() { return canvas.font; },
          textAlign: '',
          textBaseline: '',
          fillStyle: '',
          fillText() {},
        };
        canvas.getContext = () => context;
        return canvas;
      },
    },
    ctx: { drawImage: (...args) => drawCalls.push(args) },
  };
  vm.runInNewContext(
    `${between(GAME, 'const DamageTextAtlases', 'function drawCachedFloatingText')}
     this.drawDamageTextUnderTest = drawDamageText;
     this.damageTextPopScaleUnderTest = damageTextPopScale;`,
    sandbox,
  );

  function effectiveGlyphPx(call) {
    const fontPx = Number.parseFloat(call[0].font.match(/([\d.]+)px/)[1]);
    return fontPx * call[8] / call[4];
  }

  assert.equal(sandbox.drawDamageTextUnderTest('8', 0, 0, damageText.normal.color, damageText.normal.size), true);
  const normalBase = effectiveGlyphPx(drawCalls.at(-1));
  assert.equal(sandbox.drawDamageTextUnderTest('8!', 0, 0, damageText.crit.color, damageText.crit.size), true);
  const critBase = effectiveGlyphPx(drawCalls.at(-1));
  closeTo(critBase / normalBase, 1.5, 'stable crit glyph/base draw ratio');

  const stableScale = sandbox.damageTextPopScaleUnderTest({ overshoot: damageText.crit.overshoot, t: 0, ttl: 1 });
  const peakScale = sandbox.damageTextPopScaleUnderTest({
    overshoot: damageText.crit.overshoot,
    t: 1 - damageText.popPeakAt,
    ttl: 1,
  });
  closeTo(stableScale, 1, 'settled crit pop scale');
  closeTo(peakScale, damageText.crit.overshoot, 'crit overshoot scale');
  closeTo((critBase * peakScale) / normalBase, 1.5 * damageText.crit.overshoot, 'crit peak ratio');

  sandbox.illustrated = false;
  assert.equal(
    sandbox.drawDamageTextUnderTest('8!', 0, 0, damageText.crit.color, damageText.crit.size),
    false,
    'pixel crit text must retain the legacy whole-string cache path',
  );
});

test('P2 regular hit keeps squash and white flash through its first renderable frame', () => {
  const drawCalls = [];
  const G = {
    renderFrameId: 7,
    time: 1,
    critChance: 0,
    golemVuln: false,
    perf: { reduceText: false },
    dmgStats: {},
    summons: [],
    comboSet: new Set(),
    player: { x: 100, y: 100, hp: 10, maxhp: 10 },
  };
  const sandbox = {
    G,
    BALANCE: {
      p6: {
        feel: {
          hitFlashT: 0.08,
          hitSquashT: 1 / 60,
          hitSquashY: 0.92,
          hitFlinchX: 3.5,
          hitFlinchY: 2,
          hitJitterX: 2.5,
          hitJitterY: 1.2,
          kbMul: 1,
        },
        hitstop: { crit: 0.04 },
        shake: { crit: 0.08 },
      },
      passives: { crit: { dmgMul: 2 }, curse: { eliteDmgPerLvl: 0 } },
      p3: { awaken: { critBonus: 0 }, souls: {} },
      p4: { armor: { corrodeReduction: 0.5 } },
      bonds: { frost: { dmgMul: 1 } },
    },
    clanBondTier: () => 0,
    getSummon: () => null,
    plv: () => 0,
    illustratedReady: () => false,
    triggerDamagePresentation() {},
    pushText() {},
    sfxThrottled() {},
    hasArcana: () => false,
    tryCharm() {},
    rand: (a, b) => (a + b) / 2,
    illustratedGroundRadius: (_entity, _scale, fallback) => fallback,
    friendMark() {},
    shadow() {},
    blob() {},
    enemyIllustratedPose: () => 'hit',
    drawSprite: (...args) => drawCalls.push(args),
  };
  vm.runInNewContext(
    `${between(GAME, 'function damageEnemy(', '// 持续伤害')}
     this.damageEnemyUnderTest = damageEnemy;
     this.tickEnemyFeedback = function (e, dt) {
       ${between(GAME, '    if (e.jit > 0', '    if (e._dmgTextCd > 0)')}
     };
     this.drawEnemyFeedback = function (e) {
       const denseBattle = false;
       const p = G.player;
       ${between(GAME, '    const hitFlashT =', '    const illustratedTop =')}
     };`,
    sandbox,
  );
  const enemy = {
    dead: false,
    gone: false,
    charmT: 0,
    boss: false,
    mini: false,
    elite: false,
    ghost: false,
    enraged: false,
    vulnT: 0,
    corrodeT: 0,
    tauntT: 0,
    hp: 100,
    maxhp: 100,
    armor: 0,
    shieldHp: 0,
    kbx: 0,
    kby: 0,
    dotT: 0,
    x: 10,
    y: 20,
    r: 8,
    bob: 0,
    face: 1,
    type: 'slime',
    def: { sprite: 'slime' },
  };

  sandbox.damageEnemyUnderTest(enemy, 5, 1, 0, '#fff', null);
  sandbox.tickEnemyFeedback(enemy, 1 / 60);
  sandbox.drawEnemyFeedback(enemy);

  assert.equal(drawCalls.length, 1);
  assert.equal(drawCalls[0][6], true, 'first render after the hit must use the white variant');
  assert.equal(drawCalls[0][7], 0.92, 'first render after the hit must retain squash');
});

test('P2 trauma tail preserves the complete legacy shared-RNG budget', () => {
  function generator(seed) {
    let state = seed >>> 0;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 0x100000000;
    };
  }

  const dt = 1 / 60;
  let legacyT = 0.3;
  let legacyCalls = 0;
  while (legacyT > 0) {
    legacyT -= dt;
    if (legacyT > 0) legacyCalls += 2;
  }
  const gameplay = generator(0x51a7cafe);
  let sharedCalls = 0;
  const sandbox = {
    G: { shake: 0, shakeRngT: 0 },
    BALANCE: {
      p6: { feel: { shakeMaxAmp: 14, traumaDecay: 3.2, reducedMotionShakeMul: 0.5 } },
    },
    performance: { now: () => 1234 },
    reducedMotionRequested: () => false,
    rand: (a, b) => {
      sharedCalls++;
      return a + gameplay() * (b - a);
    },
  };
  vm.runInNewContext(
    `${between(GAME, 'function addTrauma(', 'function setCamZoom(')}
     this.sampleShake = function () {
       ${between(GAME, '  let sx = 0, sy = 0;', '  const cx =')}
       return { sx, sy };
     };
     this.tickShake = function (dt) {
       ${between(GAME, '  if (G.shake > 0) {', '  // 相机跟随')}
     };
     this.addTraumaUnderTest = addTrauma;`,
    sandbox,
  );

  sandbox.addTraumaUnderTest(0.3);
  let frames = 0;
  while (sandbox.G.shake > 0 && frames++ < 300) {
    sandbox.tickShake(dt);
    if (sandbox.G.shake > 0) sandbox.sampleShake();
  }
  assert.ok(frames > legacyCalls / 2, 'exponential visual tail should outlive the legacy linear duration');
  assert.equal(sharedCalls, legacyCalls, 'visual tail must not add shared RNG calls beyond dc11f0c');
});

test('P2 level-up lifecycle shows and closes cleanly without hitstop or generic-flash overwrite', async () => {
  let now = 1000;
  const levelup = fakeNode('overlay hidden');
  const cards = fakeNode('cards');
  levelup.appendChild(cards);
  const genericFlash = { type: 'flash', t: 0.4, ttl: 0.4, source: 'boss' };
  const genericBefore = { ...genericFlash };
  const G = {
    pendingLv: 1,
    state: 'playing',
    hitstop: 0.04,
    effects: [genericFlash],
    rerolls: 0,
    skips: 0,
    banishes: 0,
    banned: new Set(),
    goldRun: 0,
    _guide: null,
  };
  const sandbox = {
    G,
    BALANCE: {
      p6: {
        hitstop: { levelup: 0.08 },
        flash: { levelup: 0.15 },
        feel: { levelupFlashAlpha: 0.18 },
      },
    },
    performance: { now: () => now },
    setTimeout(callback, delay) {
      now += delay;
      callback();
      return 1;
    },
    illustratedReady: () => false,
    Sfx: { levelup() {}, click() {} },
    Save: { addGold() {} },
    SKIP_GOLD: 0,
    $: id => ({ levelup, lvupcards: cards })[id],
    buildOptions: () => [{ kind: 'heal', key: 'ration' }],
    applyChoice() {},
    optionInfo: option => ({ title: option.key, tag: option.kind, desc: option.key }),
    optSig: option => `${option.kind}:${option.key}`,
    goldMul: () => 1,
    el: (_tag, className = '') => fakeNode(className),
    makeCard({ onClick, ...info }) {
      const card = fakeNode('card');
      card.info = info;
      card.click = onClick;
      return card;
    },
    guideCompleteStep() {},
  };
  vm.runInNewContext(
    `${between(GAME, 'function hitStop(', 'function setCamZoom(')}
     ${between(GAME, 'function upsertScreenEffect(', '// 手机振动反馈')}
     ${between(UI, '  let banishMode = false;', '  // ---------- 召唤物技能二选一 ----------')}
     const UI = { showLevelUp };
     this.triggerPendingLevelUp = function () {
       ${between(GAME, '  // 升级触发', '  // 召唤物技能二选一触发')}
       G.tailAdvanced = true;
     };`,
    sandbox,
  );

  sandbox.triggerPendingLevelUp();
  assert.equal(G.state, 'levelup');
  assert.equal(levelup.classList.contains('hidden'), false, 'level-up overlay must become visible');
  assert.equal(G.hitstop, 0, 'opening the paused overlay must not retain gameplay hitstop');
  assert.equal(G.tailAdvanced, undefined, 'the triggering update must stop immediately after opening the overlay');
  assert.deepEqual(genericFlash, genericBefore, 'level-up flash must not mutate the generic flash');
  const levelupFlash = G.effects.find(effect => effect !== genericFlash);
  assert.ok(levelupFlash, 'level-up must create its own flash effect');
  assert.notEqual(levelupFlash.type, 'flash');

  await cards.children[0].click();
  assert.equal(G.pendingLv, 0);
  assert.equal(G.state, 'playing');
  assert.equal(levelup.classList.contains('hidden'), true, 'level-up overlay must close after the final choice');
  assert.equal(G.hitstop, 0, 'closing the overlay must not release deferred hitstop into gameplay');
});
