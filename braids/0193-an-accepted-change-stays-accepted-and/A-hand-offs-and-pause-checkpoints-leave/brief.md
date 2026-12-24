---
id: '0193/A'
title: "Hand-offs and pause checkpoints leave the PR alone"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: []
order: 10
---

## Goal

A hand-off or a pause no longer moves the head of a PR that waits for its merge, so the review, the acceptance and the handover stay valid. A coordinator writes its hand-off with one call, and it is kept on the record branch.

Expected size: about 400 lines in 9 files, half of them tests.

## Start here

- `src/commands/handoff.ts`: `braid handoff <n>` only prints; it reads `braids/<n>/handoffs/` on the braid's branch.
- `src/braids/requests.ts`, `REQUESTS` (the record branch and its folders) and `writeRecord`; `src/braids/snoozes.ts`: the newest example of one more folder on that branch.
- `src/board/valve.ts`, `handoffMessage`, `repoHandoffs` and `isNewer`: the size valve asks for a hand-off and looks for a newer one.
- `src/commands/logs.ts`, `logEntry`; `src/board/steer.ts`, `workerPause` and `holdText`: the texts that ask for a pushed checkpoint. The coordinator's own pause and hold texts ask for no commit.
- What a moved head breaks today: `voided` in `src/braids/requests.ts` ends the handover, `statusOf` in `src/braids/lifecycle.ts` drops the acceptance, `ready` in `src/commands/done.ts` refuses the merge, `mergeAction` in `src/commands/board.ts` refuses the click. All four stay as they are.

## Change

- `braid handoff <number> --file - [--moment <word>] [--thread <id>]` writes a new file `handoffs/<number>/<UTC time>-<moment>.md` on the record branch (through the shared constant, never its name) and pushes it. It adds the opening lines itself (time, moment, thread, the previous hand-off's name), prints the name, and never overwrites a file.
- `braid handoff <number>` prints the newest hand-off of both places: the record branch, and `braids/<n>/handoffs/` where the braid lives (hand-offs written before this).
- `src/board/valve.ts`: the ask names the call instead of a file to commit; the check for a newer hand-off reads both places.
- `braid log <id> --checkpoint`, while the item's PR is accepted or handed over: the entry goes to the record branch as a hand-off with the moment `checkpoint`, nothing is staged, and the output says so. `--commit` without `--checkpoint` is refused then, naming why.
- `src/board/steer.ts`: `workerPause` and `holdText` say in a few words that an item whose PR is handed over commits nothing, only `braid log --checkpoint`.
- Shared: `REQUESTS` and the record branch reads in `src/braids/requests.ts`, used by every request command, the board, `braid start` and `braid accept`; `newestHandoff`, used by the size valve.

## Already decided

- "Accepted or handed over" is judged from the record and git only: an open review request on the item, or an `accepted` event at the tip of the item's branch while the item isn't Done. No GitHub read.
- The record branch is public. A hand-off with a local path, home folder or host name is refused with the one check for public text (`checkPublicText` in `src/braids/private-text.ts`, D0093.2). The agent may have little room left then, so nothing is lost: the refusal prints the words found, keeps the text in a local file under `.braid/`, and prints that file's path and the command that sends it again once fixed. The same holds for a checkpoint sent there.
- An unreadable or missing `handoffs/` folder never breaks reading requests, lifecycle or holds.
- Limits on this computer until the user lifts them (the PM, 2026-12-24): no local tests, builds, type checks or gates, stop no process, no script that lists or watches processes, no bursts of commands. CI proves: open a draft PR early and batch fixes, since a CI run takes 35 to 40 minutes.
- 0135/A changes `src/board/valve.ts`: keep that hunk small. Related to 0097/C: see the braid's brief.
- 0194/D (The board starts every fresh session) later adds `--fresh` to the same call and simplifies the valve: leave room for the flag, export the read of the newest hand-off with the thread that wrote it, and change no more of the valve than named above.
- See the parent brief: no check is loosened, no new state.

Failure modes to cover with tests:
- Two hand-offs in the same minute, or from two machines: both are kept.
- The text holds a local path or host name: the words are printed, the text is in the local file, and after the fix the printed command sends it.
- The push is refused or the machine is offline: the hand-off is on the local record branch, the output says it wasn't pushed, and the next write pushes it.
- The valve asked, and the newest hand-off is an older one on the braid branch: it doesn't count as newer.
- A record branch without `handoffs/` reads as before.

## Out of scope

- Skills (0193/C). The PM's hand-offs. Ordinary checkpoints while no PR waits: they stay in the item's log on its branch.

## Plan

1. `src/braids/handoffs.ts`: write a hand-off or checkpoint through `writeBranch` with `REQUESTS`; read the newest of both places, with its thread; keep a refused text under `.braid/unsent/`; judge "waits for its merge" from the record and Git. `handoffs/` joins the folders of `REQUESTS`, left out of the blobs the request and lifecycle reads load.
2. `braid handoff`, `braid log`, the valve's ask and read, the pause and hold texts call it.
3. Tests: `test/handoffs.test.ts` (end to end, the known bad case, both places, the failure modes), two valve tests with the real reads.
4. Docs and decisions; CI proves everything, since nothing runs on this computer.

## Completion

- [ ] After a hand-off and after a pause checkpoint, a handed-over PR can be merged at the same head, for a story and for a goal's final PR
  Proof: an end-to-end test in a scratch repository with a local bare remote and a fake GitHub: accept, hand over, `braid handoff --file`, `braid log --checkpoint`, then the PR branch's tip is unchanged, the review request is still open and `braid accept --merge` at that head succeeds. Known bad case, in the same test file: the same steps with the hand-off committed on the branch, as today, ends in a withdrawn handover and a refused merge.
- [ ] The size valve starts the fresh session from a hand-off on the record branch
  Proof: a valve test where the only newer hand-off is on the record branch, which the old read can't see; the older place still works in a second test.
- [ ] `braid handoff <n>` prints the newest hand-off of both places
  Proof: tests with a hand-off in either place and in both.
- [ ] Each failure mode above has a test
  Proof: the test names in report.md's Verified section.
- [ ] A request write starts no more git processes than before
  Proof: the count test from 0097/C still passes, unchanged, on CI (0097/C is in `main`).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, on CI
  Proof: both `verify` runs on the PR's code commit, linked in report.md, with their type check and test counts; the gate isn't run on this computer while the limit below holds.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
