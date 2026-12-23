# 0187/J report: drop names what still runs, board service refuses unknown arguments

## What changed

- `braid drop` without `--force`, with GitHub or T3 unreadable, now names what the other source shows to be under way and then each unread source with its reason (both when both fail). It still refuses when nothing is known to run, and both wordings keep `drop it anyway with --force`, so the board still offers Drop anyway.
- `braid board service remove | stop | start | restart | status` refuse any argument they don't take, on every platform, before any `schtasks` call. `stop`, `start` and `restart` keep `--if-installed`. `install` refuses a `--host` value that starts with `-` (the review of #695: `--host --no-start` re-created the task with it). `-h` and `--help` on the command or any subcommand (`install` too) print the usage, exit 0 and call nothing.
- `test/cli-wording.test.ts` and `test/thread-short.test.ts` import `./support/git-pin.ts` first (asked by the PM).

## Why

The PM's live check found that a failing `gh` hid a running worker from the drop refusal (a regression of 0187/B), and `braid board service remove -h` removed the board's Windows task.

## Validation

The gate and the two new tests; see Verified. CI runs the full suite.

Docs updated: `docs/cli.md` (both commands) and `docs/braids-format.md` (drop). `docs/board.md` stays true. The CLI help text is unchanged.

For later items:
- Through the CLI, `--help` under `braid board service` prints the board's help lines and `-h` prints the service usage line; other commands' handling of `-h` and unknown arguments was not looked at.

Needs the user: none

## Impact

- components: the `braid` CLI (`drop`, `board service`); the board shows the new drop refusal text as it is. `scripts/Install-Skills.ps1` passes only `--if-installed` to `stop` and `start`, which are still accepted.

## Verified

- Both new tests fail on the code before the fix: `node --test test/board-service.test.ts test/stored-statuses.test.ts` with the tests added and `src/` unchanged gave 31 pass, 2 fail; after the fix 33 pass, 0 fail.
- Before the fix `serviceCommand(["remove","-h"])` with a fake `schtasks` removed the task: it printed "stopped the board on port 8765 and removed the braid board task" after `/query`, `/end` and `/delete` calls.
- Gate: `braid gate -- npm run verify -- -Tests test/stored-statuses.test.ts,test/board-service.test.ts,test/cli.test.ts,test/request-gaps.test.ts,test/line.test.ts,test/board-lane-moves.test.ts,test/cli-wording.test.ts,test/thread-short.test.ts`: exit 0, 70 tests, 70 pass, 0 fail, 98 s. The picker suggested every test that imports `board.ts` or `cli.ts`; I kept those that exercise drop, the board's drop action and the help, plus the two tests given the import, and left the rest to CI.

## Assumed or not checked

- assumed: no real `braid board service` command was run (forbidden); the Windows behaviour is shown only with the fake `schtasks`.
