All three entries are fixed, one commit each. The faults still stood on this code (read, not reproduced: no test runs on this machine).

| Entry | Commit | What changed |
| --- | --- | --- |
| 2026-12-04-xvkk | f345ca191 | While a planning PR is open, `braid ask` and `braid handover --to pm` take the PM's thread from the planning branch's brief. New `openPlanCopies` in `src/braids/branches.ts`; `pmOfBraid` asks it last. |
| 2026-11-29-meog(3) | a87882f14 | `braid forward <id>` with several requests already the user's names each of them. |
| 2026-12-21-kkky(6) | 2675070a6 | Releasing one braid ends with `<number> stays paused for <provider> until its resume`, the line the release of everything prints, now one helper (`limitStays`). |

A `plan/` branch counts as an open plan of a braid only when its own commits (since `main`) change that braid's brief and neither HEAD nor the braid branch has them. So a merged plan reads as before: the braid's brief decides, also when the line was taken out after the merge.

Docs checked (BRAID.md `docs`): `docs/cli.md` (`ask`, `forward`, `resume` rows) and `docs/braids-format.md` (`--to pm`, `forward`) updated. Unchanged: README.md, docs/getting-started.md, docs/board.md (its `--to pm` sentence names the brief's line, still so), docs/autonomy.md, the CLI's help and usage lines, docs/development.md, docs/decisions.md (no user decision), docs/roadmap.md, docs/npm-distribution.md.

Where this meets 0097/N (`77af6561b`), from `git merge-tree` of this branch and that commit:

- `src/commands/requests.ts` merges cleanly. N splits `forwardTarget` into `forwardTarget` and `forwardHere` and adds an `again` parameter to `forwardCommand`; the new lines sit between, in `forwardCommand`'s `!forwardable(open)` branch. N fetches the record before anything is said to be already the user's, so the list is origin's.
- `src/commands/pauses.ts`: no new conflict. The changed lines are, in the merged result, 358 (`gone.flatMap(limitStays)`), 506 (the return of `releaseClaimed`) and 510-513 (`limitStays`). The two conflicts there (imports, and `releaseClaimed` around the line's place, lines 470-481) exist between `main` and N without this strand.
- `docs/cli.md`: one new conflict, on the `braid ask` and `braid forward` rows. Take N's rows and add this strand's sentences: the open-plan fallback in `ask`, and "an id with several of them names each" in `forward`.

Decisions: none from the user. Own: the open plan's line is the last fallback, so no request that found its PM before finds another one now.
For later items: whoever merges `main` into 0190 after 0097/N resolves `docs/cli.md` as above.
Needs the user: none

## Impact

- components: the `braid` CLI. `pmOfBraid` has two callers (`rg -n "pmOfBraid" src test`): `addressee` (`braid ask` and `braid handover --to pm`) and `askCommand`'s asking thread for `--by pm` without `--thread`. Both get the same answer as before whenever there was one; where there was none, they now get the open plan's PM (for `--by pm`, ahead of the host's thread, as the brief's line is). `braid forward`'s "already the user's" text for several requests, and the output of `braid resume <n>` and `braid release <n>`.
- docs: `docs/cli.md`, `docs/braids-format.md`.

## Verified

- Gate (`npm run typecheck`, both projects) passes, exit 0, after the last source change; it has no test counts.
- Tests, **not run yet** (CI runs them), each with what the old code did (read from the code at e4267987, merged with f73b7cae9; not run):
  - `test/requests-several.test.ts`, "braid ask --to pm finds the PM in an open plan's brief, and no longer once the planning PR merged": the first `ask` threw `0001 not opened: --to pm needs the PM's thread …`, because `braidOf` returned the braid branch's brief and `pmOfBraid` (src/commands/requests.ts:107) ended in `null`; `loadKnownBraids` returns before the `plan/` branches when another source has the braid (src/braids/branches.ts:722). The second half (refused after the merge) held before too.
  - `test/requests-several.test.ts`, "braid forward by id lists every request that is already the user's": it printed `0001: the question request is already the user's (forwarded); nothing changed`, naming none, from the one request `own.find` picked (src/commands/requests.ts:539, said at :555).
  - `test/board-hold-go.test.ts`, "a hold over a limit pause keeps it under the hold …": `braid resume 0061`'s output ended with the go-text lines and said nothing of the limit pause (src/commands/pauses.ts:479).

## Assumed or not checked

- assumed: the new and changed tests pass; no test ran on this machine.
- inferred: a planning branch known only as `origin/plan/<slug>` is read like a local one (`planBranches` lists both); the test uses a local one.
