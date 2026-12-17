# 0170/D: Board leftovers

All seven leftovers are dealt with. The board gets a stub in Queued for a braid of the line that is in another lane, Queue and To backlog on a Held card, and icon-only card buttons on a phone.

## Leftovers

| id | what happened |
|---|---|
| 2026-11-24-lce1 (copy badge covers the project tag on a phone) | fixed in ce26601c: below `md` the "copied" badge sits inside the chip |
| 2026-12-16-9vdb (queue wake names a held braid first) | fixed in 5efa3f7d: the message names the first braid `braid queue --take` would take, or says none can start |
| 2026-12-16-k4ho (board hold shows an empty thread) | fixed in what is shown, in 5efa3f7d: `braid status` says "set on the board" and the details box drops the empty thread. The record still says `by: coordinator`: `by` takes only values older CLIs read, so changing it is a record-format change. Suggested verdict: close that half without a change (`who: user` is on the record and every reader names the holder from it) |
| 2026-12-16-cruc (Done filter overflows) | already fixed by 3ea69632 (0169): the filter wraps inside the lane. Suggested verdict: close |
| 2026-12-17-a6up (Queued stub) | built |
| 2026-12-17-cimn (Held card, Queue) | built |
| 2026-12-17-x4vc (Held card, To backlog) | built |

The commit of the last three is the one that adds this report: `git log --grep a6up`.

## What changed

- **Stub (a6up).** A braid with a place in the line that is shown in Working, Needs you or Held has a one-line stub at that place in Queued. It opens the braid's card and isn't counted in the lane's count.
- **Queue on a Held card (cimn).** Releases the braid's hold and puts it at the end of its programme's line, or leaves it at the place it holds. Dragging a Held card into Queued does the same at the drop place. A braid in no programme has no Queue.
- **To backlog on a Held card (x4vc).** Releases the hold, takes the braid out of the line and sets it to Backlog, started or not. Its threads are told not to resume. Dragging a Held card to Not started does the same. `braid backlog <n>` accepts a held braid too; a started braid that isn't held is still refused.
- **Refused without changing anything:** a braid that Hold all also holds, To backlog on a braid also paused for a usage limit, and a braid that its programme's plan holds, alone or besides its own hold. Cards paused for a limit get neither button.
- **Phone.** Card action buttons show an icon only: Queue, To backlog, Drop, Go, Unqueue, Hold, and also Back to the queue, Undo drop and Plan it. Each has an `aria-label`, a tooltip and a long-press hint; so do Resume now and a disabled Plan it. From `md` up the words are as before. Go and Hold were already icons on desktop. The header's Hold all and Go all keep their words.
- **After review:** `braid backlog --thread=<id>` works on a held braid like `--thread <id>`; a braid its plan also holds is refused and gets no Held buttons; a To backlog by `braid backlog` names nobody in the thread texts; a To backlog that fails after the backlog is recorded says what was done and what failed.
- **One change from the approved mockups:** the icon-only phone buttons, asked for with the approval.
- To try the board in the demo, braid 0013 is now in the demo's working-product line at place 1.

## Docs

- Updated: `docs/board.md` (queue wake, actions, buttons, Held cards, stubs, phones, drag and drop), `docs/cli.md` (`braid backlog`), `docs/braids-format.md` (backlog), `docs/decisions.md` (D0170 rows), the CLI help text in `src/cli.ts` and the `backlog` usage line.
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- `test/braids.test.ts` "usage errors exit 1" fails on this machine, also on the untouched base 3702ae34. Its fixture folder is not a Git repository of its own, so `braid view 0009` run there finds this repository's braid 0009.

For later items: give the `test/fixtures/braids-repo` tests a root of their own, so the enclosing repository's braids can't answer for them (leftover, small).
Needs the user: none

## Impact

- components: the board (Held card buttons, Queued stubs, phone buttons, drag from Held, copy chip on phones, queue wake text, the Held details box), `braid backlog` on a held braid, and `braid status`'s line for a board hold.
- data: Queue and To backlog on a Held card release a hold on `braid-requests` and write the programme's line; To backlog also writes a `backlog` event. No new record format.
- upgrade: the board's `queue` and `backlog` action bodies take an optional `release`. Records are read by older CLIs as before.
- docs: listed above.
- client communication: the board and `braid backlog` changes are for users; no skill changed.
- Shared code, searched with `rg` over `src` and `web/src`: `sendGo` gained an optional `backlog` argument after `gh`; its callers in `holding.ts` (3) and `commands/pauses.ts` (2) pass none and behave as before. `laneMoveActions` gained an optional third argument, passed by `commands/board.ts`. `IconButton`'s `label` became optional; `HoldAll.tsx` still passes it.

## Verified

- Gate: `npm run verify -- -Tests <86 files>`, after the review fixes: docs gate, typecheck and build passed; 1037 tests, 1036 pass, 1 fail (the one under Open), 0 skipped, 877 s; exit 1 because of that test. The picker suggested every test because `src/cli.ts` and `web/src` files changed; the run takes the files that name a changed module or `backlog`, all board tests among them, and the CLI, edit, lifecycle, programmes and startup tests. The rest is left to CI.
- The one failure is not from this branch: `node --test --test-name-pattern="usage errors exit 1" test/braids.test.ts` on a clean worktree of 3702ae34 gives 0 pass, 1 fail with the same output.
- Held Queue, To backlog and `braid backlog` on a held braid, with the refusals: the tests marked (0170/D) in `test/board-line.test.ts`, in the gate run; they include both `--thread` forms, the plan hold over an own hold, the partial failure and the texts' wording.
- Buttons per card, phone icon-only classes and accessible labels, stubs, drop places and long press: `test/board-held-ui.test.ts` (6 tests), in the gate run.
- Queue wake and hold line: the tests marked (0170/D) in `test/queue-take-wake.test.ts` pass; with `src/board/queuewake.ts` and `src/board/pause.ts` as on 3702ae34 both fail (8 pass, 2 fail).
- Desktop, demo board: `run/desktop-board.png`, `run/desktop-queued-lane.png`, `run/desktop-held-lane.png`.
- Phone (390 px), demo board in headless Edge: `run/phone-queued-lane.png`, `run/phone-held-lane.png`, `run/phone-not-started-lane.png`. No card action button in Queued, Held or Not started has visible text, and each has a label.
- Long press on a phone: `run/phone-long-press.png`; the hint shows, the button is not pressed, and the hint goes after about two seconds.
- Copy badge at 390 px: measured on the demo board, the badge's box equals the chip's box.
- Done filter: measured on the demo board at 1900 px, the widest button ends 17 px inside the lane.

## Assumed or not checked

- assumed: CI passes the test under Open, since its checkout has no other braid branches to read 0009 from.
- assumed: the new buttons work against real T3 threads and a real `braid-requests` remote; they were tested with stand-ins only.
- assumed: long press works on a real phone; it was run in headless Edge's touch emulation.
- assumed: the long-press hints on Resume now and a disabled Plan it work; they use the same `Hinted` wrapper and were not run in a browser.
- assumed: dragging a Held card works in a browser; the drop places are tested, the drag itself was not run.
- assumed: the copy badge's old overlap was the one the leftover describes; it was not reproduced before the fix.
