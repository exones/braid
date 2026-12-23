#!/usr/bin/env bash
# 0188/D: time braid's read commands on a throwaway clone, cold (.braid/ caches removed before the run) and warm (caches kept),
# warm twice (A/A), 5 runs each, interleaved in a shuffled order, one fresh process per run.
# The clone shares objects with the source (git clone --shared), takes the source's remote-tracking refs (the record branches as
# origin has them), and its origin is the local source, so fetches stay on the machine. Home folders are isolated; T3 is off
# (access: cli, an empty T3CODE_HOME) and gh has no sign-in, so the runs measure Git and file work only. Nothing is written to
# the source's .braid/ or to ~/.braid.
# Usage: commands.sh <scratch folder> <source checkout> <braid cli.js> <commit> <out.tsv> <node.exe>
set -u
S="$1"; SRC="$2"; CLI="$3"; AT="$4"; OUT="$5"; NODE="$6"
rm -rf "$S"; mkdir -p "$S/home/.braid" "$S/t3" "$S/wt"
printf '{"access":"cli","localOnly":true}\n' > "$S/home/.braid/t3.json"
printf '[user]\n\tname = bench\n\temail = bench@example.test\n[core]\n\tautocrlf = false\n' > "$S/home/.gitconfig"
git clone -q --shared --no-checkout "$SRC" "$S/clone" || exit 1
git -C "$S/clone" config remote.origin.fetch '+refs/remotes/origin/*:refs/remotes/origin/*'
git -C "$S/clone" fetch -q origin || exit 1
git -C "$S/clone" switch -q -C main origin/main || exit 1
git -C "$S/clone" checkout -q --detach "$AT" || exit 1
# A read command makes no .braid/ of its own (kept.ts), so the clone gets an empty one, as a used checkout has.
mkdir -p "$S/clone/.braid"
run() { ( cd "$S/clone" && env HOME="$S/home" USERPROFILE="$S/home" APPDATA="$S/home/AppData/Roaming" LOCALAPPDATA="$S/home/AppData/Local" \
  XDG_CONFIG_HOME="$S/home/.config" XDG_DATA_HOME="$S/home/.local/share" XDG_STATE_HOME="$S/home/.local/state" XDG_CACHE_HOME="$S/home/.cache" \
  BRAID_WORKTREES_DIR="$S/wt" T3CODE_HOME="$S/t3" T3CODE_THREAD_ID= GH_TOKEN= GITHUB_TOKEN= GH_CONFIG_DIR="$S/home/gh" \
  GIT_CONFIG_GLOBAL="$S/home/.gitconfig" "$@" ); }
load() { powershell.exe -NoProfile -Command "(Get-CimInstance Win32_Processor).LoadPercentage" 2>/dev/null | tr -d '\r' | head -1; }
declare -A CMD=( [list]="list" [requests]="requests" [status]="status 0188" [check]="check" )
# Prime once so the warm runs have caches; its time is not counted.
for c in "${!CMD[@]}"; do run "$NODE" "$CLI" ${CMD[$c]} > "$S/prime-$c.txt" 2>&1; echo "prime $c exit $?"; done
ls "$S/clone/.braid" || { echo "no caches after the prime: stop"; exit 1; }
# Git processes per command, cold and warm (GIT_TRACE prints one "built-in:" or "run_command:" line per process).
for c in "${!CMD[@]}"; do
  for v in warm cold; do
    [ "$v" = cold ] && rm -rf "$S/clone/.braid" && mkdir "$S/clone/.braid"
    run env GIT_TRACE="$S/trace-$c-$v.txt" "$NODE" "$CLI" ${CMD[$c]} >/dev/null 2>&1
    printf 'gitprocs\t%s\t%s\t%s\n' "$c" "$v" "$(grep -c 'trace: built-in: git' "$S/trace-$c-$v.txt")" >> "$OUT.procs"
  done
done
order=$(for c in "${!CMD[@]}"; do for v in cold warm warm2; do for i in 1 2 3 4 5; do echo "$c $v $i"; done; done; done | shuf)
printf 'seq\tcommand\tvariant\trep\tms\texit\tcpu_load_before\n' > "$OUT"
n=0
while read -r c v i; do
  n=$((n+1)); l=$(load)
  [ "$v" = cold ] && rm -rf "$S/clone/.braid" && mkdir "$S/clone/.braid"
  t0=$(date +%s%N); run "$NODE" "$CLI" ${CMD[$c]} >/dev/null 2>&1; e=$?; t1=$(date +%s%N)
  printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$n" "$c" "$v" "$i" "$(( (t1-t0)/1000000 ))" "$e" "$l" >> "$OUT"
done <<< "$order"
echo "cache folder after the runs: $(du -sh "$S/clone/.braid" | cut -f1)" >> "$OUT.procs"; ls -la "$S/clone/.braid" | awk 'NR>3{print $5"\t"$9}' >> "$OUT.procs"
