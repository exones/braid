---
id: '0162/H'
title: "The PM hears the queue: a wake on a change, take skips held"
status: To Do
labels: [kind:story, tier:M]
dependencies: [0162/A, 0162/B, 0162/C, 0162/D]
order: 65
---

## Goal

Make "Already decided" 11 true as the braid-pm skill (0162/F) states it: a braid the user queues while a programme has a free slot starts at once, because the PM hears of the queue change, and the PM's take never hands it a held or blocked braid, so it never has to rewrite the user's line. Found by 0162/F's review (https://github.com/exones/braid/pull/587#issuecomment-7752349230): nothing in the board wakes the PM when the user queues (`braid queue` and the board's queue actions message no thread), and `braid queue --take` takes the first braid even when it is held.

Expected size: about 400 lines in 8 files, much of it tests.

## Start here

- `src/commands/queue.ts` (`takeFirst`), `src/braids/planqueue.ts`; 0162/B's report (the queue writer, commits only to `origin/pm/<slug>`).
- How the board already tells the PM thread things: `src/board/wake.ts`, `src/board/remind.ts`, `src/board/nudge.ts`, `src/board/sends.ts`, `src/board/pm.ts`; holds in `src/board/holding.ts` and `.braid/pauses.json`.
- 0162/D's model: Held from Queued (`heldFrom`), the coordinator-provider limit hold.

## Change

- **Wake on a queue change.** When the line of `pm/<slug>` changes (a queue, unqueue, reorder or take from the CLI, or the board's queue actions from 0162/E) and the programme has a free slot, the running board sends the programme's PM thread one short message naming the change and the braid now first in line (for example `Queue: 0310 queued at place 1 of pm/<slug>; a slot is free.`), deduplicated per tip of the line so one change wakes once. A change the PM made itself (its own take or reorder) wakes nobody. No board running: nothing is sent, and the PM sees the line at its next wake, as today.
- **Take skips held.** `braid queue --take` takes the first braid of the line that is neither held (a hold record, a programme hold, or the coordinator-provider limit hold D derives) nor blocked by a dependency on an unmerged braid; it names each braid it skipped and why, and leaves the skipped ones in place, so the user's order stays as they set it. Nothing startable: it takes nothing and says why (exit as today for an empty line).
- **Take is safe to repeat.** A braid taken but not started (the PM's turn ended between the take and the start message) can be put back at place 1 by `braid queue <n> --at 1`; the take's output says so.
- **`braid answer` on a wait for the PM's go (leftover 2026-12-15-wa99).** Another project's PM reported that `braid answer` sends the caller in a circle on such a wait: with `--from pm --reason` it says "is a wait, drop --from"; without `--from`, "--reason is the PM's: add --from pm"; without `--reason`, the wait's condition does not hold. Only lifting the wait worked (`braid queue <n> --lift --by pm` on their older CLI). `braid answer` on such a wait names the command that lifts it in this braid's CLI (after 0162/B and D: check whether it is `braid wait <n> --lift` or `braid queue <n> --lift`), and the `--from`/`--reason` checks agree, so no combination points to another that is refused.
- `docs/board.md` and `docs/cli.md` say all three.

## Plan

- Wake: a new board step `queueWaker` (src/board/queuewake.ts), after the nudger. Per running programme with a PM thread it keeps the last line it saw (in memory; the first sight is the baseline, so a board start sends nothing). A change that adds a braid or reorders wakes the PM once, when `running < limit`, the programme isn't held and the thread isn't archived; removals (take, start, unqueue) wake nobody. The PM's own change is told by a ` (by the PM)` suffix on the commit subject, which the CLI adds when `T3CODE_THREAD_ID` is the plan's `thread`; the board reads the tip's subject. Send first, record after; a failed send is tried at the next refresh.
- Take: `takeFirst` reads the braids as every reader sees them, the holds (`holdsAt`) and the coordinator limit (`braid limits --role coordinator`), skips held, limit-held and dependency-blocked braids naming each, takes the first startable, leaves the rest in order, and tells how to put it back (`braid queue <n> --at 1`).
- Answer: `braid answer` on a wait checks the wait first; a wait for the PM's go names `braid wait <n> --lift --by pm`, any other wait refuses `--from` and `--reason` in one message, so no combination points at another refused one.
- Docs: docs/board.md, docs/cli.md.

## Already decided

- The queue is the user's (braid 0162, "Already decided" 1, 9): the PM never reorders the line to skip a held braid; the take skips it instead.
- Planning takes no slot (0162/F, logged).

## Out of scope

- The skill text (0162/F states the behaviour this strand delivers), the page (0162/E).

## Completion

- [x] A queue change on the CLI or the board, with a free slot and a board running, sends the programme's PM one message, once per change; the PM's own take or reorder sends none; with no free slot none
  Proof: board tests on a temporary repository with a fake T3 runner counting sends per case.
- [x] `braid queue --take` skips a held braid (own hold, programme hold, limit hold) and a blocked one, names each skipped with why, takes the first startable, and leaves the line's order otherwise unchanged; with nothing startable it takes nothing and says why
  Proof: command tests per case, with the line read back from `pm/<slug>` after each.
- [x] `braid answer` on a wait for the PM's go names the command that lifts it, and no combination of `--from pm` and `--reason` gives an error that points to another refused combination
  Proof: command tests for each combination on such a wait, each error checked for the lift command and against the others.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
