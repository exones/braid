Braid measures how fast each provider's week is spent, says where it will stand at the reset, and works out from that how many stories and strands fit at once (places). With the pace on, new work waits when no place is free, and with too many at work the lowest go back to the queue after their step. The pace is in `shadow`, only measuring, until the user turns it on.

## What changed

Already in `main`, through the early PRs #690 and #808:

- **0135/A, B, F, G, H, I:** the design's hard cases, one threshold per window kind for the whole computer (`~/.braid/limits.json`), the pace on the board, and two fixes for thresholds and pauses with an unreadable project.
- **0135/C, L:** the real speed as a range, the forecast at the reset, the number of places, a fresh reading asked from T3, and only items with recent work taking a place. These replaced the gap, the bands and the slots of 0135/A.

New with the final PR:

- **0135/J (A launch without a free place waits):** `braid launch --role worker` stops with exit 4 and the braid waits in its programme's line; `braid queue --take` and the board's message follow the same count. `--over-places` goes past it. Reviews, fixes and running work never wait.
- **0135/M (What holds a place once launches wait):** an item keeps its place for 2 hours after its last work, an answer counts as work, and the board says why an item is paused and when the places are overbooked.
- **0135/K, N (One order over Working and Queued, and its page):** with too many at work, as many of the lowest go back after their step. Who is lowest is a setting of the computer: started first (the default) or closest to done. Working is sorted by it, and held braids are dimmed in Queued.
- **0135/D, O (the skills):** what a coordinator and a PM do when no place is free, and when a braid goes back.
- **0135/P (A refused braid waits for a place):** found by this PR's review. A braid with a strand still to start waits until a place is free instead of getting a go and a refusal in turn; a relaunch of running work goes ahead from the line.
- **0135/E (the docs):** all of it as a whole, with the table of what happens when; 0115 is recorded as superseded.

## What the user needs to know

- `BRAID.md`'s `limits:` keys `session` and `weekly` were read once to set the computer's thresholds and no longer decide anything. Change them with `braid limits set`.
- Skill files change with this PR. Running coordinators and PMs need the news after the install and before `braid pace on`.
- `braid pace on` is a separate decision of the user, after this PR.

Decisions: `braid decisions 0135`; the last ones: 2 hours and an answer is work (golden-donkey-gf5d), the lowest go back after their step (noisy-lantern-m34n, B), one skill sentence completed (clever-button-wx16, A).
For later items, before `braid pace on`:
- 2026-12-26-5ud9: the forecast covers only part of a day after every change of places. It would change the approved rule, so it is the user's.
- 2026-12-26-22oo: the board says a story or a last strand goes back after its step, but it never does (only the words).
- 2026-12-26-u3qq: after a change of the rule for who goes back, the old marks stand until the next count, up to 23 seconds.
- 2026-12-26-gash, -ayoi, -9xrk, -xed1: four rare cases of the take, the board and the launch, named by 0135/P.

For later items, any time: 2026-12-26-mw46 (the command line's word "place" for a position in the line), 2026-12-26-28c4 (a table in the workflow skill names one of the two refusals), 2026-12-25-zqi0 (nobody is told of a free place when a braid is in no line), 2026-12-26-w793 (the rule's radio button); idea 2026-12-26-ay93 (an order in Working the user drags).
Needs the user: the merge into `main` (skill files change).

## Impact

- components: `braid pace`, `braid launch` (exit 4, `--over-places`), `braid queue --take`, `braid limits`, the acting board's tick and messages, the limits panel, the Working and Queued lanes, the `braid` and `braid-pm` skills. Handled in the strands.
- data: `~/.braid/pace.json` keeps version 1, with optional keys only; the trace database is at schema 4 since #808, and this PR adds no migration.
- upgrade: an older `pace.json` loads unchanged, tested with a real file from the time of the slots.
- install: nothing new; the usual install from `main`.
- docs: README, getting started, the CLI, the board, the format, the decisions and the roadmap, by 0135/E.
- client communication: the skills' news to running coordinators and PMs after the install (the PM). 0204/C (Moves, Hold and Release go out the same way) waits for this PR in `main` (the PM).

## Verified

- Every strand's PR was reviewed without a blocking finding left, and both `verify` checks were green on its merged head: the log's `merged` entries.
- One threshold for every project: `braid limits` in three projects on the user's computer, 2026-12-26, prints the same line, session and weekly at 2% left.
- An old reading is refreshed by braid itself: `braid pace log`, 2026-12-25 21:13Z to 2026-12-26 16:17Z, has 96 requests to T3, every one answered; in the night from 22:25Z to 07:55Z about every half hour, within 5 seconds. Braid asks only when the last reading is older than 15 minutes. The box asks for a live check with T3 left unused for an hour; this log is taken instead. Not separated out: the PM's own script asked T3 every half hour in the same night. The token appears nowhere: 0135/C's tests.
- The speed, the forecast and the panel: the PM's live checks of #808 at 6b20884d and 0ab70397 (worked out again by hand). On 2026-12-26 `braid pace` reads 36% used, 0.49 to 0.51% an hour, 90 to 92% at the reset, 4 places, and names what takes them.
- The skills and the docs: the reviews of #815, #830 and #832 compared their quotes and statements with the code.
- Waiting and going back, with the mode `on`: the PM's live check of this PR at cbc1029a, on a temporary home. A new story and a new strand got exit 4 and stood in the line; a reviewer and a relaunch went ahead; a held braid was refused by the launch, skipped by the take and not offered by the board; a freed place went to the next braid. 7 at work with 4 and with 5 places marked exactly 3 and 2, under both rules, changed on the board's page. That board was a temporary one with this PR's code, not the user's own, which can't run it before the merge. The check also reproduced the go and refusal in turn, fixed since by 0135/P; the fixed part is checked again.
- Every start held back is in the decision log, and the board says why the line waits: 0135/J's log and board tests, in the green CI of #810.

## Assumed or not checked

- not checked: a real board with the mode `on`. The tests cover it.
- not checked yet: the used percent beside T3's own usage panel, which needs a browser sign-in; the user is asked to read it. T3's cache file says the same percent, but braid reads that file, so it proves nothing.
- not checked yet: 24 hours of the decision log beside the PM's hand log. The new count wrote its first number on 2026-12-25 at 21:13Z.
