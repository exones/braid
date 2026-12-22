# 0183: A calmer Questions panel

## What changed

The board's Questions panel now shows what the user should look at now and leaves room for the lanes. It follows the user's rules 1 to 5 from the plan.

- **0183/A (Mockups), PR #633:** the design on test data, in 8 frames, light and dark. The user approved it with four width choices (salty-blanket-66a8).
- **0183/B (The panel on the left), PR #636:**
  - The panel sits left of the lanes. It opens at 480 px, can be dragged or moved with the keys from 360 to 720 px, and keeps its width after a reload. Lanes stay at least 160 px wide.
  - A folded Not active group holds the questions of held, queued and not started braids, and a held programme's own questions. They count nowhere and send no push.
  - Badges ("stops braid", "can't start", "stops programme") show only when true.
  - `braid ask pm/<slug>` takes `--about` and `--before-start`.
  - Five leftovers are fixed: gxg6, 0v6n, d1u8, zlyc and t9k6.
- **0183/C (Snooze; docs and the PM skill), PR #637:**
  - A question or a whole programme can be snoozed from the desktop, the phone or `braid snooze`. While snoozed it is out of every list, count, card, slot and push. It comes back by itself with one push, and its asker is told once.
  - Docs cover the whole braid.
  - The braid-pm skill's "Your own question" paragraph names the new flags.

## Completion

All five boxes hold:

1. **The panel on the left, with a remembered width.** No lane is under 160 px at 1280, 1400, 1600 or 1920 px. On `main` lanes shrink to 92, 116, 103 and 167 px. Proof: 0183/B's width tables and screenshots.
2. **Not active.** Questions fold, leave the count and come back. Proof: 0183/B's decision-8 table test and the three-refresh notifier test. The planned demo-board run (release a hold, see the question return) was replaced by those tests, because the demo board saves nothing. See below.
3. **A PM's question names its braid, strand or row, and "stops" shows only when true.** Proof: 0183/B's tests on PM requests with and without `about`, and on programmes with and without a running braid.
4. **Snooze on desktop and phone.** Proof: 0183/C's tests, one per reader, each failing when its check is removed. A two-board run on two clones agreed on a snooze and on a bring-back.
5. **Docs and the skill.** Proof: 0183/B's and 0183/C's reports list each doc as updated or unchanged. The skill change is the one agreed paragraph.

## Decisions

The user's answers:
- **proud-panda-2unz:** the plan, approved with both open points.
- **salty-blanket-66a8:** the design, with all four recommended widths.
- **noisy-camel-xlte:** the snoozes/ storage. The user first asked how snooze is stored. After the PM explained it, they answered A, merge it, in the PM's chat. The record on braid-requests shows only the first reply, because `braid answer` refused a second answer.

The PM's answer:
- **muddy-forest-tcz2:** 0183/B's two optional fields on the opened event.

Other decisions are listed by `braid decisions 0183`. The main ones:
- `about` and `beforeStart` are stored on the opened event, so older braids keep them.
- A limit pause never folds a question.
- A plan-row question of a held programme folds.
- A snoozed question still counts as asked on its card.
- A braid with a snoozed question takes no slot while nothing of it runs.

## Impact

- **Components:** the board (the panel, Not active, badges, chips, snooze, pushes, slots, the PM's stall and nudge), the `braid` CLI (`braid ask --about/--before-start`, `braid snooze`, `braid requests`), and the braid-pm skill (one paragraph). All handled.
- **Data:**
  - Two optional fields on a request's opened event. Older braids read them and write them back whole.
  - A new `snoozes/` folder on braid-requests. Older braids keep it and don't read it, so to them nothing is snoozed.
  - Nothing is migrated.
  - Both were asked and approved: muddy-forest-tcz2, noisy-camel-xlte.
- **Upgrade:** an older board shows every question unfolded and unsnoozed. A browser with the old panel state opens at 480 px. Handled.
- **Docs:** board.md, cli.md, braids-format.md, the roadmap, the README, getting-started and the decisions D0183.1 to D0183.10. Handled.
- **Client communication:** after the merge into `main`, running PMs need news of the new braid-pm paragraph (`--about`, `--before-start`). That is the PM's follow-up, after the user merges.

## Verified

- Every strand PR was reviewed independently with nothing blocking at its merged head:
  - #633: https://github.com/exones/braid/pull/633#issuecomment-7930394316
  - #636: https://github.com/exones/braid/pull/636#issuecomment-7931972598
  - #637: https://github.com/exones/braid/pull/637#issuecomment-7935071586
- Both `ci` checks passed at each merged head and at d9987d3 on the braid branch (`braid ci 0183`).
- 0183/B's width tables come from headless Chrome on the demo board, this branch and `main` (its log's `Measured:` entry of 2026-12-22).
- 0183/C's two-board run is in `C-snooze-a-question-or-a-programme-docs/run/two-boards.out`.

## Assumed or not checked

- **Not checked:** a demo-board run where releasing a hold brings a question back (box 2's planned proof). Tests cover it over three refreshes. The live check should release a held braid with an open question and see it return.
- **Not checked:** a real board with live pushes for Not active and for back from snooze. Tests only.
- **Assumed:** two boards refreshing within the same seconds may both send the snooze message (leftover 2026-12-22-jrbs).
- **Inferred:** the phone shows Not active as the desktop does, from the same component. No phone screenshot was taken for Not active; snooze has phone screenshots.

## Open

- **Leftover 2026-12-21-0ina:** sample-data slips in the mockups. 0183/B's demo data avoids them.
- **Leftover 2026-12-22-jrbs:** reminders between agents ignore a programme snooze; the told-once message can go out twice with two boards; one write per asking thread; the "back" mark never expires.
- **Idea 2026-11-29-clzb:** overtaken by `routeOf` and rule 2. The user may drop it.
