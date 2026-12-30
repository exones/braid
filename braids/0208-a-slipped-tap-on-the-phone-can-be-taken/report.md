# 0208 A slipped tap on the phone can be taken back

## What changed

On the phone layout (below 768 px) a tapped option, Dismiss or Acknowledge sends nothing for 5 seconds. The request's card shows what will go out, the time left and **Take back**; the whole card takes back, 90 px below the visible button. A wide screen sends at once, as before.

- A hidden or closed page sends at once, in a request that outlives the page. A refresh of the board's data and another opened card leave the wait alone; no card opens by itself meanwhile.
- A request answered or withdrawn elsewhere during the wait is not sent; the card in the Questions panel and a line at the bottom say why. A project whose latest read failed stops no wait: the board then refuses a closed request itself.
- A tap on these buttons is ignored when they moved within 400 ms without the user scrolling, or while the finger was down.
- Each phone answer, Dismiss, Acknowledge, typed answer (➤) and Take back writes one line of names and numbers to the board's own log. The server keeps only known names and numbers in range. A click no pointer made (Enter or the keyboard's "Go" in the answer field) has no place and writes no line; a refused Take back is logged with its status and no reason, which could quote what was sent.

Code: `src/board/tap.ts` (waiting, moving and recording rules), `web/src/waits.ts` (the browser side), `web/src/Close.tsx` (the card), `web/src/Questions.tsx`, `src/commands/board.ts` (the log line). About 370 lines of product code and 270 of tests, over the brief's estimate of 170 and 170.

Why it's built this way: the wait lives outside the cards, so a redraw or another card can't end it, and the send it calls is today's (`submit`), so the "Sending…", refusal and reload handling are unchanged.

## Pictures (360x640, demo data)

| During the 5 seconds | After Take back |
|---|---|
| ![Waiting card](screens/0208-waiting-360x640.png) | ![Taken back](screens/0208-taken-back-360x640.png) |

## Browser check

The board on demo data, from this branch's build, with a scratch home and a stand-in `answer` action that only says what arrived. A computer's browser at phone size; **a real phone was not tried**.

| Viewport | Tap below the middle of Take back | Result |
|---|---|---|
| 360x640 | 56 px | took back, nothing arrived, one `take-back` line |
| 360x640 | 76 px | took back |
| 412x785 | 56 px | took back |
| 412x785 | 76 px | took back |

- Row above the open card removed (scroll anchoring switched off for this step, so the buttons jump as they do when the browser can't hold them in place): the options moved up 58 px, the point where A was held B, and a tap there sent nothing and started no wait.
- With scroll anchoring on (the browser holds the buttons in place), a tap within 400 ms of the removal is still ignored; 600 ms later it counts. A tap after scrolling the card also counts.
- A reload 1 second into a wait: the answer arrived once, at the reload. The reloaded page showed the send as under way, as for any reload in the middle of a send.

One line of the board's log from the check (the peer's address left out):

```
braid board: 2026-12-26T12:26:36.842Z POST /api/action/tap from local <peer>: tap q-d028 button=take-back of=A pageX=182 pageY=1060 screenX=182 screenY=190 top=-0.3 height=252.1 inner=640 vv=640 vvTop=0 scrollY=870 openMs=49685.7 shownMs=49569.2
```

## Validation

- `npm run build`, then `braid gate -- npm run test -- test/board-tap.test.ts`: 16 tests, 16 pass, 0 fail, on Windows. Every top-level `await` stands above the first test; before that the project's runner reported 12 of 15 and passed.
- Against a stub that behaves like before (commit `75cd7166`), 10 of the first 11 tests failed; the one that passed is "a wide screen sends at once".
- `npm run typecheck`: passes.
- Enter in the answer field, on the demo board at 360x640: the click on ➤ had `detail` 0 and `screenX` 0, the answer arrived and no `tap` line was written.
- CI: the PR's checks at the final head.

## Docs

- Updated: `docs/board.md` (new "On a phone: taking a tap back", the Questions panel, Acknowledge and Dismiss, the `answer` action, the actions list, the log of actions), `README.md`, `docs/getting-started.md`, `docs/decisions.md`.
- Checked, nothing to change: `docs/cli.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Related 0204 (Board clicks are instant and never lost): its strand B builds on this once merged.
- The review's findings (the skipped tests, the zero position after Enter, the unlogged refused Take back) are fixed.
- Running the new test from a lower-case drive path (`c:\…`) on Windows bundles React twice and fails one render test; from `C:\…` and in CI it passes. Other tests that build the page the same way are built the same, so this is assumed to apply to them too.

For later items: none.

Needs the user: none.

## Impact

- components: the board's page and server. `postAction`, `answerRequest`, `closeRequest`, `submit` and `CloseButton`'s `onClose` took a new optional argument; their callers (`rg` in `web/src` and `test/`) are `Close.tsx`, `Questions.tsx`, `sends.ts` and `test/board-answer-refused.test.ts`, which needs no change. New action name `tap`, answered by the endpoint itself.
- data: the board's log gets `tap …` lines; the request record, `.braid/` state and the trace database are unchanged.
- docs: a tapped option, Dismiss or Acknowledge on the phone now waits 5 seconds (see Docs).
- client communication: README line for the user.

## Verified

- A phone tap goes out once after 5 s, not at all after Take back; refresh, second tap, hidden page and closed elsewhere behave as described: `test/board-tap.test.ts`.
- A wide screen sends at once: the same file, "on a wide screen a click sends at once, as before".
- The server's line for a good, missing, oversized and malformed recording, and the answer recorded in each case: the same file, "the board writes one line for a phone tap".
- A page being closed sends in the same turn with `keepalive`: the same file, and the reload step of the browser check.
- Take back at 56 px and 76 px, the moved-buttons rule in the browser, the log line: Browser check above.

## Assumed or not checked

- assumed: a real phone behaves as the computer's browser at phone size did; a real phone was not tried.
- assumed: Android Chrome fires `visibilitychange` or `pagehide` whenever the page goes away. A browser killed without either would lose a waiting tap silently.
- not checked: hiding the page (another app, a locked screen) in a browser; only a reload was tried, and the tests call the same flush.
- not checked: Take back on a board card's request box in a browser (the demo's cards show request chips, not those boxes); a test renders it.
- not checked: "answered elsewhere" in a browser; tests cover the rule.
- not checked: the phone keyboard's "Go" on a real phone; inferred to be the same implicit submit as Enter.
