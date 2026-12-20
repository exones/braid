The board now shows a programme's hold as one switch. A held programme has one banner with Release. Queued is grouped by line, and the braids held on their own fold under each line, with no stubs. Starting or continuing one braid of a held programme asks how. With no filter, Queued, Held and Not started are grouped by project and programme, and Needs You and Working are sorted by urgency across projects. The page decides nothing about holds: each button sends one request that 0180/A's commands decide.

**What changed**

- **Queued** (`web/src/Lanes.tsx`): `linesOf` makes one section per line. Each section has a heading (`GroupHeading`), the fold of the braids held on their own (`HeldFold`) and its own drop zone. A held line's heading names its hold, and names a Working braid that joins at a place when its step ends. Lines that can start come above held lines. The fold opens to full titles and reasons, and its rows drag or move with ▲▼ inside their line (`stepInLine`, and `dropInQueued` with `from: "fold"`). A drop onto another line returns nothing. `lineStubs`, `withStubs` and `LineStub` are gone.
- **Groups** (`web/src/Groups.tsx`, new): one heading component and the headings rule by filter (`headsOf`). `groupsOf` orders the groups: projects in list order, programmes by name, no programme last. Folds are remembered in `braid-folded-groups`. `needsYouOrder` and `workingOrder` sort by urgency. Not started and Held use the groups too.
- **The switch on the page** (`web/src/Hold.tsx`):
  - `ProgrammeBanners` shows one banner with Release per held programme. Its dialog lists what goes on, what stays held and who is told (`releaseRows`).
  - `ContinueChoices` and `ContinueButton` are the "continue how?" question: Only <n> sends `{ braid, only: true }`, Release <slug>, <n> first sends `{ programme, first }`, and Cancel sends nothing.
  - `SwitchMarks` shows "Stopping for the hold", "you can answer now" and "Running despite the hold".
  - Times are in 24-hour form.
- **Hold all** (`web/src/HoldAll.tsx`): the banner reads as one switch ("⏸ Hold all since … by … · “words” · a of b threads held, n still stopping"). Go all says, by programme, what goes on and what stays held (`goAllRows`).
- **App** (`web/src/App.tsx`):
  - The group and lines contexts are provided.
  - The cards gain the "New · added …, after the hold" and "stopped for the hold at …" lines.
  - On a braid under a programme hold, Start…/Continue… replace Go.
  - A Held card under a programme hold notes "Its own hold: it stays when … is released".
- **Data** (`src/board/model.ts`): `heldWith.holding` (the switch's delivery count, so "2 of 3 threads answered") and `stepSince` (the oldest running turn of a Working braid's threads, for Working's order).
- **Demo** (`src/board/demo.ts`): working-product is held with a plan line and 0034 runs despite it. 0038 is held on its own by the PM, so the fold shows.
- **Docs**:
  - board.md: Lanes table, Queued "Lines", "Held braids of a line" in place of "Stubs in Queued", drag and drop, Hold and Go (banner, marks, continue how?), Hold all, Several projects (headings and order). Screenshots 100 and 101 were replaced; 174 and 175 are new.
  - decisions.md: D0180.7 to D0180.10, the last being the accepted limit of a release reverted by hand. D0162.2, D0162.4, D0170.1 and D0171.6 are changed, and their former rows are in decisions-history.md with the log line.
  - README and roadmap: one sentence each.
- **Skill**: braid-pm SKILL.md and references/plan-format.md, below.
- **Tests**: new `test/board-switch-ui.test.ts` (10 tests). In `test/board-held-ui.test.ts` the stub test is removed with the stubs. `test/held-lane.test.ts` now expects 0038 to read "the PM" (an own hold names no programme).

**The skill diff** (braid-pm; SKILL.md is still 170 lines, so the agreed limit of about two lines more holds)

| Sentence (SKILL.md unless named) | Change | Reason |
| --- | --- | --- |
| Front matter, "Keep it true at every commit: … `limit`, `hold` ("Hold"), `next` …" | `hold` taken out of the fields the PM keeps true | The PM no longer writes the `hold:` line (0180/A: only the commands do) |
| "Its `queue:` (the line) is written only by …, never by hand." | adds "and its `hold:` only by `braid hold --programme` and `braid release --programme` (or the board's Hold and Release, "Hold")" | Says who writes the plan's `hold:` line |
| Hold: "`braid hold --programme <slug> "<words>"` …; the board tells the threads, the braids show Held, take no slot, and you start, take and merge nothing …" | the programme hold is named as one switch over every open braid, later ones too; "the braids show Held, take no slot" becomes "A braid held on its own shows Held and takes no slot; under a programme's hold or Hold all the lanes stay." | Under the switch, braids no longer move to Held (D0180.2) |
| Hold: "A programme with no open braid is held in the plan's `hold` instead." | removed | Every programme hold is now the plan's line, written by the command |
| Hold: "Go: `braid release <number>`, `--programme <slug>` or `--all` (the holds Hold all made) …" | `--programme <slug>` "(it ends the switch, and a braid's own hold stays)", `--all` "(Hold all)" | What a programme's release does now |
| Hold, new sentence | "Told "continue <n>" under a held programme, ask the user "only <n>" (`braid release <n> --only`) or "release, <n> first" (`braid release --programme <slug> --first <n>`) unless their words settle it." | The agreed line |
| plan-format.md, `hold` | was "empty, or `<ISO time> <the user's words>` for a held programme with no open braid"; now the line while the programme is held, holding every open braid, written only by `braid hold --programme` and cleared by `braid release --programme` (or the board), never by hand | Who writes the line, and what it holds |

**Differences from the mockups** are listed in `run/mockup-comparison.md`. Two of them are open questions (below). The first Completion box stays unticked until they are answered.

**Docs checked**

- Updated: README.md, docs/board.md, docs/decisions.md, docs/decisions-history.md, docs/roadmap.md.
- Unchanged, because 0180/A already made them true and this item changes nothing they say: docs/cli.md (Pauses, `braid queue`), docs/braids-format.md (Holds, Pauses), docs/getting-started.md, docs/autonomy.md, docs/development.md, docs/npm-distribution.md, and the CLI's help text.
- The commands the docs quote (`braid hold --programme`, `braid release <n>`, `--only`, `braid queue --take`, `braid release --programme --first`, `braid queue --programme`) were run on a scratch repository (`run/doc-commands.ts`, output in `run/doc-commands.txt`).
- `rg -i "stubs?\b"` and `rg -i "one record per (open )?braid"` over README, docs, src, web/src and .agents/skills. Each remaining match:
  - roadmap.md:44: braid 0170's record of what it built.
  - roadmap.md:29, board.md:70, decisions.md:237 and decisions.md:249: say there are no stubs.
  - decisions-history.md:23: D0170.1's former row. decisions-history.md:84: the log line.
  - web/src/Lanes.tsx:498: a comment saying no stub is drawn.
  - src/commands/board.ts:1454: test stubs, another meaning.
  - D86 (decisions.md:82 and its history rows) and D0086.6: limit pauses and the limit record, still one record per braid.
  - D0086.1 (decisions.md:138, already marked by 0180/A) and cli.md:214: name the records from before 0180, which is still true.
  - braids-format.md:261 and :351, and src/braids/pauses.ts and holds.ts: a braid's own records and limit pauses, still one per braid.

For later items: the page could show "next in line" beside the first card of a free line, as the mockups draw it. A Needs You braid of a held line could be named in the line's heading the way a Working one is, so its gap in the numbers is explained.

Needs the user: `design`: Should a Queued card of a line that can start get a plain **Start**, as the approved mockups draw on every such card? Today Queued cards have none (the PM's auto-advance starts them), and the brief's Change list doesn't name one, so it isn't built. A: add Start to free lines' Queued cards (a later item, since it is a new action); B: leave it, and the mockups drew more than asked.

## Impact

- components: the board's page (Queued, Held, Not started, Needs You, Working, the banners, the continue question, Hold all and Go all) and `src/board/model.ts` (`heldWith.holding` and `stepSince`, optional new fields; `rg "heldWith|stepSince" src web test` shows only the page and the tests reading them). `lineStubs`/`withStubs` are removed; `rg "lineStubs|withStubs"` finds no other readers. The demo data changed: 0038's hold record no longer names a programme, and working-product is held. `rg "demoShown|demo\.js" test` lists the tests that read it, and they ran in the gate; only held-lane.test.ts needed a change.
- data: none. The page writes nothing new: the `go` bodies (`only`, `first`, `programme`) are 0180/A's.
- docs: board.md (Queued lines and the fold, no stubs, the banner, marks, continue how?, Hold all, headings and order; screenshots 100 and 101 replaced, 174 and 175 new), decisions.md (D0180.7 to D0180.10, and D0162.2, D0162.4, D0170.1 and D0171.6 changed), decisions-history.md, README, roadmap.
- client communication: the braid-pm skill changed (the "continue <n>" question, and who writes `hold:`). Running PMs should hear of it after the merge into main.

## Verified

- Queued has one heading and one number 1 per line, the held line comes below the free one, its heading names its hold and who joins, the fold names the places, and there are no stubs: `test/board-switch-ui.test.ts`, "Queued: one heading and one number 1 per line…".
- The fold opens to full titles and reasons with no `truncate`, its rows are draggable, and ▲▼ are labelled and move a held braid within the whole line: "Queued: the braids held on their own open to full titles…".
- A held braid dragged from the fold lands at its place and stays held. Cards moved around held braids leave them at their places. A drop onto another line, or onto the same programme name in another project, gives nothing: "Queued: a held braid dragged in front of 0320…".
- Headings for no filter, one project and one programme, with two projects of two programmes each and the same programme name in both, in Not started and Held: "no filter: Not started and Held have one foldable heading…".
- Needs You and Working order: "no filter: Needs You and Working stay mixed…".
- Only, Release … first and Cancel send `{ braid, only }`, `{ programme, first }` and nothing: "continue how?: Only sends…". The question is asked only under a programme's own hold, and Queue on a Planned card of a held line asks nothing: "continue how? is asked only…".
- Labels and roles on a phone: "on a phone every new action is an icon…".
- Keyboard and screen reader in the browser: Enter opens the dialog with focus inside, title and description; Escape returns focus to the button; Enter opens the fold, whose `aria-controls` names the labelled list: `run/keyboard-check.md`.
- Release and Go all rows: "Release and Go all say what goes on…". Marks: "the marks: stopping for the hold…".
- The demo board at desktop (2200 and 1280 wide), one project, and phone width, beside the mockups: `run/*.png`, `run/mockup-comparison.md`.
- The docs' commands on a scratch repository: `run/doc-commands.txt`. `release 0013` refuses and names both ways. `--only` lets 0013 run and takes it out of the line. `--take` gives nothing of the held line. `--programme demo --first 0014` releases with 0014 at place 1. Its exit 1 there comes from the made-up PM thread that T3 doesn't know (log, Found).
- The worker gate: `npm run verify -- -Tests <21 files>`, exit 0 in 350 s. Docs gate passed, typecheck and build passed, tests 276, pass 276, fail 0. The picker said "every test" (the web files are unclassified), so the set is mine:
  - the web tests (board-switch-ui, board-held-ui, board-card-chip, board-copy, board-questions, board, md);
  - the tests that read the demo or the hold model (held-lane, marks, pauses, lanes, board-t3-requests, board-acknowledge-dismiss, board-limits, board-start, board-line, programme-switch, holds, programmes, board-projects);
  - facts (reads the skills).
  The first run failed one test (held-lane, 0038's "the PM of working-product"), which the demo change explains; it was fixed and the run repeated.

## Assumed or not checked

- not checked: the full test suite. CI runs it; the other model readers get only new optional fields.
- not checked: drag and drop with a real pointer. The drop logic is tested through `dropInQueued` and `stepInLine`, but no drag was made in the browser.
- inferred: Working's order uses the oldest running T3 turn of the braid's threads as its step's start. With T3 unread, Working falls back to the given order.
