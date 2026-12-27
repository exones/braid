# Report: 0204/B, the Outgoing line, its list, and what comes back

## What changed

- **A click leaves at once.** The question goes and the next one opens without waiting for the board; a snooze goes to Snoozed. "Sending…" and "still sending" are gone, and so is the line about closed requests at the bottom of the window.
- **The Outgoing line** (bottom left, a bar on a phone) counts what is on its way, turns red when one fails, and opens the list: what was clicked, when, the steps, what went wrong in plain words with the next try, Retry now and Take back. It is hidden while a tapped button waits on a phone.
- **What comes back** puts its card back with the reason, the answer marked, and Send again; a request somebody else answered first says who and what, with Keep theirs and Change it to mine (the facts first). A snooze that didn't save comes back on the question.
- **A click the board didn't confirm** stays in the browser under its id and is sent again when the board answers, for ten minutes; after that the page asks.
- **One push** after ten minutes with the project and how many, no text, taken off the phone when the list is empty.
- Take back on a click that left before the press says it was already sent. `braid board --demo` shows an outgoing, a failing and a came-back click.

## Why

0204/A made the reply fast; the page still waited on screen and had no place to see what was on its way or what failed.

## Screenshots

The approved mockups: [frames 1 to 4](../mockups/outgoing.png). The demo: [desktop](screens/desktop.png), [phone](screens/phone.png). The demo's sample questions differ from the mockups' made-up ones.

Differences from the mockups:

- A came-back card the board has nothing to resend for also has **Drop it**, so it can be closed.
- **Change it to mine** shows the facts and then needs **Yes, change it** (the brief's "with its facts first").

## Validation

- Focused tests, one file at a time, and the type check: see Verified. CI runs the rest.
- Docs checked (`docs` in `BRAID.md`): updated `docs/board.md`, `docs/cli.md`, `docs/decisions.md` (D0204.2). Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, the CLI help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Size: about 1100 lines added and 320 removed in `src/` and `web/`, against "about 600 lines in 10 files". Most is the two new page parts and the module that words the list.
- The record's refusal is shown in the list as braid words it, with an ISO time; the card says it relative.

For later items:

- The list shows a refused click's time as ISO text; the card's "20 s before you" wording could be used there too.

Needs the user: none

## Impact

- components: the board page (questions, cards' request boxes, snooze), `braid board` (demo, push wiring), the board's notifier. `web/src/sends.ts` is shared by the Questions panel and the lane cards (`rg "from \"./sends.ts\"" web/src`: `App.tsx`, `CameBack.tsx`, `Close.tsx`, `Outgoing.tsx`, `Questions.tsx`, `Snooze.tsx`).
- data: the browser's `braid-sends` entries now need an `id`; older entries are dropped on load. `.braid/notified.json` gets an `outgoing` key, which the notifier's other clean-up leaves alone.
- docs: the board page's new line, what comes back, the new push, and the demo.
- client communication: a new push "n clicks haven't gone out".

## Verified

- Type check passes: `npm run typecheck`, exit 0, no errors.
- New page, view, notifier and Take back tests: `braid gate -- npm run test -- test/board-outgoing-page.test.ts`, 8 pass, 0 fail.
- 0208's tests still pass: `test/board-tap.test.ts`, 16 pass, 0 fail.
- Updated tests pass: `test/board-sends.test.ts` 6, `test/board-answer-refused.test.ts` 7, `test/board-question-first.test.ts` 9, `test/board-answer-reply.test.ts` 5 (run before the last page changes, which don't reach it).
- Before this change a saved click left its question on the page: the base branch's page (`a1f0a3c3`), built and rendered after a `submit` whose reply was ok, still showed the question (`after a saved click, first question still shown: true`).
- Screens: the demo board in headless Edge with a home of its own, at 1280×800 and 390×844; stopped afterwards.

## Assumed or not checked

- inferred: before this change a snooze that failed after its menu closed was not shown: the base's `Snooze.tsx` kept the error in the menu's own state. Not run on the base.
- assumed: the new test file fails on `main` as written; it can't be built there (it imports what this change adds).
- assumed: closing the snooze sheet changes nothing about the save: the test calls what the sheet's press calls after it closed the sheet (`snooze`), it does not click the sheet.
- assumed: the next card opens at the click: `useAnswering` calls `openCard` before the reply; the rule is tested (`openedAfter`), the wiring has no page test.
- assumed: the push reaches a real phone as other board pushes do; only the notifier's calls are tested.
- assumed: a real phone browser keeps the click when the page is hidden; tested with the page's own modules, not on a device.
