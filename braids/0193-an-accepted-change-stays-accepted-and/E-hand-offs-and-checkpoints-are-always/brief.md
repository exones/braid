---
id: '0193/E'
title: "Hand-offs and checkpoints are always found and never lost"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0193/A']
order: 17
---

## Goal

Each item's newest checkpoint on the record is always printed, a coordinator sees the newest hand-off or is told it may not be, and a text given to `braid handoff` or `braid log --checkpoint` is never lost. Gaps the PM's live check of #773 (0193/A in an early PR) found; no format changes.

Expected size: about 160 lines in 6 files, two thirds of them tests.

## Start here

- `src/braids/handoffs.ts`: `checkpointsIn`, `onBranch`, `waits` (its fetch of the braid's branches), `sendHandoff`, `orKeep`, `keepText`.
- `src/commands/handoff.ts`: `printNewest` and its notes. `src/commands/logs.ts`: `logEntry`.
- `test/handoffs.test.ts` for the set-up.

## Change

1. **A quoted heading hides nothing.** `checkpointsIn` takes any line like `# Checkpoint 0001/A` for a heading, also inside a text, and then that strand's real checkpoint isn't printed. Only a heading the write itself put there counts: the file's first line, and in a file joined from two offline machines the second part's heading with its opening lines.
2. **A newer hand-off on the braid's branch is seen.** `braid handoff <number>` fetches the record but not the braid's branches, so an old-style hand-off pushed from another clone stays unseen without a word. Fetch them too, sharing the fetch `waits` already does; when that fails, the `note:` line says the branch was read as last fetched.
3. **A piped text outlives the process.** `orKeep` keeps the text only when the call fails, so a process that ends between commit and push loses it (the live check: no local record branch, one loose commit, nothing in `.braid/unsent/`). Keep the text in `.braid/unsent/` as soon as it is read and remove it once `sendHandoff` returns. The same for `braid log --checkpoint`, where `waitsForMerge` fetches from origin before the write: a process that ends during that fetch must not lose the text either, and a checkpoint that is staged as usual leaves no kept file. A text already in such a file isn't copied.
4. **An unknown braid keeps the text.** `braid log <id> --checkpoint` for a braid missing from the checkout says "no braid" before it reads the piped text. Read it first and keep it, as `braid handoff` does.

- Shared: `sendHandoff`, `orKeep` and `readHandoffs`, used by `braid handoff`, `braid log --checkpoint` and the board's size valve (`src/board/valve.ts`).
- The lines of `docs/cli.md`, `docs/board.md` and `docs/braids-format.md` these make untrue, and the commands' help.

## Already decided

- The PM asked for 1 to 3 on 2026-12-24, before 0193's final PR, and left the cut to the coordinator. The coordinator added 4: documenting that a text is dropped would contradict 3. The PM's fourth gap, a resumed worker that misses its checkpoint on the record, is closed by 0193/C: the worker skill names `braid handoff <number>` for a Go and a Resume, so the board's texts stay as they are.
- No new state: `.braid/unsent/` exists since 0193/A. Nothing lists or sends its files by itself.
- The board must not fetch or wait more than today: `newestHandoff`, which the valve calls, stays free of the network; only the command fetches.
- 0194/D (The board starts every fresh session) adds `--fresh` to `braid handoff` in the same files, after 0193/A and 0193/C are in `main`: keep the diff small.
- No skill file changes. 0193/C already changed the skill text.
- Tier L because it is about what survives a process that ends.
- Limits on this computer until the user lifts them (the PM, 2026-12-24): no local tests, builds, type checks or gates, stop no process, no script that lists or watches processes, no bursts of commands; CI proves.

## Failure modes and the tests they need

- The process ends after the text is kept and before the push: the text is in `.braid/unsent/`. Test: a child process that exits inside the write.
- The write succeeds but the kept file can't be removed: the command still succeeds and says so in a warning.
- The text can't be kept (no space, no access): the write still goes on, and a failure of the write says both, as today.
- Offline: the hand-off is committed on the local record branch; the kept file is removed, since the next write pushes that commit.
- A text quotes another item's checkpoint heading, also as its own first line, and also with opening lines copied from a real checkpoint: every item's real newest checkpoint is still printed.
- Two parts in one file, from two offline machines: both items' checkpoints still count.

## Out of scope

- An e-mail address in a text (the PM noted it as a leftover). Sending kept texts automatically. Rewording texts to coordinators.

## Completion

- [x] A checkpoint that quotes another item's heading hides no checkpoint, and a joined file still shows both
  Proof: a test per case in `test/handoffs.test.ts`; the quoting one fails on the code before this strand.
- [x] `braid handoff <number>` prints an old-style hand-off just pushed from another clone, and says "as last fetched" when the branch can't be fetched
  Proof: a test with two clones, and one with an origin that can't be reached.
- [x] A piped hand-off or checkpoint is in `.braid/unsent/` when the process ends before the push, and the folder holds nothing of it after a send that worked
  Proof: a test that ends a child process inside the write, for both commands; it fails on the code before this strand.
- [x] `braid log <unknown id> --checkpoint --file -` keeps the text and says where
  Proof: a test.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, on CI
  Proof: both `verify` runs on the PR's code commit, linked in report.md, with their test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Tests first, pushed alone to a draft PR, so CI shows which fail on the code before this strand; then the code in a second push.
2. `src/braids/handoffs.ts`: `checkpointsIn` counts the file's first line, and a later heading only with its opening lines and the time in the file's own name: two machines share one file only when they took the same name, and a quoted checkpoint is always older. `fetchBraid`, taken out of `waits`, is the shared fetch. `orKeep` keeps the text before it calls `send`, and removes the copy when `send` returns or says the text is safe.
3. `src/commands/handoff.ts`: `printNewest` fetches the braid's branches after the record and names a failed fetch in the note.
4. `src/commands/logs.ts`: the text is read first; a checkpoint runs as a whole inside `orKeep`, so an unknown item, the fetch and the write all keep it, and an appended log entry lets it go.
5. `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0193.1), `braid help`; `docs/board.md` checked.
