# 0164 report

## What changed

- Every record-branch push (`braid-inbox`, `braid-requests`; they share one writer in `src/braids/gitbranch.ts`) now runs `git -c lfs.locksverify=false push …`. LFS's pre-push lock check fails in a repository with LFS locking, and these branches hold no LFS files. Code-branch pushes (`start`, `done`) are untouched.
- A push that still fails now warns: `the push failed: <git's first line>; the entry is committed to the local braid-inbox branch only, and the next braid write pushes it (or push it by hand: git push origin braid-inbox)`.
- Docs: `docs/braids-format.md` (inbox push paragraph) and `docs/decisions.md` (D0164.1). README, cli.md, board.md, autonomy.md and help text are unaffected (no command or flag changed).
- Tests: new `test/record-push-lfs.test.ts`; `test/requests-record.test.ts`' git-process spy now skips a leading `-c name=value` and pins the flag on the push.

## Verified

- Every record push passes the flag: `test/record-push-lfs.test.ts` ("an inbox write and a request write push with lfs.locksverify=false") has a pre-push hook record `GIT_CONFIG_PARAMETERS` for a `braid note --idea` and a `braid ask`; both pushes carry `lfs.locksverify=false`. `requests-record.test.ts` also asserts it on the `push` process.
- The test fails without the fix: with `src/` reverted, `node --test test/record-push-lfs.test.ts` gave `pass 0, fail 2`; with it, `pass 2, fail 0`.
- A refused push says local only and why: second test, a hook that exits 1 with "LFS: lock verification refused"; stderr matches `warning: the push failed: … committed to the local braid-inbox branch only … next braid write pushes it … git push origin braid-inbox`, and the entry is on the local branch.
- Gate: `npm run verify -- -Tests <13 files>` exit 0, `tests 174, pass 174, fail 0` (~167 s).

## Assumed or not checked

- assumed: a real LFS lock failure is fixed. Not run: git-lfs 3.7.1 is installed, but there is no LFS server with locking here, so the lock check couldn't be made to fail for the "before" case; a hook-recorded flag stands in. The flag is Git-LFS's documented `lfs.locksverify` setting.
- Quick-gate selection: the picker suggested 121 of 149 files (the writer is imported almost everywhere). I ran the 13 that touch record pushes: new test, inbox, requests-record, lifecycle, board-wake, board-steer, notify, writing-reads, wait (their texts mention push warnings) and board-tree, board-cheaper-reads, read-run-memo, git-cached-per-root (they spy on git calls). CI runs the full suite.

## Impact

- components: the record-branch writer used by `braid note`, `ask`, events and the board's record writes; its push has a new `-c` option and a longer warning.
- docs: `docs/braids-format.md` inbox section and `docs/decisions.md` D0164.1.
- upgrade: none; older records and branches are read the same.

For later items: 0162/B's `pm/<slug>` writer should use `writeBranch` (same push options); the PM tells its coordinator.

Needs the user: none
