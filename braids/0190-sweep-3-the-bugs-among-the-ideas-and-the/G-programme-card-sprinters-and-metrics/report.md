# 0190/G report: programme card, sprinters and metrics: right words and numbers

All 13 entries are fixed. The programme card, hold banner and dialogs now say the right date, state and count; the metrics page shows no false 0.00%.

## What changed

| Entry | Fix |
| --- | --- |
| 2026-12-07-43a9(1) | A sprinter read only by its launch record (a subagent) reads `sprinter idle` or `running`, not "thread not known". |
| 2026-12-07-43a9(2) | A new sprinter state `held`: its card is in Held, or a switch holds it and nothing of it runs. |
| 2026-12-21-ojzo(1) | Hold banner, release, continue and Go lines and the card's status use `clock` (`src/board/time.ts`), with the date on another day. |
| 2026-12-06-7yuk(1) | A hold with no time (`state: held` with no `hold:` line, an unreadable plan) reads "since: not recorded"; `programme.held.since`, `programme.hold.since` and `heldWith.since` are null. `braid status` says the same. |
| 2026-12-21-kkky(4) | The release dialog leaves a braid with its own hold out of the coordinators it names. |
| 2026-12-06-xqn5(2) | `braid programme close` still closes, and warns: one line lists the rows the plan marks neither `done` nor `dropped` whose braid isn't recorded Done or Dropped; each row the plan marks `done` whose braid has another recorded status gets its own line, "the plan marks it done, but the record says <status>". It reads no GitHub, so a braid done only by a merged PR the record lacks is named too. |
| 2026-11-24-g718 | Reproduced in a test: a braid's early PR with checks pending gave its card no activity. The card now reads `checks`, so the programme doesn't stall or nudge. |
| 2026-12-06-8e2n(1) | With no call counting toward the Claude window, the usage tile shows the effective total and says so. |
| 2026-12-06-8e2n(2) | Threads whose titles read the same get a short id (Metrics drill, `braid stats --by thread`, `--metric`). |
| 2026-12-06-8e2n(3) | A baseline with no whole past day says so; "1 day" in the singular. |
| 2026-12-04-arz2(2) | The marks read `(hand-off due past 3,000)` and `(hand-off due past 300k)`. |
| 2026-12-23-lzvx | `docs/board.md`, the three resume confirm texts and the paused card's note name the give-up on a thread T3 can't find; the autonomy chip's time and the change-log's days go through `src/board/time.ts` (`Dec 15: … until Dec 16 09:00`). |
| 2026-12-23-vs93 | The waits badge takes its request from the same choice as the PM line: the braid's own, else the first strand in run order whose line shows one, the last request of that item; `+N more` on the PM line counts the rest. |

Times in `web/src/Hold.tsx`, `HoldAll.tsx` and `MetricsKit.tsx` go through `clock`.

Outside the files the brief names: small hunks in `src/braids/pauses.ts` (`NO_TIME` moved there from `holds.ts`, which re-exports it, so `pause.ts` stays usable by the page) and `src/commands/coordinate.ts` (`braid status` of a hold with no time).

Existing tests whose expected words changed: `board-valve` (the marks), `board-switch-ui` (a hold of another day says its date), `programme-autonomy-board` (`Dec 15:`), `board-steer` (the paused card's note). The fold of braids held on their own reads "since: not recorded" for a hold with no time. `docs/decisions.md` D0173.4 keeps its `15 Dec` example as the record of that decision.

## Docs

Updated: `docs/board.md` (Sprinters, long threads, Limits, Times, the metrics tiles), `docs/cli.md` (`stats`, `stats baseline`, `programme close`). Unchanged, nothing made untrue: README.md, docs/getting-started.md, docs/autonomy.md, the CLI usage lines, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

## Verified

- New tests fail on the old code: `braid gate -- node --test` on `programme-card-words`, `programme-close`, `stats-compare`, `metrics-page`, `board-switch-ui`, `board-valve`, built from the old sources with the old `Hold.tsx`: 78 tests, 16 failed. Among them: "a sprinter read only by its record is idle…", "a plan that says held with no hold line has no time…", "a hold of another day says its date…", "checks pending on an early PR…", "a card's waits badge and its PM line name the same question…", "threads with the same title…", "the autonomy chip writes the date…", "closing a programme with rows that aren't done…", "a baseline from today is refused…", "the usage tile gives a share…", "Release and Go all say…" (the release count and the date), and the four `board-valve` mark tests.
- Fix round 1 tests fail on the code at 75e4d9da: `braid gate -- node --test` on `programme-card-words` and `programme-close`: 20 tests, 4 failed ("strands out of letter order…", "the autonomy chip writes the date…", "closing a programme with rows that aren't done…", "a row the plan marks done is not named…").
- Fix round 2 tests fail on the old code: draft PR #717 ran the current tests over `src/` from 4689643b in CI. In the Ubuntu job, "a row the plan marks done is named when its braid still runs" and "…with the record's status when the record lacks its merged PR" both fail, each because the output has no "the plan marks it done" line: https://github.com/exones/braid/actions/runs/51416746824/job/158874647237. That run also holds the red tests of 0190/E and 0190/F.
- Worker gate on the fix round 1 code (4689643b, not the final code): `braid gate -- pwsh -Command "./scripts/Verify.ps1 -Tests <57 files>"`: 731 tests, 731 passed, 0 failed.
- Typecheck on the final code: `npm run typecheck` exits 0.
- Fix round 2 ran no local test (testing on this machine is on hold by the user's rule). Its tests ran only in CI: the two tests in `test/programme-close.test.ts`, "a row the plan marks done is named when its braid still runs" and "…with the record's status when the record lacks its merged PR", and every other test on the final code. Both passed on both systems.
- CI's full suite on the final code (333f13b6, the last commit that changes anything outside `braids/`): green on Windows (2080 tests, 2079 passed, 0 failed, 1 skipped; Pester 158 passed) and Ubuntu (2080 tests, 2076 passed, 0 failed, 4 skipped; Pester 156 passed, 2 skipped), https://github.com/exones/braid/actions/runs/51328133897.
- The local gate did not run on the final code (the user stopped local tests on 2026-12-23). What ran before: the worker gate on 4689643b, above.
- Test choice: the picker says every test (with `-Base`, because `web/` files are unclassified; without it, because several branches match `braid/0190-*`). Chosen by hand: the tests of the paused card's note (`board-steer`, `board-stop`, added in fix round 1), holds, programmes, sprinters, the valve, nudges, lanes, the line, requests and PM asks, waits, the page's components, metrics, stats and CLI wording. CI runs the rest.

## Assumed or not checked

- not run: the worker gate on the final code (the user stopped local tests on 2026-12-23). The Completion box asks for CI's full suite instead (request smooth-button-lyko, option B).
- assumed: the page looks right in a browser; the changed components are only checked by server-side rendering tests, and no screenshot was taken.
- assumed: the longer labels on the Metrics trace's time axis (a day that isn't today) don't overlap.

## Open

For later items:
- A braid with strands counts as busy for its own PR's pending checks but shows no checks icon (the coordinator notes it as a leftover).

Needs the user: none

## Impact

- components: the board (programme card, Sprinters section, hold banner and dialogs, cards' waits badge, Metrics page) and the CLI (`braid programme close` warns about unfinished rows; `braid stats` thread labels and the baseline message; `braid status` of a hold with no time).
- data: no stored format changes. In the board's API, `programme.held.since`, `programme.hold.since` and `heldWith.since` can be null, and a sprinter item's `state` can be `held`.
- docs: `docs/board.md`, `docs/cli.md`.
