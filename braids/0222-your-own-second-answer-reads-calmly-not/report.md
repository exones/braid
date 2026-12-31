When the user answers one request twice (in an agent's thread and on the board), the board now says so plainly and shows no red failure.

- The same answer (same option or text, ignoring case and outer spaces): the click ends by itself. The board's runner drops a refused click on its list (`ClickKind.moot`); the page drops one it kept (`settle`).
- A different answer: the card reads "You answered this twice. …", with **Keep the recorded one** and **Use “A” instead**. The PM's case reads as before.
- A click that came second, behind the user's or the PM's answer or the user's dismissal, reads "already answered", isn't counted as failing and is a note to read. Every other refusal stays red, also one behind a request the coordinator or the board withdrew or met.
- Docs: `docs/board.md` ("What comes back", "The Outgoing line", "Refused is not failed") and `docs/decisions.md` (0222).

![The phone's card for a second, differing answer, on made-up data](screens/phone-answered-twice.png)

One existing expectation changed in `test/board-outgoing-page.test.ts`: a send refused because the PM had answered is now a note, so that line reads "Outgoing: 1, not saved yet" where it read 2.

Decisions: the same answer is ended by the board's runner, not hidden by the page, so no device shows it; a long typed answer is cut at 30 characters on the button.
Review (round 1): both findings fixed. A withdrawn or met request with no answer stays red; a lone typed letter (`a`, `a.`, `A)`) matches its option on a click the page kept. For that the board's `decided` entries now carry the request's options. The suggested tests (PM's same answer, dismissals) are added.

For later items: none
Needs the user: none

## Impact

- components: the board. `ownAnswer` (src/board/sends.ts, read by `settle` only, `rg ownAnswer src web/src test`) now compares the whole option, not the `A. ` prefix, and ignores case; `lineOf` and `entries` (read by web/src/Outgoing.tsx) mark an "already answered" click as a note; `ClickKind.moot` is new and optional, only the answer kind has it (src/commands/clicks.ts). `Decided` (src/board/questions.ts) has a new optional `options`, sent in `/api/all`; its readers take named fields (`rg "decided" web/src src/board`).
- upgrade: no stored format changed. A refused click already on a list keeps its file and shows the new card or note.
- docs: docs/board.md, docs/decisions.md.
- client communication: none for agents; no skill changed.

## Verified

- The first three new tests failed on the code before the change, and the two for the review findings failed on 2b4663ce (2 of 22); the file passes now, 22 of 22: `braid gate -- npm run test -- test/board-outgoing-page.test.ts`.
- Type check: `braid gate` (`npm run typecheck`) exit 0.
- Phone view: screens/phone-answered-twice.png, rendered by the page's own components with the built CSS in headless Chrome at 390 px, on made-up data.

## Assumed or not checked

- assumed: the other test files pass; CI runs the suites.
- inferred: the buttons' presses (Keep, Use instead, Yes) work as before, as their handlers are unchanged; not pressed in a browser.
