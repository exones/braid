---
id: '0145'
title: "Queued: a braid waiting for its PM's go is not Working"
status: To Do
labels: ["kind:story", "tier:L", "ui", "ask:process", "ask:data"]
dependencies: []
related: ['0135', '0130', '0086', '0134']
delivery: epic
autonomy: free
---

## Goal

Programme pm/autonomous-dev-machine. The user, 2026-12-07: "It's still confusing and takes too much attention to understand what's going on because I have to go through the working threads and understand if they are actually working or idle and waiting. ... it's time for some queued story for PMs."

The board's Working lane means something of the braid runs now. A started braid that waits on purpose, with nothing of it running, shows as **Queued**: what it waits for, since when and until when. Its first and main reason is the PM's go, recorded by the coordinator. The programme card and the PM's digest count running, queued and held. The user sees at a glance what runs and what waits, without opening threads.

Expected size: about 1,200 lines in 25 files (board model and web, the requests record and one command, the PM's digest data, two skills, docs, tests), after a mockup round.

## What the PM found (2026-12-07, both projects on the board)

The In Progress lane held 8 cards; 2 had anything running:

| Braid | Board | Truth |
|---|---|---|
| everix 0022 | In Progress | working: a worker (0022/B) runs |
| everix 0056 | In Progress | working: coordinator watches a follow-up PR |
| everix 0070 (sprinter) | In Progress | turn ended, waits for CI on its PR, handed to its PM |
| everix 0044 | In Progress | idle: waits for the PM's go when a slot frees; timed wait until 2026-12-08 |
| everix 0027 | In Progress | idle since 2026-12-04: waits for the PM's go; timed wait until 2026-12-12 |
| everix 0054 | In Progress | idle: waits for the PM's go at the build slot; timed wait until 2026-12-12 |
| everix 0055 | In Progress | idle: the PM put it after the demo (2026-12-12); timed wait until then |
| agento 0117 | In Progress | postponed by the user; only its open PR keeps it there |

Coordinators already say what they wait for: their last message ends with "⏳ Waiting for the PM's go for <strand> ..." and they open a board *timed wait* (for example green-planet-ku97, mighty-monkey-zylb, snowy-lamp-pjxz) so the board does not flag them as stalled. The timed wait stops the stall flag but leaves the card in Working. Inbox idea 2026-12-07-ofrd has the same finding.

## Start here

- `docs/board.md`, "Lanes" and "How an item's lane is chosen" (rules 1 to 8, Held, the stall rules under "Broke", "Programmes"): the lane rules this story changes.
- `src/board/model.ts`: `LANES`, `derive` (rule 7: "started, an agent running, or an open PR" is Working), `braidLane`, `laneOfLanes`, `planned`, `held`, `stallsOf`, `waitsOnPr`, `activityOf`. Working today is a fallback, not a reading of what runs.
- `src/braids/requests.ts`: the request record (`to`, `doneWhen`, `isWait`, `isTimedWait`, `replaces`); `src/board/waits.ts` (`remindable`, reminders); `src/board/remind.ts` and `src/board/nudge.ts`: who gets reminded and nudged.
- `src/board/programme.ts`: the programme card's counts (`runs`, `busy`, `running`, sections) and the `digest` line; `.agents/skills/braid-pm/SKILL.md`, "The digest"; `.agents/skills/braid-pm/references/plan-format.md` (row states).
- `.agents/skills/braid/SKILL.md`, "Talking to the user" (the timed wait, "Idle on purpose until a time") and "Launched by a PM": where a coordinator ends its turn waiting for its PM.
- `src/board/demo.ts` and `docs/design/board-mockups/` (`paused.html`, `sprinters.html`, `live-lane.html`): how earlier board braids made mockups on test data.
- 0135's brief (`braid view 0135`): "Held is not queued", decisions 9 to 13 (the scheduler's queue in `~/.braid/pace.json`, "queued · pace · 3rd in line · waiting 2 h"). This story builds the state that 0135 later gives a second reason.

## Change

**First, mockups; then stop.** On test data shaped like the PM's table above (made-up braid titles and numbers, no other project's names: the repository is public): the board with the Queued state, a queued card, the Working lane with only what runs, the programme card's counts, the phone tabs, and the PM digest's queued lines. Two placements for the user to choose from, recommended first: (A) a **Queued lane** of its own between Working and Held; (B) a collapsed **Queued** section at the foot of the Working lane. As HTML mockups in `docs/design/board-mockups/queued.html` with screenshots, and the CLI's output as text. The worker stops with the proposal; the coordinator brings it to the user through the PM; the user's verdicts go into the log; build only after approval.

Then build what the user approved:

- **The record.** `braid queue <number> "<what it waits for>" --for pm [--until <iso>] --thread <thread id>` opens one queued record on `braid-requests` (a request with added fields only; the exact shape is the worker's, under the rules below), replacing the braid's open queued record and its own open timed wait. `braid queue <number> --lift [--by pm|coordinator]` closes it. `braid launch` of a worker, reviewer or researcher on the braid closes it too (the go has come), and so does the coordinator's next `braid queue`. `braid queue` with no number lists the open ones (braid, reason, since, until, thread), for the PM and `braid status`.
- **The lanes.** Working means something of the braid runs: its coordinator's thread, an agent of an item (worker, reviewer, researcher), its sprinter, the PM's checker for it, or a PR of it with checks pending. A started braid with none of these running that waits on purpose reads **Queued**, with its reason, first match winning:
  1. `PM's go`: an open queued record (`braid queue`), with its words, since and until.
  2. `the PM`: an open request of the braid to the PM (a handover waiting for the PM's live check, a question), so a sprinter's PR handed to its PM (0070's case) is queued on the PM.
  3. `another braid`: an open wait on another braid (`--to <n>`).
  4. `until <time>`: an open timed wait still ahead.
  
  A Queued card shows "queued · <reason> · since <age> · until <date> · <words>". It keeps its other state: a handover to the user is still To Review, a question to the user Needs You, a hold Held (Held wins over Queued). A started braid with nothing running and none of these reasons is what the stall rules already catch: Needs You `stalled` after ten minutes, as today. An open PR alone no longer makes Working (rule 7): 0117's case is a postponement by the user, which the PM records as a hold (Held), not a new rule.
- **Nudges and the until time.** A queued braid is never stalled or nudged. When a `PM's go` record's until time passes with the record open, the board reminds the PM once (the existing reminder path, `Gentle reminder:`), and the card reads "until 12-12 · passed". A timed wait past its time wakes its coordinator as today.
- **The programme card and the digest.** The card's line reads "3/10 done · 2 running · 4 queued · 1 held" (a count of 0 left out); a plan row of a queued braid reads `queued` on the card (the plan file's row states stay as they are: the board reads the state from the braid). The PM's digest data (`braid queue` and the plan's `digest` summary) names each queued braid with what it waits for and until when.
- **The skills.** `braid` (coordinator, "Launched by a PM" and "Talking to the user"): a coordinator under a PM that ends its turn waiting for the PM's go runs `braid queue` instead of a timed wait. `braid-pm`: its go lifts the queue (`braid launch`, or `braid queue --lift`), its digest lists the queued braids, and a passed until time is its to act on.
- **Both projects and sprinters.** Works on every project of the board (agento and everix4) and for a sprinter's item (0134).
- **Upgrade.** An older braid reading a queued record neither reminds anyone of it nor shows it as a request to the user; an older brief or board state needs nothing new.
- Shared: `derive` and `braidLane` in `src/board/model.ts`, read by the board, `braid status`, Start, Open thread and Merge (D106); the request record on `braid-requests`, read by every braid command that reads requests; `src/board/programme.ts` counts, read by the programmes panel and the stall of a programme.

## Already decided

- **Decided by the user (2026-12-07), binding:** the user's words in the Goal; "it's time for some queued story for PMs"; shiny-candle-4ydf A: "merge the outline (PR #527) and plan it now as the one exception to the hold; the plan and the mockups come to you": the plan and the mockups go to the user through the PM. The programme pm/autonomous-dev-machine is otherwise held: this braid's plan only; nothing else starts.
- **From the outline:** a story, before 0135; UI change with mockups first on test data and the user's design review before building; works for both projects on the board and for sprinters (0134).
- **Decided at planning** (the coordinator, under the PM-run line; the user sees each in the plan):
  1. **The board reads a record, not chat.** The coordinator writes the queued state with `braid queue` on `braid-requests`, the record branch the board already reads for every project; nothing parses a thread's last message or a timed wait's words.
  2. **One Queued state, several reasons, an open list.** The reasons are the PM's go, the PM, another braid, a time; 0135 adds its scheduler's `pace` reason (with its place in line) to the same state and card line later. The reason is an open set in the model, so 0135/B adds one without reshaping this.
  3. **Working means alive.** Only something running (the list under Change) makes Working; "started" or "an open PR" alone no longer does.
  4. **Held stays apart and wins.** Held is the user's or the PM's decision with no automatic end; Queued is "ready, waiting for a go, a slot or a time". The board never turns one into the other; a held braid shows only as Held (0135, "Held is not queued").
  5. **The go lifts it where the go happens.** `braid launch` closes the braid's queued record, so neither the PM nor the coordinator has a step to forget; `--lift` covers a go that launches nothing.
  6. **No reminders while queued; one at the until time.** Queued is waiting on purpose: no stall, no nudge, no reminder until the until time passes.
- Related to 0135 (Work at the pace of the usage, held, on `braid/0135-work-at-the-pace-of-the-usage`): both have a queued state. 0145 merges first and builds the state, the lane or section, the card line and the counts; 0135/B and 0135/C add the `pace` reason and the scheduler's queue from `~/.braid/pace.json` to them, and 0135/B's mockups start from this story's queued card. 0145 writes nothing to `pace.json` and adds no slots or priority.
- Related to 0130 (Planning and Moved statuses, outline, on `main`): it adds a Planning state and Moved strands. Planning (shaping a plan) is not Queued (a started braid waiting); 0130 decides its own lane or mark after this story and keeps Queued as it is.
- Related to 0086 (Board lanes collapse, Held lane, Hold all, done): a Queued lane follows its lane rules (collapsible, remembered per lane, phone tabs); Held and Hold all stay as they are.
- Related to 0134 (Sprinters belong to their programme, done): a sprinter's item counts in its programme's running, queued and held like a plan row's braid.

## Out of scope

- The scheduler's queue, slots, priority, pace or aging (0135).
- Planning and Moved (0130).
- Changing holds, Hold all, limit pauses or the Held lane.
- Starting or launching anything from the board.
- Changing the PM's `limit` or how the PM picks the next braid.

## Plan

1. Mockup round (this run): `docs/design/board-mockups/queued.html`, one page with both placements (A a Queued lane, B a section at the foot of Working), the queued card's reasons, the phone tabs, the programme card and details, the PM's digest lines and the CLI's output, on made-up projects `atlas` and `kiln` with eight braids shaped like the PM's table. Screenshots per section (`#a`, `#b`, `#card`, `#phone`, `#prog`, `#text`) beside it. Stop for the user's verdict.
2. After approval: the queued record and `braid queue` (requests.ts, a command), the lift in `braid launch`; `derive`/`braidLane` read "something runs" and the reasons; no stall or nudge while queued, one reminder past `until`; programme counts and row states; the web lane or section; skills, docs, tests as Completion says.

## Completion

- [ ] Mockups on test data (the PM's eight cases, made-up names) show both placements, the queued card, the Working lane with only what runs, the programme counts, the phone, and the digest lines; the user approved one design, recorded in the log
  Proof: `docs/design/board-mockups/queued.html` and its screenshots in the PR; the log entry quoting the user's verdict before any build commit.
- [ ] `braid queue` opens, replaces, lists and lifts a queued record; `braid launch` on the braid lifts it; an older reader neither reminds of it nor shows it to the user
  Proof: new tests on a temporary record branch: open, replace (also an open timed wait), list, `--lift`, a launch lifting it; and a test parsing the record with the request reader as it was before this change (a fixture of the old `isWait`/`remindable` logic) that shows no reminder and no user need. Each fails before the change.
- [ ] Working holds only braids with something running, and each of the PM's eight cases lands where the approved design says (0022 and 0056 Working, 0070 queued on the PM, 0044, 0027, 0054, 0055 queued for the PM's go with their until dates, 0117 Held once its postponement is recorded as a hold)
  Proof: a table test in `test/` with the eight cases as fixtures (T3 threads, PRs, requests, pauses), one row each, failing on today's `derive`; plus the existing lane tests passing unchanged except where a rule changed on purpose, each such change named in report.md.
- [ ] A queued braid is never stalled or nudged; a `PM's go` record past its until time reminds the PM once and the card says "passed"
  Proof: tests on a fake clock: no stall alarm and no nudge over an hour queued; one `Gentle reminder:` to the PM thread after the until time, none on the next refresh.
- [ ] The programme card counts running, queued and held, a queued braid's row reads queued, and both projects and a sprinter's item count right
  Proof: programme tests with a running, a queued, a held and a sprinter item across two projects; the demo board screenshot of the card in report.md.
- [ ] The board shows the approved design live: the demo board (`braid board --demo`) and the user's real board with the eight cases' kind of braids
  Proof: screenshots of the demo board (desktop and phone width) in the PR; on the user's machine, the real board screenshot after installing from the branch, naming which braids read Working and Queued and matching each to `braid queue` and T3's running threads at the same minute (or `assumed:` with why, if the install can't run there).
- [ ] The braid and braid-pm skills tell the coordinator to `braid queue` when it waits for the PM's go and the PM to lift it and list the queued in its digest
  Proof: the skill diff in the PR; `npm run verify` includes the skills' link and lint checks.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (board lanes and rules, the CLI's `braid queue`, the requests format, the decisions record, the roadmap), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
