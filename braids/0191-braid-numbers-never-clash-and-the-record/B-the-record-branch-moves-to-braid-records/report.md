# Report: 0191/B

## What changed

- **The name.** The record branch is `braid-records` (`REQUESTS_BRANCH`); `braid-requests` stays only as `OLD_REQUESTS_BRANCH`, set as `old` on the `REQUESTS` spec. `braid-inbox` and the plans' branches have no `old` and run the same steps as before.
- **The move.** The first write under the new name starts at the old branch's tip. A later commit on the old branch, on `origin` or only here, is laid on top by every read (`currentFilesG`) and merged in by the next write (`takeInG`: old tip as second parent, a file changed on both sides through the record's own merge). `baseG` in `src/braids/gitbranch.ts` is the one place a write looks at the old branch.
- **Redoing an offline merge.** `rebaseG` replays only the new branch's own commits (`--first-parent`) and takes in again what a local merge had taken in, also when the old branch is gone by then. A replayed commit's file is taken whole only where the new base has the very file that commit was made on (its parent's, which `git diff-tree` prints anyway); any other is merged. This changes the replay for every branch with a `merge`, which is only this one, and starts two processes fewer than the comparison with a shared commit it replaces.
- **No extra process.** One fetch asks for both names by the pattern `braid-re*s` (a fetch that names a missing branch fails as a whole). The one `git for-each-ref` that names the tips also counts the old tips against the new ones (`%(ahead-behind:<sha>)`; the shas come from the ref files).
- **Caches.** Every cache of the record in a process is keyed by `tipsKey`, which holds the late commits too, so a move of only the old branch is read.
- **The warning.** A write that merges in commits pushed to the old branch after the move says once that another machine still writes `braid-requests`. The move itself, this clone's own unpushed old commits, and going back and forward again warn of nothing.
- **`braid new`** prints `reservedElsewhere`'s line (shared with `braid check`) for each folder here whose number is reserved for another one, from the record it had read for its last line.
- `src/board/record-done.ts` no longer calls a pushed Done "recorded locally" when the write carries that warning.

## Why

The branch holds holds, snoozes and lifecycles too, and machines, boards and agents update at different times; a move that needs a command or a stop would lose events.

## Docs

- Updated: `docs/getting-started.md` (the update, going back, deleting the old branch), `docs/braids-format.md` (how the move works, `braid new`'s warning), `docs/cli.md`, the help text (`src/cli.ts`), `docs/decisions.md` (D0191.2, and the name in the rows that hold today), `docs/decisions-history.md` (its dated line), `docs/board.md`, `docs/development.md`, `docs/roadmap.md` and `docs/agents-md.md` (the name).
- Unchanged, checked: `README.md`, `docs/autonomy.md`, `docs/npm-distribution.md` (they don't name the branch).

## For later items

- 0191/C: `AGENTS.md` and four skill files (`braid`: SKILL.md, `references/autonomy.md`, `references/workflow.md`; `braid-pm`: SKILL.md) still say `braid-requests`.
- 0097/N (A write to the record makes fewer trips to GitHub) drops the fetch before a write whose push then succeeds. A stale write to `braid-records` is refused by `origin`; nothing refuses one that missed a commit on `braid-requests`. So these parts of the move rely on that fetch today, and whichever item merges second must keep them or say otherwise:
  - the write that follows a late commit takes it in, decides on it (a request answered on the old branch isn't answered again) and prints the warning. Without the fetch the late commit waits, unseen by that write, for the next fetch in the same clone; it stays on `braid-requests`, so it is not lost;
  - the very first write starts at the old branch's newest tip. Without the fetch it starts at the last fetched one, and commits made before the move are then taken in with the warning meant for later ones;
  - going back: "run any braid command that writes the record and push again" (`docs/getting-started.md`) works because that write fetches.
  Not affected: what reads after a fetch of their own (`braid start` on a hold, the board), and the redo after a refused push, which fetches both names. In the code: `fetchOnceG` brings both names, `listedG` says which old tips are missing, `baseG` takes them in; `writeBranchG` only calls `baseG` and adds its warning.
- `test/board-t3-requests.test.ts:343` fails now and then, in two of the three Ubuntu runs above: it forbids the word "zebra" in output that also holds random request names, and "zebra" is one of `src/braids/words.ts`' words (`orange-zebra-bg26` in run 51470810357, `thirsty-zebra-8zvc` in 51477616325). A test word outside that list fixes it; not touched here.

Needs the user: none

## Impact

- components: the `braid` CLI and the board: every reader and writer of requests, holds, snoozes and lifecycles, through the `REQUESTS` spec. Search: `git grep -n "REQUESTS\b" -- src` (`requests.ts`, `lifecycle.ts`, `holdrecord.ts`, `snoozes.ts`, `pauses.ts`, `cleanup-request.ts`, and the commands that fetch it); none names the branch by hand.
- data: the record branch gets the new name and, after a late write, a merge commit. File formats are unchanged; no data is copied, rewritten or deleted.
- upgrade: a project's first record write by an updated braid creates `braid-records`. A machine still on the earlier version doesn't see what is written there until it is updated; its own writes are taken in.
- docs: listed above.
- client communication: the PM tells running coordinators and PMs once this is in `main` and installed: update every machine, and restart a board started by hand.

## Verified

Three CI runs, each with one thing on purpose:

- [51470810357](https://github.com/exones/braid/actions/runs/51470810357) (`e757f48c`): `braid new`'s clash line left out. Windows: 2330 of 2332 passed, 1 failed (the clash test), 1 skipped; Pester 195 passed. Ubuntu: 2326 passed, 4 skipped, 2 failed (the clash test, and the "zebra" test under "For later items").
- [51476513738](https://github.com/exones/braid/actions/runs/51476513738) (`a7d4c0d0`): the line in place. Ubuntu: 2328 of 2332 passed, 0 failed, 4 skipped.
- [51477616325](https://github.com/exones/braid/actions/runs/51477616325) (`045d908b`): the test of the review's finding, without its fix. Windows: 2333 of 2336 passed, 2 failed (that test, for a lifecycle and a hold file), 1 skipped. Ubuntu: 2329 passed, 4 skipped, 3 failed (the same two, and the "zebra" test).

"In that run" below is the first one. The final code's run is on the PR's [checks page](https://github.com/exones/braid/pull/757/checks); `braid accept` refuses the PR unless it is green.

- A project moves with its first write and reads the same before and after: `test/record-move.test.ts`, "a project with braid-requests moves with its first write", passed on both systems in that run.
- Nothing is lost around the move, and the check can fail: the same file, "nothing is lost when an older braid writes the old branch before, during and after the move, offline too", and "the same writes without taking in the old branch lose events", both passed in that run.
- An event isn't dropped when an offline write was made before a late commit to the same file that another clone took in: `test/record-move.test.ts`, "an offline write made before a late commit to the same … file keeps it", for a lifecycle file and a hold's release. Red without the fix in run 51477616325 on both systems: the late event is missing in the clone that wrote offline, right after its push (the test stops there).
- A late commit is read after a fetch, taken in with one warning, and no cache hides it: "a late commit on the old branch is read after a fetch", passed in that run.
- A hold written on the old branch stops `braid start` before any write takes it in: "a hold an older braid writes after the move stops braid start after a fetch", passed in that run.
- Going back and forward again: "going back is one push", passed in that run.
- The old branch is never a push or `update-ref` target, and a new project never gets it: "braid never writes or deletes the old branch", passed in that run.
- No more git processes than on `main`: `test/requests-record.test.ts`, "one write to the record starts eight git processes" and "ask and answer start no git process they don't need", each also "with the old branch still there", passed in that run with the numbers unchanged.
- `braid new`'s clash line comes from this change: `test/reserve.test.ts`, "the next braid new names a folder here whose number another clone reserved since", failed in that run on both systems with the line left out (expected the warning, got an empty string), and passed on both in run 51477616325 with the line in place.
- The name: `git grep -n braid-requests` outside `braids/`, `epics/` and the decisions history finds only the constant, the tests and the fixture, the text about the move, and the skills and `AGENTS.md` (0191/C).
- Plain Git, in scratch clones (Git 2.55): the pattern fetch succeeds against an empty remote and brings both names; `ahead-behind` gives `0 1` for a contained old tip; `fast-import` with a `merge` line writes the merge.

## Assumed or not checked

- The final code's CI result, with it the fix turning the two red tests green: this report is written before that run ends.
- assumed: `braid new` starts no more git processes. The clash line reads the record the command had already read; no test counts it.
- inferred: with Git before 2.41, which has no `ahead-behind`, "nothing to take in" costs one `git merge-base` more per old tip. CI and this machine have newer versions.
- assumed: `ahead-behind` is quick on a record of several thousand commits; not measured.
- Not run against a real project's record branch: the PM checks the move live.
