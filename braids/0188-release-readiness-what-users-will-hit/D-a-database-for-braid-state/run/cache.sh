#!/usr/bin/env bash
# 0188/D: runs cache.mjs on a copy of a blob-cache.json, 7 runs per variant (json-read twice as the A/A), shuffled.
# Usage: cache.sh <blob-cache.json to copy> <scratch folder> <out.tsv> <node.exe>
set -u
SRC="$1"; S="$2"; OUT="$3"; NODE="$4"; HERE="$(cd "$(dirname "$0")" && pwd)"
rm -rf "$S"; mkdir -p "$S"; cp "$SRC" "$S/source.json"
"$NODE" "$HERE/cache.mjs" prepare "$S/source.json" "$S" || exit 1
ls -la "$S"
printf 'seq\tvariant\trep\tms\tentries\tcpu_load_before\n' > "$OUT"
n=0
while read -r v i; do
  n=$((n+1)); l=$(powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Processor).LoadPercentage" 2>/dev/null | tr -d '\r' | head -1)
  m=${v%2}; r=$("$NODE" "$HERE/cache.mjs" "$m" "$S") || { echo "run $n failed"; exit 1; }
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$n" "$v" "$i" "$(echo "$r" | cut -f2)" "$(echo "$r" | cut -f3)" "$l" >> "$OUT"
done <<< "$(for v in json-read json-read2 sqlite-read json-write sqlite-write; do for i in 1 2 3 4 5 6 7; do echo "$v $i"; done; done | shuf)"
