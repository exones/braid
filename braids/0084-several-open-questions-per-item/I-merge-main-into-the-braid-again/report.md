# 0084/I report

## What changed

`origin/main` (55ae6cfc: 0080, #395, #398, #399) is merged into the braid with a merge commit, no rebase. Since the last merge `main` had gained the T3 sign-in over MCP, the board's live-update recovery, a request-code fix and 0084/H.

## Conflicts and how each was resolved

| File | Conflict | Resolution |
| --- | --- | --- |
| `README.md` | the attention board line | `main`'s line (it adds the T3 sign-in) with the braid's Dismiss, Acknowledge and Board \| Requests wording |
| `docs/cli.md` | the `braid handover` and `braid ask` rows | the braid's: the fuller form of #399's text |
| `src/cli.ts` | the `handover` and `ask` help | the braid's, for the same reason |
| `src/commands/requests.ts` | #399's thread warning against 0084/G's helpers, 4 places | the braid's: shared `loud`, the context warnings, `--to` kept in the suggested command |
| `web/src/App.tsx` | the marks import; the icon tooltip's class; `NeedLine`; its text; the phone switch against the stale marker | both everywhere: `main`'s `T3Button`, `FailureWords` and `StaleMarker`; the braid's actions, context box and phone switch. A tooltip wraps as `main`'s `wrap` says, else keeps the braid's several-line form |
| `docs/decisions.md` | the history entries, and both sides' D122 and D123 | both sides' entries kept; see below |

The other files both sides changed merged by themselves. A phrase-by-phrase check of what `main` added since the base found nothing missing but #399's superseded wording.

## Decision numbers

`main`'s D122 (signed-in T3 read) and D123 (T3 sign-in) keep their numbers and now follow D121 in the table. The braid's D122, D123, D124 and D125 are D124, D125, D126 and D127. References are updated in `docs/decisions.md`, `docs/board.md`, `docs/braids-format.md`, a comment in `src/board/model.ts`, two test names or messages, and the briefs and reports of 0084/B, C, E and G. Log entries are history and keep the numbers they were written with. The table's older out-of-sequence row (D106 after D109) and the slug rows are as both sides had them.

## Validation

`npm run verify` (the log entry has the result), after `npm ci` for `main`'s new dependencies. It runs the tests of 0084/A, C and G. Two tests from #399 failed on the first full run, because the braid also warns on a handover without context; their handovers now give one. The merged board was not looked at in a browser.

## Open

For later items: 0084/D should read the merged `docs/board.md` as a whole: `main`'s T3 stop and MCP read and the braid's wakes now sit side by side, and wakes still go through the `t3` command line, not MCP.

Needs the user: none
