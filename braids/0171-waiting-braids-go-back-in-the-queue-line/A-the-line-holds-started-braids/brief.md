---
id: '0171/A'
title: "The line holds started braids"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: []
order: 10
---
## Goal

The engine of 0171: the programme's queue line holds started braids too, and every reader (the board's lanes and counts, `braid queue`, `braid wait`, `braid launch`, `braid check --plan`) agrees on it. A started braid waiting for its turn reads Queued (started n/m) and takes no slot; Working holds only busy braids and real waits, each taking a slot. The braid's "Decided at planning" 1 to 7 and 10 are this strand's spec.

Expected size: about 500 lines in 12 files, most of it tests.

## Start here

- The braid's brief (`../brief.md`), "Already decided": the user's binding words and planning decisions 1 to 7.
- `src/board/model.ts`: `queuedLane` (only Planned in the line reads Queued today), `heldFromOf`, `runsNow`, `waitsOnOf` (the `pm-go` reason this strand removes for new waits), `toCard` and `braidLane` (where a braid card's lane and `done`/`total` come from), `deriveBoard` (a limit pause turning Queued into Held).
- `src/board/programme.ts`: `runs` and `busy`, the counts (`running`, `queued`, `waiting`, `onHold`) and the stall.
- `src/commands/queue.ts`: `plannedCheck` (refuses a started braid), `queueCommand`, `takeFirst` and `startableCheck`, `pmWaitCommand` (the `--for pm` writer), `unqueueOnStart`.
- `src/commands/waitfor.ts` (`braid wait` dispatch), `src/commands/launch.ts` (`liftOnLaunch`, `unqueueOnStart`), `src/braids/planqueue.ts` (`editQueue`, `BY_PM`), `src/braids/requests.ts` (`isQueued`, `liftQueue`), `src/cli.ts` (`braid check --plan`'s queued-braid rule).
- `docs/decisions.md` D0145.1, D0145.2, D0162.3, D0162.4, D0162.6.
- Tests: `test/states.test.ts`, `test/queue.test.ts`, `test/plan-queue.test.ts`, `test/queue-take-wake.test.ts`, `test/lanes.test.ts`, `test/programmes.test.ts`, `test/launch.test.ts`.

## Change

- `braid queue <n> [--at <k>]` accepts a started (Working) braid; still refuses Backlog, Done and Dropped, a strand id, a braid in no programme, one already in the line.
- The lane: a braid in a running programme's line reads Queued when `runsNow` is false, Planned or started, numbered by place; a started Queued card carries its progress (started n/m; a story: started). While something of it runs, Working with a badge saying it goes back to the line after this step (a new `WaitsReason`, or the card's queue slot read by the badge: the worker chooses, keeping one place where the reason is decided).
- Slots: `runs` counts a Working braid with a wait badge; never a Queued or Held one. The programme line on the board ("n running · y queued · z held") keeps its words or says "working": the worker chooses and logs it.
- `braid wait <n> --for pm [--at <k>]` writes the line (the end, by default) through `editQueue`, with a commit subject marking the coordinator's move (like `BY_PM`), and no wait record; a braid in no programme is refused, naming `braid wait --until` and `braid ask --to pm`. `--until` with `--for pm`: decision 6 of the braid.
- `braid queue --take`: takes started braids too; standard output stays the number alone; standard error says `start` or `continue` (with progress) and the message text for the coordinator. Old-shape wait records on started braids are taken after the numbered line, and their record lifted.
- `braid launch --role worker` on a started braid in the line: refused (exit 2 with the usage error the command already uses), naming its programme and place; reviewer and researcher launches allowed and leave the line alone; a worker launch on a Planned braid in the line takes it out as today.
- Old-shape open wait records (`queue` field, `to: self`) on a started braid: Queued, after the numbered places, marked "not in the line"; `braid wait` lists them; `--lift` and a launch still lift them.
- `braid check --plan`: a started braid in `queue:` is accepted.
- A row in the line (the braid's decision 10): `parseQueue` and `setQueue` (`src/braids/plan.ts`) accept a `P<n>` item of a row with no braid, resolved through `rows` to its braid once the row names one; `braid queue P<n>`, `--order`, `--take`, `braid unqueue` and the duplicate checks treat the row and its braid as one entry; `--take` skips it until its braid reads Planned, with "plan it first"; the card data the board needs (`queueSlotOf` and the lane's line) include such items, for 0171/B to draw.
- Help text and usage lines of `braid queue` and `braid wait` (src/cli.ts and the commands).
- Shared: `runsNow`, `waitsOnOf` and `queuedLane` (`src/board/model.ts`), read by the board page, `braid coordinate`'s lane words, the programmes panel and the stall; `runs` (`src/board/programme.ts`), read by the queue wake's free-slot test (`src/board/queuewake.ts`) and the programme counts; the plan's `queue:` format, read by every board and `braid check --plan` in other projects.

## Already decided

- The braid's "Already decided" holds; planning decisions 1 to 7 and 10 are this strand's.
- Data: the plan's `queue:` lines keep their format; an older `braid` reading a plan whose line lists a started braid must not fail (it may show it Working): check how today's reader treats it and say so in report.md. Old wait records are read, never rewritten.
- The board's buttons, the coordinator's message and Go are 0171/B; skill text is 0171/C. This strand changes no skill.

## Out of scope

- The board page's new button and card look (0171/B).
- Holds and Go (0171/B).
- 0135's pace slots.

## Completion

- [ ] `braid queue <n>` puts a started braid in the line; it reads Queued with its progress while nothing of it runs, and Working with the "after this step" badge while its worker, its PR's review or its pending checks run
  Proof: new tests in `test/states.test.ts` (or a new file): a started braid queued idle → Queued, place and started n/m; the same with a running worker agent → Working with the badge; with a PR whose checks are pending → Working; each fails before the change.
- [ ] Slots in use count Working braids with a wait badge and never Queued or Held ones
  Proof: a programme-count test with one braid of each (running, timed wait, wait on a braid, request to the PM, Queued started, Held from Working): `running` (or its new name) equals the first four; fails before the change.
- [ ] `braid wait <n> --for pm` puts the braid in the line and writes no wait record; it is refused for a braid in no programme
  Proof: tests on a temporary repo with a plan branch: the commit on `pm/<slug>` and no new request on `braid-requests`; the refusal's text.
- [ ] `braid queue --take` names start or continue, and takes an old-shape wait record's braid after the numbered line, lifting its record
  Proof: tests with a Planned and a started braid in the line, and a record written in the pre-0171 shape (`queue` field, `to: self`); stdout is the number alone, stderr carries the word.
- [ ] `braid launch --role worker` on a started braid in the line is refused, a reviewer launch is not and leaves the line as it was
  Proof: two launch tests; the line's commit count unchanged after the reviewer launch.
- [ ] `braid check --plan` accepts a started braid in `queue:`, and an older reader's behaviour on such a plan is stated
  Proof: a check test; report.md's Verified names how `braid` at `origin/main` before this strand reads such a plan (run, not inferred).
- [ ] A row with no braid can be queued by its id, keeps its place when its row gets a braid, and is taken only once that braid is Planned
  Proof: tests: `braid queue P<n>` writes `P<n>`; after `rows` names a braid the line resolves to it with the same place; `braid queue <that braid>` is refused as already in the line; `--take` skips it with "plan it first" while the braid is missing, then takes it once Planned; `braid check --plan` accepts it and refuses a row id that isn't in `rows`. report.md's Verified names what a `braid` older than 0171 does with such a plan (run, not inferred).
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
