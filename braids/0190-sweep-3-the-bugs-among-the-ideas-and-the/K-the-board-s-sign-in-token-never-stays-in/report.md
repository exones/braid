# 0190/K report

## What changed

- **A damaged sign-in address (2026-12-23-d0bj).** `tokenOfHash` (`src/board/route.ts`) now takes a fragment as a token address when `token=` stands where the route begins: any case, percent-encoded (up to three times), behind slashes, a second `#`, brackets or spaces. `parseHash` shows the board for it. The page replaces the history entry at once. A whole 48-digit token in it is used under 0190/C's rule; otherwise the page shows one line, "The sign-in address was incomplete; `braid board --url` prints a fresh one."
- **The token check (2026-12-22-6ybg).** A check is aborted after 5 s and the stored token stays; checks are chained, so a second address is checked after the first and an action waits for both.
- The server's check, who may act, and the token's lifetime and storage are unchanged.

## Why

The token allows actions on the board, and a chat program's trailing dot or an extra slash put it on the page and into an item request. A check that never settled held every later action.

## Validation

- `test/board-page-token.test.ts`: 23 damaged forms read through the address, the history entry, the line's flag, the route and every request; wrong, cut and accepted tokens; ordinary item, project, programme, inbox and metrics addresses; a check that never answers; two checks answered in turn.
- Docs checked: `docs/board.md` updated ("Actions and the session token"). Unchanged: README.md, docs/getting-started.md, docs/cli.md, docs/autonomy.md, the CLI's help text, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

## Not covered

- A token the browser sends before the page runs (put in the path or query, or behind an encoded `%23`) is not something the page can take back.
- A fragment where `token=` does not stand at the start (`#/0190#token=…`, `#/0190?token=…`) or has lost part of the word or the `=` is still read as an ordinary address. The brief scopes token addresses to `token=` where the route begins.

For later items: none

Needs the user: none

## Impact

- components: the board page reads damaged `#token=` addresses as token addresses, shows a line for an incomplete one, and times out and orders its token check.

## Verified

- Damaged forms fail on the old code (`src/board/route.ts` and `web/src/api.ts` from the base): `node --test test/board-page-token.test.ts`, pass 2 fail 2; first failure "a leading slash: the page shows the board, not the text" with the token as the item id.
- Timeout and order tests fail on the code without the second fix: same command, pass 4 fail 2 ("actual: undefined" for the hanging check; 2 checks started instead of 1).
- Both pass after the fixes: same command after `npm run build`, pass 6 fail 0.
- Worker gate: `npm run verify -- -Tests <8 files>`, exit 0, docs-gate passed, tests 82, pass 82, fail 0, skipped 0. The files: programmes, metrics-page, stats, board-route, board-page-small-faults, board-questions, board-copy, board-page-token.
- The picker suggested every test (`web/src/App.tsx` and `web/src/api.ts` are unclassified). Under the machine rule only the files that import or read the page or the route ran locally; the rest of the suite and both platforms are left to CI.

## Assumed or not checked

- assumed: the incomplete-address line renders as written; it was built and type-checked, not opened in a browser.
- inferred: a browser hands the page `location.hash` percent-encoded or as typed; the decoding covers both, tested with stand-ins only.
