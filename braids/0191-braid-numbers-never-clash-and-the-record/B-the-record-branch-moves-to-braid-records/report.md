# Report: 0191/B

## What changed

- **The name.** The record branch is `braid-records` (`REQUESTS_BRANCH`); `braid-requests` stays only as `OLD_REQUESTS_BRANCH`, set as `old` on the `REQUESTS` spec. `braid-inbox` and the plans' branches have no `old` and run the same steps as before.
- **The move.** The first write under the new name starts at the old branch's tip. A later commit on the old branch, on `origin` or only here, is laid on top by every read (`currentFilesG`) and merged in by the next write (`takeInG`: old tip as second parent, a file changed on both sides through the record's own merge). `baseG` in `src/braids/gitbranch.ts` is the one place a write looks at the old branch.
- **Redoing an offline merge.** `rebaseG` replays only the new branch's own commits (`--first-parent`) and takes in again what a local merge had taken in, also when the old branch is gone by then.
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
- 0097/N: a write that pushes first must still see the old branch. The look is `baseG` (what to take in) over `listedG` (which old tips are missing); the fetch that brings both names is `fetchOnceG`. A push that succeeds without a fetch doesn't learn of a late commit; the next fetch does, and nothing is lost.

Needs the user: none

## Impact

- components: the `braid` CLI and the board: every reader and writer of requests, holds, snoozes and lifecycles, through the `REQUESTS` spec. Search: `git grep -n "REQUESTS\b" -- src` (`requests.ts`, `lifecycle.ts`, `holdrecord.ts`, `snoozes.ts`, `pauses.ts`, `cleanup-request.ts`, and the commands that fetch it); none names the branch by hand.
- data: the record branch gets the new name and, after a late write, a merge commit. File formats are unchanged; no data is copied, rewritten or deleted.
- upgrade: a project's first record write by an updated braid creates `braid-records`. A machine still on the earlier version doesn't see what is written there until it is updated; its own writes are taken in.
- docs: listed above.
- client communication: the PM tells running coordinators and PMs once this is in `main` and installed: update every machine, and restart a board started by hand.
