#!/usr/bin/env node
// 统一测试入口：本地与 CI 共用，保证两边跑的是同一套命令。
// - 默认跑快速套件：tests/ 下全部 *.test.mjs，慢测文件内部用 SLOW 门控跳过。
// - SLOW=1 node scripts/test.mjs 跑全量（含图集重建/字节校验等慢测）。
// - 额外参数原样透传给 node --test，例如：
//     node scripts/test.mjs --test-name-pattern=freshRunState
// 退出码与 node --test 一致。
//
// 注意：本环境的 Node v22 有两个位置参数相关的坑：
// 1. node --test 直接传目录（node --test tests/）不会递归扫描，必须用 glob；
// 2. --test-name-pattern 等选项必须放在位置参数（glob）之前，否则被静默忽略。
// 因此用户透传参数一律放在 glob 前面。

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const args = ['--test', ...process.argv.slice(2), 'tests/**/*.test.mjs'];
const result = spawnSync(process.execPath, args, {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}
process.exit(result.status === null ? 1 : result.status);
