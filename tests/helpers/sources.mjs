import fs from 'node:fs';

// game.js 拆分后的源码装配：按拆分前的原始文本顺序拼回完整游戏源，
// 供基于 between()/indexOf 标记切片的测试继续锚定（断言本身不用改）。
// 拼接规则：game.js 里每个被移走的区块原地留有一行 "// 已移至 ..." 注释，
// 把注释行替换回对应文件内容即得拆分前的字节流。

function readJs(name) {
  return fs.readFileSync(new URL(`../../js/${name}`, import.meta.url), 'utf8');
}

export const GAME_CORE_SOURCE = readJs('game.js');
export const SUMMONS_SOURCE = readJs('game-summons.js');
export const DIRECTOR_SOURCE = readJs('game-director.js');
export const RENDER_SOURCE = readJs('game-render.js');

const MOVED_MARKERS = [
  ['// 已移至 js/game-summons.js\n', SUMMONS_SOURCE],
  ['// 已移至 js/game-director.js\n', DIRECTOR_SOURCE],
  ['// 已移至 js/game-render.js\n', RENDER_SOURCE],
];

let combined = GAME_CORE_SOURCE;
for (const [marker, moved] of MOVED_MARKERS) {
  const parts = combined.split(marker);
  if (parts.length !== 2) throw new Error(`game.js 缺少唯一的拆分标记: ${marker.trim()}`);
  combined = parts[0] + moved + parts[1];
}

export const GAME_SOURCE = combined;
