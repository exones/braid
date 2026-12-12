# 0158 report

## What changed

`scrub` (src/braids/cleanup-request.ts) now works in three steps: a quoted path (single, double, backtick) goes whole, spaces included; a known prefix matches only where it ends a folder name (followed by a separator, a quote or the end), case-insensitive; any absolute path left (drive, UNC, `~/`, POSIX) goes up to a clear boundary (bracket, quote, line end, or a colon, comma or full stop before a space), so words after a space go too and it drops more rather than less. A deep path (3+ folders) without a space shows its last name, any other `<path>`, so a user or host name never stands in for it.

Writers of free text to request records (braid-made):

- `contextOf` in src/braids/cleanup-request.ts (cleanup reason, the only text that carries git/T3 error text): scrubbed; tests in test/clean-request.test.ts.
- `wantedOf` in src/board/t3-requests.ts (T3 question text, up to 300 characters): now scrubbed; test in test/board-t3-requests.test.ts.
- `braid queue` in src/commands/queue.ts (text a coordinator types, passed to `openRequest`): scrubbed as a cheap guard; it is typed, so otherwise out of scope.
- `reportUnreached` in src/board/holding.ts (0156 FYI): ids, thread ids and fixed words only, T3's reason stays in the command output; no change needed.
- Withdraw/met texts in cleanup-request.ts, done.ts, start.ts: fixed words or handles; can't carry a path.
- `braid ask`, `handover`, `queue` text and context: typed by the user or an agent, out of scope.

Docs: none affected (internal behaviour of a scrub).

## Verified

- Both edges fixed: new test "scrub leaves no fragment of a path (0158)" covers prefix inside a longer name, quoted path with spaces (3 quotes), unquoted with spaces (lowercase and multi-word names after the space), a URL left alone, UNC, POSIX, `~`, plain text unchanged; `node --test test/clean-request.test.ts`: 11 pass, 0 fail.
- Existing records: `braid-requests` fetched read-only, 379 request files scanned for drive, UNC, `~/` and absolute POSIX forms. No cleanup request (key `cleanup`) holds a fragment. 8 agent-typed requests match by form (q-4mnk, q-6kjn, q-6udm, q-9pwn, q-k3q9, q-ktvq, q-tvx0, q-v9ju); most are generic `~/.tool` names, q-6udm quotes a local drive path. Nothing rewritten.
- Gate: after merging origin/main (0155) `npm run verify`: 673 tests, 670 pass. Three timing-bound tests failed locally on a slow machine, in code this change does not touch: "clean says a worktree is still in use" (passed on rerun alone), "/api/session answers within a second" and board-projects "pushes name the project…" (both failed again alone, here). CI runs them on clean machines. 0155 merged into this branch with a merge commit; one conflict (both sides appended tests to test/clean-request.test.ts) kept both.

## Assumed or not checked

- inferred: an unquoted path drops the words after it up to the boundary (`C:\a\b failed` gives `<path>`); accepted per "drop more rather than less".
- not checked: paths with non-ASCII drive forms or `file://` URLs.

## Impact

- data: cleanup request context text (new requests only; published records untouched).

For later items: scan the agent-typed requests above if the user wants them purged (not done here).

Needs the user: none
