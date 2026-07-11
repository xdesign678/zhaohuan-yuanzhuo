import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SOURCE_ROOT = path.join(ROOT, 'docs/combat-art-demos/illustrated-outline-hifi/assets/runtime');
const ASSET_ROOT = path.join(ROOT, 'assets/illustrated-outline');
const ATLAS_ROOT = path.join(ASSET_ROOT, 'atlases/reference');
const PACK_PATH = path.join(ASSET_ROOT, 'packs/reference-prototype.v2.json');

const ATLAS_META = {
  'units-atlas.webp': { id: 'reference-units-high', width: 1024, height: 768 },
  'props-atlas.webp': { id: 'reference-props-high', width: 1280, height: 640 },
  'floors-atlas.webp': { id: 'reference-floors-high', width: 1024, height: 1024 },
};

const MAP = {
  summoner: ['player:default', 'reference', 'pixel', 'player', 'actor'],
  'fire-fox': ['summon:firesprite', 'reference', 'pixel', 'firesprite', 'actor'],
  'stone-golem': ['summon:golem', 'reference', 'pixel', 'golem', 'actor'],
  'spectral-knight': ['summon:skeleton', 'reference', 'pixel', 'skeleton', 'actor'],
  'raider-spear': ['enemy:zombie', 'reference-spear', 'pixel', 'zombie', 'actor'],
  'raider-hood': ['enemy:archer', 'reference-hood', 'pixel', 'archer', 'actor'],
  'raider-bones': ['enemy:splitter', 'reference-bones', 'pixel', 'splitter', 'actor'],
  'raider-claw': ['enemy:brute', 'reference-claw', 'pixel', 'brute', 'actor'],
  'raider-scout': ['enemy:bat', 'reference-scout', 'pixel', 'bat', 'actor'],
  'raider-cultist': ['enemy:demon', 'reference-cultist', 'pixel', 'demon', 'actor'],
  'raider-elite': ['enemy:zombie', 'reference-elite', 'pixel', 'zombie', 'elite'],
  'antler-boss': ['enemy:boss', 'reference-boss', 'pixel', 'boss', 'boss'],
  'dead-tree': ['prop:dead_tree', 'reference', 'canvas', 'decor:tree', 'prop'],
  'teal-shrine': ['pickup:shrine', 'reference', 'pixel', 'shrine', 'prop'],
  gravestones: ['terrain:tombstone', 'reference', 'pixel', 'tombstone', 'prop'],
  'rock-cluster': ['terrain:rock', 'reference', 'canvas', 'terrain:rock', 'prop'],
  'amber-crystals': ['prop:amber_crystal', 'reference', 'canvas', 'decor:crystal', 'prop'],
  'ruined-pillars': ['prop:ruined_pillar', 'reference', 'canvas', 'decor:pillar', 'prop'],
  'thorn-bush': ['prop:thorn_bush', 'reference', 'canvas', 'decor:bush', 'prop'],
  'stone-arch': ['prop:stone_arch', 'reference', 'canvas', 'decor:arch', 'prop'],
  'floor-0': ['floor:graveyard', 'reference-0', 'canvas', 'ground:forest', 'floor'],
  'floor-1': ['floor:graveyard', 'reference-1', 'canvas', 'ground:forest', 'floor'],
  'floor-2': ['floor:graveyard', 'reference-2', 'canvas', 'ground:forest', 'floor'],
  'floor-3': ['floor:graveyard', 'reference-3', 'canvas', 'ground:forest', 'floor'],
};

function sha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

function hitbox(kind) {
  if (kind === 'floor') return { x: 0, y: 0, width: 1, height: 1 };
  if (kind === 'boss') return { x: 0.16, y: 0.05, width: 0.68, height: 0.9 };
  if (kind === 'prop') return { x: 0.12, y: 0.08, width: 0.76, height: 0.9 };
  return { x: 0.28, y: 0.12, width: 0.44, height: 0.84 };
}

fs.mkdirSync(ATLAS_ROOT, { recursive: true });
fs.mkdirSync(path.dirname(PACK_PATH), { recursive: true });

const sourceManifestPath = path.join(SOURCE_ROOT, 'manifest.json');
const sourceManifestBytes = fs.readFileSync(sourceManifestPath);
const sourceManifest = JSON.parse(sourceManifestBytes);
const atlases = {};

for (const [filename, meta] of Object.entries(ATLAS_META)) {
  const source = path.join(SOURCE_ROOT, filename);
  const destination = path.join(ATLAS_ROOT, filename);
  fs.copyFileSync(source, destination);
  const bytes = fs.readFileSync(destination);
  atlases[meta.id] = {
    src: `atlases/reference/${filename}`,
    width: meta.width,
    height: meta.height,
    bytes: bytes.length,
    sha256: sha256(bytes),
    format: 'webp',
    qualityTier: 'high',
  };
}

const animations = Object.entries(sourceManifest.frames).map(([name, frame]) => {
  const mapping = MAP[name];
  if (!mapping) throw new Error(`Missing formal mapping for v1 frame: ${name}`);
  const [entity, skin, renderer, fallbackKey, kind] = mapping;
  const atlas = ATLAS_META[frame.atlas]?.id;
  if (!atlas) throw new Error(`Unknown source atlas: ${frame.atlas}`);
  return {
    entity,
    skin,
    action: 'idle',
    direction: 'none',
    eventFrame: {},
    fallback: [{ renderer, key: fallbackKey }],
    qualityTier: 'high',
    productionReady: false,
    sourceFrame: name,
    frames: [{
      frame: 0,
      duration: 1000,
      anchor: {
        x: frame.anchorX ?? 0.5,
        y: frame.anchorY ?? 1,
      },
      hitbox: hitbox(kind),
      atlas,
      rect: {
        x: frame.x,
        y: frame.y,
        width: frame.width,
        height: frame.height,
      },
    }],
  };
});

const revisionSeed = JSON.stringify({
  sourceManifest: sha256(sourceManifestBytes),
  atlases,
  mappings: MAP,
});
const pack = {
  $schema: '../manifest.v2.schema.json',
  kind: 'pack',
  version: 2,
  releaseStatus: 'reference-prototype',
  pack: {
    id: 'shared',
    stage: 'shared',
    revision: sha256(revisionSeed),
  },
  source: {
    manifest: 'docs/combat-art-demos/illustrated-outline-hifi/assets/runtime/manifest.json',
    visualContract: 'docs/assets/art-direction-selection/01-illustrated-outline.webp',
    note: 'G1 schema proof only. Single-pose reference frames do not count toward G2 production coverage.',
  },
  atlases,
  animations,
};

fs.writeFileSync(PACK_PATH, `${JSON.stringify(pack, null, 2)}\n`);
console.log(`Imported ${animations.length} reference frames into ${path.relative(ROOT, PACK_PATH)}`);
