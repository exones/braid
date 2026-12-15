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
| koyl | open | A `file://` host goes before any path; words after a path stay only past a clear end (below). | `clean-request`: "the host of a file:// URL goes before a drive path too; words stay only past a clear end" |
| xp60 | open | An unquoted path leaves no surname or folder name; a bare `host:` becomes `<host>:`. | `clean-request`: "a spaced path under a private root…" |
| ifsi | open | Known prefixes are left alone inside a route or an http(s) URL. | `clean-request`: "a known prefix is left alone only inside a route or an http URL" |

## Where an unquoted path ends (review of d8cbfe57)

The first version ended a path at a list of message words. The review showed it published parts of folder and user names (`D:\Big File Client\x` → `File Client\x`), so the list is gone. An unquoted drive, share, `~` or private-root path now goes to the line end, as drive paths did on the base: it ends only at `"<>|*`, a line end, a closing bracket it didn't open, a colon or `?` before a space, or a space before a route, slash command, `key=/…` or URL. The left boundary now spares a known prefix only inside a route or an http(s) URL, a bare `host:` also goes before a drive path, and a request closed with no braid for a new one is not opened on an empty item.

**koyl "words after a path are kept" is met only where that can't leak a name.** These still lose text:

- `open file://workstation/C:/Users/John/x now` → `open file:///<path>` (`now` lost; the host and the name go).
- Any words after an unquoted path with none of the ends above: `C:\…\x is locked`, `fatal: /home/…/wt is locked`, `/tmp/x tomorrow`, `/home/…/a and /srv/b` (both the words and, for a non-private path, the path).
- Kept: words after `: `, `? `, `)`, a quote or a line end, and routes, slash commands and URLs (words between the path and the route are lost).

Unchanged from the base: after a known prefix is removed, the rest under it stays (`/home/<me>/Acme Corp/x` → `Acme Corp/x`), and `ssh://host/…` keeps its host name.

## Choices the brief didn't settle

- **A locked folder that a live thread owns** reads `retry later` and asks nothing; before, `--yes` put it in the user's request. It passes by itself, like any running thread.
- **A signed-out T3** therefore keeps a locked folder with `retry later` on every run and never asks; the run's output names it.

Changed assertions in 0158's tests: `in /home/ann lee: busy` scrubs `lee` too; `fatal: <root>annlee/wt is locked` may lose `is locked`; a request that is open is now refreshed where the test expected `no cleanup request opened`.

## Docs

- Updated: `docs/cli.md` (the lock in a dry run, the same list, moving), `docs/braids-format.md` (updated in place, not replaced; pointer to cli.md; the lock asks nothing), `docs/decisions.md` (D0158.1: hosts, left boundary, path end; D0085.3: moving).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md` (its "a new list replaces it" still holds), `docs/autonomy.md`, the CLI help in `src/cli.ts`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Verified

- The new and changed tests fail on the base: the three clean test files over 92bf977b's `src` (with only the race hook added) gave 57 tests, 12 failed: every row above but the already-fixed one, the review and empty-item tests, and the changed 0158 assertions. Log entry `Measured:` of 2026-12-15.
- The review's inputs: `clean-request` over d8cbfe57's `src` gave 24 tests, 6 failed (the review, xp60, ifsi, koyl, empty-item tests and a changed 0158 assertion); all pass now.
- Worker gate on the final code, `npm run verify -- -Tests <24 files>`: docs gate passed, typecheck and build passed, 268 tests, 268 pass, 0 fail, 0 skipped. Picked from `-List` (61 suggested): the clean, start, reviews, sprinters, cli, board, queue, t3, coordinate and request suites; dropped those that reach clean only through the shared fixtures or board imports (metrics, stats, trace, launch, github, holds, notify, readiness). CI runs all of them.
- 0158's route and slash-command tests still pass (same gate, `clean-request`).
- `braid check`: OK.

## Assumed or not checked

- assumed: no name holds `"<>|*`, a colon or `?` before a space, an unopened `)`, or a `/` word; Windows allows none of the first, POSIX allows them but they are rare.
- assumed: losing the words after a path in T3 question and `braid queue` text is acceptable (the coordinator's decision, 2026-12-15); not tried on a corpus of real questions.
- not measured: Linux, until CI; the dry run's added T3 live-list read happens only when a `t3-create-` lock exists, and was not timed.

For later items: none.

Needs the user: none

## Impact

- components: the `braid` CLI. `scrub` has three callers (`rg "scrub\(" src`): the cleanup request, `braid queue` (`src/commands/queue.ts`) and the board's T3 question text (`src/board/t3-requests.ts`); all three now also drop bare hosts and drop the words after an unquoted private path up to a clear end. `syncCleanupRequest` has one caller, `ask` in `src/commands/clean.ts`. `removeWorktree`'s lock reason now starts with `busy, retry later` (`rg "remove-worktree.js" src`: only `clean.ts` calls `removeWorktree`; the request reads `BUSY` through `userCanAct`; the check pool calls `worktreeKept`, unchanged).
- data: the request record keeps its format; a moved request is withdrawn with `replaced by <handle>` and a new one opened.
- docs: the files above.
