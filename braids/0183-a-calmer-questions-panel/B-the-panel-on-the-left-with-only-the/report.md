# 0183/B: The panel on the left, with only the questions that are active

## What changed

Built to 0183/A's approved mockups and its "Decided by the user" values.

- **The panel is left of the lanes**, between the programmes panel and the lanes. It opens at 480 px; its right edge is a handle (`role="separator"`): drag it, or focus it and use ←/→ (16 px), Shift (64 px), Home (360), End (the largest that fits), double-click or Enter (480). The width is kept in the browser (`braid-questions-width`) and comes back after a reload. It never goes below 360 or above 720 px, and never leaves a lane under 160 px (a folded lane is a 48 px strip): a window too narrow scrolls the lanes sideways. Below 520 px of panel width a row takes two lines. No reset button. The widths are one pure module, `src/board/widths.ts`, which the page and the tests share.
- **Both side panels open when they fit**: the programmes panel (320), the Questions panel at 360 and the lanes at their minimum (from 1602 px with every lane open). This replaces the fixed 1600 px rule.
- **Not active** (parent decisions 8, 9 and 18): a question whose braid is held, queued or (a PM or programme question) not started, or a held programme's own question (or one about a plan row with no braid yet), is folded into a Not active group with its reason ("Held by its programme working-product", "Queued: place 1 of 1 in working-product", …). It is out of every count (header, rail, phone tab, programme chips) and sends no push. It comes back, and pushes once, when the braid runs. Plans, `--before-start` questions, a coordinator's question on a braid it is still planning, T3 approvals, unknown braids and braids paused for a usage limit (also when they are in their programme's line) stay active. A braid card keeps its lane and its chip (`❓ 1 · not active`). A click on the chip opens the panel filtered to the braid, with the group open.
- **`braid ask pm/<slug> --about <braid>|<strand>|<row>`** and **`--before-start`** are stored on the request record, as fields of its `opened` event (`about`, `beforeStart`). An older braid rewriting the file keeps every event whole, so they survive it. A row is resolved to its braid at each read. The about sets the row's code (`0004/B`, `P5`, `PM`), its "PM · about …" line, the Braid filter, the owner group, the badge and Not active. Nothing is read from the text. Without `--about`, `braid ask` says the request is the programme's own. If the text names exactly one braid or row, it also says how to ask again with `--about`. Wrong values are refused before anything opens. `braid requests` lists `about X` and `before start`.
- **True badges** (parent decision 10):
  - `stops braid` when the braid has started, no agent of it works and everything it still has to do waits on the question;
  - `can't start` for a plan or a `--before-start` question on a braid not started;
  - `stops programme` for a programme's own question when no braid of it runs and none in its line can start.
  - There is no badge on an FYI, a T3 approval or a Not active question.

  The urgency rank "Stops a braid or programme" now follows the badge.
- **Leftovers fixed:**
  - gxg6: an escalated FYI ranks as escalated.
  - 0v6n: who asked is a field (`asker`), never read from the text.
  - d1u8: after an answer, the next question comes only from what shows, so folded groups and a folded Not active group are skipped.
  - zlyc: a `?qbraid=` or `?qproject=` of a project the board doesn't show is dropped.
  - t9k6: the widths come from `widths.ts`.
- **Demo data** shows every new state without copying the three 0ina slips:
  - api gets braid 0006 (Usage export, queued) and programme questions about 0001/B, 0002, P5, P3 and 0003 (before start), plus one of its own;
  - docs-site has a programme question that truly stops its programme;
  - no held programme reads "stops programme", and the counts come from the data.

## Why

The panel on the right was 624 px fixed and crowded the lanes to 92 to 167 px. Its list and counts mixed in questions nobody can act on now, and its badges said "stops" for nearly everything. This is the 0183 braid's decisions 6 to 10, 17 and 18.

## Width table (proof of the first Completion box)

Demo board, headless Chrome over its DevTools port, five lanes open, `localStorage` cleared then set to the state's width (script kept outside the repository). Panel and one lane in px; "scroll" means the lanes scroll sideways.

This branch:

| Window | Left panel | Panel smallest / lane | first / lane | largest / lane |
| --- | --- | --- | --- | --- |
| 1280 | rail 56 | 360 / 160, scroll | 360 / 160, scroll | 360 / 160, scroll |
| 1400 | rail 56 | 360 / 172 | 422 / 160 | 422 / 160 |
| 1600 | rail 56 | 360 / 212 | 480 / 188 | 622 / 160 |
| 1920 | programmes 320 | 360 / 223 | 480 / 199 | 678 / 160 |

`main` (202ee729), where the panel is fixed and right of the lanes:

| Window | Left panel | Panel | Lane |
| --- | --- | --- | --- |
| 1280 | rail 56 | 624 | 92 |
| 1400 | rail 56 | 624 | 116 |
| 1600 | programmes 320 | 624 | 103 |
| 1920 | programmes 320 | 624 | 167 |

![1400 px, this branch: panel 422, rows in two lines, lanes 160](screenshots/1400-this-branch.png)
![1400 px, main: panel 624 right, lanes 116](screenshots/1400-main.png)
![1920 px, this branch](screenshots/1920-this-branch.png)
![1920 px, main](screenshots/1920-main.png)

The edge, driven in the same browser at 1920 px (programmes open, largest 678):

| Step | Width |
| --- | --- |
| load | 480 |
| ← / Shift+← / → | 464 / 400 / 416 |
| Home, then ← | 360, 360 |
| End, then → | 678, 678 |
| Enter | 480 |
| drag +100 / far left / far right | 580 / 360 / 678 |
| double-click | 480 |
| drag +80, then reload | 560, 560 |
| same stored 560 at a 1400 window | 422 (cut to fit) |

## Browser checks on the demo board

- Not active unfolded at a 400 px panel: rows in two lines, each with its reason; the header counts 19 active.

  ![Panel at 400 px, Not active open](screenshots/panel-400-two-lines-not-active.png)
- The api 0006 card's chip reads `❓ 1 · not active`. A click gives `?qbraid=api/0006`, opens Not active by itself and shows soft-drum-6a7h, "Queued: place 1 of 1 in working-product".

  ![The chip of a braid whose questions are all Not active](screenshots/chip-not-active.png)
- zlyc: `?projects=demo&qproject=api&qbraid=api/0006` shows 8 requests with no "No open request" line, and the Braid chip carries no value.

  ![A filter of a project not shown](screenshots/zlyc-filter-of-a-project-not-shown.png)
- d1u8: grouped by urgency with "Waits for your approval in T3" and "Stops a braid or programme" folded, the visible order is q-d026, q-f004, … I answered q-d026 ("sent"). The demo writes nothing, so a search left it out to stand for its leaving the list. The question that opened next was q-f004, the next visible one, not one from a folded group.

  ![The next question after an answer](screenshots/d1u8-next-after-answer.png)

## Docs

- `docs/board.md`: updated. The panel's place and width (with the width table), both side panels (programmes section too), the Not active, Badges and "What a programme's request is about" sections, rank 3, the row and two-line layout, the braid chip, the dropped filter of a project not shown, and no push for a Not active question.
- `docs/cli.md`: updated. `braid ask --about` and `--before-start`, and `braid requests` showing them.
- `braid ask` help (`src/cli.ts`, `ASK_USAGE`): updated in the strand's first commit.
- `docs/braids-format.md`: updated with the record's `about` and `beforeStart` fields.
- `docs/decisions.md`: D0183.1 to D0183.6 added.
- `README.md`: updated. The board line names the panel left of the lanes, its width and Not active.
- `docs/getting-started.md`: unchanged. Its Questions panel text stays true.
- `docs/autonomy.md`: unchanged. It doesn't touch the panel.
- `docs/roadmap.md`: unchanged. Its 0082 line ("right of the lanes") records what that braid built.

## Gate and tests

`npm run verify -List` suggested every test: `src/cli.ts` and `web/src/*` are shared or unclassified. I ran an explicit set instead (`npm run verify -- -Tests …`): the 73 test files that import or spawn what this strand changed, plus `test/cli.test.ts` for the help text. The changed modules are `board/questions`, `question-list`, `filter`, `pause`, `programme`, `demo`, `widths`, `notify/message`, `commands/requests` and `braids/requests`. The 73 also include the tests that start the built CLI's `ask` and `board`. I dropped the ~97 files that reach none of these. CI runs the full suite. New: `test/board-not-active.test.ts` (14 tests) and `test/requests-about.test.ts` (7). Changed: `test/board-questions.test.ts` (fixtures carry `asker`).

## Open

- The d1u8 browser check stands in for an answer that leaves the list, because the demo writes nothing; the unit test covers the real path (`visibleOrder`).
- Snooze is 0183/C.

For later items: none.

Needs the user: none.

## Impact

- components: the board (the panel's place, width and edge, Not active, badges, the braid chip, the filter's drop of hidden projects, pushes) and the `braid` CLI (`braid ask --about`, `--before-start`; `braid requests` output).
- data: a request record's `opened` event on `braid-requests` gains the optional `about` and `beforeStart` fields, written only when set, so other records are unchanged. Older braid versions ignore them and keep them: their parser keeps each event object whole and their `toFile` writes the events back as they are, while it drops top-level fields it doesn't know (checked in the base commit's `src/braids/requests.ts`). Tests rewrite a record with the previous field list, on the record and through the board, and the `--before-start` question still shows with `can't start`. Searched with `rg "toFile|parseRecord|mergeRecord|RecordFile"`: the readers and writers are `src/braids/requests.ts`, `src/commands/requests.ts` and the board's reads through them.
- upgrade: a browser that kept the old panel state still opens: `braid-questions-open` is read as before, and the new `braid-questions-width` falls back to 480.
- docs: the docs listed above.
- client communication: no skill changed. The PM's `braid ask pm/<slug>` gains `--about` and `--before-start`; telling PMs to use them is a skill change for a later item, after the merge into `main`.

## Verified

- Width table and screenshots: `Measured:` 2026-12-22 in the log (this branch and `main`, both demo boards in headless Chrome).
- Edge, Not active, chip, zlyc and d1u8 in a browser: the tables and screenshots above, from the drive script's output (2026-12-22).
- The new tests catch the old code: `Measured:` 2026-12-22. Run against base 256ad0a8, all 12 tests `board-not-active.test.ts` had then fail, the badge and gxg6 cases on their assertions. On this branch all of them pass.
- The review's limit-pause case: the new test failed before the fix (`Queued: place 1 of 1 in lim`, expected active) and passes after; `Found:` 2026-12-22 in the log.
- Worker gate: `npm run verify -- -Tests <74 files>` exited 0 in 629 s after the review fixes: docs-gate passed, typecheck passed, `ℹ tests 992`, `ℹ pass 992`, `ℹ fail 0`, `ℹ skipped 0`.
- Typecheck of the page: `tsc --noEmit -p web/tsconfig.json` clean, and `npm run build` built the page.

## Assumed or not checked

- inferred: the phone layout (the Requests tab) shows Not active the same way. It uses the same `QuestionsPanel` and `shownCount`, and the count is unit-tested, but I took no phone screenshot.
- not checked: a real (not demo) board with live pushes. The notifier's Not active rule is covered by tests over three refreshes only.
