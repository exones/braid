---
id: '0190/K'
title: "The board's sign-in token never stays in the address or on the page"
status: Planned
labels: ["kind:task", "tier:M", "ask:security"]
dependencies: []
order: 45
---

## Goal

However the board's sign-in address is damaged, its token leaves the address bar at once and never shows on the page, in the browser history or in a request to the board.

Expected size: about 120 lines in 5 files.

## Start here

- `src/board/route.ts`: `tokenOfHash` takes only the exact `#token=<hex>`; `parseHash` turns anything else into an item id.
- `web/src/api.ts`: `takeToken`, `checked` and `sessionToken`, from 0190/C; `test/board-page-token.test.ts` holds its tests.
- `web/src/App.tsx`: where the page reads the route, opens an item and shows "not a braid or strand id".
- `braid inbox show 2026-12-23-d0bj` and `braid inbox show 2026-12-22-6ybg`: the two entries.

## Change

- 2026-12-23-d0bj, A damaged sign-in address keeps the board's token on the page: any hash that carries a `token=` where the route begins (`#token=…`, `#/token=…`, with something before or after the value, in another letter case or percent-encoded) is a token address. It is removed at once by replacing the history entry. A value that is a clean token after dropping what surrounds it is used under 0190/C's rule (a stored token is replaced only by one the board accepts). Otherwise the page shows the board and one line that the address was incomplete and that `braid board --url` prints a fresh one, never the value.
- 2026-12-22-6ybg, The token check can hang, and a second link skips the first check: a short timeout that keeps the old token; a second check runs after the first.
- One commit per entry, its message naming the id.
- Shared: `tokenOfHash` and `parseHash`, used by the page and its tests.

- Added after the review of #688 (the PM, 2026-12-23), widening the scope above: 48 hex digits in a row anywhere in the fragment make it a token address too (cleaned, the token used under the same rule; no real route holds that many); a check the board doesn't answer in time is told in one line, without making actions wait for all of it; the incomplete-address line has a render test and screenshots in `run/`. `?token=` in the query before `#` stays out.

## Already decided

- The server's own check stays as it is: no change to who may act, how long a token lives, or where it is kept.
- An item id never starts with `token=`, so no real address changes its meaning; a test pins the item, project, programme, inbox and metrics addresses.
- Tests use made-up tokens only. Never print, store or screenshot a real board's token, and never open the real board.
- 0097/D (The board's event loop never blocks) merges later across src/board/: keep the hunks small.

## Out of scope

- Changing the token, its lifetime or its storage; the board's listeners; other pages' errors.
- Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] No damaged token address leaves its value in the address, the page, the history or a request
  Proof: a test over a list of damaged forms (at least: leading slash, trailing dot, space, `%20`, comma, bracket, upper case, a cut token, an empty value, a `?tab=` after it) that reads the address, the history entry and every request; red on the old code for the forms the live check found. The PM's three tests (funny-feather-8bed): a wrong or damaged token gives no access (an action after it is refused, or goes with the old good token); a damaged address is cleaned at once and no part of its text shows on the page, in the tab title or in a request; `#0190`, `#0190/K`, `#/0190/K` and `?tab=report` still open their item. After the review: a token anywhere in the fragment is cleaned; an unanswered check is told and doesn't hold actions; the rendered line holds no part of the address (test, and screenshots at desktop width and 390 px).
- [x] A hanging token check lets actions go on with the old token, and two links opened in a row are checked in order
  Proof: tests with a fetch stand-in that never settles and one that answers out of order, red on the old code.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Entry 2026-12-23-d0bj: `tokenOfHash` (src/board/route.ts) reads a token address in any damaged form (percent-decoded, any case, anything non-alphanumeric before `token=`) and returns its clean 48-hex token or null; `parseHash` shows the board for it. web/src/api.ts replaces the history entry and remembers an incomplete address; App.tsx shows one line. Tests extend test/board-page-token.test.ts; docs/board.md.
2. Entry 2026-12-22-6ybg: the check aborts after 5 s and keeps the old token; checks are chained. Tests in the same file.
