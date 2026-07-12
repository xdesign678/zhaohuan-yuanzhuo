import * as fs from 'node:fs/promises';
import path from 'node:path';

import { publishArtRevision } from '../../../scripts/art-pipeline/transaction.mjs';

const [root, revision, checkpoint, readyPath] = process.argv.slice(2);

await publishArtRevision({
  root,
  revision,
  baseRevision: 'old',
  buildFrames: ({ stagingDir }) => fs.writeFile(path.join(stagingDir, 'frame.txt'), `${revision}-frame`),
  buildAtlas: ({ stagingDir }) => fs.writeFile(path.join(stagingDir, 'atlas.txt'), `${revision}-atlas`),
  failpoint: async (name) => {
    if (name !== checkpoint) return;
    await fs.writeFile(readyPath, `${process.pid}\n`);
    await new Promise((resolve) => setInterval(resolve, 60_000));
  },
});
