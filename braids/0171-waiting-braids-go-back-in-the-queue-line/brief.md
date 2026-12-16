---
id: '0171'
title: "Waiting braids go back in the queue line"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0162', '0145', '0135', '0170']
delivery: epic
autonomy: free
---
## Goal

Programme pm/autonomous-dev-machine, plan row P73. A braid that waits only for a free slot leaves Working and goes back in the programme's queue line. Today (since 0162) a started braid whose coordinator recorded a wait for the PM's go (`braid wait --for pm`) stays in Working with a "waits on PM's go" badge; in another project five such braids sat in Working for 1 to 8 days, most with 0 strands done, waiting only for a slot. The user (2026-12-16): "I need for it to work like this because now it's confusing."

After this braid a user can:

- see only busy braids in Working;
- see every braid waiting for its turn, new or started-and-paused (marked started n/m), in the one queue line;
- put a started braid back in the line from the board and the CLI;
- hold a braid and have it free its slot;
- queue a plan row that has no braid yet ("P73 · not planned yet"): its place means plan it now, then run it there (added by the user, 2026-12-16, through the PM).

## Plan

| Strand | What | Kind, tier | Needs |
| --- | --- | --- | --- |
| 0171/A | The line holds started braids: `braid queue` takes a started braid; a started braid in the line reads Queued (started n/m) once nothing of it runs; `braid wait --for pm` joins the line; slots count Working (waits included), never Queued or Held; `braid queue --take` says start or continue; a worker launch on a braid in the line is refused; a plan row with no braid can hold a place; older records read sensibly | story, L | none |
| 0171/B | Back to the queue, and Go to the line, on the board: mockups first, then the Working card's "Back to the queue", the started Queued card, the "not planned yet" row card, the coordinator's message when its braid joins the line, and Go putting a held braid back in the line (its old place, or the front) | story, M, ui | A |
| 0171/C | The skills learn the line: braid's "Launched by a PM" and braid-pm's Running and Hold say it in fewer words than today | task, L | A, B |
| 0171/D | Docs: Waiting braids go back in the queue line | task, S | A, B, C |

A is apart from B because B starts with mockups the user reviews (a converge loop) while A is the engine the CLI, the board and the PM all read; C is apart because it changes agent instructions (tier L, the user merges) and must describe what A and B built.

## Already decided

**Decided by the user, binding** (2026-12-16, requests friendly-cloud-i1l3, friendly-castle-muo9, humble-chair-k5fn): "Otherwise, I agree with what you wrote above, and I need for it to work like this because now it's confusing." What they agreed to:

- **Working = busy:** something of it runs, or it waits on something real (a run, a time, another braid), shown with its badge as now. Takes a slot.
- **Queued = the plan's queue line,** for new braids and started-and-paused ones (progress kept, shown as started n/m). Takes no slot. The PM takes in line order; a started braid taken from the line gets a "continue" go to its coordinator instead of a "start".
- **Held = stopped by the user's (or PM's) word;** nothing restarts it until Go. Takes NO slot (a change: today the skill counts Held from Working). Go returns it to the line, not straight to Working.
- **A new move "back to the queue"** for a started braid, on the board and in the CLI.
- **A coordinator's wait for the PM's go (a slot)** becomes a place in the line, not a badge on Working.
- **After Go** (friendly-castle-muo9, A): a held braid returns to its old place in the line; a braid held from Working (no place) goes to the front.
- **A plan row with no braid can be queued** (the user's A to the PM, 2026-12-16, sent as an addition to this goal): queued by its row ("P73"), shown in the line as "P73 · not planned yet". Its place means "plan this now, then run it here": when its turn comes, or earlier since planning takes no slot, the PM launches its coordinator to plan, and the braid keeps the row's place once it exists. The row starts only from its place, after its plan is approved. One line for new, started-and-paused and not-yet-planned work; no new state file.
- **"Back to the queue"** (humble-chair-k5fn, A) lets a running agent finish its current step (to its PR; CI and review run), starts nothing new, then the braid goes in the line; the slot frees when that agent ends. "Stop now" stays hold then Go.

**Programme requirement** (the user, 2026-11-22): "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests". Here: the skills end no longer, or shorter; a rule the CLI can check is a check in a command, not prose; no new state file or state kind: the plan's `queue:` line, the hold records and the waits carry it all.

**Decided at planning** (the coordinator, under the PM-run line; each one the user may change at the plan's review):

1. **One line, one store.** "Back to the queue", a coordinator's wait for a slot and Go after a hold all write the braid into the plan file's `queue:` line on `pm/<slug>` through the existing writer (`editQueue`, `src/braids/planqueue.ts`); `queue:` may now list a started (Working) braid, never a Backlog, Done or Dropped one. Nothing is added to the record branch for it.
2. **The lane rule.** A braid in a running programme's line reads Queued when nothing of it runs (`runsNow`, `src/board/model.ts`), Planned or Working alike, numbered by its place; a started one also shows its progress as started n/m (strands Done of strands, dropped ones not counted; a story: started). While something of it still runs (the worker finishing its step, its PR's review or pending checks) it stays Working with a badge saying it goes back to the line after this step, and takes its slot. Held wins over both, as now.
3. **Slots.** A programme's slots in use are its Working braids, those with a wait badge included (today's `runs`, `src/board/programme.ts`, leaves waiting braids out; the user: a real wait takes a slot). Queued and Held never take one. A braid being planned keeps today's count (out of scope; named for 0135).
4. **Nothing new starts from the line.** `braid launch --role worker` on a started braid that is in the line is refused, naming the line and its place ("wait for the PM's continue"); a reviewer's or researcher's launch is allowed and leaves the line alone, so the current step's review runs. Fix rounds to an existing worker are messages, not launches. A worker launch on a Planned braid in the line still takes it out, as today (0162/B decision 17).
5. **Taking from the line.** `braid queue --take` takes Planned and started braids in line order with today's skips (held, limit-paused, a dependency not Done). Its standard output stays the braid number alone (older PM skills read it); its standard error names the go to send: `start` for a Planned braid, `continue` for a started one with its progress, and the message text. Taking it out of the line is the go's record: no wait to lift.
6. **The coordinator's wait for a slot.** `braid wait <n> --for pm` puts the braid at the end of its programme's line (with `--at` like `braid queue`) and writes no wait record; the commit subject says it was the coordinator's. A braid in no programme is refused with what to do instead (a timed wait, or ask). `--for pm --until <time>` keeps the time as the line entry's note for the PM's reminder only if that fits the line's existing format; else it is refused, naming `braid wait --until` (the worker decides and logs it). A request to the PM still with the PM stays a Working badge ("waits on the PM"): it is a real wait.
7. **Upgrade.** An open wait record from before (a `queue` field, `to: self`) on a started braid reads Queued, after the numbered places, marked "not in the line", in record time order; `braid queue --take` takes such braids after the numbered line and lifts their record; `braid wait --lift` and a launch still lift it; `braid wait` lists them. A hold from before reads as today, and its Go follows decision 8. `braid check --plan` accepts a started braid in `queue:`.
8. **Go returns to the line.** Releasing a hold (`braid release`, the board's Go, a programme's Go, Hold all's Go) of a braid in a running programme: a braid still in the line keeps its place (the hold never touched the line, as today); a started braid not in the line is put at the front (`--at 1`), one commit per Go. The Go text to its coordinator says it is back in the line at its place and waits for the PM's continue; the PM's Go text says the line changed. A braid in no programme gets today's Go.
9. **The coordinator hears "back to the queue".** When the user (board or CLI) puts a started braid in the line, the running board sends its coordinator one message: finish the current step to its PR (CI and review run), start nothing new, end the turn; the PM's continue resumes it. A move the coordinator made itself (decision 6) wakes nobody, the way a move by the PM (`BY_PM`) doesn't (D0162.6). With no board running, the launch refusal (decision 4) is the safety net.
10. **A row in the line.** A `queue:` item may be a row id (`P73 [<ISO time>]`) of a row with no braid; `braid queue P<n>` writes it (a row that already has a braid queues that braid). The item keeps the row id after the braid exists: every reader resolves it through the row to its braid, so the place holds with no rewrite, and `braid queue`, `--order` and `--take` treat `P73` and its braid as one entry. `--take` skips a row whose braid is missing or not yet approved (not Planned on its braid branch, or still being planned), naming it with "plan it first", so the PM launches its coordinator; once Planned it is taken in its place like any braid. The board shows such an item as a card "P<n> · not planned yet" ("planning" while its coordinator plans). A plan with a row item can't be read by a `braid` older than 0171 (its reader refuses unknown queue items): the CLI is installed per machine, so a machine's boards and commands upgrade together; the worker states what an older reader does, measured.

**Related braids:**

- 0162 (Item states the user can read at a glance, Done): this braid changes its D0162.4 (the 0145 waits as a badge on a Working card: the PM's go leaves it) and extends D0162.3 and D0162.6 (the line may hold started braids; the queue wake). The decisions record gets new rows and the old ones are marked changed, with the why.
- 0145 (Queued lane, Done): D0145.1 and D0145.2 (the PM's go as a `braid queue` record); the record form stays readable (decision 7), the line replaces it for new waits.
- 0135 (Work at the pace of the usage, held, on `braid/0135-work-at-the-pace-of-the-usage`): overlaps the slot and gate logic. Its "queued" is a launch waiting for pace room (exit 4, `~/.braid/pace.json`), a different queue from the plan's line; its D13 "Held is never queued" agrees with this braid's Held; its D14 replaces the PM's `limit` with `braid pace room`, which must read slots in use as this braid defines them (Working, waits included; never Queued or Held). This braid runs first; 0135's coordinator merges `main` before its next strand and aligns its D5/D14 wording with decision 3 here; the PM tells it.
- 0170 (Inbox sweep, queued, on `braid/0170-inbox-sweep-close-route-and-fix-the-open`): its strand 0170/D touches the board. This braid runs first; 0170 merges `main` before its final PR.

## Out of scope

- Pace-based slots and launch gating (0135); a braid being planned taking a slot.
- The fast lane's sprinter slots.
- New stored statuses or lanes; a new state file or record kind.
- Changing what a hold stops (the board's stop of running agents) or "Stop now" (hold, then Go).
- Rewriting old wait records on the record branch.

## Completion

- [ ] A started braid waiting for its turn reads Queued in the line, numbered, marked started n/m, and takes no slot; Working holds only busy braids and braids with a real wait, each taking a slot
  Proof: 0171/A's lane and programme-count tests (a started braid in the line idle, then with a running worker, then with a review running; a timed wait and a wait on a braid counting as slots; Held and Queued not counting); at Finish, the board on the user's machine with one started braid put back in the line.
- [ ] Back to the queue works from the board and the CLI: the running step finishes, nothing new starts, and the braid then sits in the line
  Proof: 0171/A's refusal test (`braid launch --role worker` on a started braid in the line) and 0171/B's tests of the move and the coordinator's message; at Finish, one live move on the user's machine.
- [x] A hold frees the slot; Go returns a held braid to its old place in the line, or to the front if it had none
  Proof: 0171/B's Go tests (held from Queued, held from Working, a braid in no programme).
- [x] `braid queue --take` names start or continue, and an old `--for pm` record on a started braid reads Queued and is taken after the line
  Proof: 0171/A's take and upgrade tests, with a record written in the pre-0171 shape.
- [ ] A plan row with no braid can be queued by its row id, shows in the line as "P<n> · not planned yet", keeps its place when its braid is created, and is taken only once its plan is approved
  Proof: 0171/A's tests (`braid queue P<n>`, the row resolved to its braid after `rows` names it, `--take` skipping it until Planned, `braid check --plan`), 0171/B's card on the board's test data, and at Finish one row queued on the user's machine.
- [x] The braid and braid-pm skills describe the line, the continue go and the hold in no more words than today
  Proof: 0171/C's diff and its word counts before and after in report.md.
- [x] Docs from BRAID.md `docs` are true for the line, and docs/decisions.md records the change to D0162.4 and D0145.2 with its why
  Proof: 0171/D's report.md lists each doc checked as updated or unchanged.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
