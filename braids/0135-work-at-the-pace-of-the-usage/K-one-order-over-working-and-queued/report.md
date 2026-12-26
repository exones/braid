# 0135/K: who goes back first when too many are at work

## What changed

With `braid pace on` and more braids at work than places, the lowest go back to their line after their current step, as many places as are too many. Nothing is stopped midway.

- **Setting:** `braid pace set goes-back started|done`, one per computer: `started` (default) puts the braid that started first on top, `done` the one with the fewest strands left. `braid pace` names the rule and which braids go back.
- **Marks:** set at each count with the mode `on`. Each time the programme with the most places in use gives one, its lowest braid.
- **Launch:** a marked braid's next strand is refused (exit 4) and the braid goes into its line behind the started braids the rule puts higher. Relaunches, fixes, reviews and `--over-places` go ahead.
- **Between two strands:** with the mode `on`, a braid keeps its place for 20 minutes after a merge when it has a next strand to start. `braid pace` and the board's limits panel name such a place; nothing of that is stored.
- **Stored:** two optional fields in `pace.json`: the setting `goesBack` and `goesBack` on a taken item. No new log event or value.
- The comments that said "for a day" about quiet items now say 2 hours.

## How the two points of the plan were settled

- **A marked braid whose finished strand is still counted** is judged by the mark on any of its counted places, so its next strand is refused before the next count, and after it, when the mark stands on the kept place.
- **The number at work doesn't grow:** a place is reused only by the braid that held it, kept only if the count before had one for it, and a second strand beside a running one needs a free place.

## Behaviour worth knowing

- A braid in no running programme has no line: a marked one is refused and told that nobody will tell it, as a braid without a place is today.
- A braid stopping for a programme's hold already takes no place, so it counts among those that go without a mark.
- The kept place belongs to the braid: it may start another independent strand than the one the count names.
- While the lowest braid is a launch the count doesn't show yet, the lowest counted one is marked instead, since a claim carries no mark. A braid higher than that launch can then be the one sent back.
- Marks are per provider account: a marked braid's next strand on another account isn't refused.
- The board's page shows none of this yet; that is 0135/N.

## Docs

`docs/cli.md`, `docs/decisions.md` (D0135.10), `docs/board.md` (one line), `docs/braids-format.md`, `README.md` and the CLI help are updated. `docs/getting-started.md`, `docs/development.md` and `docs/roadmap.md` say nothing this changes.

## Verified

- Type check (the worker gate, `braid gate`): exit 0.
- `braid gate -- npm run test -- test/pace-goes-back.test.ts`: 24 tests, 24 pass.
- `braid gate -- npm run test -- test/launch.test.ts`: 42 tests, 42 pass, among them the marked braid's refused launch and place in the line, and the timed wait that passed while still open (from #817's review).
- `braid gate -- npm run test -- test/pace-gate.test.ts`: 12 tests, 12 pass; `test/pace-tick.test.ts`: 39 tests, 39 pass.
- CI at 7249aff5 (`verify node 24 (ubuntu-latest)`) had 28 failures of 3,246, all in those two files: `betweenStrands` read `queue` of a card that has none. Such a card now counts as not in the line, and `between` and the ranks are worked out only with the mode `on`. No test's expectation was changed.
- `braid check`: braids OK.
- The full suites on Windows and Ubuntu: CI on this PR.

## Assumed or not checked

- inferred: the tests fail on the code before this change: the order and the marks didn't exist, and the count kept no place between strands. They weren't run against the old code.
- not checked here: the test files other than the four above; CI runs them.
- Not tried live: the pace was not turned on and this computer's pace settings weren't changed.

For later items: none
Needs the user: none

## Impact

- components: `braid pace` (new `set goes-back`; the rule, who goes back and which places are kept in its output, `kept` in `--json`), `braid launch` (a marked braid's next strand is refused; a launch replaces its braid's places nobody works in), `braid queue --take` (a kept place leaves it one place fewer), the acting board's pace tick (marks, the kept place), the board's limits panel and chip and the Queued lane's note (a kept place is listed among the taken ones and named; over the number they say "taken" instead of "at work")
- data: `pace.json` gains `settings.goesBack` and `taken[].goesBack`, both optional; version 1 stays
- upgrade: a `pace.json` without them loads unchanged; an unknown rule reads as `started`
- docs: the ones listed under Docs
- client communication: coordinators see a new refusal text at exit 4; the README has one added clause
