# 0190/N report: `main` merged in again, four small texts right

## What changed

- `main` at 704b19bf4 (#736, 0093) is merged with a merge commit (b84045b14).
- A held or waiting sprinter in the programme details says its "held by … since …" or "waits on …" once, under the title. The state beside it is one word (`⏸ held`, `⏳ waiting`), so it no longer squeezes the title at 390 px. The card is unchanged.
- A programme hold with no start time: the banner reads "`old` is held (start time not recorded)", with no "by …".
- The wake of a changed answer, and the go text, name the braid: "Braid 0101 is back in the queue of pm/demo at place 1." (or "could not be put back").
- Releasing the own hold of a Done or Dropped braid sends no go text, from the command or the board's Go. One condition in `sendGo`. The command's output says why: "finished (Done or Dropped), so nobody is told to go on: 0011".
- An existing expectation changed on purpose: `test/board-line.test.ts`, "a Go never queues a finished braid", expected a held Done or Dropped braid to get "Go on where you left off.". It now expects nothing sent and `finished: [0004]`, because that go is the fourth fault; what the test is about (the braid isn't queued) is unchanged. Its name followed. CI on b09b7703e found it (one failure of 2373 on Ubuntu); a search of `test/` for releases of a finished braid that expect a go found no other.

## The merge

| File | Kept from 0093 (`main`) | Kept from the branch |
| --- | --- | --- |
| `docs/cli.md` (the only conflict): `braid hold` row | the link to `braids-format.md#public-text` for "anything else private" | the rest of the row was the same |
| `docs/cli.md`: `braid release` row | nothing of 0093's here | 0190/L's sentences on a release with nothing left to release |
| `src/braids/holds.ts` (merged by git) | `checkPublicText` in place of `HoldTextError`, `machineNames` and the local patterns | the branch's changes to `SwitchHold` |
| `src/cli.ts` (merged by git) | the help lines saying which texts are public and refused | the branch's help line |
| `src/commands/done.ts` (merged by git) | the check of `--review` before it goes on the record | 0190's accept changes |
| `src/commands/queue.ts` (merged by git) | the check of what a braid waits for, in place of `scrub` | the branch's change to `lineRefusal` |

The texts this item changes go to T3 threads and the page, not to a record branch, so they need no public-text check. The one record the branch writes from `sendGo` (the FYI for an unreached thread) holds ids and fixed words, which 0093 leaves unchecked by design.

A slip on the way: my first conflict resolution was a `node -e` script that ran as a no-op, and the merge commit held the markers. Found before anything was pushed; the merge commit was redone and the later local commits replayed on it.

## Docs

- Updated: `docs/board.md` (What a release says, Go goes back to the line, Times: the banner is the exception to "since: not recorded"; no other doc makes that claim, searched `rg "not recorded" docs`), `docs/cli.md` (the `braid release` row).
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the help text in `src/cli.ts`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Validation

`npm run typecheck` passes. No test ran on this PC; CI's full suite passed on both systems at 5bf7646eb (under Verified).

For later items:
- A test of 0093/D can fail by chance: `test/board-t3-requests.test.ts`, "a T3 question that names a private detail is recorded with a neutral line", searches the sent texts for the planted word `zebra`, and a request's random name can hold it. It failed this way on Windows in run 51474950160 (`grumpy-zebra-c8vt`), at 5bf7646eb; the same commit passed in run 51474976045.
- A hold text still being sent when a Done braid is released can still be followed by a go: `lateGo` (`src/board/released.ts`) skips only Dropped braids, and the board uses it after such a send (`goAfter`, `src/board/steerer.ts`). Older than this item; found by reading the code, not reproduced.
Needs the user: none

## Impact

- components: the board page (programme details, hold banner); the go and wake texts (`backInLine`: `goLineText`, and `stayPut` for wakes); every release through `sendGo` (`braid release`, `braid resume`, Go, Go all, a programme's release, Queue and To backlog off a Held card), which now sends nothing for a Done or Dropped braid. Searched with `rg "backInLine|goLineText|stayPut|sendGo" src test`: no code reads the texts back; the tests that pin them are updated. To backlog passes `backlog`, where no braid is read as done, so it is unchanged.
- docs: `docs/board.md` and `docs/cli.md` as above.

## Verified

- `main` at 704b19bf4 is in the branch: `git merge-base --is-ancestor 704b19bf4 HEAD` succeeds.
- No conflict markers are left: `git grep -n '^<<<<<<< \|^>>>>>>> '` finds nothing.
- The type check passes: `npm run typecheck` exits 0, `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit` with no output.
- The changed test files parse: `node --check` on each.

- CI's full suite passed on both systems at 5bf7646eb: run 51474976045 (#749, same commit), both jobs green. Each job's fast-path step printed "Full suite". Node tests: Ubuntu 2373, 2369 passed, 0 failed, 4 skipped; Windows 2373, 2372 passed, 0 failed, 1 skipped. Pester: Ubuntu 193 passed, 0 failed, 2 skipped; Windows 195 passed, 0 failed.
- The tests of this item passed in that run on both systems: the three named "0190/N", and the updated expectations (no Node test failed). 0093's tests passed, and `test/private-text.test.ts`, `test/board-t3-requests.test.ts` and `test/board-answer-refused.test.ts` are as on 704b19bf4 (`git diff 704b19bf4 HEAD --stat` on them is empty).
- The other run of that commit, 51474950160 (#758): Ubuntu passed; Windows had one failure in 2373, the chance failure named under For later items.

## Assumed or not checked

- not checked: the two page changes in a browser; no build or board ran on this PC.
