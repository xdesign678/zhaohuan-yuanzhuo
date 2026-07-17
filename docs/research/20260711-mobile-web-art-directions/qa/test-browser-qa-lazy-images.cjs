const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const helperPath = path.join(__dirname, 'browser-qa.cjs');
const source = fs.readFileSync(helperPath, 'utf8');
const navigateStart = source.indexOf('const navigate = async () => {');
const screenshotStart = source.indexOf('const screenshot = async', navigateStart);
const navigateBlock = source.slice(navigateStart, screenshotStart);
const waitIndex = navigateBlock.indexOf('Promise.all(images.map');
const revealIndex = navigateBlock.indexOf('scrollIntoView');

assert.notEqual(navigateStart, -1, 'browser QA navigate block must exist');
assert.notEqual(waitIndex, -1, 'browser QA must explicitly await image completion');
assert.ok(
  revealIndex >= 0 && revealIndex < waitIndex,
  'browser QA waits on below-fold lazy images before revealing them; this deadlocks at scrollY 0'
);

console.log('PASS: browser QA reveals lazy images before awaiting their completion');
