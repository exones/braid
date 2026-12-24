---
id: '0097/I'
title: "The board builds with main: a notice callback never lands as the abort signal"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0097/C']
order: 46
---
## Goal

`main` and 0097's code build and behave right together, so the early PR #686 (0097/A and 0097/C) can go into `main`. Git merges them without a conflict, but the result has 10 type errors, and a cast would hand a callback to `execFile` as its abort signal.

Expected size: about 80 lines in 6 files, plus the merge of `main`.

## Start here

- `src/board/t3.ts`: `T3Runner`, whose fourth argument is `signal?: AbortSignal` (0097/A); `t3RunnerWith` passes it to `execFile`.
- `src/board/notices.ts`: `NoticeRunner`, whose fourth argument is `sent?: () => Promise<void>` (0190/B, in `main` since #681), and `noticeGate`'s `run`, which passes a call that is not a send on to `t3`.
- `src/board/wake.ts` (`tell`, `tellOwed`, `waker`) and `src/commands/board.ts` (`noticeGate` and the `steerer` it feeds): where one type is passed as the other.

## Change

- Merge `origin/main` into this branch first (a merge commit, no rebase).
- `signal` and `sent` each go under their own name, for example one options object `{ signal?, sent? }` as the fourth argument of `T3Runner` and `NoticeRunner`, so neither can be passed for the other. `noticeGate`'s `run` passes `signal` on for a call that isn't a send.
- Every caller and test double that passes or reads `sent` or `signal` by position follows.
- Shared: `T3Runner`, used by the board and the CLI's T3 reads; `NoticeRunner`, used by `noticeGate`, the wakers in `src/board/` and their tests.

## Already decided

- The PM (2026-12-23): keep both meanings, each under its own name; this goes before 0097/H.
- No cast, no `any` and no suppressed error: at run time the callback would reach `execFile` as its `signal`.
- Reported by 0088's coordinator (braid tidies up after itself in T3) and confirmed on 2026-12-23: `main` 1973dc6a3 merged with da850e775 gives 10 errors, in `src/board/wake.ts` (line 370) and `src/commands/board.ts` (lines 1609 and 1613).
- Once this strand's head is pushed the coordinator brings #686's branch forward to it; the worker doesn't push to that branch.
- Related to 0088 (braid tidies up after itself in T3): its `-c core.fsmonitor=false` in `src/braids/gitio.ts` isn't in `main` yet. Whoever merges second keeps it; nothing to do here.

## Out of scope

- Any other change to the notice window, the wakes or the T3 reads.

## Plan

1. Merge `origin/main` (merge commit) and confirm the 10 type errors.
2. One shared `T3CallOptions { signal?, sent? }` as the fourth argument of `T3Runner`; `NoticeRunner` is that type. Callers, `t3RunnerWith`, `cachedT3`, the gate and the test doubles follow.
3. A `noticeGate` test on what the runner is given; typecheck, a mutation check, then the chosen test files.

## Completion

- [x] `main` merged into this branch typechecks and builds, with no cast or suppressed error at the runner types
  Proof: `npm run typecheck` prints the 10 errors on the merge before the fix and none after it; the diff shows no cast.
- [x] A queued notice's `sent` callback still runs once after its send, and never reaches the T3 runner as its signal; a signal given to the notice runner for a call that isn't a send reaches the T3 runner
  Proof: a test on `noticeGate` with a runner double that records its fourth argument; it fails when `sent` is passed in the signal's place. 0190/B's tests on notices and wakes pass.
- [x] On the merged code an aborted T3 read still stops, and an answer still reaches an agent once across a board restart
  Proof: 0097/A's tests of the limit, cancelling and the signed-in reads pass, and `test/board-wake-once.test.ts` passes; report.md names the files and their counts.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
