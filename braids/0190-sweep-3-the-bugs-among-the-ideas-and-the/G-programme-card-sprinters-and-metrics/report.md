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
| 2026-12-06-xqn5(2) | `braid programme close` still closes, and prints the rows that aren't done or dropped. |
| 2026-11-24-g718 | Reproduced in a test: a braid's early PR with checks pending gave its card no activity. The card now reads `checks`, so the programme doesn't stall or nudge. |
| 2026-12-06-8e2n(1) | With no call counting toward the Claude window, the usage tile shows the effective total and says so. |
| 2026-12-06-8e2n(2) | Threads whose titles read the same get a short id (Metrics drill, `braid stats --by thread`, `--metric`). |
| 2026-12-06-8e2n(3) | A baseline with no whole past day says so; "1 day" in the singular. |
| 2026-12-04-arz2(2) | The marks read `(hand-off due past 3,000)` and `(hand-off due past 300k)`. |
| 2026-12-23-lzvx | `docs/board.md` and the three resume confirm texts name the give-up on a thread T3 can't find; the autonomy chip's time goes through `clock`. |
| 2026-12-23-vs93 | The waits badge picks the same request as the PM line (the braid's own before a strand's, the last of that item's); `+N more` on the PM line counts the rest. |

Times in `web/src/Hold.tsx`, `HoldAll.tsx` and `MetricsKit.tsx` go through `clock`.

Outside the files the brief names: small hunks in `src/braids/pauses.ts` (`NO_TIME` moved there from `holds.ts`, which re-exports it, so `pause.ts` stays usable by the page) and `src/commands/coordinate.ts` (`braid status` of a hold with no time).

Existing tests whose expected words changed with the format: `board-valve` (the marks), `board-switch-ui` (a hold of another day now says its date).

## Docs

Updated: `docs/board.md` (Sprinters, long threads, Limits, Times, the metrics tiles), `docs/cli.md` (`stats`, `stats baseline`, `programme close`). Unchanged, nothing made untrue: README.md, docs/getting-started.md, docs/autonomy.md, the CLI usage lines, docs/development.md, docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md.

## Verified

- New tests fail on the old code: `braid gate -- node --test` on `programme-card-words`, `programme-close`, `stats-compare`, `metrics-page`, `board-switch-ui`, `board-valve`, built from the old sources with the old `Hold.tsx`: 78 tests, 16 failed. Among them: "a sprinter read only by its record is idle…", "a plan that says held with no hold line has no time…", "a hold of another day says its date…", "checks pending on an early PR…", "a card's waits badge and its PM line name the same question…", "threads with the same title…", "the autonomy chip writes the date…", "closing a programme with rows that aren't done…", "a baseline from today is refused…", "the usage tile gives a share…", "Release and Go all say…" (the release count and the date), and the four `board-valve` mark tests.
- Worker gate: `braid gate -- pwsh -Command "./scripts/Verify.ps1 -Tests <55 files>"`: 678 tests, 678 passed, 0 failed (861 s of tests).
- Typecheck: `npm run typecheck` exits 0.
- Test choice: the picker says every test (with `-Base`, because `web/` files are unclassified; without it, because several branches match `braid/0190-*`). Chosen by hand: the tests of holds, programmes, sprinters, the valve, nudges, lanes, the line, requests and PM asks, waits, the page's components, metrics, stats and CLI wording. CI runs the rest.

## Assumed or not checked

- assumed: the page looks right in a browser; the changed components are only checked by server-side rendering tests, and no screenshot was taken.
- assumed: the longer labels on the Metrics trace's time axis (a day that isn't today) don't overlap.

## Open

For later items:
- The paused card's own line still says "retried at each refresh" (`src/board/pause.ts`, resume pending) and doesn't know of the give-up after three "thread not found" answers; lzvx named only the docs and confirm texts.

Needs the user: none

## Impact

- components: the board (programme card, Sprinters section, hold banner and dialogs, cards' waits badge, Metrics page) and the CLI (`braid programme close` warns about unfinished rows; `braid stats` thread labels and the baseline message; `braid status` of a hold with no time).
- data: no stored format changes. In the board's API, `programme.held.since`, `programme.hold.since` and `heldWith.since` can be null, and a sprinter item's `state` can be `held`.
- docs: `docs/board.md`, `docs/cli.md`.
