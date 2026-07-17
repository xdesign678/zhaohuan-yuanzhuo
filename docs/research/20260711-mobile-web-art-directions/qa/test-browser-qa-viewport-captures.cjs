const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const helperPath = path.join(__dirname, 'browser-qa.cjs');
const source = fs.readFileSync(helperPath, 'utf8');
const screenshotStart = source.indexOf('const screenshot = async');
const closeStart = source.indexOf('const close = async', screenshotStart);
const screenshotBlock = source.slice(screenshotStart, closeStart);

assert.notEqual(screenshotStart, -1, 'browser QA screenshot helper must exist');
assert.ok(
  screenshotBlock.includes('captureBeyondViewport: fullPage'),
  'browser QA state screenshots capture the entire document instead of the configured viewport'
);

console.log('PASS: browser QA limits non-full screenshots to the configured viewport');
