A programme is now held and released with one switch. Hold writes one line into its plan, as one commit on `pm/<slug>`, and nothing on its braids. Every open braid is held with it, one added later and a sprinter's too, and a braid's own hold stays separate. Hold all works the same way one level up. The mockups were approved before the first code commit.

**What changed**

- **The reader** (`src/braids/holds.ts`): `holdsOf` puts a programme's hold and Hold all over the braids' own holds, for every reader at once (board, steerer, nudge, wake, `start`, `launch`, `queue --take`). Unknown counts as held: an unreadable plan, or diverged copies of `pm/<slug>` where either says held.
- **The switch** (`src/board/switch.ts`, new): hold, release (with `--first`) and "only", used by both the commands and the board. The release writes the plan first and clears old records after it, so a half-done release still reads held and a second try finishes it.
- **The record**: `holds/all.json` for Hold all, and a release that may say `despite`. Whom the board told of a switch's hold stays on the machine, keyed by the hold's time.
- **The lanes**: under a held programme a Working braid finishes its step and then waits at the front of the line in Queued. Queued, Needs You, Not started and Done stay. Held shows only own holds and limit pauses.
- **The CLI**: a plain `braid release <n>` under a switch changes nothing and names both commands (`--only`, and `--programme <slug> --first <n>`); `braid queue --take <n>`; `braid start` and `braid launch` (worker, sprinter) refuse a held braid.
- **The page**: wording only, so it stays true. The banner, the headings and the question are 0180/B.

**The upgrade** (`run/upgrade.mjs`, whole output in `run/upgrade.md`)

Readiness: both builds say version 0.2.0; old is `main` at e3934c34, new is 374fea03 (no product file changed after it). Each command ran on its own copy of the same repository. With no hold both builds take and start the braid, so a refusal means something.

| Case | Braid | Build | `queue --take` | `start` | `status` |
| --- | --- | --- | --- | --- | --- |
| no hold (readiness) | 0010 | old | took it | started | not held |
| no hold (readiness) | 0010 | new | took it | started | not held |
| hold written by the new build | 0010 | old | nothing of it | started | held |
| hold written by the new build | 0010 | new | nothing of it | refused | held |
| the same, 0010 let run with --only, then queued again | 0010 | old | nothing of it | started | held |
| the same, 0010 let run with --only, then queued again | 0010 | new | took it | started | not held |
| the same repository, 0011 (not let run) | 0011 | old | nothing of it | started | held |
| the same repository, 0011 (not let run) | 0011 | new | nothing of it | refused | held |
| Hold all written by the new build | 0010 | old | nothing of it | started | held |
| Hold all written by the new build | 0010 | new | nothing of it | refused | held |
| 38 records tagged by the old build | 0010 | old | nothing of it | started | held |
| 38 records tagged by the old build | 0010 | new | nothing of it | refused | held |
| 5 records tagged by the old build, 0010's released on its own by it | 0010 | old | took it | started | not held |
| 5 records tagged by the old build, 0010's released on its own by it | 0010 | new | took it | started | not held |
| the same, 0011 (its record still there), first in the line | 0011 | old | nothing of it | started | held |
| the same, 0011 (its record still there), first in the line | 0011 | new | nothing of it | refused | held |
| the same, 0014 added later, with no record of its own | 0014 | old | took it | started | not held |
| the same, 0014 added later, with no record of its own | 0014 | new | nothing of it | refused | held |
| the same, 0010 under the programme's next hold by the new build | 0010 | old | nothing of it | started | held |
| the same, 0010 under the programme's next hold by the new build | 0010 | new | nothing of it | refused | held |
| diverged: held on origin, a local commit beside it | 0010 | old | took it | started | not held |
| diverged: held on origin, a local commit beside it | 0010 | new | nothing of it | refused | held |
| unreadable plan | 0010 | old | nothing of it | started | not held |
| unreadable plan | 0010 | new | nothing of it | refused | held |
| control: a hold of 0010 alone by the old build | 0010 | old | nothing of it | started | held |
| control: a hold of 0010 alone by the old build | 0010 | new | nothing of it | refused | held |

- The new build takes or starts no held braid in any case. It starts 0010 in two cases where it was let run: with `--only`, and where the old build had released its record on its own.
- The old build reads a new hold, an "Only" braid and Hold all as held, in `queue --take` and in `status`.
- **The Upgrade box is ticked by the changed proof** (the user, smooth-island-rfx1, 2026-12-20): the installed build is judged on `braid queue --take` and `braid status`, which read every held case as held. **Open until each machine is updated:** the installed `braid start` starts a held braid whatever holds it, also one it held itself (the control row). That fault is on `main` today; the new build refuses, on each machine it reaches.
- The old build reads a diverged plan as free, and an unreadable one as no programme. Those faults are there today too, and only the new build fixes them.

**Validation.** The worker gate passed on 108 test files in one run after the last product change. The list: `-List` suggests every test, since `src/cli.ts`, `web/` and `test/support/` changed. I ran every test that loads a changed module directly, plus start, launch, accept, limits, wait, requests, cli and the page's tests. I dropped the rest (clean, trace, metrics, usage, import, inbox), which load no changed module directly; CI runs them.

**Review round 1**

- A braid whose tagged record was released on its own runs despite the hold: this was built (`despiteOf` in `src/braids/holdrecord.ts`) but untested. It has a test and four table cases now.
- A hold from a machine whose clock is behind could read as already released, so a held programme read free. Fixed: a release now names the line it cleared instead of comparing times. Hold all is also later than every earlier release.
- `braid start --force` refuses a held braid too, and every refusal names the commands that let it run.
- Diverged copies of a plan: the reader no longer merges them. It asks each copy whether it holds (a line or a state no release here has ended), and the programme is held when either copy does. A release ends every hold it read, on each copy it can read: the times of the lines and the texts of the copies, kept as sets per programme in `.braid/resumed.json`. A later hold has a new time or text, and holds. An unreadable copy holds its braids, whatever the other copy says.

**Tests that changed because the decided design changes behaviour** (none deleted to make something pass):

- A programme's hold is a plan line, so tests that counted tagged records now read the plan, and the old record format is written by `test/support/tagged-holds.ts` for the upgrade tests.
- Braids held with their programme are expected in Working or Queued, not Held.
- Hold all holds every open braid, not only working ones, and no longer needs T3 to have been read.
- `test/board-projects.test.ts` put its expected board together from raw records, past the step that now applies the switch; it reads its inputs as the board does.
- A plain Go of a braid held by its programme is refused.
- A braid with its own hold under a held programme can be queued or moved to the backlog; its programme's hold stays.

**Docs from `BRAID.md`**

| Doc | |
| --- | --- |
| README.md, docs/getting-started.md, docs/cli.md, docs/board.md, the CLI's help and usage lines | updated |
| docs/braids-format.md, docs/decisions.md (D0180.1 to D0180.6, D0086.1 and D0086.7 changed), docs/roadmap.md | updated |
| docs/autonomy.md, docs/development.md, docs/npm-distribution.md | unchanged: they say nothing about who a hold holds |

Two screenshots in docs/board.md (100 and 101) still show the old cards and Go dialog; 0180/B replaces them with the new page.

**Size.** 2,207 lines added in code and tests, twice the expected 1,100: mostly the tests, the older holds that must keep reading, and the review round.

**Open.** On a machine with an older braid, a braid added after a Hold all reads free until that machine is updated (planning decision 8).

Decisions: the user accepted the changed proof of the Upgrade box (smooth-island-rfx1) and the round on diverged plans (happy-tractor-msvz), both 2026-12-20. The user approved the mockups as drawn (2026-12-20) and added the grouping that 0180/B builds. The coordinator: `braid start --force` refuses a held braid too. Mine: `braid queue` and `braid backlog` still work under a programme's hold, since the line stays reorderable and such a move starts nothing. These are in the log as `Decided:`. The fixed key for a hold without a time, and the release that names its line, are in the log as `Fixed:`.
For later items:
- 0180/B can rely on: each card and each held or queued row has `project` and `programme` (null when it has none), in every lane and under a hold, also when the plan can't be read (a test pins it). `heldWith` (by, programme, all, since, who, words, waitsFor, stopping) and `despite` (programme, since) on a card; `queue.place`, the real place; `queueRows` for rows with no braid; `holdAll.on` with `also` and `planHeld`. The `go` action takes `{ braid, only: true }` and `{ programme, first }`.
- 0180/B, the braid-pm skill: its line for "continue <n>" under a held programme (design point 6), and that a hold writes the plan line rather than records.
- A later version: stop writing the per-braid `all` marks once no machine runs a braid older than this one.
- The gate's runner names only the file when a test fails after the file's output was cut ("test failed", 14 of 16 results shown); it cost a second run to find the test.
Needs the user:
- data: the installed `braid start` starts held braids on every machine not yet updated (a fault on `main` today): update braid on every machine that runs agents.
- data: what braid stores for a hold changes, as planned. A programme's hold is now one line in its plan instead of a record per braid, Hold all has its own file, and a release can say "despite". Old records are read as they are and never rewritten. To confirm at the final PR: update braid on every machine before relying on Hold all for braids added later.
- architecture: braid's commands change, as planned. `braid release <n>` now refuses under a programme's hold and names two commands, and `braid start` (with `--force` too) and `braid launch` refuse a held braid where they used to start it. To confirm at the final PR: scripts or habits that relied on either need the new form.

## Impact

- components: the `braid` CLI (`hold`, `release`, `pause`, `resume`, `queue --take`, `start`, `launch`, `status`) and the board (lanes, steerer, nudge, queue wake, limit pause, Start). Shared: `holdsOf`, `holdsAt`, `withHolds` and `placeForGo`; `rg -l "holdsOf|holdsAt|withHolds|placeForGo" src` gives 15 files, all changed to the new reader or using it unchanged through `readInputs`. The skills are unchanged until 0180/B.
- data: the plan's `hold:` line on `pm/<slug>` (format as before, who and waits-for inside the words), `holds/all.json` and `despite`/`despiteAll` on `braid-requests`, keys per switch in `.braid/hold-delivery.json`, and `programme-line:<slug>` in `.braid/resumed.json` (the line a release here cleared).
- upgrade: holds from before this change keep holding and start nothing (the table above). An older braid reads the new holds as held; two gaps stay, its own `braid start`, and a braid added after a Hold all.
- docs: the files listed above.
- client communication: the PM tells running coordinators and PMs after the merge into `main` that `braid release <n>` may ask which of two commands is meant.

## Verified

- The mockups were approved before code: the log, `Decided:` of 2026-12-20, and the branch's order (270a7fd23 mockups, 5a8997e45 plan, 600d7cc9 first code).
- One commit on `pm/<slug>`, no record on a braid, a later braid and a sprinter's held, an own hold outlives the release: `test/programme-switch.test.ts`, "a programme's hold is one commit on pm/<slug>…".
- The lanes and the line before, under and after a hold: "the lanes and the line before, under and after…", and "a release while a braid's agents still run…".
- "Only", "first", the plain release and unknown cases, by output, exit code and refs: "only <n> runs that braid alone…", "release --programme --first <n>…", "braid release <n> under a switch…", "the board's Go says the same…".
- The new build starts nothing held after the upgrade: the table above and `run/upgrade.md`; "upgrade: 38 records…", "upgrade: a braid whose tagged record was released on its own…" and "a plan that can't be read, or whose copies diverged…".
- Hold all is one switch, also over a later braid, and Go all leaves the other holds: "Hold all is one switch…", "only <n> under Hold all…".
- A braid told to continue is out of the line and doesn't say "Going back to the queue": "2026-12-18: a braid a Go put in the line…", "queue --take <n>…".
- A hold that can't reach origin holds nothing, a half-done release still holds, two writers at once both survive, a stale machine reads held: "a hold that can't reach origin…", "a hold and a reorder of the line at once…".
- Every card and row says its project and programme: "every card and queue row says…".
- A hold made by a machine whose clock is behind holds: "a hold made later by a machine whose clock is behind…" and "a local copy that still carries the released hold…", which failed on e95e64d6 and pass now; "a Hold all made after a Go all…".
- Diverged copies of a plan: "diverged copies of a plan: held when either copy holds…", 805 rows (10 kinds of copy on each side, with and without a Go from before 0180, Hold all on and off, a sprinter's braid, and for the 81 pairs a release can read, the release and a hold after it). The release itself: "a release ends the hold lines of both copies it read…", which failed at bdf4ddd4 and passes now, read through `holdsOf`, `queue --take` and the board.
- The worker gate after the last product change, `npm run verify -- -Tests <108 files>`: exit 0 in 1546 s; docs gate, typecheck and build passed; tests 1343, pass 1343, fail 0.
- `braid start` refuses a held braid with `--force` too: "braid start refuses a held braid with --force too…", which failed on e95e64d6.
- Review round 1, the gate on the same 108 files: exit 0 in 1001 s; docs gate, typecheck and build passed; tests 1340, pass 1340, fail 0. The runner leaves out some lines of `board-projects.test.ts` (see "For later items"), so that file also ran directly with node: tests 16, pass 16, fail 0.

## Assumed or not checked

- not checked: the 805-row table can't run at bdf4ddd4, since it calls `endsOf` and `copiesOf`, new with the fix. Its release rows are proved failing there through the release test.
- open: a revert of the release commit gives the copy the text the release ended, so it reads free here until a new hold. A revert is not how braid holds, and the board and the CLI write a new line.

- inferred: the new tests fail on the code before the change. They load `dist/board/switch.js`, which the old build doesn't have; I didn't run them there one by one. The old build's reading is measured in the upgrade table.
- assumed: the board on a real project with T3 signed in tells and counts threads as the tests with a fake T3 show; the PM's live check on a scratch project covers it.
- assumed: Linux behaves as Windows here; CI runs both.
