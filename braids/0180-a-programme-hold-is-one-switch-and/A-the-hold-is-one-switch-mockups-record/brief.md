---
id: '0180/A'
title: "The hold is one switch: mockups, record, lanes and CLI"
status: Planned
labels: ["kind:story", "tier:L", "ui", "ask:data", "ask:architecture"]
dependencies: []
order: 10
---
## Goal

A programme is held and released with one switch that every reader of holds obeys, on new and older versions of braid. First the mockups of the whole design, which the user approves before any code.

Expected size: about 1,100 lines in 16 files, tests included.

## Start here

- The braid's `brief.md`: the agreed design (1 to 7) and the planning decisions (1 to 10), which this strand builds except for the page.
- `src/braids/holds.ts`: `holdsOf`, the one reader; `holdProgramme`, `goProgramme`, `planHoldReads`, `holdAll`, `goAll`.
- `src/braids/planqueue.ts` (the plan's writer), `src/braids/plan.ts` (the `hold:` line), `src/board/plans.ts` (`chooseRefs`).
- `src/braids/holdrecord.ts`, `src/braids/pauses.ts`: the public records, and the board's delivery state per braid and run.
- `src/board/holding.ts`, `src/board/steerer.ts`, `src/board/held-moves.ts`, `src/board/model.ts` (`queuedLane`), `src/board/programme.ts`, `src/commands/pauses.ts`, `src/commands/queue.ts` (`placeForGo`, `takeFirst`).
- `web/src/Lanes.tsx`, and the earlier mockups in `braids/0171-*/B-*/run/mockups.html` and `braids/0170-*/D-*/mockups/`, for the mockups' look.

## Change

- **Step 1, mockups, then stop.** `mockups/` in this folder: one HTML file on test data like the case in the braid's Goal, with screenshots, desktop and phone: the held programme across all six lanes with its banner (a braid stopping for the hold, started and new braids in its line, one braid held on its own, one running despite the hold, a Needs You card); the "continue how?" question with the next braids in the line; the Queued lane with two programmes, one held, and "N held braids keep a place" closed and open; Hold all on. Send them as a proposal and build nothing until the user's approval arrives.
- `src/braids/holds.ts`, `plan.ts`, `planqueue.ts`, `src/board/plans.ts`: planning decisions 1 to 6.
- `src/braids/holdrecord.ts`, `pauses.ts`: the `despite` release and `holds/all.json` (decisions 3 and 8); delivery state for a programme's hold, with the hold's time as its run, so the threads are told, counted and told to go on as today.
- `src/board/model.ts`, `programme.ts`, `inputs.ts`: the lanes under a held programme; Held only for a braid's own hold or a limit; the card data 0180/B shows (why held, stopping, running despite the hold, the programme's hold).
- `src/board/holding.ts`, `steerer.ts`, `held-moves.ts`: the hold and go actions on the switch, with "only" and "first"; an answer under a held programme is recorded and wakes nobody into work.
- `src/commands/pauses.ts`, `queue.ts`, `src/cli.ts`: decisions 9 and 10, and the help text.
- Shared: `holdsOf`, `holdsAt` and `withHolds`, used by the board, the steerer, the nudge, the wake, `braid start`, `launch`, `accept` and `queue --take`; `placeForGo`, used by every Go. Find the readers again with `rg` before changing a signature.

## Already decided

- The braid's "Already decided", planning decisions included.
- `braid pause --programme --hold` and `braid resume --programme` keep working and write the same switch.
- A hold written while the remote can't be reached is refused with "nothing was held", as a queue change is today; it never half-holds.

## Out of scope

- The page beyond what keeps it building and true, the docs as a whole and the braid-pm skill (0180/B).

## Failure modes

- An older reader or a damaged plan reads a held programme as free: decisions 2 and 5.
- The plan's write succeeds and a later step fails (clearing tagged records, telling a thread): the braids read held until the release is complete, and a second try finishes it.
- Two writers at once (the board holds while the PM reorders): the writer redoes the change on the moved tip; both changes survive.
- A release on one machine while another machine's copy is stale: the stale one reads held until its next fetch.

## Plan

1. **The reader** (`holds.ts`): `programmeHold` gives a programme's one hold from its plan line, its old tagged records (since the oldest) or an unreadable plan; `holdsOf` puts it, and Hold all, over every open braid without a hold of its own and not let run despite it. Such a hold is marked `via: programme` or `via: all`; what it needs from the machine and the record (`HoldFacts`: release stamps, `despite` releases, `holds/all.json`, whom the board told, the open braids) comes in one argument, so no reader can leave one out.
2. **The record** (`holdrecord.ts`, `pauses.ts`): a release may carry `despite: <slug>` or `despiteAll`; `holds/all.json` in the same commit as the per-braid marks; whom the board told for a switch's hold in `.braid/hold-delivery.json`, keyed by the switch and the braid, with the hold's time as its run.
3. **The plan** (`plan.ts`, `planqueue.ts`, `plans.ts`): one commit to hold (line, started braids to the front) and one to release (line cleared, running braids out of the line, `first`); it must reach the remote when there is one. A diverged `pm/<slug>` is held when either side says so; an unreadable plan holds the braids its text names.
4. **The actions** (`src/board/switch.ts`, used by the commands and the board): hold, release (plan first, then the old tagged records, so a half-done release still reads held), and "only" (event first, then out of the line).
5. **The lanes** (`model.ts`, `programme.ts`, `holdall.ts`): Held only for an own hold or a limit; card data `heldWith` (by, since, words, stopping) and `despite`.
6. **The steerer**: reads the same holds, keeps delivery per switch, tells nobody for an unreadable plan or a line the PM wrote by hand (as today).
7. **The CLI**: `release <n>` refuses under a programme's hold and names the two commands; `--only`, `--first`, `queue --take <n>`; `braid start` and `launch` refuse a held braid.
8. Tests per Completion box, the upgrade table on both builds, docs, gate, report.

## Completion

- [x] The mockups show every state listed under Change, desktop and phone, and the user approved them before the first code commit
  Proof: the files in `mockups/`, the approval in the log, and the order of the branch's commits.
- [x] One programme hold is one commit on `pm/<slug>`, writes no hold record, and holds every open braid, one added later and a sprinter's too; a braid's own hold outlives the release
  Proof: tests on a real temporary repository that count the commits on both branches and read `holdsOf` before and after; they fail on the code before the change.
- [x] The lanes and the line under a hold and after the release are as design points 2 and 3 and planning decision 6 say
  Proof: a table test, one row per lane a braid can start in (Working busy, Working idle, Queued, Needs You, Not started, Held on its own, Done) with its lane and place before, during and after.
- [x] "Only <n>" runs that braid alone and ends with the next hold; "first" releases with `<n>` at the front and the rest in order; plain `braid release <n>` and an unknown case change nothing and name both commands
  Proof: CLI and action tests on output, exit code and the repository's refs.
- [x] The upgrade starts nothing: 38 tagged records read as one programme hold; a diverged or unreadable plan reads held; and a build of `main` at e3934c34 (what is installed today) reads a new hold, an "Only" braid and a Hold all as held
  Proof: an upgrade table in report.md. Readiness first: the same repository copy for both builds, each build's version and commit printed, each shown to read an unheld braid as free (else the check proves nothing). Then `braid queue --take` and `braid start` per case on both builds. The installed build is judged on `braid queue --take` and `braid status`, since its `braid start` ignores every hold today (a fault on main that the new build fixes on each machine it reaches); one held braid it takes or reads as free fails it. The new build must take and start no held braid. The new build's rows are also tests (the user, smooth-island-rfx1, 2026-12-20).
- [x] Hold all is one switch that also holds a braid added later, and Go all leaves other holds in place
  Proof: tests as for the programme hold.
- [x] A braid told to continue is out of the line, and its card doesn't say "Going back to the queue"
  Proof: a model test of the 2026-12-18 case (queued by a Go, then run again without a take), and a test of `braid queue --take <n>`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
