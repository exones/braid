# 0193/A report

A hand-off, and the checkpoint of an item whose PR waits for its merge, are now written to the record branch instead of a code branch. The PR's head stays the reviewed one, so the review, the acceptance and the handover stay valid and the merge goes through. No check was loosened, and `voided`, `statusOf`, `ready` and `mergeAction` are unchanged.

## What changed

- `braid handoff <number> --file <path>|- [--moment <word>] [--thread <id>]` writes `handoffs/<number>/<UTC time>-<moment>.md` on the record branch, adds the opening lines, pushes and prints the name. `braid handoff <number>` prints the newest of that folder and the braid's own `handoffs/`, then each item's newest checkpoint, Done or not: none is saved where no command prints it. When the record can't be fetched or read, a first line says so and what was read instead.
- `braid log <id> --checkpoint` goes there too while the PR of the item, or of the branch checked out here, waits: an open review request or an `accepted` event at the head its branch still has, and not Done; read from the record and Git, both fetched. `--commit` without `--checkpoint` is refused then and says why. So a strand's log on the braid branch can't move the final PR's head, and a fix round after the head moved is not refused. When origin can't be fetched, a review request or acceptance on the record is taken to stand: `--commit` is refused, naming the failed fetch, and the entry stays staged.
- A text refused as private, or one whose write fails with an error, is kept in `.braid/unsent/`; the message names the words, the file and the command that sends it again, without a `--moment` or `--thread` that was refused. A `--thread` refused before the command runs keeps the piped text too.
- The size valve's ask names the call, and its check for a newer hand-off reads both places. The worker's pause and hold texts say that an item whose PR is handed over commits nothing.
- For 0194/D: `newestHandoff` and `handoffThread` in `src/braids/handoffs.ts` give the newest hand-off and the thread that wrote it.

## Decisions

- A checkpoint never counts as the newest hand-off: the valve would start the coordinator fresh from a worker's note.
- Names carry seconds and are always later than every hand-off there, so none is overwritten and the last one written is the newest.
- The text is kept on any error of the write, not only on private words: the agent may have no room to write it twice.

## Docs

- Updated: `docs/cli.md`, `docs/board.md`, `docs/braids-format.md`, `docs/decisions.md` (D0193.1; D0106.1 and D0120.1 changed), `docs/decisions-history.md`, `braid help`.
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Validation

No test, build, type check or gate ran on the computer (the PM's limit of 2026-12-24); CI ran all of it at the final code commit 8f252cb6, green on both systems; the numbers are under Verified.

The skills still tell coordinators to commit a hand-off; 0193/C changes them.

For later items:
- `braid log --commit` still goes through while a PR waits when the record branch itself can't be read (a damaged ref, not a failed fetch): braid sees no review request or acceptance then.
- No test covers `braid log --commit` in a repository without a remote, nor with an unreachable origin and nothing on the record; both should go on as before.

Needs the user: none

## Impact

- components: the `braid` CLI (`handoff`, `log --checkpoint`, `log --commit`), the board's size valve and its pause and hold texts, the record branch. `REQUESTS` is used by every request, lifecycle, hold and snooze read and write: one more folder in the listing, no more processes, and neither those reads nor a board write load the hand-off texts (`onDemand` in `BranchSpec`, `src/braids/gitbranch.ts`; no other record branch sets it). `newestHandoff` was used only by the size valve and `braid handoff` (searched `newestHandoff` and `commands/handoff` in `src` and `test`).
- data: a new folder `handoffs/` on the record branch. The text is public and checked as other record texts are.
- upgrade: hand-offs in `braids/<number>/handoffs/` are still read. A record branch without `handoffs/` reads as before.
- docs: the new flags of `braid handoff`, where a checkpoint goes, the file format, D0193.1.
- client communication: coordinators learn the new call from the board's ask and from 0193/C.

## Verified

CI's [run at 8f252cb6](https://github.com/exones/braid/actions/runs/51486339038), the last commit with code. The log of each job shows every test named below run and passed.

- The gate, type check and full suites: [verify (ubuntu-latest)](https://github.com/exones/braid/actions/runs/51486339038/job/159111011750) passed with the type check, 2358 Node tests (2354 passed, 0 failed, 4 skipped) and 195 Pester tests (193 passed, 0 failed, 2 skipped); [verify (windows-latest)](https://github.com/exones/braid/actions/runs/51486339038/job/159111011190) passed with the type check, 2358 Node tests (2357 passed, 0 failed, 1 skipped) and 195 Pester tests (all passed).
- A request write starts no more Git processes than before: "one write to the record starts eight git processes, with either driver" and "ask and answer start no git process they don't need" in `test/requests-record.test.ts`, and the budgets in `test/process-budget.test.ts`; neither file is changed by this PR.
- A handed-over PR still merges at its head, story and final PR: `test/handoffs.test.ts`, "after a hand-off and a pause checkpoint a story's PR / a goal's final PR that was handed over still merges at the reviewed head"; the known bad case: "the known bad case: the hand-off committed on the PR's branch ends the handover and the merge is refused".
- The valve: `test/board-valve.test.ts`, "the only newer hand-off is on the record branch: …" and "a newer hand-off in the braid's own folder, as written before, still starts the fresh session".
- Both places: "braid handoff prints the newest of both places: only on the branch, only on the record, and in both".
- Same minute or two machines: "two hand-offs in the same minute, or from two machines, are both kept".
- Private text: "a private text is refused with its words, kept in a local file, and the printed command sends it once it is fixed: a hand-off and a checkpoint".
- Offline or push refused: "offline, or when the push is refused, the hand-off stays on the local record branch, the output says so, and the next write pushes it".
- A strand's log on the braid branch: "a strand's log on the braid branch counts as that branch's while the braid's final PR is handed over: refused, or sent to the record and printed, though the strand is Done".
- A head that moved: "a handover whose head the branch has left no longer holds commits back, though its request is still open".
- Origin can't be fetched: "when origin can't be fetched a handover on the record is taken to stand: --commit is refused, the entry stays staged; a checkpoint is kept on the local record".
- The worker's checkpoint stays findable: "each item's newest checkpoint is printed below the hand-off, a later one too, also once the item is Done; it is never the newest hand-off".
- The resend command: "the printed command leaves out what was refused, and a --thread refused before the command runs keeps the piped text too".
- A failed fetch or read: "braid handoff says when the record couldn't be fetched or read, and what it read instead".
- Hand-off texts aren't loaded: "reads and writes of the record load no hand-off's text; a write that asks for one gets it".
- An older one on the braid branch isn't newer: the first valve test above, "older than the ask".
- A record without `handoffs/`: "a record without handoffs/ reads as before, and files there that aren't hand-offs never break requests, lifecycle or holds".

## Assumed or not checked

- not checked: a real coordinator writing its hand-off with the new call on the running board.
