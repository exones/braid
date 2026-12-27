# Report: 0204/B, the Outgoing line, its list, and what comes back

## What changed

- **A click leaves at once.** The question goes and the next one opens without waiting for the board; a snooze goes to Snoozed. "Sending…" and "still sending" are gone, and so is the line about closed requests at the bottom of the window.
- **The Outgoing line** (bottom left, a bar on a phone) counts what is on its way, turns red when one fails, and opens the list: what was clicked, when, the steps, what went wrong in plain words with the next try, Retry now and Take back. It is hidden while a tapped button waits on a phone.
- **What comes back** puts its card back with the reason, the answer marked, and Send again; a request somebody else answered first says who and what, with Keep theirs and Change it to mine (the facts first). A snooze that didn't save comes back on the question.
- **A click the board didn't confirm** stays in the browser under its id and is sent again when the board answers, for ten minutes; after that the page asks.
- **Tabs share the kept clicks**: a tab's write changes only what it did itself, so no tab loses, resends after a withdrawal, or brings back another's click. A store that is full keeps the click on the page and takes it with the next write that works.
- **One push** after ten minutes with the project and how many, no text, taken off the phone when the list is empty.
- A click the board refuses as it is made is counted on the Outgoing line (OK closes it), and a click kept for ten minutes asks outside the list.
- **Fixed on the way:** the panel looked up waiting taps (0208) and came-back clicks by the request's code, though both are kept by its name. A real request has a name, so its Take back card (and its came-back note) didn't show on the panel; the demo's samples hid it.
- Take back on a click that left before the press says it was already sent. `braid board --demo` shows an outgoing, a failing and a came-back click.

## Why

0204/A made the reply fast; the page still waited on screen and had no place to see what was on its way or what failed.

## Screenshots

The approved mockups: [frames 1 to 4](../mockups/outgoing.png). The demo: [desktop](screens/desktop.png), [phone](screens/phone.png); the next question open after a press, the already answered card, Change it to mine and Drop it: [desktop](screens/desktop-more.png), [phone](screens/phone-more.png). The demo's sample questions differ from the mockups' made-up ones.

Differences from the mockups (both accepted by the coordinator):

- A came-back card the board has nothing to resend for also has **Drop it**, so it can be closed.
- **Change it to mine** shows the facts and then needs **Yes, change it** (the brief's "with its facts first").

## Validation

- Focused tests, one file at a time, and the type check: see Verified. CI runs the rest.
- Docs checked (`docs` in `BRAID.md`): updated `docs/board.md`, `docs/cli.md`, `docs/decisions.md` (D0204.2). Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Size: larger than "about 600 lines in 10 files" (accepted by the coordinator).

For later items: none
Needs the user: none

## Impact

- components: the board page (questions, cards' request boxes, snooze), `braid board` (demo, push wiring), the board's notifier. `web/src/sends.ts` is shared by the Questions panel and the lane cards (`rg "from \"./sends.ts\"" web/src`: `App.tsx`, `CameBack.tsx`, `Close.tsx`, `Outgoing.tsx`, `Questions.tsx`, `Snooze.tsx`).
- data: the browser's `braid-sends` entries now need an `id`; older entries are dropped on load. `.braid/notified.json` gets an `outgoing` key, which the notifier's other clean-up leaves alone.
- docs: the board page's new line, what comes back, the new push, and the demo.
- client communication: a new push "n clicks haven't gone out".

## Verified

- Type check passes: `npm run typecheck`, exit 0, no errors.
- New page, view, notifier and Take back tests: `braid gate -- npm run test -- test/board-outgoing-page.test.ts`, 10 pass, 0 fail. Among them: a pressed option with a record write that never ends (answered question gone, next one open, gone in a second read); the snooze menu's press closes it, then the failed save shows on the question's own card; two tabs.
- Full store and resend elsewhere: `test/board-outgoing-page.test.ts`, 16 pass, 0 fail. With `web/src/sends.ts` of `ad3440ee` the same file fails five: the click is not kept, the refused click loses its refusal and text, the next write takes only one of two, the confirmed and withdrawn are not held back, and the second tab sends beside the first. `board-tap` 16, `board-answer-refused` 7, `board-question-first` 9, `board-sends` 6, `board-answer-reply` 5 pass; type check and build pass.
- The states of the store by what happened elsewhere: the table in the log (`Found:`, 2026-12-27).
- CI's verify jobs at `d6091a3e` failed one test, `git-pin` "every test file imports the pin first", on the new test file; with the import added `braid gate -- npm run test -- test/git-pin.test.ts` passes, 5 pass, 0 fail.
- 0208's tests still pass: `test/board-tap.test.ts`, 16 pass, 0 fail.
- Other files the change reaches pass, one at a time: `board-sends` 6, `board-answer-refused` 7, `board-question-first` 9, `board-answer-reply` 5, `board-acknowledge-dismiss` 7, `board-questions` 17.
- The base branch's page (`a1f0a3c3`) fails both page checks: a temporary variant (its snooze menu exported, its first card open from the start) pressed the same buttons. After the press it had sent the answer and settled, and the answered question was still shown and the next not open; at the snooze press the menu did not close, and after the save failed the question showed nothing.
- Screens: the demo board in headless Edge with a home of its own, at 1280×800 and 390×844; stopped afterwards.

## Assumed or not checked

- assumed: both new page checks fail on `main` as on the base; only the base was run (`main` lacks 0204/A).
- inferred: the base's panel didn't show 0208's card for a named request either (by reading its `Questions.tsx`); the new assertion covers the fix.
- assumed: the page tests press the recorded button handlers on a server-rendered page; no DOM or browser runs them, and the snooze test draws the sheet's menu, not the dialog around it.
- assumed: a full or unreadable store is a `setItem` that throws; no browser was filled. While the store can't be read at all, this tab doesn't see what others do (the log's table).
- assumed: two tabs are two copies of the page's modules over one store; the browser's `storage` event is not exercised.
- assumed: the push reaches a real phone as other board pushes do; only the notifier's calls are tested.
- assumed: a real phone browser keeps the click when the page is hidden; not tried on a device.
