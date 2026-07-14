import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artRoot = path.join(root, 'assets/illustrated-outline');
const sourceDir = path.join(artRoot, 'source-sheets/graveyard');
const packPath = path.join(artRoot, 'packs/graveyard.v2.json');
const manifest = JSON.parse(readFileSync(path.join(sourceDir, 'summons-mobile-manifest.json'), 'utf8'));
const report = JSON.parse(readFileSync(path.join(sourceDir, 'summons-mobile-processing-report.json'), 'utf8'));
const pack = JSON.parse(readFileSync(packPath, 'utf8'));

for (const sheet of report.sheets) {
  pack.atlases[sheet.id] = {
    src: sheet.runtime.replace('assets/illustrated-outline/', ''),
    width: 768,
    height: 768,
    bytes: sheet.bytes,
    sha256: sheet.sha256,
    format: 'webp',
    qualityTier: 'high',
  };
}

const generatedEntities = new Set(manifest.sheets.flatMap(sheet => sheet.entities.map(entity => `summon:${entity}`)));
pack.animations = pack.animations.filter(animation => !generatedEntities.has(animation.entity));
for (const sheet of manifest.sheets) {
  for (let index = 0; index < sheet.entities.length; index += 1) {
    const entity = sheet.entities[index];
    const column = index % manifest.grid.columns;
    const row = Math.floor(index / manifest.grid.columns);
    pack.animations.push({
      entity: `summon:${entity}`,
      skin: 'illustrated-outline',
      action: 'idle',
      direction: 'none',
      eventFrame: {},
      fallback: [{ renderer: 'pixel', key: entity }],
      qualityTier: 'high',
      productionReady: true,
      sourceFrame: `${sheet.id}:r${row + 1}c${column + 1}`,
      frames: [{
        frame: 0,
        duration: 1000,
        anchor: { x: 0.5, y: 0.9375 },
        hitbox: { x: 0.2, y: 0.12, width: 0.6, height: 0.8 },
        atlas: sheet.id,
        rect: { x: column * 256, y: row * 256, width: 256, height: 256 },
      }],
    });
  }
}

for (const animation of pack.animations) {
  for (const frame of animation.frames) {
    const atlas = pack.atlases[frame.atlas];
    if (!atlas) continue;
    const source = path.join(artRoot, atlas.src);
    const rect = frame.rect;
    const geometry = execFileSync('convert', [source, '-crop', `${rect.width}x${rect.height}+${rect.x}+${rect.y}`,
      '+repage', '-trim', '-format', '%@', 'info:'], { encoding: 'utf8' }).trim();
    const match = geometry.match(/^(\d+)x(\d+)\+(\d+)\+(\d+)$/);
    if (!match) continue;
    const [, width, height, x, y] = match.map(Number);
    frame.visualRect = { x: rect.x + x, y: rect.y + y, width, height };
  }
}

writeFileSync(packPath, `${JSON.stringify(pack, null, 2)}\n`);
console.log(`Integrated ${generatedEntities.size} summons and normalized ${pack.animations.length} animations.`);
