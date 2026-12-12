# 0152 report: braid read commands answer in under a second

The goal: every braid read command answers in under 1 s on Windows on this repository, most in under 0.3 s, then the read part of the writing commands and `clean`'s dry run. Delivered by eight strands (A, B, C, D, E, I, J, F) and the docs strand H; 0152/G (the board service as a warm cache) was dropped by the user on 2026-12-12 (request cheerful-rocket-0ghv) and noted as idea 2026-12-12-jbjp.

## What changed

- **Benchmark and output check (0152/A):** `scripts/measure-braid.mjs` (timing in fresh processes, builds interleaved, A/A noise, readiness recorded, verdicts by the experimenter rules), `scripts/compare-braid-output.mjs` (old build against new, output, stderr and exit code), `scripts/make-braid-fixture.mjs` (a seeded large fixture: 450 braids, 826 strands, 1500 inbox entries, 1000 requests), `BRAID_TRACE_PROCESSES`, and `test/process-budget.test.ts` in CI: the exact number of git and gh processes per command.
- **Startup floor (0152/B):** each command's module loads only when it runs; `--version` and `help` from about 0.3 s to under 0.1 s.
- **One git process for many objects (0152/C):** trees, blobs and the inbox read through `git cat-file --batch` instead of one process per object.
- **History reads (0152/D):** `status` and `facts` read history in a few git processes instead of hundreds.
- **GitHub reads (0152/E):** batched, with a 30 s cache in `.braid/` and `--fresh`; merges and `accept` always read GitHub fresh.
- **Working-tree read (0152/I)** and **the last seconds (0152/J):** `braids/` read ahead in parallel; T3 thread reads and the `braid-requests` fetch cached 30 s; facts about Git objects kept between runs (ancestry, trees, blobs, Done dates: functions of an object id, so never stale).
- **Writing commands and clean (0152/F):** `clean` reads once for all braids (1096 git processes to 11) and deletes a branch only at the tip it checked; `note`, `ask`, `answer`, `forward`, `launch` and `accept` read like the read commands; one `git fetch` instead of `ls-remote` plus `fetch`.
- **Docs (0152/H):** `docs/development.md`, `docs/decisions.md` (D0152.1 to D0152.4, D0085.2), `docs/cli.md`, `docs/braids-format.md`, `docs/roadmap.md`, `README.md`.

## Before and after (medians, Windows, this repository)

Before: 0152/A's table (`run/` of 0152/A, build 2b61645e) and the brief's 2026-12-11 table. After: 0152/J's table (warm, build 6c01bf9d) and 0152/F's for `clean`.

| Command | Before | After | Under 1 s |
| --- | --- | --- | --- |
| `--version`, `help`, `limits` | 0.30, 0.31, 0.34 s | 0.08, 0.08, 0.09 s | yes |
| `decisions` | 1.07 s | 0.37 s | yes |
| `check` | 3.66 s | 0.37 s | yes |
| `view 0150` | 3.68 s | 0.36 s | yes |
| `autonomy 0150` | 1.30 s | 0.50 s | yes |
| `list` | 44 s (brief) | 0.51 s | yes |
| `inbox --no-fetch` | 31 s (brief) | 0.39 s | yes |
| `requests` | 15.2 s | 0.51 s (fixture 1.28 s, accepted) | yes here |
| `status 0150` | 31.7 s | 1.27 s (range 0.94 to 3.72 s) | exempt |
| `facts` | 34.7 s | 1.36 s (one `gh pr view` and one `git fetch` over the network) | exempt |
| `clean` dry run | 124.8 s (A/A median; first single run 158 s) | 1.33 s | accepted at about 1.5 s |
| `accept` | 100 git processes | 9 git processes, about 1.4 s local | exempt |

The median of the read commands here is about 0.4 s, accepted by the user in place of 0.3 s (cheerful-rocket-0ghv). Exemptions set by the user on 2026-12-12: `facts` and `status` (bumpy-blanket-8uie), `accept` and `clean`'s dry run (sleepy-cloud-fuz7). With `--fresh` the commands that read GitHub stay over 1 s by design (`gh pr list` alone is 2.3 to 3.3 s).

## Completion

- Benchmark: ticked; the scripts and the process-budget test above, used by every strand for its before and after.
- Under 1 s: ticked, on the numbers above and the user's exemptions and acceptance recorded in the box.
- Output unchanged: ticked; each strand compared old against new on both repositories (0152/J: 20 identical, 3 different only in the help text naming `--fresh` and the freshness, every read command identical; 0152/F: the writing commands' output and commits identical, `accept` and `clean --yes` with no difference).
- This report: ticked.

## Decisions

- 2026-12-11, funny-parrot-6rsm: GitHub data up to 30 s old on reads, `--fresh`; merges and `accept` fresh; the large project is the generated fixture.
- 2026-12-12, bumpy-blanket-8uie: `facts` and `status` exempt.
- 2026-12-12, sleepy-cloud-fuz7: `accept` exempt, `clean`'s dry run accepted at about 1.5 s.
- 2026-12-12, cheerful-rocket-0ghv: 0152/G dropped, the goal closed on today's numbers; the warm board service is idea 2026-12-12-jbjp.
- Plan changes by the coordinator (free preset, logged): 0152/I and 0152/J added to place the remaining time.

## Impact

- components: every read command (`list`, `view`, `status`, `requests`, `check`, `autonomy`, `inbox`, `decisions`, `facts`, `limits`), the writing commands' read part, `clean` (reads once, deletes at the checked tip, `--fresh` on its dry run); output unchanged except the help text naming `--fresh`. Handled in 0152/A to J.
- data: new local cache files in `.braid/` of the main checkout (GitHub, T3, fetch, ancestry, tree, blob, Done date), never committed; deleting any costs one read. No stored format of `braids/` or the record branches changed. Handled (0152/E, J, F).
- install: none; no package or install change.
- upgrade: none; older `.braid/` state reads as before.
- docs: updated in 0152/H, each doc listed in its report.
- client communication: the README's "Fast reads" bullet; no skill changed, so no notice to running coordinators.
- Follow-ups, owner the PM's sweep: leftovers 2026-12-12-wuts, tpwa (`accept` loads fewer braids), bcrj, xv4b, 4utp (exact source of `clean`'s 125 s), and the "For later items" of 0152/J and F (shallow-clone Done dates and `--merged` answers not kept, a fixture with a fake `gh`).

## Verified

- Before tables: 0152/A `run/*.json` and `run/*.txt` (A/A runs, readiness recorded).
- After tables: 0152/J `run/fixture-1.json`, `run/repo-warm.json`, `run/repo-fresh.json`; 0152/F `run/clean-repo.json`, `run/writes-fixture.json`.
- Output unchanged: 0152/J `run/output-check-fixture.txt`, `run/output-check-repo.txt`; 0152/F `run/equal-fixture.txt`, `run/accept-old.json` against `run/accept-new.json`, `run/clean-yes-old.json` against `run/clean-yes-new.json`; the check caught a planted difference (0152/A, 0152/F).
- Process counts: `test/process-budget.test.ts` runs in CI on every PR (green on PR #553, verify on ubuntu and windows).
- Each strand's PR reviewed independently and green on both CI checks before its merge (PRs #543, #545, #547, #548, #549, #550, #551, #552, #553).

## Assumed or not checked

- inferred (0152/J): part of the fixture's `requests` and `status` medians is machine load; the machine was never quiet (CPU up to 46% per round).
- assumed (0152/F): `clean`'s remaining 1.3 s is process starts on a loaded machine; measured: 4.5 s of a 9.8 s profiled run in `spawnSync`.
- not checked: timings on Linux (CI runs the process-budget and cache tests there, not the timing script); formal A/A/B for `launch` and `accept`.
- not re-measured for this report: every number is the strands' own.
