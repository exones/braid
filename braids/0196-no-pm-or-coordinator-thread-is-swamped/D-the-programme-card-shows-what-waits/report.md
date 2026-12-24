# The programme card shows what waits and what is still to do

## What changed and why

A programme's card now says what is open for its PM, only when that is alarming (the user's choice, D0196.4). Nothing shows while waiting unread and still to do are together at or under the worklist threshold. Above it the card says one sentence; while "too much for one thread" is on, one warning replaces the old amber line until the alarm ends. The phone's card and row say the same; before, they said nothing about it.

- `src/board/worklist.ts`: `threadMarks` gives the old mark and the card's line from one read of the worklist file, counted by `openWork`, as the alarm counts. No line with the threshold `off` or a line of the file that can't be read.
- `src/board/sweep-queue.ts` (`markSwamped`), `feed.ts`, `programme.ts` (`CardMail`, `mail`), `src/commands/board.ts` (`Sources.swamped` is now `marks`).
- `web/src/App.tsx`: `PmMail` on the programme card and on the phone's card and row.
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

## Verified

- `npm run typecheck`: exit 0 on the final code (after `npm ci --ignore-scripts` in this checkout).
- `braid check`: braids OK.

## Assumed or not checked

- not checked: `test/board-pm-mail.test.ts` and the changed line of `test/worklist.test.ts` have run nowhere yet (no local tests on this computer today); this PR's CI is the proof, and the two Completion boxes that rest on it stay unticked.
- not checked: the card rendered in a browser, the demo included; the user sees it in the live check's pictures.
- not checked: a live board against T3.
- not checked: the signed-out case has no test of its own; the closure in `src/commands/board.ts` returns no mark and no line, as before for the mark.
