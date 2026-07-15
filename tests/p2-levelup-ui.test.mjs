import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const UI_SOURCE = fs.readFileSync(new URL('../js/ui.js', import.meta.url), 'utf8');

function sourceBetween(start, end) {
  const from = UI_SOURCE.indexOf(start);
  const to = UI_SOURCE.indexOf(end, from);
  assert.notEqual(from, -1, `missing source marker: ${start}`);
  assert.notEqual(to, -1, `missing source marker: ${end}`);
  return UI_SOURCE.slice(from, to);
}

class FakeClassList {
  #names = new Set();

  add(name) { this.#names.add(name); }
  remove(name) { this.#names.delete(name); }
  contains(name) { return this.#names.has(name); }
}

class FakeNode {
  constructor(tag, className = '') {
    this.tag = tag;
    this.className = className;
    this.classList = new FakeClassList();
    this.children = [];
    this.clearCount = 0;
  }

  set innerHTML(value) {
    assert.equal(value, '');
    this.children = [];
    this.clearCount++;
  }

  appendChild(child) {
    this.children.push(child);
    return child;
  }

  addEventListener(type, listener) {
    if (type === 'click') this.click = listener;
  }
}

function createHarness() {
  const levelup = new FakeNode('div', 'overlay hidden');
  levelup.classList.add('hidden');
  const cards = new FakeNode('div', 'cards');
  levelup.appendChild(cards);
  const created = [];
  const applied = [];
  const G = {
    pendingLv: 2,
    state: 'levelup',
    rerolls: 0,
    skips: 0,
    banishes: 0,
    banned: new Set(),
    goldRun: 0,
  };
  const sandbox = {
    G,
    banishMode: false,
    Save: { addGold() {} },
    Sfx: { click() {} },
    SKIP_GOLD: 0,
    setTimeout,
    $: id => ({ levelup, lvupcards: cards })[id],
    applyChoice: option => applied.push(option),
    buildOptions: () => [{ kind: 'heal', key: 'next' }],
    el(tag, className = '', html) {
      const node = new FakeNode(tag, className);
      node.html = html;
      created.push(node);
      return node;
    },
    goldMul: () => 1,
    makeCard({ onClick, ...info }) {
      const node = new FakeNode('button', 'card');
      node.info = info;
      node.click = onClick;
      created.push(node);
      return node;
    },
    optionInfo: option => ({ title: option.key, tag: option.kind, desc: option.key }),
    optSig: option => `${option.kind}:${option.key || ''}`,
  };

  const nextLevelOrClose = vm.runInNewContext(
    `(${sourceBetween('function nextLevelOrClose()', 'function showLevelUp(opts)')})`,
    sandbox,
  );
  sandbox.nextLevelOrClose = nextLevelOrClose;
  const showLevelUp = vm.runInNewContext(
    `(${sourceBetween('function showLevelUp(opts)', '// ---------- 召唤物技能二选一 ----------')})`,
    sandbox,
  );
  sandbox.showLevelUp = showLevelUp;

  return { G, applied, cards, created, levelup, showLevelUp };
}

test('showLevelUp reuses the static overlay and replaces its card contents', () => {
  const harness = createHarness();

  harness.showLevelUp([
    { kind: 'heal', key: 'first-a' },
    { kind: 'gold', key: 'first-b' },
  ]);
  harness.showLevelUp([{ kind: 'heal', key: 'replacement' }]);

  assert.equal(harness.levelup.children.length, 1);
  assert.equal(harness.levelup.children[0], harness.cards);
  assert.equal(harness.cards.clearCount, 2);
  assert.equal(harness.cards.children.length, 2, 'one replacement card plus one action bar');
  assert.equal(harness.cards.children[0].info.title, 'replacement');
  assert.equal(harness.levelup.classList.contains('hidden'), false);
  assert.equal(harness.created.filter(node => node.className.includes('overlay')).length, 0);
});

test('a consecutive level-up choice rerenders in place without stacking DOM or overlays', async () => {
  const harness = createHarness();

  harness.showLevelUp([{ kind: 'heal', key: 'first' }]);
  const firstCard = harness.cards.children[0];
  await firstCard.click();

  assert.equal(harness.G.pendingLv, 1);
  assert.deepEqual(harness.applied, [{ kind: 'heal', key: 'first' }]);
  assert.equal(harness.levelup.children.length, 1);
  assert.equal(harness.levelup.children[0], harness.cards);
  assert.equal(harness.cards.clearCount, 2);
  assert.equal(harness.cards.children.length, 2, 'one next-level card plus one action bar');
  assert.equal(harness.cards.children[0].info.title, 'next');
  assert.equal(harness.created.filter(node => node.className.includes('overlay')).length, 0);
});
