# 0170/D: Board leftovers (interim: waiting for the mockup verdict)

Four of the seven leftovers are dealt with. The three new board controls the PM decided (2026-12-17) are mocked up on the demo board and not built.

## Leftovers

| id | state |
|---|---|
| 2026-11-24-lce1 (copy badge covers the project tag on a phone) | fixed in ce26601c: below `md` the "copied" badge sits inside the chip |
| 2026-12-16-9vdb (queue wake names a held braid first) | fixed in 5efa3f7d: the message names the first braid `braid queue --take` would take, or says none can start |
| 2026-12-16-k4ho (board hold shows an empty thread) | fixed in part in 5efa3f7d: `braid status` says "set on the board" and the details box drops the empty thread. The record still says `by: coordinator`: `by` is limited to values older CLIs read, so changing it is a record-format change. Suggested verdict: drop that half (`who: user` is on the record and every reader names the holder from it) |
| 2026-12-16-cruc (Done filter overflows) | already fixed by 3ea69632 (0169): the filter wraps inside the lane |
| 2026-12-17-a6up (Queued stub) | mockup, not built |
| 2026-12-17-cimn (Held card, Queue) | mockup, not built |
| 2026-12-17-x4vc (Held card, To backlog) | mockup, not built |

## Mockups

Demo board on test data, real components with a throwaway patch that is not in the branch. For the picture, demo braid 0013 (running) was added to the working-product line at place 1.

- ![The whole board on desktop](mockups/desktop-board.png)
- ![Queued lane on desktop](mockups/desktop-queued-lane.png)
- ![Held lane on desktop](mockups/desktop-held-lane.png)
- ![Queued lane on a phone](mockups/phone-queued-lane.png)
- ![Held lane on a phone](mockups/phone-held-lane.png)

The cases:

- **Stub, a braid being worked (a6up):** place 1, 0013, "in Working, joins here after this step". A click opens its card. It is not counted in the lane's count. A braid shown in Needs You would read the same with "Needs you".
- **Stub, a held braid that kept its place (a6up):** place 4, 0038, "in Held, keeps this place".
- **Held card, Queue (cimn):** on each held braid of a programme (0001 held by the user, 0005 and 0038 held by a PM). It releases the hold as Go does and puts the braid at the end of the line, or leaves it at the place it holds (0038 goes back to 4). A held braid in no programme gets no Queue (the demo has none). Cards paused for a usage limit get neither new button.
- **Held card, To backlog (x4vc):** releases the hold, takes the braid out of the line and moves it to Not started (Backlog).

Two points to judge:

- The stub is one line on a phone. In a narrow desktop lane it wraps to two or three lines.
- **Started held braid to backlog:** proposed: `braid backlog` accepts a held braid, started or not, and keeps refusing a started braid that is not held. Its branch, PRs and strand statuses stay; only the braid's status and lane change. To run it again it needs its plan approved (`braid edit <n> --status Planned`) before it can be queued.

## Docs

- `docs/board.md` (the queue wake): updated.
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`: unchanged by the small fixes. The three controls will need `docs/board.md` and `docs/cli.md`.

For later items: none
Needs the user: scope: the look of the Queued stub and of the two Held card buttons, and what To backlog does with a started held braid (the PM decides under its brief).

## Impact

- components: the board (copy chip on phones, queue wake text, the Held details box) and `braid status`'s line for a board hold.

## Verified

- Queue wake and hold line, new behaviour: `node --test test/queue-take-wake.test.ts` passes; with `src/board/queuewake.ts` and `src/board/pause.ts` as on 3702ae34, the two tests marked (0170/D) fail (8 pass, 2 fail).
- Neighbouring tests: `node --test test/queue-take-wake.test.ts test/board-line.test.ts` 22 pass before the hold-line assertion's time zone fix; `board-hold-go`, `held-lane`, `hold-record`, `board-hold-all` 80 pass; `pauses`, `board-limits` 24 pass.
- Copy badge on a 390 px screen: measured on the demo board, the badge's box equals the chip's box.
- Done filter: measured on the demo board at 1900 px, the widest button ends 17 px inside the lane.

## Assumed or not checked

- The worker gate has not been run yet; it runs before the PR, after the three controls are built.
- assumed: the copy badge's old overlap was the one the leftover describes; it was not reproduced before the fix.
