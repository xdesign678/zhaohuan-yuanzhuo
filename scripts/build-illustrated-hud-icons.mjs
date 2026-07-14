import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artRoot = path.join(root, 'assets/illustrated-outline');
const pack = JSON.parse(readFileSync(path.join(artRoot, 'packs/graveyard.v2.json'), 'utf8'));
const outputDir = path.join(artRoot, 'runtime/graveyard/ui/summons');
const workDir = path.join(root, '.preview/illustrated-hud-icons');

rmSync(workDir, { recursive: true, force: true });
mkdirSync(workDir, { recursive: true });
mkdirSync(outputDir, { recursive: true });

const animations = pack.animations.filter((animation) =>
  animation.productionReady && animation.action === 'idle' && animation.entity.startsWith('summon:'));

for (const animation of animations) {
  const frame = animation.frames[0];
  const rect = frame.visualRect || frame.rect;
  const atlas = pack.atlases[frame.atlas];
  if (!atlas) throw new Error(`Missing atlas ${frame.atlas}`);
  const key = animation.entity.slice('summon:'.length);
  const output = path.join(outputDir, `${key}.webp`);
  execFileSync('convert', [
    path.join(artRoot, atlas.src),
    '-crop', `${rect.width}x${rect.height}+${rect.x}+${rect.y}`,
    '+repage', '-trim', '+repage',
    '-resize', '112x112>',
    '-background', 'none', '-gravity', 'center', '-extent', '128x128',
    '-define', 'webp:lossless=false', '-quality', '90', output,
  ]);
}

rmSync(workDir, { recursive: true, force: true });
console.log(`Built ${animations.length} illustrated summon HUD icons in ${path.relative(root, outputDir)}`);
