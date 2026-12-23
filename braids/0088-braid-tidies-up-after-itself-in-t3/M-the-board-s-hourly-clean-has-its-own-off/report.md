# 0088/M report

## What changed

- **A switch for the board's hourly clean.** BRAID.md `clean-sweep: off` stops it for one project; `on` is the default. `off` holds when the main checkout's BRAID.md (committed or not) or the one on `origin/<main>` says it. Every `clean-sweep:` line of the whole file counts, body included (key in any case, quoted or not; no front matter parsing), and `off` or an unknown value wins, so a repeated key or a merge conflict is off. A body line that starts with `clean-sweep:` therefore turns the sweep off too: the safe side, and the reason names the value. Any other value, or a copy that can't be read (not UTF-8 text, a broken `origin/<main>`, another git failure), counts as off; an `origin/<main>` or a BRAID.md on it that doesn't exist says nothing. The board reads the two copies only when a sweep is due (one `git show`; up to two more git processes when it fails), says `<project>: no clean sweep: <why>` once on standard error, and `braid doctor` has the same line (and `sweepOff` in `--json`). A `braid clean` someone runs is unchanged.
- **The default is one constant**, `SWEEP_BY_DEFAULT` in `src/board/sweep.ts`: set to `false`, the sweep is off unless a copy says `clean-sweep: on` (and neither says `off`). The docs that name the default would change with it.
- **A scheduled wake-up is a sign of work** (leftover 2026-12-23-1s9e). A finished item's recorded child with an enabled task in T3's `scheduled_tasks` hasn't stopped, with a next run or without one (a webhook's), so its folder and the item's worktree and branch stay. Only a one-off that already ran (`once`, no next run) doesn't count.

## Why

Before, the hourly clean could only be stopped by signing the board out, `access: cli` or `--no-pause`, which each turn off more. A thread T3 is going to wake may come back to a removed folder.

## Docs

- Updated: `docs/board.md` ("Clean sweep", new part "Turning it off"), `docs/cli.md` ("braid clean": the stopped child and the hourly run; "braid doctor"), `docs/getting-started.md` (the BRAID.md keys), `docs/decisions.md` (D0088.2 amended, D0088.3 added).
- Unchanged: `README.md`, `docs/autonomy.md`, the CLI's help and usage lines, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (no statement in them became untrue).

## Open

- An `off` line is found by the next due sweep, so turning the sweep on again can take up to an hour.
- A signed-out board still says it doesn't sweep until signed in, also for a project that is off: the setting is read only when a sweep is due.
- A T3 whose database has no `scheduled_tasks` table (or other columns) now reads as a changed layout: clean keeps every folder and says why.
- Left from the review's suggestions:
  - `clean-sweep: on # comment` counts as off and is reported as unknown: the safe side, and `artifacts-keep:` reads comments the same way.
  - No test for a CRLF or quoted value alone: both were run and read correctly by the review (CRLF is now in the unknown-value case).
  - `braid doctor` fails through `mainBranch` on a BRAID.md that exists but can't be opened: an existing `mainBranch` behaviour that `braid clean` shares, so a change to it belongs on its own.
  - `pending_outcome_thread_id` in `scheduled_tasks` may be a further sign of a wake-up: not checked, and outside the PM's rule (enabled tasks by `thread_id`).
- `braid check` doesn't check the `clean-sweep` value; the board and doctor name a wrong one.

For later items: list `clean-sweep` in the skill's BRAID.md template (`.agents/skills/braid/assets/braid-md.md`), which needs the user's go.

Needs the user: none

## Impact

- components: the board starts no sweep for a project whose BRAID.md says `clean-sweep: off` or an unknown value; `braid doctor` prints one more line then; `braid clean` keeps a finished item's recorded child, worktree and branch while that child has a scheduled wake-up.
- upgrade: a project without the line sweeps as before. `braid clean` now needs T3's `scheduled_tasks` table; without it, it keeps every folder.
- docs: the files under "Docs" above; the new optional BRAID.md key `clean-sweep`.
- client communication: README unchanged; no skill changed.

## Verified

- The new tests fail on the code before: log entry `Measured:` of 2026-12-23 (31 pass, 6 fail).
- Worker gate, `braid gate -- npm run verify -- -Tests <16 files>`: exit 0; 205 tests, 205 pass, 0 fail, 0 skipped. The files: board-orphans, board-sweep, clean-abandoned, clean-guards, clean-item, clean-leftovers, clean-programmes, clean-thread-folders, clean-request, clean-sweep, doctor, reviews, thread-folders, trace-sources, usage-t3, git-pin (those using what changed, the synthetic T3 store included).
- The review fix's tests fail on 3ee07a8f: log entry `Measured:` of 2026-12-23 (21 pass, 5 fail).
- The second review fix (whole file, quoted key): its test fails on 6212ff4e: log entry `Measured:` of 2026-12-23.
- How git answers a missing and a broken `origin/<main>`: log entry `Measured:` of 2026-12-23.
- After the second fix, `braid gate -- npm run verify -- -Tests <board-sweep, doctor, git-pin>` (what `sweep.ts` reaches): exit 0; 20 tests, 20 pass, 0 fail, 0 skipped. The 205-test run above was before this fix.
- The off switch, per copy, per value and per due sweep: `test/board-sweep.test.ts`; the doctor line: `test/doctor.test.ts`.
- The scheduled wake-up: `test/thread-folders.test.ts` and `test/clean-thread-folders.test.ts` (the item's checkout and branch stay).
- T3's real database has the table and columns: log entry `Measured:` of 2026-12-23 (read-only).
- `braid t3 set --access cli` is the exact command and applies without a restart: `src/commands/t3.ts` usage line, and `client()` in `src/t3/signin.ts` reads the setting on each call.

## Assumed or not checked

- assumed: of the enabled tasks, only a `once` one without a next run never wakes its thread again (the PM's rule, from a read-only look at T3's database: types `fixed_time`, `once`, `interval`; `webhook` from the review).
- inferred: what else `access: cli` turns off is read from the code and `docs/board.md`, not run.
- not checked: a live board with the setting; the full suite (CI runs it).
