# 0171/A: The line holds started braids

## What changed

- **The plan's line** (`src/braids/plan.ts`): a `queue:` item is `<braid> [<time>]` or `P<n> [<time>]`. `QueueEntry.braid` is the row's braid for a row item (null while the row has none) and `QueueEntry.row` keeps the id it was written as, so a place holds with no rewrite once the row names a braid. A row and its braid are one entry for the duplicate check. `queueRefusal` says which statuses may stand in the line: Planned and Working; a row item's braid may also be Backlog (being planned); Done and Dropped never.
- **The lane** (`src/board/model.ts`): `queuedLane` reads Queued for a Planned braid in the line, as before, and now also for a started one while nothing of it runs (`runsNow`; T3 unread counts as running). While something runs, the card stays Working with the new waits reason `line` ("back to the line after this step"), decided in `waitsOnOf`. `queueSlotOf` also gives a slot to a started braid whose `--for pm` record dates from before 0171 (`outside: true`, after the numbered places, oldest first) and the row id of a row item. `progressOf` gives "started n/m" ("started" for a story; dropped strands not counted). `heldFromOf` sends a held braid that is in the line back to its place.
- **Readers of the line that follow it** (after the review of #600): a braid in the line, started or not, is never stalled or nudged: the stall clocks of the braid, its coordinator and its strands (`derive`'s and the braid's `holds` in `src/board/model.ts`) hold off while `queueSlotOf` gives it a slot. Start is off on a started Queued card (`startOf`: "it has started and waits in the line for the PM's continue"), so no second coordinator is launched; a Planned Queued card keeps Start.
- **Slots** (`src/board/programme.ts`): `runs` (the programme's "N running", read by the queue wake's free-slot test) counts a Working card with any waits badge and never counts a Queued or Held one. `waiting` leaves out the `line` badge. A programme row with no braid that is in the line carries its slot (`queue.row`), so 0171/B can draw it.
- **The CLI** (`src/commands/queue.ts`, `waitfor.ts`, `launch.ts`, `coordinate.ts`, `src/cli.ts`):
  - `braid queue <n>|P<row>` takes a Planned or started braid, or a row with no braid. `--order`, `unqueue` and the duplicate checks take either id, and `braid queue` lists `P5 · not planned yet`.
  - `--take` skips a row that is not yet Planned ("plan it first"). On stderr it says `start` or `continue (started n/m)` and gives the message for the coordinator; stdout stays the number alone. After the numbered line it takes the braids of old-shape records and lifts each record (by the PM).
  - `braid wait <n> --for pm [--at k]` writes the line with a `(by the coordinator)` commit and no record. It is refused outside a programme, naming `--until` and `braid ask --to pm`, and refused with `--until`.
  - A worker launch on a started braid in a line is refused (exit 2). Reviewer and researcher launches leave the line alone.
  - `--order` and the board's order move (`reorder`, `src/board/lane-moves.ts`) take the line's items as written, row ids included. A braid waiting outside the line (an old record) may be named and is left out; a name in no line is refused. The CLI must name every item; the board sends only the cards it shows, so a row item with no braid keeps its place there.
  - `braid check --plan` accepts started braids and row items.
  - `braid status` shows `Queued (#2 of 3 · started 1/3)` and `↩ back to the line after this step`.
- **Upgrade**: old open `--for pm` records are read and never rewritten. In a running programme their braid reads Queued, "not in the line". `--lift` and a launch still lift them, `braid wait` lists them, and `--take` takes them.

## Why

These are the user's binding words and planning decisions 1 to 7 and 10 of braid 0171. Working holds only busy braids. A braid waiting for its turn, new or started, sits in the one line and takes no slot. A real wait takes a slot.

## Validation

- New `test/line.test.ts` (8 tests): the lane, slots, `braid queue` of a started braid, `braid wait --for pm`, `--take`, row items and `braid check --plan`. All 8 fail on an origin/main build and pass here.
- New launch test: a worker launch on a started braid in the line is refused, and a reviewer launch leaves the line's commit count unchanged.
- Tests that pinned the old shape were updated to the decided behaviour:
  - `queue.test.ts` (the PM's eight cases: the four old records now read Queued, not in the line, oldest first; counts `[3, 4, 1, 1]`);
  - `states.test.ts` (a started braid still listed reads Queued);
  - `plan-queue.test.ts` (the old `braid queue … --for pm` form writes the line; `check --plan` accepts a started braid);
  - `hold-record.test.ts`, `requests-wait-answer.test.ts`, `launch.test.ts` (these write old records in the pre-0171 shape directly).
- Review round (#600 at 79de2b77): three new tests in `test/line.test.ts` (the stall, Start, the reorder), each failing on the code before the fix and passing after it; `board-lane-moves.test.ts`'s refusal now expects the clearer "0004 is in no line of pm/demo: its line is 0003; nothing changed".
- The gate: the docs gate, typecheck and build, then the picker's choice run explicitly. The picker suggested every test (`src/cli.ts` is shared). I ran the 69 test files that load the changed modules (board model, programme, queue wake, plans, queue, wait, launch and coordinate commands) or spawn `check --plan`, plus `cli.test.ts` for the help text, and left out the rest as not reaching the change; CI runs the full suite. Result: 917 tests, 917 pass, in 571 s. After the review fixes I reran the 56 test files that name the changed modules: 713 tests, 712 pass; the one failure was the lane-moves refusal wording above, and that file passes (5/5) since its update.

## Docs

- Updated: `docs/cli.md` (queue, unqueue, order, take, the old forms, `braid wait --for pm` and `--lift`); `docs/board.md` (lane rules 7 and 9, the Queued section, the waits badge `line` reason, "N running"); `docs/braids-format.md` (row items in `queue:`, what an older reader does); `docs/decisions.md` (D0171.1 to D0171.4, naming the change to D0162.4 and D0145.2); the CLI help for `queue` and `wait` (`src/cli.ts`).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none of them describes the line or the waits).
- Left for 0171/D: the former wording of D0162.4 and D0145.2 in the decision history. The decision rows here name what they change.

## Open

- The board page draws the `line` badge with today's badge component ("⏳ waits on the line · back to the line after this step"). Its own look, the started Queued card and the row card are 0171/B.
- A coordinator joining the line (`(by the coordinator)`) still wakes the PM through the queue wake when a slot is free (logged as Decided). The coordinator's own message is 0171/B.

For later items: 0171/B can read `queue.outside`, `queue.row`, `progressOf` and `waitsOn.reason === "line"` for its cards. 0135's `braid pace room` should read slots as `runs` now counts them (D0171.2).

Needs the user: none

## Impact

- components: the `braid` CLI (`queue`, `unqueue`, `wait --for pm`, `launch --role worker`, `check --plan`, `status`) and the board's lanes and programme counts (Queued now holds started braids; "running" counts waits; the queue wake's free slot follows). Searched with `rg "\.queue\b|QueueEntry|queueSlotOf|waitsOnOf|runsNow|BY_PM|unqueueOnStart"`; hits: `src/board/{model,programme,queuewake,question-list}.ts`, `src/commands/{queue,launch,coordinate}.ts`, `src/cli.ts`, `web/src/App.tsx` (reads `waitsOn` and `queue`, unchanged). Readers of the lane and the line that change with it: the stall clocks (`derive`'s and the braid's `holds`, which now read `queueSlotOf`), Start (`startOf`, off on a started Queued card) and the reorder (`reorder` in `src/commands/queue.ts`, called by `--order` and by the board's order move in `src/board/lane-moves.ts`).
- data: the plan file's `queue:` may list a started braid and `P<n>` row items (the format is otherwise kept). Old `--for pm` records on `braid-requests` are read and lifted as before and never rewritten. Nothing new is written to `braid-requests`.
- upgrade: a `braid` older than 0171 reads a started braid in the line as Working, and its `check --plan` refuses it. It can't read a plan with a row item: its board shows the programme "plan unreadable" and its `check --plan` fails. Boards and commands on one machine upgrade together.
- docs: cli.md, board.md, braids-format.md, decisions.md and the CLI help, as listed above.
- client communication: running PMs read `--take`'s new stderr (start/continue) after the skills change (0171/C); stdout is unchanged.

## Verified

- A started braid in the line reads Queued with its place and progress, and Working with the `line` badge while its worker, a review or pending checks run: `test/line.test.ts` "a started braid in the line reads Queued…"; it fails on origin/main (`progressOf is not a function`) and passes here.
- Slots count Working braids, waits included, and never Queued or Held ones: `test/line.test.ts` "slots: …" `[running, waiting, queued, onHold] = [4, 3, 1, 1]`. It fails on origin/main, where the Queued started braid reads In Progress.
- `braid wait --for pm` writes the line with a `(by the coordinator)` commit and no record, and is refused outside a programme: `test/line.test.ts` "braid wait --for pm puts the braid in the line…".
- `--take` says start or continue, and takes an old-shape record's braid after the line, lifting its record: `test/line.test.ts` "braid queue --take names start or continue…".
- A worker launch on a started braid in the line is refused, and a reviewer launch leaves the line's commits unchanged: `test/launch.test.ts` "a worker launch on a started braid in its programme's line is refused…".
- `braid check --plan` accepts a started braid and a row item, and refuses a Done braid and an unknown row: `test/line.test.ts` and `test/plan-queue.test.ts`.
- A row with no braid holds its place, resolves to its braid, is one entry with it, and is taken only once Planned: `test/line.test.ts` "a row with no braid is queued by its id…" and "a row with no braid holds a place…".
- A braid in the line, started or not, gets no stall clock and no nudge, takes no slot, and out of the line the same braid stalls: `test/line.test.ts` "a braid in the line, started or not, is never stalled or nudged…". Before the fix 0401 read `Waiting`, `stalled`.
- Start is off on a started Queued card and on for a Planned one: `test/line.test.ts` "Start is not offered on a started braid in the line…". Before the fix the started card's reason was null (Start offered).
- `--order` takes `4,P5,3`, leaves out an old-record braid it names, refuses a list missing an item or naming a braid in no line, and the board's order of `0004, 0003, 0001` keeps P5 at place 2: `test/line.test.ts` "reordering accepts the line's items as written…". Before the fix it failed with "the line of pm/demo is 0004, P5, 0003: --order names each of them once".
- What `braid` at origin/main (a09abba7) does with such plans, run rather than inferred: the log's `Measured:` entry of 2026-12-16 and `run/older-reader.mjs`. Output: a started braid in `queue:` parses, the board shows `lane In Progress`, `programme running 1, queued 0`, and `check --plan` exits 2 ("braid 0001 is Working, not Planned"). A row item gives `line 11: a queue item is "<braid number> [<ISO time it was queued>]"; got: P2`, `readPlansSync` returns `error` set and `plan: null` (the board's "plan unreadable"), and `check --plan` exits 2.
- The gate: `npm run typecheck` exit 0, `npm run build` exit 0, `scripts/Test-Node.ps1` on 69 named files: `tests 917, pass 917, fail 0` (571 s). The docs gate passes (`docs-gate: passed … text=2665`) with main's copy of the 0168 file (main has since been merged in). After the review fixes: typecheck and build exit 0, 56 named files `tests 713, pass 712, fail 1` (the refusal wording, then `board-lane-moves.test.ts` 5/5 after its update).

## Assumed or not checked

- assumed: the board page renders the `line` badge acceptably with the existing badge component until 0171/B. Not looked at in a browser.
- inferred: the demo board is unchanged. A script over `demoShown` lists the same waits cards (0031 to 0034) on both builds, but I didn't check whether the demo's plans put them in a running programme.
