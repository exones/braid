# 0097/I report

## What changed

- `origin/main` (1973dc6a3) is merged into the braid's code (merge commit 6f6877262, no conflict).
- `T3Runner`'s fourth argument is one options object, `T3CallOptions { signal?, sent? }` (`src/board/t3.ts`). `NoticeRunner` is the same type, so the cancel signal and the "it went out" callback each go by name and can't be passed for each other.
- `t3RunnerWith` reads `signal`; `cachedT3` and `readFresh` pass the options on; the notice gate keeps `sent` for its queued send and gives the options of any other call to the T3 runner; `wake.ts` passes `{ sent }`.
- One test double that passed `sent` by position follows; one new test in `test/board-notices.test.ts`.

## Why

Both branches had added a fourth argument with another meaning. Git merged them cleanly, but the result had 10 type errors, and a cast would have handed a callback to `execFile` as its abort signal.

## Docs

None affected: this is an internal argument shape. Searched `docs/` for `T3Runner` and `NoticeRunner` (no hit). `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md` ("Wakes" describes behaviour, unchanged), `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` and the CLI help: unchanged.

Decisions: one shared `T3CallOptions` for both runners, so `NoticeRunner` is an alias of `T3Runner`; a second, nearly equal type would add nothing. The gate's `direct` passes its options on too, as a `T3Runner` promises to honour a signal.
For later items: none
Needs the user: none

## Impact

- components: the `braid` board and CLI's T3 calls (the runner's fourth argument); `rg "T3Runner|NoticeRunner|noticeGate|t3RunnerWith" src test` lists the users. The wrappers in `src/commands/clean.ts` (`memoT3`, `noting`) pass three arguments as before.

## Verified

- The merge typechecks and builds, with no cast or suppressed error added: log `Measured:` 2026-12-23 (10 errors before, none after); the diff after 6f6877262.
- `sent` runs once after its send and is not the runner's signal; a non-send call's signal reaches the runner: the new test in `test/board-notices.test.ts`, 9 of 9 pass. With the built gate changed to hand the runner a callback in the fourth argument's place, it fails (8 pass, 1 fail).
- An aborted T3 read still stops: `node --test test/t3-cli-signed-read.test.ts` 8/8, `node --test test/t3.test.ts` 10/10.
- An answer reaches an agent once across a board restart: `node --test test/board-wake-once.test.ts` 10/10.
- Gate: `npm run verify -- -Tests <15 files>` exit 0, 231 tests, 231 pass, 0 fail, 0 skipped, about 6 min. The files: board-notices, board-wake-once, board-wake, board-wake-delivery, board-answer, board-nudge, board-remind, board-steer, board-valve, t3, t3-cli-signed-read, board-t3-mcp, board-t3-requests, read-caches, queue-take-wake. The picker suggested every test (several braid branches match `braid/0097-*`); I cut it to these, as told for a busy machine: they cover the gate, the wakes and the T3 reads. Added `board-answer`; dropped the rest, which CI runs.

## Assumed or not checked

- assumed: the full suite on Windows and Ubuntu passes; only CI runs it.
