# 路径说明

命令和代码路径相对项目根目录；按所改模块读取。

## 验收命令
- `npx tsc --noEmit`
- `npm run build`（产物 < 1.5MB）
- GitHub Pages 发布构建用 `npm run build:pages`，不要改默认 `npm run build` 的本地/根路径行为。
- `npm run test`（至少连携系统单测）
- 浏览器闸门随里程碑增加：当前已有 `npm run verify:m0` 到 `npm run verify:m4`。

