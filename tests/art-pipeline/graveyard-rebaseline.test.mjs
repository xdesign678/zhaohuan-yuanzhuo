import assert from 'node:assert/strict';
import fs from 'node:fs';
import nodeTest from 'node:test';

// 慢测门控：本文件解析整包 pack/report JSON 并全量比对（约 40s），
// 默认跳过；SLOW=1 时正常运行。
const SLOW = !!process.env.SLOW;
const test = SLOW ? nodeTest : nodeTest.skip;

import { buildGraveyardPipelineConfig } from '../../scripts/art-pipeline/graveyard-rebaseline.mjs';
import { loadPipelineConfig } from '../../scripts/art-pipeline/config.mjs';

const REPORT = new URL('../../assets/illustrated-outline/runtime/graveyard/pipeline-report.json', import.meta.url);
const PACK = new URL('../../assets/illustrated-outline/packs/graveyard.v2.json', import.meta.url);
const CONFIG = new URL('../../assets/illustrated-outline/pipeline/project.v1.json', import.meta.url);

test('graveyard pipeline config is the deterministic projection of the final pack and report', () => {
  const generated = buildGraveyardPipelineConfig(
    JSON.parse(fs.readFileSync(REPORT, 'utf8')),
    JSON.parse(fs.readFileSync(PACK, 'utf8')),
  );
  const checkedIn = loadPipelineConfig(CONFIG);

  assert.deepEqual(checkedIn, generated);
  assert.equal(generated.frames.length, 492);
  assert.equal(generated.atlases.length, 32);
});

test('graveyard pipeline rebaseline rejects an unreferenced report frame', () => {
  const report = JSON.parse(fs.readFileSync(REPORT, 'utf8'));
  const pack = JSON.parse(fs.readFileSync(PACK, 'utf8'));
  report.sheets[0].cells.push({
    ...report.sheets[0].cells[0],
    row: 99,
    column: 99,
    file: 'frames/injected/idle-0.png',
  });

  assert.throws(() => buildGraveyardPipelineConfig(report, pack), /Unconfigured report frame/);
});
