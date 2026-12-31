# 0205: The board has no Needs You lane

The Questions panel is the one place for what waits for the user. A card stays in the lane of its work, with a mark when it waits for the user or when something broke. An alarm goes to the coordinator first, then the PM, and reaches the user only when nobody ended it.

| Strand | What it delivered | PR |
| --- | --- | --- |
| 0205/A | The mockups, desktop and phone, approved by the user as recommended | #859 |
| 0205/B | One function decides how far an alarm has climbed; each agent gets one message per alarm | #860 |
| 0205/C | The panel holds merges without a request, waits in T3, and "Something broke"; "Leave it"; the pushes come from these rows | #861 |
| 0205/D | The lane is gone; the two marks; one count in the header, the phone's tab, the programmes and the panel | #862 |
| 0205/E | The docs as a whole, 17 new pictures, and what the skills say about an alarm's message | #864 |
| 0205/F | A merge nobody asked for reaches the user on a snoozed or queued braid too; added after the final PR's first review | #866 |
| 0205/G | A question of the same item, snoozed or open, no longer hides its merge; added after the final PR's second review | #867 |

**What still has to be tried**, because the strands used the demo board and made-up data. The boxes are ticked on the tests, the reviews and CI; these are the parts of their proofs that need a running board:

1. The board on real data: every card in the lane of its work, and the header, the phone's tab, the programmes and the panel with the same number.
2. The first start after the update, on real `.braid/broke.json` and `.braid/notified.json`: nothing is pushed or sent a second time.
3. After the install: the messages and times of the first real alarms, coordinator, then PM, then the user.
4. A real push on a real phone, with its new title.

**Left as it is, on purpose**

- While a braid is held, paused or snoozed, or waits in the line with nothing running, its failed checks, stalls and unreadable brief reach no agent and no row; the card keeps "Something broke". Snoozing one question makes its whole braid quiet in this way. Only a merge nobody asked for still goes on when a question is snoozed or the braid isn't active.
- Only a request for that merge counts as asking for it: a merge request, or one that is done when the PR merges, open, snoozed or with the PM. Beside any other question the merge has its own row, and a merge asked for as a plain decision shows twice (leftover 2026-12-31-gtlm).
- A row that went with a hold, a limit pause or a snooze and comes back pushes again (the user, 2026-12-31, fresh-carrot-01m3).
- An FYI beside a question shows no mark on the card; the panel shows and counts it.
- A strand whose brief can't be read, under a pause, no longer keeps its braid out of Held, so its threads may be tidied. On `main` they were kept.
- 43 older pictures in `docs/board.md` whose subject is something else keep the old lanes and say so.

**Size:** 0205/B, C, D and F were each about twice their expected size or more, most of it tests. The goal, the times and the boxes didn't change.

For later items: leftovers 2026-12-30-z1a3 (three narrow cases where a limit push can come twice or stay on the phone), 2026-12-30-ysqf (tests missing around the panel's rows), 2026-12-31-to4b (a long turn's age on a snoozed braid), 2026-12-31-zq93 (a test table's names say more than its cases check), 2026-12-31-gtlm (a merge asked for as a plain decision shows twice), and 2026-12-25-lwd1, open again (a started braid taken out of the line gets the idle nudge: the board can't tell it from one let go on by a plain message).

Needs the user:
- process: the skills `braid` and `braid-pm` change. The lanes' table loses its row, and both say what to do with an alarm's message: do what it says, or say in the turn's last message why it is fine, with no reply to the board; a PM merges only as its merge rules allow (0205/E).
- process: one test is deleted, in `test/board-switch-ui.test.ts`: "no filter: Needs You stays mixed across projects, most urgent first". The list it tested went with the lane (0205/D).

## Impact

- components: the board (lanes, marks, counts, panel, phone tabs), its nudger and notifier, `braid status` and `braid next`, the skills `braid` and `braid-pm`. `/api/board` and `/api/all` lose the lane `Waiting` and gain `rows`, `withAgents`, `unsure`, `need.alarm`, `ownNeed`, `pauseBroken` and `heldMerge`. Handled in the strands.
- data: new keys in the local `.braid/broke.json`: when an alarm was first seen, who was told or couldn't be, `<fault> left` for "Leave it", `<thread> waits` for a wait in T3, and a version in the PM nudge's state. `.braid/notified.json` keeps the form of its keys; the value of a `long:` key is now the time it was sent, followed by the item while the push is on the phone. Nothing new on the public record.
- install: none.
- upgrade: files written by `main` load, and nothing is converted. An open board page shows the new lanes after a reload.
- docs: brought together in 0205/E.
- client communication:
  - Fewer pushes: a long turn and a failed pause go to an agent first. New ones: failed checks, a stall, a broken wait or an unreadable brief nobody acted on, and a merge with no request. Titles say what it is ("0123: Checks failed").
  - The text for running coordinators and PMs is in 0205/E's report, for the PM to send after the merge and the install.

## Verified

- Every card is in its real lane: `test/lane-table.test.ts` (each stored status, in the line or not, held or not, each kind of need); all its cases failed on the old code. The pictures beside the approved mockups are in 0205/D's `screens/`.
- No case of the table is lost: `test/board-rows.test.ts` checks each kind for its row, its mark and that an agent had it first. A merge nobody asked for: the same file, with each need that can stand on top, under a hold, each limit pause and a snoozed programme, on a story, a final PR and a strand; and its row with a question snoozed or the braid in the line; and every kind of request on the item itself, open, snoozed or with the PM, with and without a PM (0205/G).
- An alarm climbs in time, and reaches the user at once when there is nobody to tell: `test/board-climb.test.ts`, with each alarm against held, limit pause, snoozed, queued and not started.
- One count: `test/board-t3-requests.test.ts`, "one count: …".
- Nothing is sent or pushed again after the update: tests in `board-climb`, `board-rows` and `board-nudge` that start from the files' old forms.
- Slots, places and tidying under a pause are as on `main`: a table of 220 cells in `test/held-lane.test.ts`, run on both builds, with no difference.
- The skills have no use of the lane left: the search in 0205/E's report.
- CI: both `verify` checks were green on each strand's final head. `main` had nothing newer than 2057d99d, where this branch started, when this was written. The macOS "first run" job, not a required check, was cancelled after 15 minutes on #862 and #864.
- Every strand had an independent review with nothing blocking at the end; the links are in the braid's log.

## Assumed or not checked

- not checked: the board on real data, and the real alarms' messages and times after the install (above; owner: the PM's live check).
- not checked: a real phone and a real push.
- not checked: the docs line by line in the parts this braid doesn't touch.
