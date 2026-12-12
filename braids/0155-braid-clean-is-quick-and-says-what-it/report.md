# Report 0155

## What changed

- `braid clean` measures no folder sizes unless `--sizes` is given (then once per kept folder, shown in the output and the cleanup request); the request's change check ignores sizes. The CLI says `checking <path>` / `removing <path>` on stderr per worktree.
- A worktree whose only change is a submodule pointer moved to a commit a remote has (submodule itself clean) is removable. Anything else in the submodule keeps it.
- `braid accept --merge` reads `mergeable: UNKNOWN` again 7 times, 3 s apart, then refuses with "GitHub hasn't computed mergeability yet; try again in a minute".
- One startup filter drops the `node:sqlite` ExperimentalWarning (the top of `src/cli.ts`).
- Skills say `braid clean <id> --yes` after an item (braid SKILL.md, workflow.md, braid-pm SKILL.md); fast-lane has no clean line. `docs/cli.md` and decision D0155.1 updated.

## Verified

- Tests pass: `node --test` of clean-request (default run shows no sizes; `--sizes` shows them; the scoped run leaves another item and the request alone), clean-submodules (pointer-only removed; extra change inside the submodule kept; unpushed pointer kept), done-merge (retry until known; 7 waits then the message), quiet-warnings. The full quick gate result is below.
- Merged with main at acd743f (0152's batched reads); conflicts in clean's read part resolved in favour of 0152, 0155's rules kept; build and the tests below pass.
- Timings on top of main (`run/measure.ts`, synthetic: 8000-file submodule, 2 merged items, 90 unrelated worktrees, Windows, one run each, noisy; the machine's load differed between the two runs). Before = main at acd743f, after = this branch:

| Run | before | after |
|---|---|---|
| dry, whole project (first) | 9.6 s | 5.0 s |
| dry, whole project (again) | 8.6 s | 2.6 s |
| dry, `clean 0001/A` | 2.5 s | 1.4 s |
| `--yes`, `clean 0001/A` | 48.2 s | 25.0 s |
| `--yes`, whole project | 44.2 s | 24.6 s |

  The `--yes` rows are mostly deleting a worktree with an 8000-file submodule; I can't tell how much of the difference is load rather than code.

## Assumed or not checked

- not checked: the 10-20 s dry run in the real big project; the fixture lacks its 36 GB folders and 90 submodule worktrees, so nothing shows the 150 s size walk or 60 s of git checks shrinking, though the size walk no longer runs by default.
- moved to the follow-up leftover 2026-12-12-ushq (PR #555, q-wylo A, the PM's split): the 10-20 s big-project dry run through parallel worktree checks, and an item-only read for `braid clean <id>`; not done, after merging 0152: a bounded parallel pool for the per-worktree checks, and an item-scoped GitHub/T3 read for `braid clean <id>`. Both are clearly past half a day: the checks are synchronous and interleaved with the keep/remove decisions (a pool needs worker threads or an async rewrite of `worktreeUnsafe`, with prefetching of the right candidates), and `read()` builds every braid's card from one project-wide read (a per-item read is a second data path). The fixture also shows no gain to aim at: its time is deletion. Left to the PM as follow-up items.
- assumed: the ExperimentalWarning appears on the user's Node; on 26.13.0 here it doesn't, so only the filter is tested.
- not checked: the unrelated-worktree lines still print one per worktree and checks run for every merged item in a whole-project run.

## Impact

- components: `braid clean` flags and stderr, `braid accept --merge`, startup of every command.
- docs: `docs/cli.md`, decision D0155.1.
- client communication: the skills changed (`braid clean <id> --yes`): news to running coordinators/PMs after the merge; the user merges `.agents/skills` changes.

For later items: parallel per-worktree checks (bounded pool, worker threads); item-scoped read for `braid clean <id>`; a big-project run to see where the 10-20 s target stands.

Needs the user: none.
