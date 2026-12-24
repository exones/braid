All three entries are fixed, one commit each. The faults still stood on this code (read, not reproduced: no test runs on this machine).

| Entry | Commit | What changed |
| --- | --- | --- |
| 2026-12-04-xvkk | f345ca191, 8d0819f08 | While a planning PR is open, `braid ask` and `braid handover --to pm` take the PM's thread from the planning branch's brief. New `openPlanCopies` in `src/braids/branches.ts`; `pmOfBraid` asks it last. It works from the `plan/` checkout too. |
| 2026-11-29-meog(3) | a87882f14 | `braid forward <id>` with several requests already the user's names each of them. |
| 2026-12-21-kkky(6) | 2675070a6, 9e68ff8ec | Releasing one braid ends with `<number> stays paused for <provider> until its resume`, the line the release of everything prints, now one helper (`limitStays`); also when the release only clears an old record that had kept such a pause. |

A `plan/` branch counts as an open plan of a braid only when its own commits (since `main`) change that braid's brief and the braid branch doesn't have them. So a merged plan reads as before: the braid's brief decides, also when the line was taken out after the merge.

Docs checked (BRAID.md `docs`): `docs/cli.md` (`ask`, `forward`, `resume` rows) and `docs/braids-format.md` (`--to pm`, `forward`) updated. Unchanged: README.md, docs/getting-started.md, docs/board.md (its `--to pm` sentence names the brief's line, still so), docs/autonomy.md, the CLI's help and usage lines, docs/development.md, docs/decisions.md (no user decision), docs/roadmap.md, docs/npm-distribution.md.

Where this meets 0097/N (`77af6561b`), from `git merge-tree` of this branch and that commit:

- `src/commands/requests.ts` merges cleanly. N splits `forwardTarget` into `forwardTarget` and `forwardHere` and adds an `again` parameter to `forwardCommand`; the new lines sit between, in `forwardCommand`'s `!forwardable(open)` branch. N fetches the record before anything is said to be already the user's, so the list is origin's.
- `src/commands/pauses.ts`: no new conflict. The changed lines are, in the merged result, 358 (`gone.flatMap(limitStays)`), 506 (the last return of `releaseClaimed`) and 510-513 (`limitStays`). The two conflicts there (imports, and `releaseClaimed` around the line's place, lines 470-481) exist between `main` and N without this strand.
- `docs/cli.md`: one new conflict, on the `braid ask` and `braid forward` rows. Take N's rows and add this strand's sentences: the open-plan fallback in `ask`, and "an id with several of them names each" in `forward`.

Decisions: none from the user. Own: the open plan's line is the last fallback, so no request that found its PM before finds another one now.
For later items:
- Whoever merges `main` into 0190 after 0097/N resolves `docs/cli.md` as above.
- A `plan/` branch that was abandoned (PR closed, branch kept) or squash-merged still counts as open in `openPlanCopies` (`src/braids/branches.ts`). When neither the braid's brief nor a sprinter record names a PM, `braid ask --to pm` then addresses that old plan's PM instead of refusing, and `--by pm` without `--thread` or a host thread takes it too. So a `PM-run` line removed after a squash merge comes back; and when the newest open plan has no line, an older one's is used. It happens only with such a branch left behind; closing it needs a way to know that a plan's PR was closed or squashed (GitHub), which this fallback doesn't read.
Needs the user: none

## Impact

- components: the `braid` CLI. `pmOfBraid`'s one caller (`rg -n "pmOfBraid|recordedPm|pmOfPlan" src test`) is `addressee` (`braid ask` and `braid handover --to pm`). `askCommand`'s asking thread for `--by pm` without `--thread` takes the brief's line or the sprinter record, then the host's thread, and only then the open plan's PM. So each gets the same answer as before whenever there was one. `braid forward`'s "already the user's" text for several requests, and the output of `braid resume <n>` and `braid release <n>`.
- docs: `docs/cli.md`, `docs/braids-format.md`.

## Verified

- Gate (`npm run typecheck`, both projects) passes, exit 0, after the last source change; it has no test counts.
- CI at 65889fd9b, the final code, is green on both systems with the full suite (run 51491902156). Node tests: Ubuntu 2456, 2452 passed, 0 failed, 4 skipped; Windows 2456, 2455 passed, 0 failed, 1 skipped. Pester: Ubuntu 193 passed, 0 failed, 2 skipped; Windows 195 passed, 0 failed. All five tests below passed in both jobs.
- Tests, passing in that run, each with what the old code did (read from the code at e4267987, merged with f73b7cae9; not run):
  - `test/requests-several.test.ts`, "braid ask --to pm finds the PM in an open plan's brief, and no longer once the planning PR merged": the first `ask` threw `0001 not opened: --to pm needs the PM's thread …`, because `braidOf` returned the braid branch's brief and `pmOfBraid` (src/commands/requests.ts:107) ended in `null`; `loadKnownBraids` returns before the `plan/` branches when another source has the braid (src/braids/branches.ts:722). The second half (refused after the merge) held before too.
  - `test/requests-several.test.ts`, "braid ask finds the open plan's PM from the plan/ checkout too …": at e4267987 the first `ask` threw the same refusal, and at 986970d too, because `openPlanCopies` dropped a plan that HEAD had. The `--by pm` assertion with a host thread held at e4267987 (at 986970d it gave the plan's PM).
  - `test/programme-switch.test.ts`, "0182: releasing a braid whose old local record holds nothing …": the release printed only `0010 was not held: … nothing was sent`, though `goBraid` had put the limit pause back (src/commands/pauses.ts, the `was not held` return).
  - `test/requests-several.test.ts`, "braid forward by id lists every request that is already the user's": it printed `0001: the question request is already the user's (forwarded); nothing changed`, naming none, from the one request `own.find` picked (src/commands/requests.ts:539, said at :555).
  - `test/board-hold-go.test.ts`, "a hold over a limit pause keeps it under the hold …": `braid resume 0061`'s output ended with the go-text lines and said nothing of the limit pause (src/commands/pauses.ts:479).

## Assumed or not checked

- assumed: each test fails on the old code; what the old code did is read from the code, as no test ran on this machine or on the old code.
- inferred: a planning branch known only as `origin/plan/<slug>` is read like a local one (`planBranches` lists both); the tests use a local one.
