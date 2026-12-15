# 0164 report

## What changed

- Every record-branch push (`braid-inbox`, `braid-requests`; one writer in `src/braids/gitbranch.ts`) now runs with `GIT_LFS_SKIP_PUSH=1`. Round 1 had `-c lfs.locksverify=false`, but the per-URL key `lfs.<url>.locksverify` (the one LFS's own error tells users to set) overrides it. The env var passed in both forms; `--no-verify` is not used, so the project's own pre-push hooks still run. Code-branch pushes (`start`, `done`) are untouched.
- A failed push, a remote that can't be reached and a no-remote repository all warn in one form: `<why>; the entry is committed to the local braid-inbox branch only, and the next braid write pushes it (or push it by hand: git push origin braid-inbox)`. The reason is git's first error line, plus the next line when the first ends in a colon.
- A server refusal (`[remote rejected]`: a declining hook) is not retried (it was retried 5 times, 8.6 s, with no reason). Only a moved tip is fetched and redone: `[rejected]`, `failed to update ref`, `incorrect old value provided` (the last two are what a concurrent push shows on a real remote).
- `src/braids/processtrace.ts` skips leading `-c <x>` pairs when matching the subcommand.
- Docs: `docs/braids-format.md` (inbox push paragraph) and `docs/decisions.md` (D0164.1). No command or flag changed, so README, cli.md, board.md and help text are unaffected.
- Tests: `test/record-push-lfs.test.ts` (real git-lfs locking, generic and per-URL; project pre-push hook still runs; declining pre-receive hook is one attempt with its reason; unreachable remote wording). Old warning wording updated in `inbox`, `lifecycle` and `requests-record` tests.

## Verified

- LFS locking, measured with git-lfs 3.7.1 (`git lfs install --local`, a lockable pattern, `lfs.url=http://127.0.0.1:9/`, no server): a plain `git push` fails with "Remote origin does not support the Git LFS locking API" for `lfs.locksverify=true` and for `lfs.http://127.0.0.1:9/.locksverify=true`; `-c lfs.locksverify=false` still fails with the per-URL key; `GIT_LFS_SKIP_PUSH=1` pushes in both forms. `test/record-push-lfs.test.ts` repeats this for both forms: it asserts the control push fails, then that `braid note --idea` and `braid ask` succeed with empty stderr and both branches are on the remote.
- The project's own hook still runs: the same file, "the project's own pre-push hook still runs on a record push".
- A declining remote: pre-receive hook exiting 1 with "branch is locked by policy"; the test asserts one pre-push run (one attempt), the warning carries the reason and the local-only text, and the entry is on the local branch.
- Unreachable remote: test asserts the same wording.
- Gate: `npm run verify -- -Tests <14 files>` exit 0, `tests 198, pass 198, fail 0, skipped 0` (`~/.braid/artifacts/agento/0164/gate2.txt`). The files: the 13 from round 1 plus `process-budget.test.ts`. CI runs the full suite.

## Assumed or not checked

- assumed: a real LFS server with locking behaves like the unreachable endpoint used here. Both reach the same lock check in the pre-push hook, which `GIT_LFS_SKIP_PUSH` skips.
- Quick-gate selection: the picker suggested 121 of 149 files (the writer is imported almost everywhere); I ran the 14 that touch record pushes or count git processes.

## Impact

- components: the record-branch writer used by `braid note`, `ask`, events and the board's record writes; its push has a new `-c` option and a longer warning.
- docs: `docs/braids-format.md` inbox section and `docs/decisions.md` D0164.1.
- upgrade: none; older records and branches are read the same.

For later items: 0162/B's `pm/<slug>` writer should use `writeBranch` (same push options); the PM tells its coordinator.

Needs the user: none
