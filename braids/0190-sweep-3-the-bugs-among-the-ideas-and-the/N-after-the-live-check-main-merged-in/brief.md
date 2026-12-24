---
id: '0190/N'
title: "After the live check: main merged in again, four small texts right"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 79
---

## Goal

The early PR #749 (0190/E, F, G, L and M) can go into `main`: it holds today's `main` with 0093, and the four small faults the PM's live check found are gone.

Expected size: about 80 lines of our own in 7 files; the merge itself brings in all of `main` since 37b8a4660.

## Start here

- `git merge 704b19bf4` on your branch. A trial merge conflicts only in `docs/cli.md`. #736 (0093, Nothing personal in what agents publish) also changed `src/cli.ts`, `src/braids/holds.ts`, `src/commands/done.ts` and `src/commands/queue.ts`, where git merges by itself.
- `web/src/App.tsx`, `web/src/Hold.tsx` (`sinceWords`), `src/board/programme.ts` (a sprinter's `held` state and its `detail`): faults 1 and 2.
- `src/board/steer.ts`: `backInLine`, used by `goLineText` and by the wake through `stayPut` in `src/board/released.ts`: fault 3.
- `src/board/holding.ts` (`sendGo`, `goBraid`), `src/commands/pauses.ts`, `src/board/switch.ts` (`idleOf`, which already tells `done`), `src/board/released.ts` (`sendOwed` skips a finished braid): fault 4.
- The report of 0190/M, for how the last merges of `main` were recorded.

## Change

- Merge `main` at 704b19bf4 with a merge commit; keep both sides, above all 0093's checks of public text: every text this braid writes to a public record goes through them.
- **1. Said twice.** The programme details show a sprinter's "held by you since …" twice; at 390 px that squeezes the title into a narrow column. Show it once.
- **2. Reads as a reproach.** The banner "`old` is held, since: not recorded by the PM of `old`" becomes "`old` is held (start time not recorded)".
- **3. "It" without a name.** In the changed-answer wake, "It is back in the queue of …" doesn't say what is: name the braid. The same sentence follows other texts too, which should still read well.
- **4. Go on to a Done braid.** Releasing the own hold of a braid that became Done meanwhile still tells its coordinator to go on. If one condition does it, send nothing, as the release of Hold all and the board's later send already do, and change the sentence in `docs/board.md`. If it takes more, change nothing and name it under "For later items".
- One commit for the merge and one per fault.
- Shared: `backInLine` (go texts and wakes), `sendGo` (every release).

## Already decided

- The PM's answer to the handover of #749 (wild-muffin-igyt, 2026-12-24): only these four, in this round; everything else the live check saw goes to the inbox, by the coordinator.
- Your branch's head also becomes the head of #749: the coordinator pushes it there. Don't push to `braid/0190-early-efglm` yourself.
- 0190/H (Scratch runs never touch the real T3 or its sign-in, #753) runs beside this one and changes `src/t3/`, `src/board/t3.ts`, `src/board/timeout.ts`, `src/commands/board.ts`, `src/commands/t3.ts`, `docs/board.md`, `docs/cli.md`, `docs/development.md` and `docs/decisions.md`: small hunks in the shared docs, and stay out of those source files beyond what the merge brings.
- This PC's rules until the PM lifts them: no local tests at all, no heavy builds, one `npm run typecheck` at a time; stop no process; no scripts that list or watch processes; no loops or bursts of commands. CI proves.
- Everything is pushed at a clean point by 06:30 local time on 2026-12-24.

## Plan

1. Merge main at 704b19bf4 (done; only docs/cli.md conflicted).
2. Details view of a sprinter: the reason stays under the title, the right side says only "held" or "waiting".
3. Banner of a programme hold with no start time: "<name> is held (start time not recorded)".
4. backInLine names the braid.
5. sendGo filters Done braids for every release, not only a programme's; docs/board.md and docs/cli.md follow.
One commit per step, a test per fault, typecheck, then push and mark ready; CI proves.

## Out of scope

- Every other finding of the live check. Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets beyond what the merge brings unchanged.

## Completion

- [x] `main` at 704b19bf4 is merged in and nothing of either side is lost
  Proof: `git merge-base --is-ancestor 704b19bf4 HEAD` succeeds; report.md lists the conflicted file and the four source files 0093 changed, with what was kept of each side; 0093's tests pass in CI unchanged.
- [x] Faults 1, 2 and 3 are gone
  Proof: a test per fault on the rendered text (once, the banner's words, the braid's number in the wake); the wake's also covers a plain go text. Each names the wording the old code gave.
- [x] Releasing the own hold of a braid that is Done tells its coordinator nothing, or the report says why it takes more than a condition
  Proof: a test for the command and for the board's Go with a braid that became Done under its hold; one that is not Done still gets its go.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The type check passes
  Proof: the output of `npm run typecheck` in report.md's Verified section. CI's full suite is checked at acceptance.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
