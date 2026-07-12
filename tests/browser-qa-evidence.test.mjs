import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { classifyFallbackEvidence, evidenceErrors } = require('../.omo/evidence/full-game-hifi/g2/browser-qa.cjs');

test('fallback evidence exempts only the intentionally blocked heroes atlas', () => {
  const evidence = {
    consoleErrors: [],
    exceptions: [],
    failed: [
      { url: 'http://game/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp', errorText: 'blocked' },
      { url: 'http://game/assets/enemies.webp', errorText: 'reset' },
      { url: 'http://game/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp.evil', errorText: 'reset' },
      { url: 'http://game/unexpected.webp?source=heroes-actions.webp', errorText: 'reset' },
      { url: 'http://game/assets/illustrated-outline/runtime/graveyard/atlases/heroes-actions.webp/other-atlas.webp', errorText: 'reset' },
    ],
    http: ['404 http://game/unexpected.webp'],
    requests: ['http://game/assets/heroes-actions.webp', 'http://game/unexpected.webp'],
  };

  const result = classifyFallbackEvidence(evidence);

  assert.deepEqual(result.expectedNetworkFailures, [evidence.failed[0]]);
  assert.deepEqual(result.errors.failed, evidence.failed.slice(1));
  assert.deepEqual(result.errors.http, evidence.http);
  assert.equal(evidenceErrors(result.errors).length, 5);
});

test('unified evidence flattener includes every error category', () => {
  const errors = evidenceErrors({
    consoleErrors: ['console'],
    exceptions: ['exception'],
    failed: [{ url: 'asset', errorText: 'failed' }],
    http: ['500 asset'],
  });

  assert.equal(errors.length, 4);
});
