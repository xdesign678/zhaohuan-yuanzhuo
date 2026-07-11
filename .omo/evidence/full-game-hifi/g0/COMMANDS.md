# G0 精确命令登记

## 已执行的只读闸门

```bash
git status --short --untracked-files=all
git branch --show-current
git rev-parse HEAD
git show-ref --verify --quiet refs/tags/pixel-v1-baseline-20260712
git cat-file -t 5429f18
git show -s --format='%H%n%P%n%ad%n%s' --date=iso-strict 5429f18
git log -12 --oneline --decorate
git branch -avv --no-abbrev
git rev-parse --abbrev-ref '@{upstream}'
```

后续命令在执行后追加登记；禁止 `git clean`、`git reset --hard`、`git push`、合并 `master` 或删除基线标签。

## 已执行的基线保护命令

```bash
git tag -a pixel-v1-baseline-20260712 5429f18 -m '像素版固定基线：荒庭召唤录 2026-07-12'
git switch -c feat/illustrated-outline-hifi 5429f18
git branch --show-current
git rev-parse HEAD
git rev-parse pixel-v1-baseline-20260712^{}
comm -23 .omo/evidence/full-game-hifi/g0/untracked-before.txt <(git ls-files --others --exclude-standard | sort)
paseo provider models codex --thinking --json
```

结果：功能分支、HEAD 与标签目标均匹配；`comm -23` 无输出，说明切分支后没有丢失任何原有未跟踪文件。

## 待执行的浏览器与基础验证命令

```bash
node .omo/evidence/full-game-hifi/g0/capture-baseline.cjs
node .omo/evidence/full-game-hifi/g0/capture-baseline.cjs --quick-network
convert icon-192.png -define icon:auto-resize=64,32,16 favicon.ico
for f in js/*.js; do node --check "$f" || exit 1; done
python3 -m http.server 5177
curl -fsS http://127.0.0.1:5177/ >/dev/null
```

`favicon.ico` 由既有 `icon-192.png` 确定性生成，不引入新设计；用于消除首个 Chromium 标签对默认图标路径的 404。
