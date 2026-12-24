# 0193/E report

`braid handoff <number>` now prints each item's newest checkpoint whatever a text quotes, and the newest hand-off, or says that it may not be. A text given to `braid handoff` or `braid log --checkpoint` is on disk from the moment it is read until it is safe elsewhere. No format, state or board text changed.

## What changed

- **Quoted headings.** A checkpoint's file counts for the item on its first line. A second heading counts only with its opening lines and the time in the file's own name, which is what a file joined from two offline machines has; a quoted checkpoint is always older than the file that quotes it.
- **The braid's branches are fetched.** `braid handoff <number>` fetches them after the record, with the fetch `waitsForMerge` already did (now `fetchBraid`). When that fails, or `origin` can't be reached, the `note:` line says the branch was read as last fetched. An unreachable `origin` is tried once, not twice.
- **Kept before the write.** `orKeep` writes the text to `.braid/unsent/` first and removes the file once the text is sent, committed on the local record branch, or appended to the item's log. A copy that can't be removed is a warning; a copy that can't be made doesn't stop the write, and one that is cut short, as on a full disk, leaves no part behind.
- **An unknown item.** `braid log <id> --checkpoint` reads the text first, so an unknown braid or strand keeps it and the error names the file and the command, with `<id>` to fill in.
- **The resend command** of a refused `braid log --checkpoint --commit` includes `--commit`, also when its `--thread` was refused before the command ran.
- **Merged with main** (0191, the record branch is `braid-records`): conflicts only in the table lines of `docs/cli.md` and the help lines of `src/cli.ts`, where both sides stay. No line of this strand's code, tests or docs names the old branch. A record still on it, or with late commits there, is read through the same shared read, so checkpoints and hand-offs from it are found too.

## Decisions

- `braid log --checkpoint` runs as a whole inside `orKeep`, so any refusal before the entry is written keeps the text, for example `--commit` while other changes are staged. A failure after the entry is in the log (a failed push) names no copy, since none is needed.
- `braid log <id> <text>` without `--checkpoint` keeps nothing, as before: the brief names checkpoints only.

## Docs

- Updated: `docs/cli.md`, `docs/board.md` (the size valve reads as `braid handoff` does, but without a fetch), `docs/braids-format.md`, `docs/decisions.md` (D0193.1), `braid help` in `src/cli.ts`.
- Checked, unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Validation

No test, build, type check or gate ran on the computer (the PM's limit of 2026-12-24); CI ran all of it, last at a581f8c7, the last commit with code, green on both systems. The first push held only the tests, to show which fail without the change.

The review at aeb9bf31 had nothing blocking. Its suggestions 1 (a partial copy) and 2 (`--commit` in the resend command) are done; 3 (the braid's branches aren't fetched when only the record's fetch fails) is left out, and the coordinator notes it as a leftover.

The diff is about 270 lines net where the brief expected 160, most of it tests.

For later items:
- A `--thread` is checked before a piped text is read, and that check may ask T3; a process that ends during it still loses the text (`src/cli.ts`, before `checkThread`). The coordinator notes this one too.

Needs the user: none

## Impact

- components: the `braid` CLI, `handoff` and `log --checkpoint`. Shared code, searched for `orKeep`, `sendHandoff`, `readHandoffs`, `newestHandoff` and `waitsForMerge` in `src` and `test`: `orKeep` is used by `src/commands/handoff.ts` (the write, and `keepRefused` for a refused `--thread`) and `src/commands/logs.ts`; `readHandoffs` by `src/commands/handoff.ts` and, through `newestHandoff`, by the size valve (`src/board/valve.ts`), whose read is unchanged and stays free of the network; `sendHandoff` and what `waitsForMerge` answers are unchanged.
- data: `.braid/unsent/` holds a text for the time of each write, not only after a refusal. The record's files are written as before.
- upgrade: checkpoints and hand-offs already on the record read as before, joined files too.
- docs: what `braid handoff` fetches, its `note:` line, and when a text is kept.

## Verified

CI's [run at a581f8c7](https://github.com/exones/braid/actions/runs/51529976865), the last commit with code, and the [run at da7f42e8](https://github.com/exones/braid/actions/runs/51523695427), which holds the first tests without the change. The tests named here are in `test/handoffs.test.ts` unless another file is named; each passed on both systems at a581f8c7.

- The gate, type check and full suites: [verify (ubuntu-latest)](https://github.com/exones/braid/actions/runs/51529976865/job/159253741654) passed with 2489 Node tests (2485 passed, 0 failed, 4 skipped) and 195 Pester tests (193 passed, 0 failed, 2 skipped); [verify (windows-latest)](https://github.com/exones/braid/actions/runs/51529976865/job/159253741950) passed with 2489 Node tests (2488 passed, 0 failed, 1 skipped) and 195 Pester tests (all passed).
- Without the change, at da7f42e8: [verify (ubuntu-latest)](https://github.com/exones/braid/actions/runs/51523695427/job/159233238985) and [verify (windows-latest)](https://github.com/exones/braid/actions/runs/51523695427/job/159233239349) failed the same six tests, every new one of that push but the joined file's. On Ubuntu each failed on what it is about: the quoted item's checkpoint missing, the pushed hand-off not printed, 0 kept files where 1 was expected (twice), no warning, no kept file named.
- A quote hides nothing: "a checkpoint that quotes another item's heading, as its own first line or with the opening lines, hides no item's newest checkpoint".
- A joined file shows both: "one file with the checkpoints of two offline machines counts for both items, and only until each has a newer one"; it passes without the change too, as it should.
- A hand-off from another clone, a branch that can't be fetched, and an `origin` that can't be reached: "braid handoff prints a hand-off another clone just pushed on the braid's branch, and says when that branch was read as last fetched".
- The process ends before the push, for both commands, and during a checkpoint's fetch: "a piped hand-off or checkpoint is kept when the process ends inside the write, or while a checkpoint fetches".
- Nothing stays after a send that worked, offline and a staged checkpoint included: "a text is kept only until it is safe: sent, committed offline, or staged in the item's log".
- A copy that can't be removed or made: "a kept file that can't be removed is only a warning, and a text that can't be kept is still sent".
- An unknown braid or strand: "braid log --checkpoint for an item that isn't here keeps the piped text and says where".
- A copy cut short leaves nothing behind: "a text whose copy can't be written whole, as on a full disk, leaves no part of it behind and is still sent".
- The resend command keeps `--commit`: checked in "a text is kept only until it is safe: …" and "the printed command leaves out what was refused, and a --thread refused before the command runs keeps the piped text too".
- A record with commits on the old branch: `test/record-move.test.ts` from main, "a hand-off written on the old branch after the move is printed after the fetch, and the next write takes it in", passes with this strand's `braid handoff`.

## Assumed or not checked

- inferred: a checkpoint on the old record branch is printed like a hand-off there, since both come from the same read (`currentFiles`); no test writes a checkpoint there.
- not checked: the two tests of the review round (a copy cut short, `--commit` in the resend command) on the code before them.
- inferred: a process killed from outside keeps the text as one that ends by itself does. The test ends the process inside the write with `process.exit`, and the file is written and closed before the write starts.
