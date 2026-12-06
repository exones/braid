# 0104/A report

## What changed

- `braid pr wait <number> [--head <sha>] [--timeout <minutes>]` (`src/commands/pr-wait.ts`, wired in `src/cli.ts`): blocks until every check on the PR's head has finished, prints one line per check (name, conclusion, link), and exits 0 green, 1 a check failed (only after all finished), 2 no answer, 3 timeout (default 20 minutes; names what still runs), 4 head moved (both heads printed).
- Exit 2 covers a closed or merged PR, a `gh` error, and a `ci` name from `BRAID.md` that never reports within 5 minutes (with `ci: all` or no names: no check at all within 5 minutes).
- It reads with one `gh pr view --json state,headRefOid,statusCheckRollup` per 15 s poll; never merges, re-runs or comments. `braid pr` with another subcommand prints the usage.
- Checks are keyed by workflow and name (status contexts by context), so two workflows' `test` are two checks. The newest run of a check wins, a queued re-run (no or zero `startedAt`) counts as newest, so an old failure never ends the wait.
- With `ci` names only those checks count; an unrelated bot status changes nothing. With `ci: all` or no names a finished set gets braid wait's 2-minute start grace before it reads as green (a failure is answered at once). A cancelled check counts as failed (exit 1), said in the help and docs row.
- A malformed `gh` answer (`{}`, `null`, no `headRefOid`, bad rollup) is exit 2.
- `test/pr-wait.test.ts`: 21 tests with `gh` faked.

## Why

Agents that can't watch a PR (fix coordinators, workers) slept and polled in a turn; one blocking call replaces that (D131).

## Docs checked

- docs/cli.md: updated (new row).
- docs/decisions.md: updated (D131, next to D91).
- CLI help (`src/cli.ts`): updated (usage line).
- README.md, docs/getting-started.md, docs/board.md, docs/autonomy.md, docs/development.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md: unchanged, they don't describe CI waiting commands this change touches.

## Verified

- Gate (after review round 1): `npm run verify` exit 0, 1038 tests, 1037 pass, 0 fail, 1 skipped (Windows, this checkout, after merging `origin/main`).
- New tests fail when wrong: with `code: failed ? 1 : 0` in the built file changed to always 0, `node --test test/pr-wait.test.ts` gave 11 pass, 1 fail (log: Measured, 2026-12-03); rebuilt, 12 pass.
- Windows and Ubuntu: both `verify` CI jobs green at 8af2ea6e (ubuntu 4m4s, windows 15m15s).

## Assumed or not checked

- assumed: `statusCheckRollup` from `gh pr view` has `name`, `status`, `conclusion`, `detailsUrl` for check runs and `context`, `state`, `targetUrl` for commit statuses, as in GitHub's schema; not run against a live PR (the tests fake `gh`).
- assumed: no `ci` name and no `ci: all` in `BRAID.md` behaves like `ci: all` (waits for whatever reports; none within 5 minutes is exit 2); the brief didn't say.
- Ubuntu behaviour: nothing platform-specific in the code; proof is the CI job.

## Impact

none: a new command and one help line; `braid wait <number>` and every other command are unchanged.

For later items: skill text for 0104/E can call `braid pr wait`.

Needs the user: none
