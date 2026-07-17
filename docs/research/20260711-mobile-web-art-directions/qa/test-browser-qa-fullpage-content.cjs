const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const helperPath = path.join(__dirname, 'browser-qa.cjs');
const source = fs.readFileSync(helperPath, 'utf8');
const screenshotStart = source.indexOf('const screenshot = async');
const closeStart = source.indexOf('const close = async', screenshotStart);
const screenshotBlock = source.slice(screenshotStart, closeStart);
const visibilityIndex = screenshotBlock.indexOf("contentVisibility = 'visible'");
const metricsIndex = screenshotBlock.indexOf("send('Page.getLayoutMetrics')");

assert.notEqual(screenshotStart, -1, 'browser QA screenshot helper must exist');
assert.ok(
  visibilityIndex >= 0 && visibilityIndex < metricsIndex,
  'browser QA full-page capture leaves content-visibility:auto chapters unpainted'
);

console.log('PASS: browser QA paints every content-visibility chapter before full-page capture');
