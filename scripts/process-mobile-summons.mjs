import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const sourceDir = path.join(root, 'assets/illustrated-outline/source-sheets/graveyard');
const runtimeDir = path.join(root, 'assets/illustrated-outline/runtime/graveyard/atlases');
const manifestPath = path.join(sourceDir, 'summons-mobile-manifest.json');
const chromaScript = path.join(process.env.HOME || '/root', '.codex/skills/.system/imagegen/scripts/remove_chroma_key.py');
const workDir = path.join(root, '.preview/mobile-summons-processing');
const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

function run(command, args) {
  execFileSync(command, args, { cwd: root, stdio: 'inherit' });
}

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });
mkdirSync(runtimeDir, { recursive: true });

const report = { generatedAt: new Date().toISOString(), sheets: [] };
for (const sheet of manifest.sheets) {
  const input = path.join(sourceDir, sheet.source);
  const cells = [];
  for (let index = 0; index < sheet.entities.length; index += 1) {
    const x = (index % manifest.grid.columns) * 418;
    const y = Math.floor(index / manifest.grid.columns) * 418;
    const raw = path.join(workDir, `${sheet.id}-${index}-raw.png`);
    const keyed = path.join(workDir, `${sheet.id}-${index}-keyed.png`);
    const normalized = path.join(workDir, `${sheet.id}-${index}.png`);
    run('convert', [input, '-crop', `418x418+${x}+${y}`, '+repage', raw]);
    run('python3', [chromaScript, '--input', raw, '--out', keyed, '--auto-key', 'border', '--soft-matte',
      '--transparent-threshold', '12', '--opaque-threshold', '220', '--despill', '--edge-contract', '1']);
    run('convert', [keyed, '-trim', '+repage', '-resize', '216x216>', '-background', 'none', '-gravity', 'south',
      '-extent', '256x240', '-gravity', 'north', '-extent', '256x256', normalized]);
    cells.push(normalized);
  }
  const atlasPng = path.join(workDir, `${sheet.id}.png`);
  const runtime = path.join(root, 'assets/illustrated-outline', sheet.runtime);
  run('montage', [...cells, '-tile', '3x3', '-geometry', '256x256+0+0', '-background', 'none', atlasPng]);
  run('convert', [atlasPng, '-define', 'webp:lossless=false', '-quality', '92', runtime]);
  report.sheets.push({
    id: sheet.id,
    source: path.relative(root, input),
    runtime: path.relative(root, runtime),
    entities: sheet.entities,
    dimensions: '768x768',
    bytes: readFileSync(runtime).length,
    sha256: sha256(runtime),
  });
}

writeFileSync(path.join(sourceDir, 'summons-mobile-processing-report.json'), `${JSON.stringify(report, null, 2)}\n`);
rmSync(workDir, { recursive: true, force: true });
console.log(JSON.stringify(report, null, 2));
