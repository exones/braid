# 0166/A Questions panel: grouped, filtered, one line each

## What changed

- The Questions panel groups by **owner** (project, then programme or braid; the default), **kind**, **urgency** or **none**, behind a Group by switch kept in the browser; the address wins when it names one.
- Filter chips (project, programme, braid, kind, asked by) with menus and counts, a search box, removable chips and "Clear all". The view is in the address: `?qgroup=`, `?qproject=`, `?qprogramme=<project>/<slug>`, `?qbraid=<project>/<number>`, `?qkind=`, `?qwho=`, `?qsearch=`; unknown values drop.
- Each request is one line (code, kind, title, blocks badge, age) that opens into the existing opened card (context, answer buttons). Escalated requests and T3 approvals are pinned on top; groups collapse and show their count and oldest age.
- `src/board/question-list.ts`: `groupQuestions`, `filterQuestions`, `isPinned`, `askerOf` beside `rankQuestions`. `src/board/questions.ts`: a request carries `owner` (programme, braid, title). `src/board/demo.ts`: two more demo requests (an escalated one on 0006, an FYI on 0009).
- Mockups, approved by the user as drawn: `docs/design/board-mockups/questions-panel.html` (18 scenes, desktop and phone; includes the count chips 0166/B and 0166/C build).

## Why

The user could not read requests by where they come from (verdict in the braid's Goal and "Already decided" 1 to 7; mockup verdict in this strand's log).

## Decisions

- Urgency grouping has no separate Pinned box; escalated and T3 are its first two groups (as drawn and approved).
- FYIs are no longer in a folded group: they sit in their group in every grouping except urgency (as drawn).
- The chip's kinds always read decide, do, merge, FYI (`KIND_ORDER`), for 0166/B and 0166/C.
- A chip's menu on the phone is a bottom sheet made with CSS; the address uses `?q…` names, not `?programme=`, which still narrows the lanes.

## Validation

The gate's test set and results are under Verified. Screenshots of the demo board (`braid board --demo` on a temporary HOME) are in `docs/design/board-screenshots/130-*` (desktop) and `140-*` (phone), one per grouping, an opened request and a filtered view.

Docs checked from `BRAID.md` `docs`: `docs/board.md` updated (the Questions panel: order, groupings, filters, address, one-line requests, screenshots); `docs/decisions.md` updated (D0166.1); `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, the CLI help, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` unchanged (nothing in them describes the panel's order).

## Verified

- Grouping, pinned first, filters and combinations: `test/board-questions.test.ts` (new tests on a fixed list of 7 requests, all four groupings; the pinned test fails if `e-escalated` or `f-t3` isn't first).
- Address round trip and unknown values dropped: `test/board-filter.test.ts` (new tests; the file now loads `filter.ts` from `dist`).
- Gate: `npm run verify -- -Tests <board-*.test.ts, held-lane, lanes, marks, pauses, requests-options, t3>`: 596 tests, 596 pass, 0 fail, docs-gate passed, 5 min 17 s. The picker said "every test" (web files unclassified); I ran the board tests and every test that reads the demo, the questions or the page's shared modules, and left the rest to CI as `BRAID.md` says. An earlier run failed 12 tests because my first demo request made braid 0012 (To Do) a Needs You card; I moved it to 0006 (found by that run).
- Page: `braid board --demo` driven in headless Edge; screenshots listed above.

## Assumed or not checked

- inferred: the page on a real board with many projects (only the demo's four were seen).
- not checked: the phone's bottom-sheet menu beyond the CSS (no screenshot of an open menu on the phone).

## Impact

- components: the board's Questions panel and the page's `useRemembered` (exported), address listener in `App.tsx`; `Question` gains `owner`.
- data: `/api/board` and `/api/all` questions carry `owner`; nothing stored changes.
- docs: `docs/board.md`, `docs/decisions.md` (D0166.1).
- upgrade: none (an address without the new parameters opens the same list, grouped by owner).
- client communication: none.

For later items: 0166/B and 0166/C: the cards' count chip reads kinds in `KIND_ORDER` and opens the panel with `?qprogramme=<project>/<slug>` or `?qbraid=<project>/<number>` (`questionViewSearch`).

Needs the user: none
