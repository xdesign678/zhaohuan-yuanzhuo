# 路径说明

命令和代码路径相对项目根目录；按所改模块读取。

## 技术栈（固定，不要替换）
- Phaser 3 (3.80+) + TypeScript (strict) + Vite 5
- 为控制包体，Phaser 运行时固定从 `public/vendor/phaser.min.js` 以全局 `Phaser` 加载；业务代码只引用类型，不要重新 `import Phaser` 进 bundle。
- 存档：localStorage（无后端、无账号）；当前主键 `summoner-survivor-save-v1`，写入必须先写 `.tmp` 临时键并校验，再落主键；坏档必须回退默认档。
- 音效：jsfxr 程序化生成
- 美术：图像模型生成像素素材 + 后处理 + 纹理图集

