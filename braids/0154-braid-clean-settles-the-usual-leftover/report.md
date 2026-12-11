# 0154 report: braid clean settles the usual leftover folders itself

## What changed

- `src/braids/remove-worktree.ts`: an untracked file or folder under the root `temp/` and an untracked empty file no longer count as work (a changed tracked file or any other untracked file still does). A `t3-create-…` lock is lifted before the removal; other lock reasons keep the folder. A "Directory not empty" or busy failure is retried once after a short pause, then returned as `busy, retry later (…)`.
- `src/braids/cleanup-request.ts`: `busy, retry later` is not something the user can settle, so it never reaches the cleanup request. After opening, a run re-reads the record and withdraws any other open cleanup request older than its own.
- `src/braids/requests.ts` (`unblocksOf`) and `src/commands/requests.ts`: the cleanup request (action, key `cleanup`) blocks nothing, so no "blocks <strands>" on a card.
- `.gitignore`: `/temp/`.
- Docs: `docs/cli.md` (the `braid clean` row), `docs/decisions.md` (D0154.1), the clean.ts header comment.
- Tests: `test/clean-leftovers.test.ts` (5 tests).

## Why several requests opened (cause)

Found by reading the code, not reproduced on the user's data. A run opens a new request and withdraws only the ones it saw before writing. Two cause candidates: runs at the same time each saw none (or one on another item) and each opened its own; or a run whose `fetchBranch` didn't bring the record in sees none and opens another. Neither run withdraws the other's. The fix heals it: each run, after opening, withdraws every other open cleanup request older than its own, so the newest survives. The "blocks 0152/C…" display came from `unblocksOf` treating the request as an action on its item; it now returns nothing for it.

Not changed: a changed list still opens a new request and withdraws the old one (a new handle), as before. The record has no way to edit a request's context in place.

## Verified

- Gate: `npm run verify -- -Tests <clean-*, start-clean, board-unblocks, request*>` exit 0; 166 tests, 166 pass, 0 fail; docs-gate passed (output in the artifacts folder for 0154).
- `temp/` + empty `{}` removed, real untracked file kept and asked, `t3-create-` lock lifted and another lock kept, busy retried once then `busy, retry later` with no request, repeated runs keep one request and close it when empty, `unblocksOf` empty for it: `test/clean-leftovers.test.ts`, 5 pass.
- Old code: the new test file can't even load on it (it needs the new `setRetryPauseForTest`), so "fails before" is trivial for the whole file; the individual old behaviour is read from the code, not run.

## Assumed or not checked

- assumed: a stale or concurrent record read is why several requests opened on 2026-12-11; not reproduced.
- assumed: a T3 creation lock on a folder with no live thread is stale. Clean's existing live-thread check (unchanged) runs before removal; it is not re-tested here.
- not checked: the retry on a real Windows-held folder; tested with a simulated failure only.
- not checked: the quick gate's test picker suggested every test (`.gitignore` is unclassified), so I ran the clean, request and unblock tests by hand; CI runs the rest.

## For later items

- A way to update a request's context in place (a new event kind) so a changed list keeps the same handle.

## Needs the user

none

## Impact

- components: `braid clean`, and `braid requests` / the board card (no "blocks" for the cleanup request).
- data: the record branch: a run may withdraw an extra open cleanup request; no format change.
- docs: `docs/cli.md`, `docs/decisions.md` (D0154.1).
- upgrade: none; an older open cleanup request is handled as before.
- search: `rg unblocksOf` → `src/board/model.ts`, `src/commands/requests.ts` (both pass the request, which has `key`), `src/braids/requests.ts`; `rg removeWorktree` → callers in `src/commands/clean.ts` only read `removed`/`why`.
