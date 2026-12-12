# 0152/F report: writing commands and clean, their read part fast

## What changed

- **`braid clean` reads once for all braids.** It built a full world (every braid, every branch, GitHub, T3) once per braid: 1098 git processes and 158 s on this repository. `worldOf` in `src/commands/clean.ts` now derives each braid's world from one read. Output is the same (the one differing line is an item status that changed in the repository between runs). A dry run reads GitHub, T3 and the `braid-requests` fetch up to 30 s old (as `status` does) and takes `--fresh`; `clean --yes` reads all of it fresh, as before. A dry run skips the Done-date history walk (`noDoneDates`), and lists `plan/*` branches, merged tips (`branchTipIn`: one `for-each-ref --merged=<head>` per head, `src/braids/branches.ts`) and T3 checkouts' remote branches with fewer, cheaper processes. Now about 11 git processes.
- **The writing commands read like the read commands.** `note`, `ask`, `answer`, `forward`, `launch` and `accept` run as a read run (`setReadRun`; `ask`, `forward`, `launch`, `accept` also read `braids/` ahead). `launch` and `accept` skip the Done-date history walk. `accept` and every merge still read GitHub fresh.
- **A branch is deleted only at the tip that was checked.** `clean` now reads the branch refs once for the whole run, so `git branch -D` could delete a branch that had got a commit after the merged check. `deleteBranchAt` (`src/commands/clean.ts`) deletes with `git update-ref -d refs/heads/<b> <the checked tip>` and refuses, keeping the branch, when the tip moved (`its tip moved since it was checked`); a test moves the tip between the read and the delete and proves the branch and its new commit are kept (`test/writing-reads.test.ts`).
- **J's note: done.** `fetchBranchG` is one `git fetch` that tells an absent ref by its message (`couldn't find remote ref`, case-insensitive since older git capitalises it, `LC_ALL=C`), no `ls-remote` first. This also halves the network starts of `requests` and every fetching command.
- **One process for the identity.** An empty `GIT_AUTHOR_NAME` or email is no identity: that case uses the three questions as before. `git var -l` replaces `var GIT_AUTHOR_IDENT`, `var GIT_COMMITTER_IDENT` and `config i18n.commitEncoding` when the identity is plain (`user.name` and `user.email`, or the `GIT_*` variables); any other setup uses the three processes as before.
- New readers `refAbsentByFiles` and `refNamesByFiles` (`src/braids/repo.ts`) read refs from files, falling back to git for a reftable or an unusual layout. `BRAID_TRACE_TIMES=1` adds milliseconds to trace lines. New `scripts/measure-braid-writes.mjs` (`run`, `table`, `equal`), `scripts/deterministic-preload.mjs`, `clean` in `scripts/braid-commands.mjs`.
- Tests: `test/writing-reads.test.ts` (8, real git for each file reader: fetch present/absent/offline/no remote, ref files against `rev-parse`, reftable, `branchTipIn` against `merge-base --is-ancestor`, identity against `git var`, ref names against `for-each-ref`); `test/process-budget.test.ts` lowered (`requests` 11 to 10 git, one network start instead of two; new `clean` 11 git, 1 gh; new note and ask budgets); `github-cache`, `read-caches` and `requests-record` counts follow the single fetch.

## The 1 s verdicts

"Read part" is the time from program start to the first process that writes (a commit, a ref, a push), with the time of fetch, `ls-remote` and `gh` taken out (network is outside the goal); the fixture's `origin` is a local bare repository, so the fetch is local and its time is also shown. Fixture: scale 1 (450 braids), 7 runs, 1 warm-up, A, A2 (= A again) and B interleaved, B at `b347ce61` plus this round's changes, readiness before and after in [run/readiness-writes-fixture.md](run/readiness-writes-fixture.md) ([run/writes-fixture.txt](run/writes-fixture.txt)). A and A2 are two builds of `2a3627bd` (with only the trace patch), B is this branch.

| Command | A / A2 / B, read part (median) | Incl. local fetch (A / B) | Git before first write (A to B) | 1 s | Comparison |
| --- | --- | --- | --- | --- | --- |
| `note` | 478 / 477 / 417 ms | 644 / 718 ms | 6 to 4 | met | can't decide (A/A 0%, ranges touch) |
| `ask` | 1.66 s / 1.61 s / 728 ms | 1.99 s / 1.06 s | 12 to 6 | met | **faster**, 0.44 (A/A 3%) |
| `answer` | 1.24 s / 1.32 s / 622 ms | 2.02 s / 1.17 s | 16 to 7 | met (622 ms; the range reaches 1.22 s) | can't decide (A/A 7%, ranges touch) |
| `forward` | 1.37 s / 1.58 s / 814 ms | 2.23 s / 1.32 s | 13 to 8 | met without the fetch, **not** with it | can't decide (ranges touch, A/A 15%) |
| `launch`, `accept` | quick runs only (3 runs, [run/](run/)) | n/a | launch 26 to 12 git in the whole run; accept 100 to 9 | launch: whole run 2.5 s, its read part is not separated; **accept: not met**, local part about 1.4 s (below) | not a formal verdict |
| `clean` on this repository | A 124.8 s (119.9 to 126.8), A2 114.2 s (113.3 to 116.1), B **1.33 s (1.26 to 3.33)**, n=3 | n/a | 1096 to 11 | **not met** (1.3 to 1.6 s) | faster, 0.01x, indicative (n=3: three runs only, each A run takes two minutes) ([run/clean-repo.txt](run/clean-repo.txt)) |
| `clean` on the fixture | 2.76 / 2.74 / 2.61 s | n/a | 19 | not applicable | the run stops at `GitHub could not be read` (the fixture has no GitHub remote), so no verdict |

Why `clean` and `accept` stay over 1 s (measured with a CPU profile and the process trace): of 9.8 s of a profiled `clean` 4.5 s are `spawnSync`, i.e. the 11 remaining git starts at 60 to 150 ms each on this loaded machine (466 refs, 16 worktrees, a shallow clone), plus node start. What is left: `--merged` answers of a shallow clone are never kept, one `--contains` per unrecorded T3 checkout, and the plans are read twice by `accept`. `accept` also loads about 400 braids in JS (about 0.5 s) and reads GitHub fresh by design.

Closed on these numbers by the user's decision of 2026-12-12 (sleepy-cloud-fuz7): `accept` is exempt like `facts` (it decides merges and reads GitHub fresh), `clean`'s dry run is accepted at about 1.5 s (from about 125 s); `accept` loading fewer braids is leftover 2026-12-12-tpwa.

## Same writes and output

- `node scripts/measure-braid-writes.mjs equal --old <base> --new <PR> --source <fixture>` ([run/equal-fixture.txt](run/equal-fixture.txt)): `note`, `ask`, `answer`, `forward` are **identical** (same output, exit code, and the same commit ids of 2 local and 1 remote refs changed, under a frozen clock and seeded random); `launch` is identical in output and exit code (it writes no ref). A planted difference (`ask` with other text) is caught, and a scenario that changes zero refs is reported "can't decide".
- `accept`, old against new ([run/accept-old-new.mts](run/accept-old-new.mts), results [run/accept-old.json](run/accept-old.json) and [run/accept-new.json](run/accept-new.json), no difference): the scenarios of `test/done.test.ts` on two copies of its fake-GitHub world: accept at a head, accept again, accept without a head (the refusal), accept with `--merge` after an earlier accept, accept of a merged item, accept with `--merge` at once. Compared: the output, the `gh pr merge` calls, and the record branch's files, their text and its log, with the head, the time and the handle left out. Commit ids are not compared there: the fixture's commits carry the time they were made, so two copies differ by id whatever the build. The raw difference of those ids and of `at` was seen once and then named in the script, so the check does compare.
- `clean --yes`, old against new ([run/clean-yes-old-new.mts](run/clean-yes-old-new.mts), [run/clean-yes-old.json](run/clean-yes-old.json), [run/clean-yes-new.json](run/clean-yes-new.json), no difference): the scenario of `test/start-clean.test.ts` (braid 0001 with strands A, B, C, A and B merged on GitHub) plain, with an unpushed commit in B, with a dirty worktree in A, and with a `plan/` branch; dry run, `--yes` and a second `--yes` each. Compared: the three outputs, the branches left, the worktrees left and the folders that still exist: the same branches and worktrees are removed and kept. The fixture has no GitHub remote, so the run injects GitHub and T3 as the tests do.
- `clean` output on this repository, old against new: identical except for one item's status line (`In Progress` against `Waiting`), which changed in the repository between the two runs.

## Docs

Checked from `docs` in BRAID.md: `docs/cli.md` updated (the `clean` row with `--fresh`, and "`clean --yes`" where the cache note said `clean`), `docs/decisions.md` (D0152.1 reworded, D0152.3 added), `docs/development.md` (times and the writing-command harness), the `clean` help in `src/cli.ts`. `README.md` and `docs/board.md`: nothing in them describes this behaviour (unchanged).

## Gate

Picker suggestion: every test (shared files changed). I ran an explicit set of 35 files: the clean, requests, done, launch, branches, git, inbox, github-cache, read-caches, process-budget, cli, pm-requests, board-requests, request-words and start-clean tests plus `writing-reads`. Added over the picker's minimum: all of them (nothing smaller was suggested); dropped: the tests of areas that don't read these code paths (board UI, install, skills, status formatting). `npm run verify -- -Tests ...`: 337 tests, 337 pass, 0 fail, 836 s (after the review round; the first run was 335). An earlier run with 29 files had three failures that were the intended consequences of this change (the age-passing module list, the halved fetch counts, the request record's process list); the tests were updated.

## Verified

- clean A/A/B on this repository, 1096 git to 11 git, 124.8 s to 1.33 s: [run/clean-repo.txt](run/clean-repo.txt), [run/clean-repo.json](run/clean-repo.json), readiness [run/readiness-clean-repo.md](run/readiness-clean-repo.md).
- Writing commands' read part, A/A/B with per-command verdicts: [run/writes-fixture.txt](run/writes-fixture.txt), [run/writes-fixture.json](run/writes-fixture.json).
- Same output and commits: [run/equal-fixture.txt](run/equal-fixture.txt) (`note`, `ask`, `answer`, `forward`, `launch`); `accept` old against new: run/accept-old.json against run/accept-new.json; `clean --yes` old against new: run/clean-yes-old.json against run/clean-yes-new.json (no differences in either).
- Readiness: [run/readiness-clean-repo.md](run/readiness-clean-repo.md) (taken after the runs, and says what that does to the verdict), [run/readiness-writes-fixture.md](run/readiness-writes-fixture.md) (before and after).
- File readers against the real tool: `test/writing-reads.test.ts` (8 pass).
- Gate: 337 pass, 0 fail (see above).

## Assumed or not checked

- assumed: the shortfall of `clean` (1.3 s) is the machine's load on 11 process starts; a quiet machine would be faster. Measured: the profile (4.5 s of 9.8 in `spawnSync`).
- not checked: formal A/A/B for `launch` and `accept` (quick, three-run numbers only); `clean` on the fixture (stops at the GitHub error, with a 1.1 s gap after `gh` fails that I did not profile); the large fixture for `accept`.
- not checked: the one-process identity with `includeIf`-based identities; the code falls back when the identity isn't plain, but only the setups in `writing-reads.test.ts` were run.
- not checked: the `--fresh` flag on a `clean` that finds merged items (a dry run shows what it would remove only).

## Impact

- components: `braid clean` dry run reads GitHub, T3 and the fetch up to 30 s old and takes `--fresh`; `clean --yes` is unchanged; every fetching command (`requests`, `note`, `ask`, ...) starts one `git fetch` instead of `ls-remote` plus `fetch`; the commit identity is read by one process when plain.
- data: no stored format changes; the live T3 list is kept under `live-checkouts` in `.braid/t3-cache.json` (a dry run only).
- docs: `docs/cli.md`, `docs/decisions.md` (D0152.3), `docs/development.md`, the `clean` help text.
- upgrade: nothing to migrate; an older `.braid/t3-cache.json` reads as before.

For later items: (1) `accept`: load fewer braids in JS and read the plans once (about 0.5 s local part left), GitHub reads in parallel with the git reads; (2) `clean`: keep `--merged` answers for a shallow clone, and look at the 1.1 s gap after a failing `gh` on a repository without a GitHub remote; (3) a fixture variant with a fake `gh` so `clean` completes there.
Needs the user: none.
