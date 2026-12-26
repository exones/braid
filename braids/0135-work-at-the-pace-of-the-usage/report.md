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

For later items, any time: 2026-12-26-mw46 (the command line's word "place" for a position in the line), 2026-12-26-28c4 (a table in the workflow skill names one of the two refusals), 2026-12-25-zqi0 (nobody is told of a free place when a braid is in no line), 2026-12-26-w793 (the rule's radio button), 2026-12-26-baxm (a refused `braid queue --take <n>` says "stays in the line" for a braid in no line); idea 2026-12-26-ay93 (an order in Working the user drags).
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
- An old reading is refreshed by braid itself: `braid pace log`, 2026-12-25 21:56Z to 2026-12-26 16:17Z, has 93 requests to T3, every one answered; in the night from 22:25Z to 07:55Z about every half hour, within 5 seconds. Braid asks only when the last reading is older than 15 minutes. The box asks for a live check with T3 left unused for an hour; this log is taken instead. Not separated out: the PM's own script asked T3 every half hour in the same night. The token appears nowhere: 0135/C's tests.
- The speed, the forecast and the panel: the PM's live checks of #808 at 6b20884d and 0ab70397 (worked out again by hand). On 2026-12-26 `braid pace` reads 36% used, 0.49 to 0.51% an hour, 90 to 92% at the reset, 4 places, and names what takes them.
- The skills and the docs: the reviews of #815, #830 and #832 compared their quotes and statements with the code.
- Waiting and going back, with the mode `on`: the PM's live check of this PR at cbc1029a, on a temporary home. A new story and a new strand got exit 4 and stood in the line; a reviewer and a relaunch went ahead; a held braid was refused by the launch, skipped by the take and not offered by the board; a freed place went to the next braid. 7 at work with 4 and with 5 places marked exactly 3 and 2, under both rules, changed on the board's page. That board was a temporary one with this PR's code, not the user's own, which can't run it before the merge. It sorted Working by the rule after each change. The check also reproduced the go and refusal in turn, fixed since by 0135/P.
- The fix, by the PM's second live check at 72e13d31, on a temporary home: with no place free the launch and both takes refuse the braid and the board sends nothing; once a place is free the PM gets one message, the take gives the braid and its launch goes ahead. A relaunch of its running strand goes ahead from the line at three positions, the line unchanged. A held braid stays held, and in `shadow` nothing waits.
- The used percent beside T3's own panel: on 2026-12-26 at 19:49Z the user read 61% left there for Claude's week, and `braid pace` said 39% used 16 seconds later. T3 shows what is left, braid what is used.
- The board beside `braid pace`: the data the user's running board (the version in `main`) gives its page, read on 2026-12-26 at 21:18:59Z, and `braid pace` in the same second. Both say 39% used, 3 places since 19:43Z (4 before) and the same three items taking them; the board's data also says 61% left, the number the user read in T3's panel at 19:49Z. The board was not read in the minute of T3's panel. The page itself was seen in the live checks.
- Every start held back is in the decision log, and the board says why the line waits: 0135/J's log and board tests, in the green CI of #810.
- The number of places follows the forecast rule: `braid pace log` from 2026-12-25 21:13Z to 2026-12-26 21:15Z beside the PM's hand log of the same time. Braid changed the number once, and by the rule: at 19:43Z from 4 to 3, when the whole range (96 to 97% at the reset) was above the aim of 95%. Every difference:

  | Time (UTC) | Braid | By hand | Why they differ |
  | --- | --- | --- | --- |
  | 21:13 to 23:10 | 4 | 2 | Braid's first number is what is at work at that moment (6), at most 4. |
  | 23:10 to 03:10 | 4 | 3 | The same; by hand one more at a forecast of 70%. Braid's speed was not known until about 02:10. |
  | 03:10 to 14:10 | 4 | 4 | No difference; by hand one more at 59%. Braid's forecast (28 to 84%) had room too, but 4 is the maximum. |
  | 14:10 to 19:43 | 4 | 3 | By hand 106%, measured over the 11 hours since its own last change. Braid measured from 21:13, the quiet night included, and said 89 to 90%, then 90 to 94%. |
  | 19:43 to 21:15 | 3 | 3 | No difference. |

  So the rule corrected itself once it had 22 and a half hours, five and a half hours after the hand log. After each change it measures anew and the same can happen again: leftover 2026-12-26-5ud9, to be decided before `braid pace on`.

## Assumed or not checked

- not checked: the mode `on` with a real T3 and GitHub; both live checks used a temporary home.
- not run live, only tested: the next strand of a braid marked to go back, refused at its launch.
- not run live: a braid in the line with only its final PR left; a story in the line with an open PR, taken and launched; two programmes or two provider accounts.
- not checked: whether the week from 2026-12-31 to 2027-01-07 ends close to 95% with the pace on; that is the judgement the user set, after this PR.
- not seen in those 24 hours: the rule giving one place more. It stood at its maximum of 4 the whole time it had room; 0135/C's rule tests cover it.
