import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

// 存储不可用（隐私模式 / 禁用 Cookie / 配额满）时游戏必须照常可玩：
// 模块初始化不崩、读写失败不抛出、写失败只提示一次。

const SAVE_SOURCE = fs.readFileSync(new URL('../js/save.js', import.meta.url), 'utf8');
const AUDIO_SOURCE = fs.readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');

const throwingStorage = {
  getItem() { throw new Error('SecurityError'); },
  setItem() { throw new Error('QuotaExceededError'); },
};

function loadSave(storage) {
  const warnings = [];
  const context = {
    localStorage: storage,
    window: { addEventListener() {} },
    document: { hidden: false, addEventListener() {} },
    setTimeout,
    clearTimeout,
    console: { warn: (...args) => warnings.push(args) },
  };
  vm.runInNewContext(`${SAVE_SOURCE}\nthis.__save = Save;`, context);
  return { save: context.__save, warnings };
}

test('save module initializes with defaults when storage reads throw', () => {
  const { save } = loadSave(throwingStorage);
  assert.equal(save.gold, 0);
  assert.equal(save.artMode, 'illustrated');
  assert.deepEqual(Array.from(save.starters), ['skeleton', 'firesprite', 'wolf']);
});

test('save write failure stays silent to gameplay and warns only once', () => {
  const { save, warnings } = loadSave(throwingStorage);
  save.addGold(5);
  assert.doesNotThrow(() => save.flush());
  save.addGold(5);
  assert.doesNotThrow(() => save.flush());
  assert.equal(save.gold, 10, 'gold still accumulates in memory');
  assert.equal(warnings.length, 1, 'write failure warns exactly once');
});

test('audio module loads and toggles mute when storage throws', () => {
  const context = {
    localStorage: throwingStorage,
    window: {},
    console,
  };
  vm.runInNewContext(`${AUDIO_SOURCE}\nthis.__sfx = Sfx;`, context);
  const sfx = context.__sfx;
  assert.equal(sfx.muted, false, 'falls back to unmuted when the preference cannot be read');
  assert.doesNotThrow(() => sfx.toggleMute());
  assert.equal(sfx.muted, true);
  assert.doesNotThrow(() => sfx.toggleMute());
  assert.equal(sfx.muted, false);
});
