# Report: 0128 The Questions panel shows newest first

## What changed

Open requests are listed newest first by when they reached the user (`since`), in every list the brief names:
- `src/board/question-list.ts`: inside each rank group the newest comes first (rank, then "blocks more" in "Blocks several items", then newest, then handle); `nextAfter` follows the shown order unchanged.
- `src/board/model.ts`: a card's `asks` list is sorted newest first, so the box shows the newest question, "+N more" the others, and the lane need text is the newest question's. A handover's place is unchanged (`headline`, `questionsIn`).
- `src/board/programme.ts` (a programme's own requests), `src/board/demo.ts` (the demo's open list), `web/src/App.tsx` (`asked`, the programmes panel's Needs you order, the details banner now says "newest" and shows the newest).
- Comments and docs that meant these lists say newest first. `src/board/t3.ts` is untouched.

The headline is now the newest question whoever asked, so the PM's own ask can head a card when it is the newest (the demo's 0004/B now shows the PM's "install the runner" ask).

## Docs

- `docs/board.md`: six lines (rule 3 of Requests, the PM's own requests, Programmes Needs you "newest first … Newest first, across projects", "The order … newest first inside each group", the card shows the **newest**, a programme's requests).
- `docs/decisions.md`: new D0128.1; D118 ("Newest first within a group (D0128.1)") and D124 ("the newest open question (D0128.1)") corrected in place.
- `docs/decisions-history.md`: the former rows of D118 and D124 under "Former wording" (changed by D0128.1), and the dated log line.

## Verified

- Tests: `npm run verify -- -Tests <47 files>` (all `test/board-*.test.ts` that load the board modules, `programmes`, `marks`, `pm-asks`, `notify-rule`, `t3`, and other importers of model, questions, programme, combined, demo and marks). First run after the change: 589 pass, 1 fail (my new assertion's expectation); then the single file `test/board-several-requests.test.ts` passed 8/8. Before I updated them, 9 tests that pinned oldest first failed, which shows the order changed. Output in the scratch folder `~/.braid/artifacts/agento/0128/`.
- New or changed assertions: `test/board-questions.test.ts` (ranks and newest first inside a rank), `board-several-requests.test.ts` (card shows the newest, `asks` order, a programme's three requests and the panel), `board-acknowledge-dismiss.test.ts`, `programmes.test.ts`, `pm-asks.test.ts`, `marks.test.ts`, `notify-rule.test.ts`, `t3.test.ts` (demo reasons now include the PM's `action`).
- Live check: `braid board --demo --no-open --port 17828` (a free test port; the demo holds sample data, nothing real is read). The Questions panel, group "Stops a braid or programme", lists 5 min, 9 min, 12 min. Screenshot: `C:\Users\exon\.braid\artifacts\agento\0128\questions-newest-first.png`. The tab is closed and the board stopped.
- The docs gate and typecheck/build ran as part of `verify` (passed; the run only failed on the test above).

## Assumed or not checked

- assumed: the picker suggested every test (`web/src/App.tsx` is unclassified), so I chose the set above by importers of the changed modules; I dropped everything else (CI runs the full suite). `braid check` was not run separately.
- not checked: the web unit of `programmeOrder` and the details banner by test (no web tests exist); inferred from the code and the live panel.

## Impact

- `rankQuestions`/`splitQuestions` (Questions panel, rail, `nextAfter`): order inside a group flips; nothing else.
- Card `asks`/`need`/`headline`: the shown question and `need.code` change when several are open; pushes (`message.pushesOf`) key by request code, unchanged.
- Programme `asks`/`forwards`/panel order and the demo's `open` list: order flips.
- `src/board/t3.ts`: not touched.

For later items: none.
Needs the user: none.
