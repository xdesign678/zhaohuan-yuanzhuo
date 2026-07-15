import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { UI_ICON_NAMES } from '../scripts/build-ui-icons.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');
const SCRIPT = path.join(ROOT, 'scripts/build-ui-icons.mjs');
const PRODUCTION_OUTPUT = path.join(ROOT, 'assets/illustrated-outline/runtime/shared/ui/icons');

function runImageMagick(args) {
  execFileSync('convert', args, { cwd: ROOT, stdio: 'pipe' });
}

function createFixture(directory, name = 'ui-icons-fixture.png') {
  const input = path.join(directory, name);
  const rectangles = [];
  for (let index = 0; index < 16; index += 1) {
    const column = index % 4;
    const row = Math.floor(index / 4);
    const left = column * 256 + 32;
    const top = row * 256 + 32;
    const right = column * 256 + 224;
    const bottom = row * 256 + 224;
    rectangles.push(`rectangle ${left},${top} ${right},${bottom}`);
  }
  runImageMagick([
    '-size', '1024x1024', 'xc:#ff00ff',
    '-fill', '#e4d5ab', '-stroke', '#151611', '-strokewidth', '8',
    '-draw', rectangles.join(' '), input,
  ]);
  return input;
}

test('builds all named 128x128 WebP icons from a temporary 4x4 fixture', () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'zhaohuan-ui-icon-test-'));
  const outputDir = path.join(tempRoot, 'output');
  const productionBefore = existsSync(PRODUCTION_OUTPUT)
    ? readdirSync(PRODUCTION_OUTPUT).sort()
    : null;
  try {
    const input = createFixture(tempRoot);
    const stdout = execFileSync(process.execPath, [SCRIPT, '--input', input, '--output-dir', outputDir], {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    assert.match(stdout, /Built 16 UI icons/);
    assert.deepEqual(readdirSync(outputDir).sort(), UI_ICON_NAMES.map((name) => `${name}.webp`).sort());
    for (const name of UI_ICON_NAMES) {
      const info = execFileSync('identify', ['-quiet', '-format', '%m %w %h', path.join(outputDir, `${name}.webp`)], {
        encoding: 'utf8',
      });
      assert.equal(info, 'WEBP 128 128', name);
    }
    assert.equal(existsSync(PRODUCTION_OUTPUT), productionBefore !== null);
    if (productionBefore) assert.deepEqual(readdirSync(PRODUCTION_OUTPUT).sort(), productionBefore);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('fails closed for a non-square sheet without creating production output', () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'zhaohuan-ui-icon-invalid-'));
  try {
    const input = path.join(tempRoot, 'invalid.png');
    runImageMagick(['-size', '1024x768', 'xc:#ff00ff', input]);
    const result = (() => {
      try {
        execFileSync(process.execPath, [SCRIPT, '--input', input, '--output-dir', path.join(tempRoot, 'output')], {
          cwd: ROOT,
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        return null;
      } catch (error) {
        return error;
      }
    })();
    assert.ok(result, 'invalid dimensions must fail');
    assert.match(result.stderr, /square PNG at least 1024x1024/);
    assert.equal(existsSync(path.join(tempRoot, 'output')), false);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('rejects an unsafe repository-root output override before writing', () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'zhaohuan-ui-icon-output-'));
  try {
    const input = createFixture(tempRoot);
    let result;
    try {
      execFileSync(process.execPath, [SCRIPT, '--input', input, '--output-dir', ROOT], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      result = error;
    }
    assert.ok(result, 'repository root must be rejected as an output directory');
    assert.match(result.stderr, /repository root/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});

test('rejects an output directory that contains the input sheet', () => {
  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'zhaohuan-ui-icon-contained-input-'));
  try {
    const input = createFixture(tempRoot);
    let result;
    try {
      execFileSync(process.execPath, [SCRIPT, '--input', input, '--output-dir', tempRoot], {
        cwd: ROOT,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (error) {
      result = error;
    }
    assert.ok(result, 'an output directory containing the input must be rejected');
    assert.match(result.stderr, /may not contain the input/);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
});
