# 0159/C: Cleanup request and T3-lock edge cases

## What changed and why

Seven leftovers about the text and life of the cleanup request. Each was re-checked on the branch base (92bf977b, which has main's #557):

| Leftover | On the base | Now | Test |
| --- | --- | --- | --- |
| vui4 | open | A dry run judges a `t3-create-` lock as `--yes` does; the keep reads `busy, retry later: locked by T3's creation (…)` and asks nothing. | `clean-leftovers`: "a dry run judges a T3 creation lock as --yes does…" |
| vwss (race) | open | A list write that finds the request closed opens a new one and says `opened`. | `clean-request`: "a request closed between the read and the write…" |
| vwss (unlock tests) | test gap | Plan, review and rest paths are tested: kept, lock put back after a failed removal, lifted. | `clean-leftovers`: "the plan, review and rest paths…" |
| u4a8 (early return) | open | An open request is refreshed even when no braid could take a new one. | `clean-request`: "with no kept folder of a braid…" |
| u4a8 (quoted submodule path) | already fixed (`status -z`, 0154) | Regression test only. | `clean-submodules`: "a changed submodule pointer is named also for a path git would quote" |
| py2b (same list) | open | cli.md says it; the number of folders past the length limit now counts too. | `clean-request`: "the same list is the same folders, items and reasons…" |
| py2b (older build's request) | open | A request on a braid that is not Done and holds none of the listed folders moves (`moved to <number>`). | `clean-request`: "a request on a running braid that holds no kept folder moves…" |
| koyl | open | A `file://` host goes before any path; words after a drive or share path stay. | `clean-request`: "the host of a file:// URL goes before a drive path too…" |
| xp60 | open | A spaced path leaves no surname or folder name; a bare `host:` becomes `<host>:`. | `clean-request`: "a spaced path under a private root…" |
| ifsi | open | Known prefixes match only at a left boundary. | `clean-request`: "a known prefix matches only at a left boundary…" |

Choices the brief didn't settle:

- **Where an unquoted path ends** is now one rule for drive, share, POSIX and `~` paths. It goes on past a space unless the next word is a plain message word (`is`, `failed`, `now`, `folder`, …), a route, a slash command, a URL or a `key=/route`. This is a word list, so in doubt a word is scrubbed: `/tmp/x tomorrow` loses `tomorrow`.
- **A locked folder that a live thread owns** also reads `retry later` and asks nothing; before, `--yes` put it in the user's request. It passes by itself, like any running thread.
- **A signed-out T3** therefore keeps a locked folder with `retry later` on every run and never asks; the run's output names it.

Changed assertions in 0158's test: `in /home/ann lee: busy` now scrubs `lee` too; `C:\Users\ann lee failed` keeps `failed`; a request that is open is now refreshed where the test expected `no cleanup request opened`.

## Docs

- Updated: `docs/cli.md` (the lock in a dry run, the same list, moving), `docs/braids-format.md` (updated in place, not replaced; pointer to cli.md; the lock asks nothing), `docs/decisions.md` (D0158.1: hosts, left boundary, path end; D0085.3: moving).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md` (its "a new list replaces it" still holds), `docs/autonomy.md`, the CLI help in `src/cli.ts`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Verified

- The new and changed tests fail on the base: the three test files over 92bf977b's `src` (with only the race hook added, so that test can run) gave 55 tests, 10 failed: every row above but the already-fixed one, plus the changed 0158 assertions. Log entry `Measured:` of 2026-12-15.
- Worker gate on the final code, `npm run verify -- -Tests <24 files>`: docs gate passed, typecheck and build passed, 266 tests, 266 pass, 0 fail, 0 skipped. Picked from `-List` (61 suggested): the clean, start, reviews, sprinters, cli, board, queue, t3, coordinate and request suites; dropped those that reach clean only through the shared fixtures or board imports (metrics, stats, trace, launch, github, holds, notify, readiness). CI runs all of them.
- 0158's route and slash-command tests still pass (same gate, `clean-request`).
- `braid check`: OK.

## Assumed or not checked

- assumed: the word list covers the messages braid scrubs; it was tried on the tests' texts, not on a corpus of real T3 questions.
- assumed: a folder name ending in a listed word (`Research and`, `My folder`) is rare enough; such a last word would stay.
- not measured: Linux, until CI; the dry run's added T3 live-list read happens only when a `t3-create-` lock exists, and was not timed.

For later items: none.

Needs the user: none

## Impact

- components: the `braid` CLI. `scrub` has three callers (`rg "scrub\(" src`): the cleanup request, `braid queue` (`src/commands/queue.ts`) and the board's T3 question text (`src/board/t3-requests.ts`); all three now also drop bare hosts and may drop more words after an unquoted path. `syncCleanupRequest` has one caller, `ask` in `src/commands/clean.ts`. `removeWorktree`'s lock reason now starts with `busy, retry later` (`rg "remove-worktree.js" src`: only `clean.ts` calls `removeWorktree`; the request reads `BUSY` through `userCanAct`; the check pool calls `worktreeKept`, unchanged).
- data: the request record keeps its format; a moved request is withdrawn with `replaced by <handle>` and a new one opened.
- docs: the files above.
