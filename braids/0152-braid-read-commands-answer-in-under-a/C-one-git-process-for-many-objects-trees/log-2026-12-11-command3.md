## 2026-12-11 20:15Z

Plan: Measure list, inbox --no-fetch, check, view, autonomy and requests with scripts/measure-braid.mjs on this repository (T3 on the PATH) and on the generated fixture, builds A and A2 (both the base at c7a3de83) and B (the change), interleaved, with the machine's other processes recorded per round; threshold 10%, bound 5% named before the run. Expected: list and inbox fall from about 500 git processes to under 10 and from tens of seconds to well under 1 s; check, view, autonomy and requests lose their per-branch ls-tree processes. Output checked with scripts/compare-braid-output.mjs on both repositories, plus a test with a missing inbox blob (same message before and after). Changes: inbox entries by one cat-file --batch (blobTexts in gitbranch.ts); the trees of all branch commits by one rev-parse and one diff-tree --stdin against the empty tree (branches.ts); preset files and BRAID.md of origin/main by one ls-tree and one cat-file --batch (autonomy.ts).

## 2026-12-11 23:05Z

Fixed: My first tree reader (git diff-tree --stdin against the empty tree) matched nothing: its regex had one field too many for the raw line, so every commit got an empty tree and view lost its briefs while the process count looked better (15 to 9). Only the old-against-new output check showed it (view printed the wrong source). The regex is fixed and a build with the bad regex makes the check say DIFFERENT for view, so the check does fail on a known bad case.

## 2026-12-11 23:05Z

Measured: Final build against the base (A/A with the base twice, machine 20-50% busy, 2 codex, ~10 claude processes, T3 on the PATH for this repository, none for the fixture). inbox --no-fetch: 45.7 s to 0.53 s here (517 to 4 git), 147 s to 0.50 s on the fixture (1503 to 4); list: 60 s to 4.0 s here (520 to 7 git, the rest is the one gh pr list), 139 s to 2.6 s on the fixture (1506 to 7); A/A 0.99 to 1.07 on these. check, view, autonomy, requests: git counts fall (fixture 17 to 12 for autonomy, 32 to 19 for requests, 15 to 10 for view; here check 27 to 13, requests 37 to 23) but their times are can't decide (ranges touch, A/A up to 1.2): the remaining time is gh, the working-tree read and about 150 ms per git on this busy machine, not the git count. Under 1 s holds only for inbox.

## 2026-12-11 23:05Z

Found: Where the time sits after the batching (cpu profile of the new build): list here 4.3 s of 4.9 s in spawnSync (the gh pr list and 7 git); list on the fixture and check on the fixture (0 git) spend 1.2 s in stat, existsSync, readdir and readFile of the working tree's 450 braids. So under 1 s needs 0152/E (gh) and a cheaper working-tree read, not more git batching.
