import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const SOURCE = fs.readFileSync(new URL('../js/save.js', import.meta.url), 'utf8');

function loadSave(saved = null) {
  let raw = saved === null ? null : JSON.stringify(saved);
  const context = {
    localStorage: {
      getItem: () => raw,
      setItem: (_key, value) => { raw = value; },
    },
    window: { addEventListener() {} },
    document: { hidden: false, addEventListener() {} },
    setTimeout,
    clearTimeout,
  };
  vm.runInNewContext(`${SOURCE}\nthis.__save = Save;`, context);
  return { save: context.__save, raw: () => raw };
}

test('save defaults art mode to illustrated and persists valid changes', () => {
  const fresh = loadSave();
  assert.equal(fresh.save.artMode, 'illustrated');
  assert.equal(fresh.save.setArtMode('pixel'), true);
  fresh.save.flush();
  assert.equal(JSON.parse(fresh.raw()).artMode, 'pixel');
});

test('save rejects invalid art mode values without changing the preference', () => {
  const existing = loadSave({ version: 2, artMode: 'pixel' });
  assert.equal(existing.save.setArtMode('unknown'), false);
  assert.equal(existing.save.artMode, 'pixel');
});
