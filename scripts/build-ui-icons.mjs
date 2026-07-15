import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, existsSync, lstatSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ART_ROOT = path.join(ROOT, 'assets/illustrated-outline');
const SOURCE_ROOT = path.join(ART_ROOT, 'source-sheets');
const RUNTIME_ROOT = path.join(ART_ROOT, 'runtime');
const DEFAULT_OUTPUT_DIR = path.join(RUNTIME_ROOT, 'shared/ui/icons');
const NORMALIZED_SIZE = 1024;
const GRID_SIZE = 4;
const CELL_SIZE = NORMALIZED_SIZE / GRID_SIZE;
const ICON_SIZE = 128;
const CONTENT_SIZE = 112;
const CHROMA_KEY = '#ff00ff';

// The row-major order is the public source-sheet contract.
export const UI_ICON_NAMES = Object.freeze([
  'shop',
  'codex',
  'quests',
  'achievements',
  'adventure',
  'daily',
  'stats',
  'kills',
  'gold',
  'summons',
  'music-on',
  'music-off',
  'pause',
  'endless',
  'hyper',
  'reaper',
]);

function fail(message) {
  throw new Error(message);
}

function isWithin(candidate, parent) {
  const relative = path.relative(parent, candidate);
  return relative === '' || (!relative.startsWith('..') && !path.isAbsolute(relative));
}

function assertNoSymlinkComponents(target) {
  const absolute = path.resolve(target);
  const parsed = path.parse(absolute);
  let current = parsed.root;
  for (const component of absolute.slice(parsed.root.length).split(path.sep).filter(Boolean)) {
    current = path.join(current, component);
    if (!existsSync(current)) continue;
    if (lstatSync(current).isSymbolicLink()) fail(`Refusing symlink path component: ${current}`);
  }
}

function parseArgs(argv) {
  let input;
  let outputDir = DEFAULT_OUTPUT_DIR;

  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    const takeValue = (name) => {
      const value = argv[++index];
      if (!value || value.startsWith('-')) fail(`${name} requires a value`);
      return value;
    };

    if (argument === '--help' || argument === '-h') {
      console.log('Usage: node scripts/build-ui-icons.mjs --input <4x4-sheet.png> [--output-dir <directory>]');
      process.exit(0);
    }
    if (argument === '--input' || argument === '-i') {
      input = takeValue(argument);
    } else if (argument.startsWith('--input=')) {
      input = argument.slice('--input='.length);
      if (!input) fail('--input requires a value');
    } else if (argument === '--output-dir' || argument === '--out' || argument === '-o') {
      outputDir = takeValue(argument);
    } else if (argument.startsWith('--output-dir=')) {
      outputDir = argument.slice('--output-dir='.length);
      if (!outputDir) fail('--output-dir requires a value');
    } else if (!argument.startsWith('-') && !input) {
      input = argument;
    } else {
      fail(`Unknown argument: ${argument}`);
    }
  }

  if (!input) fail('An input 4x4 PNG sheet is required');
  return {
    input: path.resolve(process.cwd(), input),
    outputDir: path.resolve(process.cwd(), outputDir),
  };
}

function run(command, args, options = {}) {
  try {
    return execFileSync(command, args, {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 1024 * 1024,
      ...options,
    }).trim();
  } catch (error) {
    const detail = error?.stderr?.toString().trim() || error?.message || 'unknown ImageMagick error';
    fail(`${command} failed: ${detail}`);
  }
}

function imageInfo(input) {
  const lines = run('identify', ['-quiet', '-format', '%m %w %h\\n', `${input}[0]`])
    .split(/\r?\n/).filter(Boolean);
  if (lines.length !== 1) fail(`Input must contain exactly one image frame: ${input}`);
  const [format, widthText, heightText] = lines[0].split(/\s+/);
  const width = Number(widthText);
  const height = Number(heightText);
  if (format !== 'PNG' || !Number.isSafeInteger(width) || !Number.isSafeInteger(height)) {
    fail(`Input must be a readable PNG: ${input}`);
  }
  if (width !== height || width < NORMALIZED_SIZE) {
    fail(`Input must be a square PNG at least ${NORMALIZED_SIZE}x${NORMALIZED_SIZE}; received ${width}x${height}`);
  }
  return { width, height };
}

function assertPureMagentaAt(input, x, y, label) {
  const magenta = run('convert', [
    `${input}[0]`, '-crop', `1x1+${x}+${y}`, '+repage',
    '-format', '%[fx:(r>0.99)&&(g<0.01)&&(b>0.99)]', 'info:',
  ]);
  if (magenta !== '1') fail(`${label} must use pure ${CHROMA_KEY} background`);
}

function assertGridBackground(input) {
  for (let row = 0; row < GRID_SIZE; row += 1) {
    for (let column = 0; column < GRID_SIZE; column += 1) {
      const left = column * CELL_SIZE;
      const top = row * CELL_SIZE;
      for (const [x, y] of [
        [left, top],
        [left + CELL_SIZE - 1, top],
        [left, top + CELL_SIZE - 1],
        [left + CELL_SIZE - 1, top + CELL_SIZE - 1],
      ]) {
        assertPureMagentaAt(input, x, y, `Grid cell r${row + 1}c${column + 1} corners`);
      }
    }
  }
}

function assertInputSafe(input) {
  assertNoSymlinkComponents(input);
  let stat;
  try {
    stat = lstatSync(input);
  } catch {
    fail(`Input does not exist: ${input}`);
  }
  if (!stat.isFile()) fail(`Input must be a regular file: ${input}`);
  if (path.extname(input).toLowerCase() !== '.png') fail(`Input must use the .png extension: ${input}`);
  const info = imageInfo(input);

  for (const [x, y] of [[0, 0], [info.width - 1, 0], [0, info.height - 1], [info.width - 1, info.height - 1]]) {
    assertPureMagentaAt(input, x, y, 'Input corners');
  }
  return info;
}

function assertOutputSafe(outputDir, input) {
  const resolvedInput = path.resolve(input);
  if (outputDir === ROOT) fail('Output directory may not be the repository root');
  if (isWithin(outputDir, SOURCE_ROOT)) fail('Output directory may not be inside source-sheets');
  if (isWithin(outputDir, RUNTIME_ROOT) && outputDir !== DEFAULT_OUTPUT_DIR) {
    fail('Custom output directory may not be inside the production runtime tree');
  }
  if (isWithin(resolvedInput, outputDir)) fail('Output directory may not contain the input file path');
  assertNoSymlinkComponents(outputDir);
  if (existsSync(outputDir) && !lstatSync(outputDir).isDirectory()) {
    fail(`Output path must be a directory: ${outputDir}`);
  }
}

function assertOutputFileSafe(file) {
  assertNoSymlinkComponents(file);
  if (!existsSync(file)) return;
  const stat = lstatSync(file);
  if (stat.isSymbolicLink() || !stat.isFile()) fail(`Refusing to overwrite non-regular output: ${file}`);
}

function cellHasForeground(file) {
  const alpha = run('convert', [
    file, '-alpha', 'on', '-format', '%[fx:maxima.a]', 'info:',
  ]);
  return Number(alpha) > 0;
}

function buildIcon(normalized, index, output) {
  const column = index % GRID_SIZE;
  const row = Math.floor(index / GRID_SIZE);
  const crop = `${CELL_SIZE}x${CELL_SIZE}+${column * CELL_SIZE}+${row * CELL_SIZE}`;
  const outputPath = path.join(output, `${UI_ICON_NAMES[index]}.webp`);

  run('convert', [
    normalized,
    '-crop', crop,
    '+repage',
    '-alpha', 'on',
    '-fuzz', '0%',
    '-transparent', CHROMA_KEY,
    '-trim',
    '+repage',
    '-resize', `${CONTENT_SIZE}x${CONTENT_SIZE}>`,
    '-background', 'none',
    '-gravity', 'center',
    '-extent', `${ICON_SIZE}x${ICON_SIZE}`,
    '-define', 'webp:lossless=false',
    '-quality', '90',
    outputPath,
  ]);
  const info = run('identify', ['-quiet', '-format', '%m %w %h\\n', outputPath]);
  if (info !== `WEBP ${ICON_SIZE} ${ICON_SIZE}`) fail(`Unexpected output dimensions for ${outputPath}: ${info}`);
  if (!cellHasForeground(outputPath)) fail(`Icon output is empty: ${outputPath}`);
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  assertInputSafe(options.input);
  assertOutputSafe(options.outputDir, options.input);
  if (UI_ICON_NAMES.length !== GRID_SIZE * GRID_SIZE) fail('Icon name list must cover the complete 4x4 grid');

  const tempRoot = mkdtempSync(path.join(os.tmpdir(), 'zhaohuan-ui-icons-'));
  const normalized = path.join(tempRoot, 'normalized.png');
  const stagedOutput = path.join(tempRoot, 'icons');
  mkdirSync(stagedOutput);

  try {
    run('convert', [
      options.input,
      '-filter', 'Lanczos',
      '-resize', `${NORMALIZED_SIZE}x${NORMALIZED_SIZE}!`,
      '-strip',
      normalized,
    ]);
    const normalizedInfo = imageInfo(normalized);
    if (normalizedInfo.width !== NORMALIZED_SIZE || normalizedInfo.height !== NORMALIZED_SIZE) {
      fail(`Normalized sheet must be ${NORMALIZED_SIZE}x${NORMALIZED_SIZE}`);
    }
    assertGridBackground(normalized);

    for (let index = 0; index < UI_ICON_NAMES.length; index += 1) {
      const column = index % GRID_SIZE;
      const row = Math.floor(index / GRID_SIZE);
      const cell = path.join(tempRoot, `cell-${index}.png`);
      run('convert', [
        normalized,
        '-crop', `${CELL_SIZE}x${CELL_SIZE}+${column * CELL_SIZE}+${row * CELL_SIZE}`,
        '+repage',
        '-alpha', 'on',
        '-fuzz', '0%',
        '-transparent', CHROMA_KEY,
        cell,
      ]);
      if (!cellHasForeground(cell)) fail(`Grid cell r${row + 1}c${column + 1} contains no icon`);
      buildIcon(normalized, index, stagedOutput);
    }

    for (const name of UI_ICON_NAMES) {
      const destination = path.join(options.outputDir, `${name}.webp`);
      assertOutputFileSafe(destination);
    }
    mkdirSync(options.outputDir, { recursive: true });
    for (const name of UI_ICON_NAMES) {
      const destination = path.join(options.outputDir, `${name}.webp`);
      copyFileSync(path.join(stagedOutput, `${name}.webp`), destination);
    }
    console.log(`Built ${UI_ICON_NAMES.length} UI icons in ${path.relative(ROOT, options.outputDir) || '.'}`);
  } finally {
    rmSync(tempRoot, { recursive: true, force: true });
  }
}

const isDirectInvocation = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectInvocation) {
  try {
    main();
  } catch (error) {
    console.error(`ERROR: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  }
}
