# 0190/K report

## What changed

- **A damaged sign-in address (2026-12-23-d0bj).** `tokenOfHash` (`src/board/route.ts`) takes a fragment as a token address when `token=` stands where the route begins, or when 48 hex digits in a row stand anywhere in it (`#/0190?token=…`, `#token:…`, `#oken=…`, a bare `#…`); any case. Both are looked for in the fragment as it is and after each of three percent-decoding passes, so a stray `%` can't hide a token. The one exception: exactly 64 digits right after `launch:`, the id of a thread T3 launched, which the Metrics page links to. `parseHash` shows the board for it, also where the rest was an ordinary route. The page replaces the history entry at once. A run of exactly 48 hex digits is used under 0190/C's rule; otherwise the page shows "The sign-in address was incomplete; `braid board --url` prints a fresh one."
- **The token check (2026-12-22-6ybg).** While a check runs, an action waits at most 5 s and then goes with the stored token (after a board restart that one is refused, and pressing again works once the check has answered). The check itself has 30 s, with no retry; a new token accepted after the 5 s is still taken. With no answer (unreachable, too slow, or neither 204 nor 403) the page shows "The new sign-in address couldn't be checked; open it again." Checks are chained, so a second address is checked after the first; a first one with no answer is told also when the second is refused. A 404 (the Tailscale page, which has no session check and needs no token) shows no line.
- The server's check, who may act, and the token's lifetime and storage are unchanged.

## Why

The token allows actions on the board, and a chat program's trailing dot or an extra slash put it on the page and into an item request. A check that never settled held every later action.

## Validation

- `test/board-page-token.test.ts`: the damaged forms (36, both reviews' among them), 96 generated cases of stray characters around a token (no 8 digits of it left in the address, item id or a request), the longest real form of each id and name a route carries read through the address, the history entry, the line's flag, the route and every request; wrong, cut and accepted tokens; ordinary item, project, programme, inbox and metrics addresses; a check that never answers, one answered late, an unreachable board; two checks answered in turn; the rendered line (`web/src/SignInLine.ts`) with no part of the address. Screenshots on `braid board --demo` with a scratch home and made-up tokens, desktop and 390 px, in `run/` (`shoot.mjs`): both lines show, the address is cleared, the made-up value is not on the page.
- Docs checked: `docs/board.md` updated ("Actions and the session token"). Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/autonomy.md, the CLI's help text, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

## Not covered

- A token the browser sends before the page runs (put in the path or query, or behind an encoded `%23`) is not something the page can take back.
- A thread title, baseline, programme or project name that itself held 48 hex digits in a row would be cleaned as a token address. These are free text or names a user picks; none braid or T3 makes, other than the launch id, holds such a run.
- A token broken up by characters inside it (fewer than 48 digits in a row, no `token=` at the start) is not recognised.
- A fragment with fewer than 48 hex digits where `token=` does not stand at the start (a cut token after `#/0190?token=`) is still read as an ordinary address.

For later items: `?token=` in the query before the `#` reaches the server before the page runs; the page or server could at least drop it from the address and history.

Needs the user: none

## Impact

- components: the board page reads damaged `#token=` addresses as token addresses, also any fragment holding 48 hex digits in a row, shows a line for an incomplete or unchecked one, and orders and bounds its token check.

## Verified

- Damaged forms fail on the old code (`src/board/route.ts` and `web/src/api.ts` from the base): `node --test test/board-page-token.test.ts`, pass 2 fail 2; first failure "a leading slash: the page shows the board, not the text" with the token as the item id.
- Timeout and order tests fail on the code without the second fix: same command, pass 4 fail 2 ("actual: undefined" for the hanging check; 2 checks started instead of 1).
- The token and page tests pass after the fixes and the review's additions: `node --test test/board-page-token.test.ts` after `npm run build`, pass 13 fail 0.
- The second review's tests failed before its fixes: the same command, pass 7 fail 6 (a stray `%` left in the item id, a launch-thread link cleaned, the dropped first link and the 404 page).
- Worker gate: `npm run verify -- -Tests <8 files>`, exit 0, docs-gate passed, tests 89, pass 89, fail 0, skipped 0. The files: programmes, metrics-page, stats, board-route, board-page-small-faults, board-questions, board-copy, board-page-token.
- The picker suggested every test (`web/src/App.tsx` and `web/src/api.ts` are unclassified). Under the machine rule only the files that import or read the page or the route ran locally; the rest of the suite and both platforms are left to CI.
- The two lines on the demo board at desktop width and 390 px: `run/*.png`; `run/shoot.mjs` printed an empty hash, the line's text, no made-up value on the page and a page width of 390 at 390 px.

## Assumed or not checked

- inferred: a browser hands the page `location.hash` percent-encoded or as typed; the decoding covers both, tested with stand-ins only.
