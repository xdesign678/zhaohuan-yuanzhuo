import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const source = join(root, 'assets/source-sheets');
const tmp = join(root, 'assets/tmp');
const output = join(root, 'assets/runtime');
const chromaScript = join(process.env.HOME || '/root', '.codex/skills/.system/imagegen/scripts/remove_chroma_key.py');

const sheets = {
  characters: { file: 'characters-2x2.png', cols: 2, rows: 2 },
  enemies: { file: 'enemies-4x2.png', cols: 4, rows: 2 },
  props: { file: 'props-4x2.png', cols: 4, rows: 2 },
  floors: { file: 'floors-2x2.png', cols: 2, rows: 2 },
};

const unitNames = ['summoner', 'fire-fox', 'stone-golem', 'spectral-knight'];
const enemyNames = ['raider-spear', 'raider-hood', 'raider-bones', 'raider-claw', 'raider-scout', 'raider-cultist', 'raider-elite', 'antler-boss'];
const propNames = ['dead-tree', 'teal-shrine', 'gravestones', 'rock-cluster', 'amber-crystals', 'ruined-pillars', 'thorn-bush', 'stone-arch'];

function run(command, args) {
  execFileSync(command, args, { stdio: 'inherit' });
}

function dimensions(path) {
  const [width, height] = execFileSync('identify', ['-format', '%w %h', path], { encoding: 'utf8' }).trim().split(/\s+/).map(Number);
  return { width, height };
}

function sourcePath(sheet) {
  return join(source, sheets[sheet].file);
}

function alphaSheet(sheet) {
  const target = join(tmp, `${sheet}-alpha.png`);
  run('python3', [chromaScript, '--input', sourcePath(sheet), '--out', target, '--auto-key', 'border', '--soft-matte', '--transparent-threshold', '10', '--opaque-threshold', '120', '--despill', '--edge-contract', '1', '--force']);
  return target;
}

function cropGrid(sheetPath, cols, rows, index, target, cellSize, maxSize = cellSize - 20, opaque = false) {
  const { width, height } = dimensions(sheetPath);
  const col = index % cols;
  const row = Math.floor(index / cols);
  const left = Math.floor(col * width / cols);
  const top = Math.floor(row * height / rows);
  const right = Math.floor((col + 1) * width / cols);
  const bottom = Math.floor((row + 1) * height / rows);
  const args = [sheetPath, '-crop', `${right - left}x${bottom - top}+${left}+${top}`, '+repage'];
  if (opaque) {
    args.push('-shave', '6x6', '-resize', `${cellSize}x${cellSize}!`, target);
  } else {
    args.push('-trim', '+repage', '-resize', `${maxSize}x${maxSize}>`, '-gravity', 'south', '-background', 'none', '-extent', `${cellSize}x${cellSize}`, target);
  }
  run('convert', args);
}

function cropRegion(sheetPath, region, target, cellSize, maxSize) {
  run('convert', [sheetPath, '-crop', region, '+repage', '-trim', '+repage', '-resize', `${maxSize}x${maxSize}>`, '-gravity', 'south', '-background', 'none', '-extent', `${cellSize}x${cellSize}`, target]);
}

function montage(files, cols, rows, cell, target) {
  run('montage', [...files, '-tile', `${cols}x${rows}`, '-geometry', `${cell}x${cell}+0+0`, '-background', 'none', target]);
}

for (const spec of Object.values(sheets)) {
  if (!existsSync(join(source, spec.file))) throw new Error(`Missing source sheet: ${spec.file}`);
}

rmSync(tmp, { recursive: true, force: true });
rmSync(output, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
mkdirSync(output, { recursive: true });

const characterAlpha = alphaSheet('characters');
const enemyAlpha = alphaSheet('enemies');
const propAlpha = alphaSheet('props');

const unitCells = [];
unitNames.forEach((name, index) => {
  const target = join(tmp, `unit-${name}.png`);
  cropGrid(characterAlpha, 2, 2, index, target, 256, name === 'summoner' ? 236 : 224);
  unitCells.push(target);
});
enemyNames.forEach((name, index) => {
  const target = join(tmp, `enemy-${name}.png`);
  const maxSize = index === 7 ? 246 : index === 6 ? 224 : 184;
  if (index === 6) cropRegion(enemyAlpha, '560x512+620+512', target, 256, maxSize);
  else if (index === 7) cropRegion(enemyAlpha, '500x512+1036+512', target, 256, maxSize);
  else cropGrid(enemyAlpha, 4, 2, index, target, 256, maxSize);
  unitCells.push(target);
});

const propCells = propNames.map((name, index) => {
  const target = join(tmp, `prop-${name}.png`);
  cropGrid(propAlpha, 4, 2, index, target, 320, 292);
  return target;
});

const floorCells = Array.from({ length: 4 }, (_, index) => {
  const target = join(tmp, `floor-${index}.png`);
  cropGrid(sourcePath('floors'), 2, 2, index, target, 512, 512, true);
  return target;
});

const unitsPng = join(output, 'units-atlas.png');
const propsPng = join(output, 'props-atlas.png');
const floorsPng = join(output, 'floors-atlas.png');
montage(unitCells, 4, 3, 256, unitsPng);
montage(propCells, 4, 2, 320, propsPng);
montage(floorCells, 2, 2, 512, floorsPng);

for (const name of ['units', 'props', 'floors']) {
  run('convert', [join(output, `${name}-atlas.png`), '-quality', name === 'floors' ? '82' : '92', join(output, `${name}-atlas.webp`)]);
}

const frames = {};
unitNames.concat(enemyNames).forEach((name, index) => {
  frames[name] = { atlas: 'units-atlas.webp', x: (index % 4) * 256, y: Math.floor(index / 4) * 256, width: 256, height: 256, anchorX: 0.5, anchorY: 1 };
});
propNames.forEach((name, index) => {
  frames[name] = { atlas: 'props-atlas.webp', x: (index % 4) * 320, y: Math.floor(index / 4) * 320, width: 320, height: 320, anchorX: 0.5, anchorY: 1 };
});
Array.from({ length: 4 }, (_, index) => {
  frames[`floor-${index}`] = { atlas: 'floors-atlas.webp', x: (index % 2) * 512, y: Math.floor(index / 2) * 512, width: 512, height: 512 };
});

const manifest = {
  version: 1,
  generatedWith: 'built-in image generation plus deterministic chroma-key/grid processor',
  sourceSheets: Object.values(sheets).map(({ file }) => file),
  atlases: ['units-atlas.webp', 'props-atlas.webp', 'floors-atlas.webp'],
  categories: { heroesAndSummons: unitNames.length, enemies: enemyNames.length, props: propNames.length, floorTiles: 4 },
  totalFrames: Object.keys(frames).length,
  frames,
};
writeFileSync(join(output, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);

const report = [
  '# 高保真绘本素材包',
  '',
  `- 源图：${manifest.sourceSheets.join('、')}`,
  `- 运行时图集：${manifest.atlases.join('、')}`,
  `- 角色/召唤物 ${unitNames.length}，敌人/Boss ${enemyNames.length}，场景道具 ${propNames.length}，地面瓦片 4。`,
  '- 所有角色、敌人、Boss、道具和地面均来自图像模型源图；没有用程序几何重新绘制。',
  '- 当前动作是运行时位移、翻转、缩放和受击闪光，不冒充图像模型生成的逐帧动画。',
  '',
  '复现命令：`node process-assets.mjs`。',
  '',
].join('\n');
writeFileSync(join(root, 'ASSET-REPORT.md'), report);

console.log(JSON.stringify({ output, unitFrames: unitCells.length, propFrames: propCells.length, floorFrames: floorCells.length, manifest: join(output, 'manifest.json') }, null, 2));
