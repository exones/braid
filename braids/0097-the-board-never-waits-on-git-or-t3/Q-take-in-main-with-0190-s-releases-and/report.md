# 0097/Q report: `main` with 0190's releases and accepts, and 0196/A and B, taken into braid/0097

## What changed

`main` is in the branch up to 428c2fc4, as two merge commits, each readable with `git show --remerge-diff`:

- 684d806d5 takes ed6c47266 (#749, an early part of 0190). 11 files conflicted.
- 574680167 takes 428c2fc4 (#759, 0196/A and B). No conflict.

PR: https://github.com/exones/braid/pull/769

## The first merge, place by place

| Place | What stands, and why |
| --- | --- |
| `src/board/holding.ts`, imports | Both, without what 0190 moved to `released.ts` (the go texts, `openRequest`). |
| `holding.ts`, `sendGo`: who is finished | 0097/M's: Done and Dropped get no go, leave the line, on every release. 0190/N's condition says the same for the go. |
| `holding.ts`, `sendGo`: the reply | Both: 0097/M's sentence in `text`, 0190/N's `finished` list. |
| `holding.ts`, `goAction` | 0190/L's claim around the whole action and the line written before the lift. 0097's two refusals stay ahead of that write: `knowsHeads` (T3) and `decidable` (GitHub), for Go all and for one braid. |
| `holding.ts`, doc comments | `knowsHeads` (0097) and `lineFirst` (0190). `reportUnreached` moved to `released.ts`. |
| `src/board/held-moves.ts`, imports | Both. |
| `src/board/switch.ts`, `letOnly` | 0190/L's order (out of the line, then let run, with its error); 0097/M's read of the braid before any write, and its `over` flag. |
| `src/board/programme.ts`, the stall | 0097's condition (a thread not asked about yet) with 0190's renamed key `stallKey`. |
| `src/commands/coordinate.ts`, `read` | Both: main's copy of a merged braid (0190/E) is what 0097/M's narrowed PR lookup sees. |
| `src/commands/done.ts`, imports | Both. |
| `done.ts`, after a strand's merge | 0097/N's one write (`recordStrand`) replaces 0190/E's two. Its failure message already says the PR is merged and what to run, so it isn't wrapped in 0190/E's `afterMerge`; the log entry still is. The command it prints is 0190/E's `finish` (quoting, standard input). Reading the merge moved inside its `try`. |
| `done.ts`, rerun of a merged strand | 0190/E's path (acceptance as recorded, then the log entry), recording through `recordStrand`. |
| `src/commands/pauses.ts`, imports and `releaseBraid` | Both: 0097/M's refusal before the lift, 0190/L's line before the lift. |
| `src/commands/queue.ts`, imports | Both. |
| `test/board-line.test.ts` | Both sides' assertions in the one test; the name says both. |
| `web/src/HoldAll.tsx`, imports | 0190's `clock`; `postAction` is gone, as on 0097's side. |
| `docs/cli.md`, `hold`, `release`, `accept` rows | Both sides' sentences; 0097/M's finished sentence stands for 0190/N's clause. |

## Fixes beyond the conflicts

| Commit | Why |
| --- | --- |
| b5a359511 | 0190/L writes the line before the lift, and that read swallowed GitHub's refusal: a release could lift the hold with no place and a plain "go on". Now it refuses, and it is the read that decides (no second one before it). |
| 4063c88d1 | Two texts for a finished braid (0097/M's and 0190/N's line in the CLI). 0097/M's stays: the CLI and the board's toast both show it, and it says why. |
| ec6d03cc1 | A braid found only on main was called "not merged" when GitHub didn't answer. |
| eeb26048d | 0190/E's `mergePr` called `gh()` with a runner that always answered the merge; 0097's `gh()` also asks its runner when a rate limit resets. |
| fix round 1 | A rerun with the acceptance already recorded said it couldn't be recorded when only the Done write failed. It now says `recording Done on braid-requests failed`. Test in `record-trips-commands`. |
| e8b67319a | A second release re-sending a lost go read stored statuses when GitHub didn't answer, so a braid finished meanwhile could be told to go on. It now refuses, and the go stays owed. |

## 0196/A and B

The second merge had no conflict, and #759 already holds 0190, so what is new is 0196 beside 0097. Read: the shared files' diff (`commands/board.ts`, `model.ts`, `programme.ts`, `t3.ts`, `valve.ts`) and a search of its board code for git calls (none). Its rules and 0097's don't contradict: the queue reads are local and short, signed out it changes nothing, and `watched` leaves a braid whose threads weren't asked about for the next refresh. No code was changed for it.

## Tests

New:
- `test/board-release-last-word.test.ts`, two at the end: a refused release (command and board) lifts nothing, writes no line and leaves no go claimed or newly owed; the same for a second release of a lost go.
- `test/board-release-last-word.test.ts`, two more (review, fix round 1): `gh` fails only the line's own read and answers after it, for one braid's release (command and board; its first call) and for Go all (command and board; its second call, after the one that asks which braids are open or decides). Each refuses; the hold records, the owed goes and the line stay; no go goes out. Why each is red without `lineFirst`'s rethrow of `Unanswered`, from reading the code: the refusal is swallowed, `placed` is empty, the next read (`liveDeciding` or `decidable` for one braid; none for Go all) is answered, so the release goes through and the expected rejection doesn't happen.
- `test/accept-says.test.ts`, two more: a braid found only on `main` with GitHub silent says GitHub wasn't read (ec6d03cc1); a merge refused by the rate limit says when it resets (eeb26048d).
- `test/record-trips-commands.test.ts`, one more (review, fix round 2): a rerun with the acceptance already recorded that can't record Done says `recording Done on braid-requests failed`.
- `test/record-trips-commands.test.ts`: `accept --merge --log` stopped after the merge finishes on a rerun with one record write and one log entry.

Changed, none dropped or loosened:

| Test | Change | Why |
| --- | --- | --- |
| `board-release-last-word`, `board-wake-stay` | The stub `gh` answers an empty list; it failed with "offline". | Under 0097/M a release with no answer is refused. The stub meant "no PRs". |
| `board-release-last-word`, 0190/N | Expects `0011 is done: its hold is cleared, nothing to start`. | One text. |
| `accept-says`, "records Done before its log-entry checks" | Counts the record commit `0001/A accepted, done`, or `done`. | 0097/N's one write. |
| `record-trips-commands`, stopped after the merge | The printed command quotes the review URL. | 0190/E's command. |
| `board-line`, finished braid | Holds both sides' assertions. | The merge. |

## Rules and where they are shown

| Rule | Tests |
| --- | --- |
| 0097/M: refuses without an answer, a hold always works, a finished braid | `lookup-bound` (refusal and hold tables), `board-hold-toasts`, `board-line`, the two new release tests |
| 0190/L: line while held, lost goes, claims | `board-release-last-word` (findings 1 and 2) |
| 0190/N: a finished braid is told nothing | `board-release-last-word` (0190/N), `board-line` |
| 0097/N: one write, a rerun records what is missing | `record-trips-commands`, `done-merge` |
| 0190/E: what `accept` says, reruns, a story only on main | `accept-says` |
| 0196/A and B | `board-queue`, `worklist`, `board-notices`, `board-remind` |

## Docs

- Updated beyond what the merges bring: `docs/cli.md` (the conflicting rows), `docs/braids-format.md` (a second release refuses without GitHub).
- Unchanged by this strand: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help, `docs/development.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Validation

`npm run typecheck` and `npm run build` pass. No test ran on this PC; CI's full suite is the proof, green at da37ee45 on [Ubuntu](https://github.com/exones/braid/actions/runs/51490570559/job/159125090554) and [Windows](https://github.com/exones/braid/actions/runs/51490570559/job/159125090939). Later commits change only this item's folder in `braids/`.

## Open

- A braid with rows in two running programmes: if GitHub answers for the first line and not for the second, the release is refused with the first line already written.

For later items:
- A hold text still in flight can be followed by a go to a braid that is Done by then: `lateGo` skips only Dropped ones (0190/N noted it).
- The running board's own re-send of an owed go judges "finished" from its last read, so without GitHub's answer from the stored status.
- `status <n>` of a braid found only on `main` refuses when a PR lookup of another item went unanswered (ec6d03cc1's check covers the whole read).
- The fetch and `ls-remote` of main's copy (`withMerged`, `mergedOnly` in `coordinate.ts`) have no time limit of their own.

Needs the user: none

## Impact

- components: the `braid` CLI (`release`, `resume`, `accept`) and the board (Go, Hold all, the notice gate, the worklist sweep from #759).
- data: none beyond what the two sides of `main` bring (`owed/` entries, `.braid/gate.json`, `~/.braid/worklists/`).
- upgrade: nothing to migrate.
- docs: `docs/cli.md`, `docs/braids-format.md`.
- client communication: when braid/0097 reaches `main`, a release refuses while GitHub doesn't answer, a second release of a lost go included.

## Verified

- Both commits of `main` are in: `git merge-base --is-ancestor ed6c47266 HEAD` and the same for 428c2fc4, exit 0.
- `npm run typecheck`: exit 0, on the code of this report.
- `npm run build`: exit 0, on the same code.
- CI's full suite at da37ee45, the new tests and both sides' tests named above included: green on [Ubuntu](https://github.com/exones/braid/actions/runs/51490570559/job/159125090554) and [Windows](https://github.com/exones/braid/actions/runs/51490570559/job/159125090939).

## Assumed or not checked

- not checked: any test run on this PC (CI only).
- not checked: that the new tests fail without the fixes.
- inferred: 0196/A and B hold beside 0097's rules (read, not run).
