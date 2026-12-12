## 2026-12-11 17:34Z

Plan: Lazy-load each command's module from src/cli.ts (dynamic import per command), light shared modules for UsageError/normaliseId, parse/str, eventKindOf and the thread flags, so --version loads 6 modules instead of 165. A/A first, interleaved with a bare node -e "": floor.mjs, 15 runs on this repository (Windows, node 26.13.0, base 29fd24be). Compile cache tried as a third variant. Expect --version/help/limits within 0.1 s of bare; claim only beyond the A/A spread (13-34% seen before). Readiness: machine busy (CPU 35-90% from other apps), recorded per round in run/floor-*.json.

## 2026-12-11 17:34Z

Measured: Median ms, base (A, A2 = A/A) against this build (B), bare node -e "" in the same interleaved rounds, 15 runs, CPU 35-65%: --version bare 74, A 356, A2 311, B 73 (A/A spread 14.5%, B/A 0.22); help B 89 vs A 351/334; limits B 118 vs A 359/353 (bare 93). decisions 0150 B 1120 vs A 1262/1430 and autonomy 0150 B 1696 vs A 1746/1820: ranges overlap, can't decide; they are git-bound (decisions starts 3 git processes), so 0152/C's. Raw runs and order: run/floor-1.json.

## 2026-12-11 17:34Z

Tried: Node's module.enableCompileCache() on top of the lazy build (floor-cc.json, floor-cc2.json). The machine was louder (bare median 190-210 ms against 74 before): --version 229 vs 256/240, limits 236 vs 278/273 over 30 runs, ranges overlap and A/A spread 7% / 1.7%, so the ratio 0.85-0.92 is can't decide. Left out; the lazy imports already reach bare.

## 2026-12-11 17:34Z

Found: The brief's table shows decisions at 0 git processes; on this repository decisions 0150 starts 3 (ls-tree, for-each-ref on braid-requests, cat-file --batch) for the request record, so its floor is git, not node. Also braids.ts exported UsageError and normaliseId and every command imported them from it, which pulled the whole listing, GitHub and trace code into limits and decisions; they now live in commands/usage-error.ts.

## 2026-12-11 18:52Z

Decided: Completion box 1 reworded on the coordinator's decision: "braid --version and help are measurably faster, within about 0.1 s of a bare node -e \"\"; limits and decisions are measured and reported with the verdict the data allows". Why: decisions starts 3 git processes, so its remaining time is git and belongs to 0152/D; limits' ranges overlap (B 80-283 against A 260-946), so its verdict is can't decide, not faster. The review's blocking points are fixed in report.md (verdict, readiness table).
