All 8 entries are fixed on the board page. The page writes times in one 24-hour format, its "blocks" list wraps on a phone, its own URL signs in instead of showing an error, a question from a project whose read failed says so, and the PM line says when the PM expects to answer and how many more requests the PM has.

| Entry | What changed | Commit |
| --- | --- | --- |
| 2026-12-22-dupg | The demo's sample error is built from `STATUSES` | 566b187c3 |
| 2026-12-06-xqn5(5) | A `#token=` hash is the bare board; the page takes the token on `hashchange` too and removes it from the address at once. A stored token is replaced only by one `GET /api/session` accepts, so an old address leaves the page working | 14dd2d997 and the review round |
| 2026-12-06-xqn5(1) | `BlockLine` wraps its list; only the act pill stays unbroken | 12b3d6b14 |
| 2026-11-27-or4x(2) | Question rows and opened cards of a project whose read failed have a dashed edge and "⚠ Read failed: shown as read 5 h ago, it may be closed already" | 12b3d6b14 |
| 2026-12-07-7jwr(2) | One helper, `src/board/time.ts` (`21:05`, `Nov 23 21:05` on another day), for the page's cards, dialogs and Questions panel | 12b3d6b14 |
| 2026-12-22-ruls(1) | While the PM's estimate is ahead, the card and the details panel say "the PM expects to answer by …" | 12b3d6b14 |
| 2026-12-22-ruls(2) | "the PM's estimate passed just now" instead of "0 min ago" | 12b3d6b14 |
| 2026-11-29-meog(1) | "+N more" on the PM line; a braid card counts its own and its strands'. Beside a forwarded request the details panel says "+N more with the PM"; cards show no line for a forwarded request, as before | 12b3d6b14 and the review round |

Screenshots are in `run/`, at desktop width and 390 px, from `braid board --demo` with a scratch home on port 47931 (`run/shoot.mjs`). The demo has no estimate, no second request to the PM and no long "blocks" list, so the script puts those into the page's replies; the failed read (project `mail`) and the sample error are the demo's own.

Docs: `docs/board.md` updated (PM line, stale questions, the URL opened in the board's tab, times, "just now"; "Times" names what it covers and what formats its own). README.md, docs/getting-started.md, docs/cli.md, docs/autonomy.md, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md and the CLI help are unchanged: the change makes none of them untrue.

Decisions: the estimate is on the card and the details panel, not the Questions panel, which lists only the user's requests (log, 2026-12-22 22:22Z).
For later items: the card's "waits on … until 12-08" badge and the snooze wording ("Mon 28 Dec, 09:00") keep their own documented formats; `web/src/Hold.tsx`, `HoldAll.tsx` and `MetricsKit.tsx` still format their own times; the coordinator gave their format to 0190/G, which can use `src/board/time.ts`. A headless quick gate on a loaded machine is slow: the hold tests took 40 to 130 s each with other gates running.
Needs the user: none

## Impact

- components: the board page. Shared pieces: `clock` moved from `src/board/pause.ts` to `src/board/time.ts` and is re-exported there, so its importers are unchanged (`rg "clock\b" src web`); `PmLine` gains the optional `eta` and `more`, read by `marks.ts` (tooltip adds "+N more"), `programme.ts` (`handled`, unchanged) and `commands/coordinate.ts` (status text, unchanged) (`rg "\.pm\b" src web/src`); `parseHash` reads a `#token=` hash as the board (`rg "parseHash" src web/src test`).
- docs: `docs/board.md`.
- upgrade: none; no stored data changes.

## Verified

- Every behaviour fix has a test that fails before and passes after: `test/board-page-small-faults.test.ts` (9 tests) and `test/board-page-token.test.ts` (1, `web/src/api.ts` with browser stand-ins). On the base commit 1f3e5185 the first 8 tests of the first file gave pass 0, fail 8. The token test fails on the `api.ts` of 180e536a (the wrong token was sent: `'bbbb'` for `'aaaa'`) and passes now. The forwarded-count test checks behaviour that 180e536a did not have.
- Worker gate: `npm run verify -- -Tests <27 files>` exit 0, docs-gate passed, tests 279, pass 279, fail 0, skipped 0.
- The test set: the suggestion (`npm run verify -- -List`) was every test, because `web/src` is unclassified. Run instead, as what reaches the change: board-page-small-faults, board-page-token, board-route, pm-requests, pm-asks, marks, pauses, board-card-chip, board-held-ui, board-questions, board-copy, board-several-requests, board-requests, board, programmes, sprinters, board-not-active, board-switch-ui, snooze, board-sends, board-live, request-words, requests-unblocks, requests-about, startup-modules, board-projects, stats. Dropped: the rest, among them the hold, Go and command tests that reach `pause.ts` only through the moved `clock`; CI runs the full suite.
- The token URL opened in the board's tab: `run/shoot.mjs` printed `hash after token: "" error panel: false` at both widths; `run/*-1-token-url-board.png`.
- At 390 px the page and the details with the long "blocks" list don't scroll sideways: `run/shoot.mjs` printed `page width with details: 390 dialog scroll/client: 390/390`; `run/390-2-blocks-line.png`.
- The other changes on screen: `run/*-3-pm-line.png`, `*-4-stale-row.png`, `*-5-stale-opened.png`, `*-6-decided-times.png`, `*-7-details-pm.png`, `*-8-*.png`.

## Assumed or not checked

- assumed: the token check works against a running board; the test stands in for `GET /api/session` (204 or 403), which `braid board --url` already relies on.
- assumed: the estimate, "+N more" and the long list look the same with the server's own data as with the values put into the page's replies; the server side of `eta` and `more` is covered by the tests, not seen on a live board.
