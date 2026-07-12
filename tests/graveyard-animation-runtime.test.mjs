import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const GAME_SOURCE = fs.readFileSync(new URL('../js/game.js', import.meta.url), 'utf8');

function sourceBetween(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  const end = source.indexOf(endMarker, start);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}

function animationStateHarness() {
  const context = { G: { time: 3 } };
  const source = sourceBetween(GAME_SOURCE, 'let artAnimId = 0;', '// 定帧：');
  vm.runInNewContext(`${source}\nthis.animationState = illustratedAnimationState; this.resetIds = () => { artAnimId = 0; };`, context);
  return context;
}

test('game presentation state is stable until action changes and its id sequence resets per run', () => {
  // Given: a fresh presentation runtime and an object that has never been drawn.
  const harness = animationStateHarness();
  const target = {};

  // When: the same action is observed twice at different game times.
  const initial = harness.animationState(target, 'idle');
  harness.G.time = 5;
  const unchanged = harness.animationState(target, 'idle');

  // Then: first draw allocates all fields and an unchanged action preserves its start.
  assert.deepEqual({ ...initial }, { animKey: 'art-1', actionStart: 3 });
  assert.deepEqual({ ...unchanged }, { animKey: 'art-1', actionStart: 3 });
  assert.deepEqual(target, { _artAnimKey: 'art-1', _actionName: 'idle', _actionStart: 3 });

  // When: the action changes, then a new run resets only the presentation id sequence.
  const changed = harness.animationState(target, 'move');
  const nextTarget = {};
  const next = harness.animationState(nextTarget, 'idle');
  harness.resetIds();
  const afterReset = harness.animationState({}, 'idle');

  // Then: actionStart tracks G.time and reset makes the next fresh object start at id one.
  assert.deepEqual({ ...changed }, { animKey: 'art-1', actionStart: 5 });
  assert.deepEqual({ ...next }, { animKey: 'art-2', actionStart: 5 });
  assert.deepEqual({ ...afterReset }, { animKey: 'art-1', actionStart: 5 });
});

test('startRun resets the presentation id counter without persisting animation fields', () => {
  // Given: the real startRun source and save-related source references.
  const startRun = sourceBetween(GAME_SOURCE, 'function startRun(', 'function guideInit(');

  // When/Then: run reset is in-memory, while all three presentation fields only occur in the helper/integration path.
  assert.match(startRun, /artAnimId\s*=\s*0/);
  assert.doesNotMatch(startRun, /Save\.[A-Za-z]+\([^\n]*(?:_artAnimKey|_actionName|_actionStart)/);
});
