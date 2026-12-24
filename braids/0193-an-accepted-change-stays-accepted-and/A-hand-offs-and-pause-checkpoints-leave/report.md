# 0193/A report

A hand-off, and the checkpoint of an item whose PR waits for its merge, are now written to the record branch instead of a code branch. The PR's head stays the reviewed one, so the review, the acceptance and the handover stay valid and the merge goes through. No check was loosened, and `voided`, `statusOf`, `ready` and `mergeAction` are unchanged.

## What changed

- `braid handoff <number> --file <path>|- [--moment <word>] [--thread <id>]` writes `handoffs/<number>/<UTC time>-<moment>.md` on the record branch, adds the opening lines, pushes and prints the name. `braid handoff <number>` prints the newest of that folder and the braid's own `handoffs/`, then the checkpoints left after it.
- `braid log <id> --checkpoint` goes there too while the item's PR waits (an open review request, or an `accepted` event at the tip of its branch and not Done; read from the record and Git). `--commit` without it is refused then and says why.
- A text refused as private, or one whose write fails with an error, is kept in `.braid/unsent/`; the message names the words, the file and the command that sends it again.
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

No test, build, type check or gate ran on the computer (the PM's limit of 2026-12-24); CI proves all of it. The Completion boxes that only CI can prove are unticked until its result.

For later items: none. The skills still tell coordinators to commit a hand-off; 0193/C changes them.
Needs the user: none

## Impact

- components: the `braid` CLI (`handoff`, `log --checkpoint`, `log --commit`), the board's size valve and its pause and hold texts, the record branch. `REQUESTS` is used by every request, lifecycle, hold and snooze read and write: one more folder in the listing, no more processes, and the hand-off texts are left out of the blobs those reads load. `newestHandoff` was used only by the size valve and `braid handoff` (searched `newestHandoff` and `commands/handoff` in `src` and `test`).
- data: a new folder `handoffs/` on the record branch. The text is public and checked as other record texts are.
- upgrade: hand-offs in `braids/<number>/handoffs/` are still read. A record branch without `handoffs/` reads as before.
- docs: the new flags of `braid handoff`, where a checkpoint goes, the file format, D0193.1.
- client communication: coordinators learn the new call from the board's ask and from 0193/C.

## Verified

Read, not run, on the computer; each test runs in both `verify` checks of the PR.

- A handed-over PR still merges at its head, story and final PR: `test/handoffs.test.ts`, "after a hand-off and a pause checkpoint a story's PR / a goal's final PR that was handed over still merges at the reviewed head"; the known bad case: "the known bad case: the hand-off committed on the PR's branch ends the handover and the merge is refused".
- The valve: `test/board-valve.test.ts`, "the only newer hand-off is on the record branch: …" and "a newer hand-off in the braid's own folder, as written before, still starts the fresh session".
- Both places: "braid handoff prints the newest of both places: only on the branch, only on the record, and in both".
- Same minute or two machines: "two hand-offs in the same minute, or from two machines, are both kept".
- Private text: "a private text is refused with its words, kept in a local file, and the printed command sends it once it is fixed: a hand-off and a checkpoint".
- Offline or push refused: "offline, or when the push is refused, the hand-off stays on the local record branch, the output says so, and the next write pushes it".
- An older one on the braid branch isn't newer: the first valve test above, "older than the ask".
- A record without `handoffs/`: "a record without handoffs/ reads as before, and files there that aren't hand-offs never break requests, lifecycle or holds".

## Assumed or not checked

- assumed: the type check and every test named above pass; nothing ran before CI.
- assumed: a request write starts no more Git processes than before; `test/requests-record.test.ts` and `test/process-budget.test.ts` are unchanged and CI runs them.
- not checked: a real coordinator writing its hand-off with the new call on the running board.
