# 0162/D (Board states: six lanes, the waits badge, plan rows) report

## What changed and why

- The board derives six lanes: Needs You (`Waiting`, a review need included, `In Review` removed), Working (`In Progress`), Queued (the plan file's `queue:` line, numbered by place), Held (`heldFrom`: Queued, In Progress or To Do; a coordinator-provider limit holds the line too), Not started (`To Do`, with `section` Planned or Backlog) and Done (`dropped` marked). Details: [docs/board.md](../../../docs/board.md#lanes), decision D0162.4.
- The 0145 "Queued" wait is now `waitsOn`, a badge on a Working card (`⏳ waits on …`).
- Plan rows read `backlog, planned, queued, running, held, done, dropped`; `waiting on user`, `ready to merge` and `stopped` read as decided; `braid check --plan` notes them.
- `braid status` (`laneWords`), programme counts (a new `waiting` count, sprinter state `waiting`), push text and the Needs You count follow. A dropped strand isn't counted in a card's progress.
- Leftovers n6ai (stall wording "working now") and kmi7 (a user question stops the stall) fixed and taken into 0162.
- The demo has a card in every lane and section, a line of three, a waits badge, a held Queued braid and a dropped one.
- `web/src/App.tsx`: compile fixes and the new names only; the look is 0162/E.

## Validation

- Review round: a Dropped strand no longer counts as started (`braidLane`, `heldFromOf`); new test in `states.test.ts`; gate on the touched tests re-run.
- Gate: `npm run verify -- -Tests <79 candidate files + test/states.test.ts>`: docs gate, typecheck, build, 1011 tests, 0 fail, 4 min 49 s.
- New `test/states.test.ts` (8 tests: each transition, queue/unqueue, start/question/handover/answer, merge/drop, dropped strand, hold/limit/release, a today's-format 0145 record read as the badge, one test per reader on a held Queued braid). New kmi7/n6ai test in `programmes.test.ts`; the kmi7 test fails without the fix.
- Updated: the 0145 tests in `queue.test.ts` (now the badge) and about 30 other tests for lane names.
- The picker said "every test" (`src/cli.ts` and `web/src/App.tsx` are shared). I ran an explicit set instead: the 79 tests reaching the changed modules, plus `states.test.ts`. CI runs the rest. Not added: Pester suites.

## Docs

- Updated: `docs/board.md` (lanes, rules, the Queued and waits-badge sections, programmes, phone, demo), `docs/braids-format.md` (row states, `braid status`, `braid board`), `docs/decisions.md` (D0162.4), `docs/getting-started.md` (one word).
- Unchanged: `docs/cli.md` (no command or flag changed), `README.md` (its screenshot alt text still describes the older image; the new screenshots come with 0162/E).

## Overlap with braid 0166 (Questions panel)

- `src/board/question-list.ts`: only `laneCards`' generic constraint and its Queued sort key changed (`queue.place` instead of `queued.until`). No export is renamed or reshaped; `RANKS`, `rankQuestions` and `needsYouCount` keep their shape, but `needsYouCount` now counts review cards, since they are Needs You cards.
- `src/board/questions.ts` (the `Question` shape) and `src/board/filter.ts`: not changed.

## Impact

- components: the board model, `braid status`, programme counts and stalls, push text, the demo, the board page's names (`web/src/App.tsx`).
- data: no stored format changes; plan files may still carry the older row words (read as decided).
- upgrade: older plans, the queued records and push keys keep working (the review key stays `In Review`).
- docs: `docs/board.md`, `docs/braids-format.md`, `docs/decisions.md`.
- client communication: skills still say To Review, Queued and the old row words (0162/F); a Needs You count in a phone or push now includes reviews.

## Verified

- Gate: 1011 tests pass, 0 fail, docs gate, typecheck and build clean: the gate output in the artifacts folder (4 min 49 s).
- Lane transitions, badge, plan rows, programme stall and each reader: `test/states.test.ts`, `test/queue.test.ts`, `test/programmes.test.ts`, `test/programme-close.test.ts`.
- The kmi7 test fails with `|| theirs.length > 0` removed from the build (log "Found", 2026-12-15).
- Demo lanes with place numbers, sections, the dropped mark and the badge: a probe of `demoBoard` printing every card's lane.

## Assumed or not checked

- assumed: the web page renders the new lanes correctly. It type-checks; I didn't open it (0162/E restyles it).
- not checked: the full suite and the Pester suites (CI).
- inferred: other repositories' plan files hold only old row words that read as decided.

For later items: 0162/E: split Not started into Planned and Backlog sections, a Done filter, a Held tooltip for the live board, `holdOnCard` for Queued, the web strings `p.queued`/`waiting`, `demoPlans` row words, the README image; 0162/E also: `web/src/App.tsx` offers Start only for Not started while `startOf` allows Queued. 0162/F: skills, `plan-format.md` row words (line 30) and `scripts/make-braid-fixture.mjs` words.
Needs the user: none
