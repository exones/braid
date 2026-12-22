#!/usr/bin/env bash
# 0188/D: the network round trips a record write and the board pay: git ls-remote of braid-requests (what every fetch-and-push
# starts with), a dry-run fetch of it, and gh pr list. Read only; 5 runs each, interleaved in a shuffled order.
# Usage: network.sh <checkout> <out.tsv>
set -u
R="$1"; OUT="$2"
printf 'seq\tprobe\trep\tms\texit\n' > "$OUT"
n=0
while read -r p i; do
  n=$((n+1)); t0=$(date +%s%N)
  case $p in
    lsremote) git -C "$R" ls-remote origin refs/heads/braid-requests >/dev/null 2>&1 ;;
    fetchdry) git -C "$R" fetch --dry-run -q origin braid-requests >/dev/null 2>&1 ;;
    ghprlist) (cd "$R" && gh pr list --state open --limit 50 --json number,headRefName >/dev/null 2>&1) ;;
  esac
  e=$?; t1=$(date +%s%N)
  printf '%s\t%s\t%s\t%s\t%s\n' "$n" "$p" "$i" "$(( (t1-t0)/1000000 ))" "$e" >> "$OUT"
done <<< "$(for p in lsremote fetchdry ghprlist; do for i in 1 2 3 4 5; do echo "$p $i"; done; done | shuf)"
