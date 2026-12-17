# 0170/B braid clean leftovers

## What changed

Of the 10 rows, 3 still held and are fixed here; 7 were already fixed on this branch by 0158 and 0159.

| Leftover | Result |
| --- | --- |
| 2026-12-13-v0sg | Fixed. A record with no folder whose `thread show` got no answer (a failure, or output that can't be read) is kept ("T3 didn't answer for the thread, so the record is kept"), in a dry run and with `--yes`; before, `--yes` dropped it too. It is dropped only when T3 says it has no such thread (its "Thread … is no longer available" or "not found"), and the answer is kept across both passes of the command line's dry run. |
| 2026-12-15-irv3 | Fixed, and worse than reported: `braid clean <id>` would have removed this braid's item worktree and branch while another braid's running child, recorded with that folder, worked in it. The item run now asks T3 about such a record, so it keeps what the whole run keeps. |
| 2026-11-26-5y6e | Fixed. A research or sprinter record with no folder says why ("shares its parent's checkout, and T3 names no folder for it") instead of "no checkout". |
| 2026-11-25-7uiu | Closed, already fixed: test "7uiu: a recorded worker child's item branch goes with its checkout" (test/clean-guards.test.ts). |
| 2026-12-09-4x01 | Closed, already fixed: both reported cases come out as `<path>` (test/clean-request.test.ts scrub tests, and the run under Verified). |
| 2026-12-09-u4a8 | Closed, already fixed: an open request is refreshed with no braid to open a new one on (`syncCleanupRequest`); quoted submodule paths have test "a changed submodule pointer is named also for a path git would quote" (test/clean-submodules.test.ts). |
| 2026-12-10-hnu4 | Closed, already fixed: test "hnu4: braid clean <number> and <id> print the skip line" (test/clean-guards.test.ts). |
| 2026-12-11-vui4 | Closed, already fixed: test "a dry run judges a T3 creation lock as --yes does" (test/clean-leftovers.test.ts). |
| 2026-12-11-vwss | Closed, already fixed: the race and the plan, review and rest unlock paths each have a test (test/clean-request.test.ts, test/clean-leftovers.test.ts). |
| 2026-12-12-xv4b | Closed, already fixed: the checked-out guard and its test are there (test/clean-guards.test.ts). The rest of the entry is about 0152/F's finished run records, which stay as written (closed-obsolete). |

## Why

`braid clean` must not remove what it shouldn't, and its preview and lines should say what is true. Both behaviour fixes only add keep reasons; no new remove reason.

## Docs

Updated: docs/braids-format.md (when a record with no folder is dropped), docs/cli.md and docs/decisions.md D0159.3 (which other braids' records `clean <id>` asks about). Unchanged: README.md, docs/getting-started.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/roadmap.md, docs/npm-distribution.md, the CLI help.

## For later items

- propose: a recorded child that has a folder and whose `thread show` fails is still read as not running, so clean may remove its folder (the worktree checks still keep any work in it). Keeping it too is a small change to the keep rule, not part of v0sg.

Needs the user: none

## Impact

- components: `braid clean` (`src/commands/clean.ts`) and the one-braid read it uses (`readItem` in `src/commands/coordinate.ts`; its only caller is clean: `rg -n readItem src`).

## Verified

- v0sg, 5y6e, irv3 red on the old code: the 3 new tests (two in test/clean-guards.test.ts, one in test/clean-item.test.ts) failed before the change. v0sg: "would drop the record of 0001/A: review thread w1: T3 doesn't know the thread"; 5y6e: "research thread w3: no checkout"; irv3 (re-run with the source change reversed): "would remove 0001/A: worktree …0001-A and branch braid/0001/A-first".
- Review round 1 (two-pass dry run dropping the record, unreadable output counting as "no such thread"): the extended v0sg test failed on the reviewed code with "would drop the record of 0001/A: review thread w1: T3 doesn't know the thread", and passes now; it runs `pool: 2`, unreadable output and "command not found".
- The same pass after the change, with the clean, reviews and writing-reads tests, which include the named tests of the seven closed rows: `node --test test/clean-*.test.ts test/start-clean.test.ts test/reviews.test.ts test/writing-reads.test.ts test/sprinters.test.ts`, 161 pass, 0 fail.
- 4x01: `scrub` of `C:\Users\John Smithson\x` with prefix `C:\Users\John`, of `/home/John Smithson/x` with `/home/John`, and of a quoted spaced path each gave `<path>`, no part of the name.
- T3's answer for an unknown thread: `t3.cmd thread show <unknown id> --json` gave "Thread … is no longer available. …", exit 1.
- Gate `npm run verify` (the picker's suggestion, 109 of 160 test files, unchanged): exit 0, 1264 tests, 1264 pass, 0 fail, 0 skipped.
- `braid check`: OK.

## Assumed or not checked

- assumed: no other T3 version words "no such thread" differently; if one did, the record would be kept, not removed.
- not checked: `braid clean` against this project's real worktrees; all tests use fixture repositories.
