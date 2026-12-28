# 0202: the question stands above its context, and the context is easy to read

## What changed

- The roomy card draws the question, then the context, then the options. Folding the context moves nothing above it.
- A context's parts are spaced in the card and the small boxes; a line that opens with a bold label (`**…**` or `__…__`) starts its own paragraph. An old one-paragraph context shows whole.
- An option that starts with its own letter (`A:`, `A)`, `A.`, `(A)`) shows it once; a dash form stays, so "A - B testing" keeps its words. Once: on the card, in the programme's list, in Decided and the Requests tab, and in what `braid ask` and `braid requests` print. The record is unchanged.
- `braid ask` and `braid handover` refuse a context over 400 characters with no bold label opening a part, before anything is stored, and show the layout. Requests braid's own code opens don't pass through this check.
- A programme is in Needs You, and marked, only for an active request (the `inactiveOf` rule). Its card reads "❓ 1 · not active" when that is all it has; the click opens the panel with Not active unfolded.
- A Not active request no longer keeps the PM's nudge or stall off: an idle PM with only such a question is nudged, then shows Stalled under Needs You. Holds, waits, snoozes and active requests keep them off as before.
- `braid ask --about` a held, queued or not started braid without `--before-start` says it will be folded.
- The braid skill says how a context is laid out; the PM's skill refers to it.

**Added by the PM** (not in the brief's Completion boxes). The user, 2026-12-26: "Snooze options don't work on the phone. I press and nothing happens: even UI wize it's no visual behavior". The press worked, but saving took seconds and nothing changed on the page. Now the pressed choice reads "Snoozing…" at once, the other rows are greyed, the date form's button and "Bring back" say the same way that they are under way, rows show a pressed state on touch, and a failed save gives the choices back with the reason. The sheet still closes only once saved; the saving itself is unchanged (0204).

No stored data change and no new option.

## Docs

- Updated: `docs/board.md` (and its picture `130-questions-expanded.png`), `docs/cli.md`, `docs/decisions.md`, the CLI's help and usage lines.
- Checked, no change needed: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Pictures

On the demo board with made-up sample data, in `pictures/`: the card before and after (desktop, phone), the small box, an old one-paragraph context, a programme with only a Not active question before and after, and the phone's snooze sheet while a snooze saves (`after-snoozing-phone.png`).

For later items: with a programme's chip the panel says "No open request matches." above the unfolded Not active group, as a braid's chip can with several filters; a line that points at the group would read better.

Needs the user: none

## Impact

- components: the board (the snooze menu's under-way state; card order, context spacing, option letters, a programme's Needs You and chip, its stall and nudge); the `braid` CLI (`ask` and `handover` refuse a long unlabelled context; `ask --about` prints one more line; printed options drop their own letter); the braid and braid-pm skills.
- install: none beyond installing the new build; the refusal applies in every project once installed.
- upgrade: stored requests load and show as before.
- docs: `docs/board.md`, `docs/cli.md`, `docs/decisions.md`, the CLI help.
- client communication: running coordinators and PMs need news of the context layout rule after the merge.

Shared changes, searched with `rg`: `optionLines` (callers in `src/commands/requests.ts` only print; `optionAnswer`, which records, is unchanged); `ownerQuestions` (`web/src/RequestChip.tsx`, and tests in `board-not-active`, `board-card-chip`, `board-questions`, `snooze-readers`); `inactiveOf` (now also read by `src/board/programme.ts`); `Programme.forwards` and `.requests` (`web/src/App.tsx`, `src/notify/message.ts`, `src/board/valve.ts`: they gain an optional `inactive` flag and keep every entry).

## Verified

- Card order, own letter, refusal and passes, programme section, chip and the folded line: `test/board-question-first.test.ts`, `braid gate -- npm run test -- test/board-question-first.test.ts`, 9 passed, 0 failed.
- The nudge and the stall with a Not active question, and neither with an active one, a hold or a wait; the panel unfolding Not active for a programme filter: the same file and run.
- Snooze under way, the disabled rows, the refusal and "Bringing back…": the same file (it draws the menu's states). The click itself, the held request and the failed save: a headless browser at 390 px on the demo board, with the snooze request paused and then failed; the sheet read "Snoozing…", then "Failed to fetch" with no button disabled.
- `test/programme-switch.test.ts`, its expectation changed to the active-request rule: 36 passed, 0 failed.
- Type check: `npm run typecheck`, exit 0.
- Looks on desktop (1600 px) and phone (390 px): the files in `pictures/`.

## Assumed or not checked

- assumed: the other test files pass; CI runs them.
- assumed: the existing stall and nudge tests still pass; they weren't run here (CI on the first push failed only `programme-switch`).
- not checked: the pressed state on a real touch device, and "Bring back" clicked in a browser.
- not checked: a phone picture of the small box.
