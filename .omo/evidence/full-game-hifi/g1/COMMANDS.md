# G1 精确命令登记

```bash
paseo provider models codex --thinking --json
paseo run --detach --provider codex --model gpt-5.6-sol --thinking xhigh --cwd /root/zhaohuan ...
paseo inspect 9c7462cb-a432-4113-a1e9-0194fbd81402 --json
node --test tests/illustrated-manifest.test.mjs
node scripts/validate-illustrated-manifest.mjs
for f in js/*.js; do node --check "$f" || exit 1; done
```

G1 完成后补录实际输出、浏览器/资源 smoke 与回滚验证。
