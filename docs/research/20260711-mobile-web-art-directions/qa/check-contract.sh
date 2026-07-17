#!/usr/bin/env bash
set -euo pipefail

root_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
page="$root_dir/docs/art-direction-selection.html"
research_dir="$root_dir/docs/research/20260711-mobile-web-art-directions"
sources="$research_dir/source-register.jsonl"
matrix="$research_dir/decision-matrix.md"

fail() {
  printf 'FAIL: %s\n' "$1" >&2
  exit 1
}

[[ -f "$page" ]] || fail "missing page: $page"
[[ -f "$sources" ]] || fail "missing source register: $sources"
[[ -f "$matrix" ]] || fail "missing decision matrix: $matrix"

direction_count="$(rg -o 'data-direction="[^"]+"' "$page" | sort -u | wc -l)"
[[ "$direction_count" -ge 4 ]] || fail "expected at least 4 selectable directions, found $direction_count"

source_count="$(wc -l < "$sources")"
[[ "$source_count" -ge 6 ]] || fail "expected at least 6 source records, found $source_count"

while IFS= read -r record; do
  [[ "$record" == *'"direction"'* ]] || fail "source record lacks direction"
  [[ "$record" == *'"source_url"'* ]] || fail "source record lacks source_url"
  [[ "$record" == *'"observation"'* ]] || fail "source record lacks observation"
  [[ "$record" == *'"inference"'* ]] || fail "source record lacks inference"
done < "$sources"

for phrase in '手机网页美术方向选择器' '推荐顺序' '性能' '图像模型' '观察' '推断' '反转条件'; do
  rg -q "$phrase" "$page" || fail "page missing required phrase: $phrase"
done

for field in '移动性能' '战斗可读性' '素材工作流' 'Codex / 图像模型可行性' '主要风险' '反转条件'; do
  count="$(rg -o "$field" "$matrix" | wc -l)"
  [[ "$count" -ge 4 ]] || fail "matrix field '$field' appears fewer than 4 times"
done

feasible_count="$(rg -o 'data-feasibility="complete"' "$page" | wc -l)"
[[ "$feasible_count" -ge 4 ]] || fail "top four feasibility declarations are incomplete"

if rg -qi '可独立完成.{0,24}(原生|实时|全)3D|原生3D.{0,24}可独立完成' "$page"; then
  fail "unsupported native 3D production claim detected"
fi

printf 'PASS: %s directions, %s source records, top-four production fields complete\n' "$direction_count" "$source_count"
