# The programme card shows what waits and what is still to do

## What changed and why

A programme's card now says what is open for its PM, only when that is alarming (the user's choice, D0196.4). Nothing shows while waiting unread and still to do are together at or under the worklist threshold. Above it the card says one sentence; while "too much for one thread" is on, one warning replaces the old amber line until the alarm ends. The phone's card and row say the same; before, they said nothing about it.

- `src/board/worklist.ts`: `threadMarks` (in place of `swampMark`) gives the old mark and the card's line from one read of the worklist file, counted by `openWork`, as the alarm counts. No line with the threshold `off` or a line of the file that can't be read.
- `src/board/sweep-queue.ts` (`markSwamped`), `feed.ts`, `programme.ts` (`CardMail`, `mail`), `src/commands/board.ts` (`Sources.swamped` is now `marks`).
- `web/src/App.tsx`: `PmMail` on the programme card and on the phone's card and row; the plain sentence has its counts in bold, the warning doesn't, as the mockup.
- Demo data: one programme above the threshold, one with the alarm on.
- `mockup.html` shows the chosen form A and the states by the rule.

A coordinator's own card is unchanged.

## Docs

- `docs/board.md`: a new bullet "Messages for the PM" under the programmes panel, and a pointer from "Too much for one thread".
- `docs/decisions.md`: D0196.4.
- Unchanged: README.md, docs/getting-started.md, docs/cli.md (the threshold command reads as before), docs/autonomy.md, the CLI's help, docs/development.md, docs/braids-format.md (no file changed its format), docs/roadmap.md, docs/npm-distribution.md.

For later items:

- The programmes panel's Working group starts closed, so a working programme's line shows once the group is opened; a mark on the group's head or the rail could say it sooner.

Needs the user: none

## Impact

- components: the board's programme cards, wide and phone, and the demo. `markSwamped` takes marks instead of a string: its callers are `src/board/feed.ts` and `test/worklist.test.ts` (`rg markSwamped`), both updated. The reminder still waits on the alarm alone.
- data: none written; the worklist files and `~/.braid/worklist.json` are only read.
- docs: docs/board.md, D0196.4.
- client communication: none.

## Pictures for the live check

CI makes no pictures of the card. Take each state wide (the programmes panel) and on a phone (390 px wide, the Programmes strip tapped open). A phone draws a programme that needs you as a short card and any other as a one-line row. In the wide panel only "Needs you" is open: open **Working** first (in the demo: **Snoozed**). Times and "new" counts follow the clock.

**From the demo** (`braid board --demo`), states 3 and 4:

- `working-product` (Needs you; phone: short card) is over the threshold: `📨 Messages for the PM: 2 waiting unread · 23 still to do · oldest 8 h ago`.
- `release-notes` (Snoozed; phone: one-line row) has the alarm on: one amber box, `⚠ Too much for one thread`, `Messages for the PM: 5 waiting unread · 31 still to do · oldest 9 h ago`, `Last hour: 40 new, 6 done`, and no other amber or grey line about messages.
- A demo card with no line (`inbox-sweep`) shows how "no line" looks. The demo's numbers are fixed, so it proves nothing about the threshold, and it has no sentence on a row and no alarm on a short card.

**From made-up messages** on the running board (signed in to T3), states 1 to 3:

1. Set up: `braid worklist threshold` must say 10. Start a scratch T3 thread and have it run one long wait, so what you send it stays queued. In the checked project, commit `pm/card-check.md` on a local branch `pm/card-check`, never pushed, with the front matter `programme: card-check`, `title: Card check`, `goal: Pictures of the card`, `thread: <scratch thread id>`, `state: running`, `rows:` ([plan files](../../../docs/braids-format.md#plan-files)). The card appears under Working; the board may later call it stalled and move it to Needs you, which on the phone turns the row into the short card, so both can be pictured.
2. **Under:** an agent sends it 4 messages with T3's thread send in queue mode (`t3_thread_send`), texts like `made-up 1`. No line. Send every message of these steps that way, never typed by hand: the card counts hand-typed messages too, but the board moves only agents' messages, so typed ones would not move to the worklist.
3. **Exactly at:** the agent sends 6 more (10 waiting). No line.
4. **Over:** it sends 1 more. Within a few refreshes: `📨 Messages for the PM: 11 waiting unread · oldest N min ago`. The board then moves them to the worklist, and the sentence reads `11 still to do` (or a mix while it moves; the two add up to 11).

**The alarm** (state 4) on a real board needs an hour above the threshold and sends the user one push: use the demo's pictures.

Afterwards: in the scratch thread `braid worklist done <ids>` (or `braid worklist done <ids> --thread <id>`), stop the thread, and delete the local branch `pm/card-check`. Do it within the hour, or the board pushes. Don't change the threshold and don't write worklist files by hand.

## Verified

- `npm run typecheck` (`tsconfig.json` includes `src` and `test`, then `web`): exit 0 at e18c24c4f with a clean checkout, after `npm ci --ignore-scripts`; later commits change only this report. CI at bb0d6cc4 failed there on two type errors in the new test: the earlier local run was made before that test file was written.
- CI [run 51530175186](https://github.com/exones/braid/actions/runs/51530175186) at 2b8e4d3f, the full suite, green on both systems; `test/board-pm-mail.test.ts` ran in both. Ubuntu: 2508 tests, 2504 passed, 0 failed, 4 skipped; Pester 193 passed, 0 failed, 2 skipped. Windows: 2508 tests, 2507 passed, 0 failed, 1 skipped; Pester 195 passed, 0 failed.
- `braid check`: braids OK.

## Assumed or not checked

- not checked: the card rendered in a browser, the demo included; the user sees it in the live check's pictures.
- not checked: a live board against T3.
- assumed: the recipe under "Pictures for the live check" was written from the code and has not been tried.
- not checked: the signed-out case has no test of its own; the closure in `src/commands/board.ts` returns no mark and no line, as before for the mark.
