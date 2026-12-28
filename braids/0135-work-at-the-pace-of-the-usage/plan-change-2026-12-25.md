# 0135 (Work at the pace of the usage): what the measuring showed, and the changed plan

2026-12-25, approved by the user the same day (sleepy-tiger-qfi2 A, all three points); the briefs carry it since. Mockups: [pace-panel.html](C-the-gate-queued-launches-priority-and/mockups/pace-panel.html) ([desktop](C-the-gate-queued-launches-priority-and/mockups/pace-panel-desktop.png), [phone](C-the-gate-queued-launches-priority-and/mockups/pace-panel-phone.png)).

## What the measuring showed

Measured from the pace's log, the usage readings and two programmes' lines, 2026-12-23 22:28Z to 2026-12-25 00:14Z.

**Holding back new braids is not enough to control the usage.**

- Under the rule planned for 0135/C (no new braid while over pace), 3 of the 17 takes from the line would have waited, each about 5.5 hours. In that time the three braids made up 18% of the use.
- The rule also reacted late. The week was over pace from about 09:30Z on 2026-12-24, but with no reading between 08:05Z and 14:15Z braid didn't know, and nothing is held back without a reading.
- Even a rule that held every start from 08:14Z on would have held 26% of the use since then. The other 74% came from braids already running. The usage then ran at 1.6 to 1.8% an hour, three times the 0.54% that lasts until the reset.
- Coordinators and PMs were 48% of the week's use so far, workers and reviewers 44%. Hour by hour the two rise and fall together: 28 against 24 in the busiest third of the hours, 3.2 against 3.7 in the quietest. So fewer items at work probably also means less use by coordinators. That is a link in 27 hours of data, not a proof.
- The log as built today would have held 89 of 134 launches, 27 of them while the week was far under pace and only 9 while it was over. That rule is not worth turning on.

These shares are estimates from tokens and list prices. They explain the past; nothing in the plan below uses tokens.

**Nothing finer than whole percents exists.** Claude's own streamed value (`utilization`, 0 to 1) has two decimals at most in all 1,874 values in T3's log since 2026-12-22, and T3 doesn't use it. Its usage reading for the panel is in whole percents too.

**The times of the steps do help.** For the 8 hours before 19:40Z on 2026-12-24, counting whole points gives a forecast of 70 to 127% at the reset; using the times at which the percent stepped gives 73 to 94%. For the 8 hours before 22:10Z it is 72 to 110% against 70 to 90%. Those step times came from T3's log, exact to a few minutes; a reading every 15 minutes gives a somewhat wider range.

**One thing to correct in the rule being tried by hand.** At 23:40Z it went from 1 place to 2 because little was used, but no agent was working at that moment and the one place stood free. When places stand free, the number of places isn't what keeps the usage low, and adding one only lets a later burst through.

## The changed plan

**A place** is one story or strand being worked on, from its first worker's launch until its PR is merged, closed or waits only for the user. Its reviews, fix rounds and CI use the same place, so a worker and its reviewer never count as two.

**The rule**, for the provider that runs the workers:

1. Speed: percent an hour, from the times at which the percent steps, since the last change of places (at least 4 hours, at most 24), as a range.
2. Forecast: the use at the reset at that speed, as a range.
3. The whole range above 95%: one place fewer. The middle under 90%, the whole range under 95%, and every place in use for most of that time: one place more. Otherwise nothing changes, however long.
4. At least 4 hours between changes; 1 to 4 places. A reset or a restart of the board keeps the number.
5. No fresh reading: the places stay.

The aim, the 90%, the 4 hours and the 1 to 4 are settings, so the hand experiment can still change them without a new build. The hand experiment goes on until braid's own rule is turned on.

**What waits:** the first worker of a new story or strand, when no place is free. **What never waits:** reviews, fix rounds, coordinators, PMs, and anything already running. A refused launch starts nothing and puts the braid back in its programme's line, as braid already does; the PM hears when a place is free. No separate queue of launches.

**Who gets a free place:** a started braid before a new one; between programmes, the one with fewer places in use.

**A fresh reading on request:** when the reading is older than 15 minutes, the board asks T3 for a new one, with a sign-in that can only read and lasts 5 minutes. By hand this worked every time since 19:40Z on 2026-12-24, in 2.4 to 3.0 seconds.

| Strand | What changes | Size, tier |
| --- | --- | --- |
| 0135/C, now "Speed, forecast and places" | The fresh reading, the speed, the forecast, the rule, the new panel and `braid pace`. It only measures and shows; nothing waits. The old bands and slots go from the page | about 700 lines, L, ui |
| 0135/J, new: "A launch without a free place waits" | The check at `braid launch` and `braid queue --take`, the message when a place is free. Active only with `braid pace on` | about 350 lines, L |
| 0135/D (The skills) | What a coordinator and a PM do when there is no free place | about 60 lines, L |
| 0135/K, new: "One order over Working and Queued" | The part of the old 0135/C the user decided on 2026-12-24, unchanged, with its own mockups; also "N at work, M waiting" beside Working | about 400 lines, M, ui |
| 0135/E (Docs) | The docs for all of it | about 200 lines, S |

Order: C, J, D, K, E. C goes to `main` early, so its forecast can be compared with the hand log before anything waits. The user turns the rule on after seeing that. The rule is judged by one thing: where the full week from 2026-12-31 to 2027-01-07 ends, close to 95% and without reaching the pause at 98%.

## What the user decides

1. **Work inside a started braid can wait too.** This changes the decision of 2026-12-24 that only new braids wait: the next strand of a running braid would also need a free place. Without it, braid can hold back only about a quarter of the use.
2. **braid asks T3 for the reading itself**, with the read-only sign-in above. The user allowed this for the hand script; this makes it part of the product.
3. **The mockups.**

## Not known

- Whether 1 place is low enough when coordinators are busy. In the last 8 hours, with 1 place, the usage ran at 0.15 to 0.30% an hour, below what lasts, but that was the evening and a quiet one.
- Whether speed over 4 to 24 hours forecasts a week well, with quiet nights and busy days. The first full week shows it.
- How long launches would have waited under the new rule; the log doesn't hold it.
