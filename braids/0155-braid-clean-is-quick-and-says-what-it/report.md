# Report 0155

## What changed

- `braid clean` measures no folder sizes unless `--sizes` is given (then once per kept folder, shown in the output and the cleanup request); the request's change check ignores sizes. The CLI says `checking <path>` / `removing <path>` on stderr per worktree.
- A worktree whose only change is a submodule pointer moved to a commit a remote has (submodule itself clean) is removable. Anything else in the submodule keeps it.
- `braid accept --merge` reads `mergeable: UNKNOWN` again 7 times, 3 s apart, then refuses with "GitHub hasn't computed mergeability yet; try again in a minute".
- One startup filter drops the `node:sqlite` ExperimentalWarning (`src/quiet-warnings.ts`).
- Skills say `braid clean <id> --yes` after an item (braid SKILL.md, workflow.md, braid-pm SKILL.md); fast-lane has no clean line. `docs/cli.md` and decision D0155.1 updated.

## Verified

- Tests pass: `node --test` of clean-request (default run shows no sizes; `--sizes` shows them; the scoped run leaves another item and the request alone), clean-submodules (pointer-only removed; extra change inside the submodule kept; unpushed pointer kept), done-merge (retry until known; 7 waits then the message), quiet-warnings. The full quick gate result is below.
- Timings (log entry "Measured", `run/measure.ts`, synthetic: 8000-file submodule, 90 unrelated worktrees, Windows, noisy): before (main) dry whole 8.2 s, dry `clean 0001/A` 3.6 s, `--yes` one item 35.9 s, whole 40.0 s; after dry whole 15.8 s cold (9.0 s warm), scoped dry 2.3 s, `--yes` one item 37.0 s, whole 34.9 s. `--yes` time is the worktree deletion.

## Assumed or not checked

- not checked: the 10-20 s dry run in the real big project; the fixture lacks its 36 GB folders and 90 submodule worktrees, so nothing shows the 150 s size walk or 60 s of git checks shrinking, though the size walk no longer runs by default.
- not done: the bounded parallel pool for the checks, and an item-scoped GitHub/T3 read for `braid clean <id>` (`read()` still reads the whole project). Both touch clean's read part, which 0152 is changing; the item would grow past tier S. Proposed as follow-up items. Merge main again once 0152 lands.
- assumed: the ExperimentalWarning appears on the user's Node; on 26.13.0 here it doesn't, so only the filter is tested.
- not checked: the unrelated-worktree lines still print one per worktree and checks run for every merged item in a whole-project run.

## Impact

- components: `braid clean` flags and stderr, `braid accept --merge`, startup of every command.
- docs: `docs/cli.md`, decision D0155.1.
- client communication: the skills changed (`braid clean <id> --yes`): news to running coordinators/PMs after the merge; the user merges `.agents/skills` changes.

For later items: parallel per-worktree checks (bounded pool); item-scoped read for `braid clean <id>`.

Needs the user: none.
