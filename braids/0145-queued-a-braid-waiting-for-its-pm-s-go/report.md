# 0145 report

The board's Working lane now holds only braids with something running. A started braid that waits on purpose with nothing running reads **Queued**, a lane of its own between Working and Held (the user's verdict on the mockups, 2026-12-07: "A. A: a Queued lane").

## What changed

- **The record** (`src/braids/requests.ts`, `src/commands/queue.ts`, `src/cli.ts`):
  - `braid queue <number> "<what>" --for pm [--until <time>] --thread <id>` opens a queued record on `braid-requests`. It is a request with `to: self`, `doneWhen` `time:<until>` (or `queued` with no until), and a new `queue: {for: "pm", until}` field.
  - A new record replaces the braid's open queued record and the asker's open timed waits on the braid.
  - `--lift [--by pm|coordinator]` closes it as `met`.
  - With no number, `braid queue` lists the open records for the PM's digest.
  - `conditionEnding` never ends a queued record by time.
  - `braid launch` of a worker, reviewer or researcher lifts the braid's queue (`src/commands/launch.ts`).
- **The lanes** (`src/board/model.ts`):
  - `runsNow` checks whether anything of the braid runs: its coordinator thread (a sprinter's too), an agent of an item, the PM's checker, or a PR (or planning PR) with checks pending.
  - `queueOf` gives the reason, first match winning: the PM's go (the record), the PM (an open request to the PM that `routeOf` hasn't escalated; a handover reads "PR #n handed to the PM"), another braid, or a timed wait still ahead.
  - In Progress becomes Queued only when T3 was read and nothing runs. Done, Held and To Do are never Queued, and a question to the user keeps Needs You, with the queued line under it.
  - An open PR alone no longer makes Working (rule 7).
- **Stall, nudge, reminder** (`model.ts` `waits`, `src/board/waits.ts`, `src/board/remind.ts`):
  - An open queued record holds off the stall and the nudge, whatever its until time.
  - Past the until time, the board sends the PM one `Gentle reminder:`, recorded as `reminded` with the reason `until passed`. The coordinator is never reminded.
- **Programmes** (`src/board/programme.ts`, `src/braids/plan.ts`):
  - Each programme counts `running`, `queued` and `onHold`, and the card reads "1/11 done · 3 running · 4 queued · 1 held".
  - A queued braid's plan row reads `queued`.
  - A Sprinters item can read `queued`.
  - The status line reads "No braid running · N queued".
- **CLI display:** `braid status` prints `⏳ queued · …` under the braid. `braid requests`, `braid ask` and the history name a queued record.
- **Web** (`web/src/App.tsx`):
  - A slate Queued lane and phone tab, sorted by until time.
  - The card line "⏳ queued · <reason> · since <age> · until MM-DD · passed", with the words.
  - The programme counts and the plan rows' queued line.
- **Demo data** (`src/board/demo.ts`): four made-up queued braids, 0031 to 0034 (three for the PM's go, one past its until time, one on the PM's live check).
- **Skills:**
  - `braid`: a coordinator under a PM runs `braid queue` when it waits for the PM's go, and `--lift` when the go comes only by message.
  - `braid-pm`: the go lifts the queue, the digest lists the queued braids and its summary adds `<n> queued`, and a passed until time is the PM's to act on.
  - `plan-format.md`: the digest example and the row note.
- **Docs:**
  - `docs/board.md`: the lane table and order, rule 7, a new "Queued" section with the two screenshots, the stall rule, reminders, timed waits, and the programme counts and rows.
  - `docs/cli.md`: the three `braid queue` forms.
  - `docs/braids-format.md`: the `queue` field and how older readers read it.
  - `docs/decisions.md`: D0145.1 (the user's verdict) and D0145.2.
  - `docs/roadmap.md`: one line.
  - Checked and unchanged: `README.md`. Its screenshots' alt text lists the six lanes of the time, and its images are not regenerated here.

The change is about 660 lines added in 35 files, against the brief's estimate of about 1,200 in 25.

### Tests changed on purpose

Each change follows a rule this story changed, and each carries a comment citing 0145.

- `test/board-no-false-stalls.test.ts:169`, `test/board-remind.test.ts:229, 255, 262`, `test/board-requests.test.ts:110`, `test/pm-requests.test.ts:140, 145`: a started braid with nothing running and a timed wait or a request to the PM now reads Queued, not Working.
- `test/pm-requests.test.ts:487`: a goal is Queued except under a programme forward.
- `test/board-projects.test.ts:120`, `test/board.test.ts:136`, `test/held-lane.test.ts:71`, `test/marks.test.ts:66–67`: the lane list and labels include Queued.
- `test/coordinate.test.ts:141`: "(Working)" is now "(To Do)", because an open PR alone no longer makes Working.
- `test/marks.test.ts:166`: the demo board's lanes list the four new queued sample braids.
- `test/t3.test.ts:241`: the demo has 34 braids, not 30, with the four queued sample braids. The gate's picked set dropped `t3.test.ts` as a T3-client test, but it also counts the demo data; CI caught it.

### New tests

- `test/queue.test.ts` (8 tests):
  - open, replace (a timed wait too) and list;
  - lift and the refusals;
  - an older reader's fixture (the old `isWait`/`remindable`), which shows no user need and no reminder;
  - the PM's eight cases as a table (made-up braids 0301 to 0308);
  - a queued braid keeps its other state, and the other reasons;
  - no stall and no nudge over hours queued;
  - past the until time: "passed" and one reminder to the PM, none on the next refresh;
  - programme counts across two projects, with a sprinter item.
- `test/launch.test.ts`: "a launch on a queued braid lifts its queue (0145)".

### Gate

The quick gate's picker suggested every test (`src/cli.ts` and `web/src/App.tsx` are shared or unclassified). I ran an explicit set of 86 files, and CI runs the full suite.
- **Kept:** every `board-*` test, the lanes, marks, held, queue, launch, coordinate, PM, programme, sprinter, requests, notify, pause, hold, done, start, wait, review, open, inbox and cli tests, plus `check-changed`, `decisions`, `long-turn`, `metrics-page` and `thread-check`. These read the model, the requests record, the demo data, the CLI dispatch or the docs.
- **Dropped:** trace, stats, usage, T3 client (`t3.test.ts` was a wrong drop: it counts the demo braids; fixed after CI), limits, gate, git, import, backlog, md, edit, lock, title, times, branches, facts, evidence, projects, readiness, lifecycle, github, pr-wait and merge-gate. None of them reads the files this change touches.

## Decisions

- The record is a request with `to: self` and an added `queue` field, not a new kind. Older readers then see a timed wait, which needs no user, has no reminder and doesn't stall the braid.
- The `pm` reason uses `routeOf`, so a request already escalated to the user isn't shown as "queued · the PM".
- A queued braid counts as queued in the programme, not as running, even when its coordinator thread is idle-but-present.
- Demo braids 0031 to 0034 come last, so existing sample codes and tests keep their numbers.

## Open

- An older board reads a queued record with an until time as a timed wait. It closes the record at that time and wakes the coordinator once. This only matters while boards of mixed versions run.
- 0117's case (postponed by the user) reads Held only once the PM records a hold. No new rule was added, as the brief says.

For later items: 0135/B adds the `pace` reason to `QueueReason` and `queueOf` (an open set) and its scheduler's queue to the same card line.

Needs the user: none

## Impact

- components:
  - The `braid` CLI: the new `braid queue`, the lift in `braid launch`, and the `braid status`, `braid requests` and `braid ask` displays.
  - The board: the Queued lane, the Working rule (the open PR rule), stall, nudge and reminder, programme counts, rows and Sprinters, and the demo.
  - The skills `braid` and `braid-pm`.
  - Searches for the readers:
    - `rg "laneOfStatus|LANES|URGENCY"`: model, marks, question-list and web; all updated.
    - `rg "isTimedWait|isWait|remindable|conditionEnding"`: requests, waits, remind, nudge and model; all handle `isQueued`.
    - `rg "\"In Progress\""` in `src/board`: programme `runs`, `plan` row states and `coordinate`; all updated.
- data: the `braid-requests` record gains an optional `queue` field on `to: self` records. Nothing is migrated, and existing records read as before.
- install: none beyond the new command in the package.
- upgrade:
  - Older braids read a queued record as a timed wait, with no user need and no reminder (pinned by the older-reader fixture in `test/queue.test.ts`).
  - An older board closes one at its until time. Older briefs and `.braid/` state need nothing new.
- docs: `docs/board.md`, `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0145.1, D0145.2) and `docs/roadmap.md`.
- client communication: running coordinators and PMs need the skill change (`braid queue` for the PM's go; the PM lifts it and lists the queued braids in its digest). The PM tells them after the merge into `main`.

## Verified

- The user's verdict is quoted in the log before any build commit: `Decided:` in `log-2026-12-07-command3.md`, committed in 00078ade, before 68235157.
- New and lane tests: `node --test test/queue.test.ts test/held-lane.test.ts test/board.test.ts …` reported 49 pass, 0 fail. The 30 other board, lane, marks and pause files gave 364 tests with 1 fail (the demo's lane list in `marks.test.ts`, updated on purpose), then `marks.test.ts` 19/19.
- `test/launch.test.ts`: 18/18, including the lift on launch.
- Demo board (`braid board --demo`, temporary HOME), desktop at 1800 px:
  - Working holds 2 (0013, 0028), and Queued holds 4: 0034 "queued · the PM · since 25m · “PR #22 handed to the PM”"; 0033 "PM's go · since 24h · until 12-07 · passed"; 0031 "until 12-08"; 0032 "until 12-12".
  - The programme card reads "1/11 done · 3 running · 4 queued · 1 held".
  - Screenshot: `docs/design/board-screenshots/122-queued-lane.png`.
- Phone (390 px): the lane tabs read "12 Needs you · 4 Review · 2 Working · 4 Queued · 4 Held · 2 To Do · 15 Done", and the Queued tab shows the four cards. Screenshot: `docs/design/board-screenshots/123-queued-phone.png`.
- Gate: `pwsh -File scripts/Verify.ps1 -Tests <86 files>` (the quick gate: docs-gate passed, build, then the tests) exit 0; tests 1023, pass 1023, fail 0, skipped 0, in 32 minutes. `npx tsc -p web/tsconfig.json --noEmit` exit 0.

## Assumed or not checked

- inferred: each new test in `test/queue.test.ts` and the launch test fails before the change, because `src/commands/queue.ts`, `isQueued`, `liftQueue` and the Queued lane don't exist there. They were not run against the old code.
- assumed: the user's real board with this branch installed, matched to `braid queue` and T3's running threads at the same minute. That needs the user's machine and an install from the branch, which a worker doesn't do. The demo board above shows the same paths on made-up data.
- assumed: a real coordinator or PM follows the new skill lines. The skills are text, checked only by the gate's skill lint.
