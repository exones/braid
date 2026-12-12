# 0154 report: braid clean settles the usual leftover folders itself

## What changed

- `src/braids/remove-worktree.ts`: an untracked file or folder under the root `temp/` and an untracked empty file no longer count as work (a changed tracked file or any other untracked file still does). A `t3-create-…` lock is lifted before the removal only when the caller says T3 was read and its live list names no thread in the folder (every path: item, strand, plan, review, rest); it is put back if the removal fails. Otherwise the folder is kept with a reason. A "Directory not empty" or busy failure is retried once after a short pause, then returned as `busy, retry later (…)`.
- `src/braids/cleanup-request.ts`: `busy, retry later` is not something the user can settle, so it never reaches the cleanup request. An open request is updated in place (`setContext` in `requests.ts`: its code, handle and events stay, only its context changes); any further open one is withdrawn; a run that opens a new one re-reads the record and withdraws older ones.
- `src/braids/requests.ts` (`unblocksOf`) and `src/commands/requests.ts`: the cleanup request (action, key `cleanup`) blocks nothing, so no "blocks <strands>" on a card.
- `.gitignore`: `/temp/`.
- Docs: `docs/cli.md` (the `braid clean` row), `docs/decisions.md` (D0154.1), the clean.ts header comment.
- Tests: `test/clean-leftovers.test.ts` (5 tests).

## Why several requests opened (cause)

Found by reading the code, not reproduced on the user's data. A run opens a new request and withdraws only the ones it saw before writing. Two cause candidates: runs at the same time each saw none (or one on another item) and each opened its own; or a run whose `fetchBranch` didn't bring the record in sees none and opens another. Neither run withdraws the other's. The fix heals it: each run, after opening, withdraws every other open cleanup request older than its own, so the newest survives. The "blocks 0152/C…" display came from `unblocksOf` treating the request as an action on its item; it now returns nothing for it.

A changed list now updates the open request in place and keeps its handle (round 1; no record format change).

## Verified

- Gate: `npm run verify -- -Tests <clean-*, start-clean, board-unblocks, request*>` exit 0; 166 tests, 166 pass, 0 fail; docs-gate passed (output in the artifacts folder for 0154).
- `temp/` + empty `{}` removed, real untracked file kept and asked, `t3-create-` lock lifted and another lock kept, busy retried once then `busy, retry later` with no request, repeated runs keep one request and close it when empty, `unblocksOf` empty for it: `test/clean-leftovers.test.ts`, 5 pass.
- Round 1: a lock kept when a live thread owns the folder and when T3's live list is unreadable (item path), lock put back after a failed removal, request updated in place with the same handle, two open requests cut to one: `test/clean-leftovers.test.ts`.
- Old code: the new test file can't even load on it (it needs the new `setRetryPauseForTest`), so "fails before" is trivial for the whole file; the individual old behaviour is read from the code, not run.

## Assumed or not checked

- assumed: a stale or concurrent record read is why several requests opened on 2026-12-11; not reproduced.
- not checked: the retry on a real Windows-held folder; tested with a simulated failure only.
- not checked: the quick gate's test picker suggested every test (`.gitignore` is unclassified), so I ran the clean, request and unblock tests by hand; CI runs the rest.

## For later items

none

## Needs the user

none

## Impact

- components: `braid clean`, and `braid requests` / the board card (no "blocks" for the cleanup request).
- data: the record branch: a run may withdraw an extra open cleanup request; no format change.
- docs: `docs/cli.md`, `docs/decisions.md` (D0154.1).
- upgrade: none; an older open cleanup request is handled as before.
- search: `rg unblocksOf` → `src/board/model.ts`, `src/commands/requests.ts` (both pass the request, which has `key`), `src/braids/requests.ts`; `rg removeWorktree` → callers in `src/commands/clean.ts` only read `removed`/`why`.
