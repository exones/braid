---
id: '0219'
title: "The usage curve survives a reading one percent lower"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

The curve, the speed and the forecast in the board's Provider limits panel stay when a provider's reading falls by one percent and comes back. Today each such fall throws them away.

Expected size: about 60 lines in 4 files.

## Cause

`addReading` in `src/pace/speed.ts` starts measuring anew as soon as a reading is lower than the last one (event `reading-drop`). T3's whole percents go back and forth between two neighbours at a step (88, 88, 87; 85, 84). On 2026-12-30 the decision log has 52 such drops of exactly 1 point; in the week before only the real reset. So the 4 measured hours that the speed needs never add up, and the curve is lost each time. Why the source goes back and forth isn't known and isn't part of this fix.

The pause at the threshold reads the value itself and isn't touched.

## Change

- In `addReading`: a value exactly 1 point under the last one, with the same reset, is noise: keep the runs and extend the last run to this reading's time, with no event. A fall of 2 points or more, another reset and a clock set back behave as today.
- The kept value may then read 1 point high for a while. That is the careful side; say so in the comment at the rule.
- A slow real fall still shows: each reading is compared with the kept value, so the second point starts the measuring anew.

## Already decided

- One point, by the PM (2026-12-30): every drop seen was exactly 1. No smoothing, no new setting, no change of the stored format of `pace.json`.
- `test/pace.test.ts` is also changed by 0205 (The board has no Needs You lane), at its end. Put the new tests beside the existing test about a drop with the same reset, so the two don't conflict.

## Plan

Tests beside the existing drop test, shown failing on the old code; then the rule in `addReading`, `docs/cli.md` and `docs/decisions.md`.

## Completion

- [x] A one-point fall with the same reset keeps the curve and the measured hours.
  Proof: unit tests in `test/pace.test.ts`: 88, 87, 88, 89 keeps the runs, the hours and one step to 89, with no event; 88, 87, 87, 87 (the lower value stays) keeps the runs and extends the last one. They fail on today's code.
- [x] A real drop still starts the measuring anew.
  Proof: unit tests: a fall of 2 at once, a fall of 1 and then 1 more, and a new reset each start anew with today's events.
- [x] The docs describe the behaviour this braid built.
  Proof: `docs/board.md`, `docs/cli.md` and `docs/decisions.md` searched for the drop rule; each place that names it is right, or the report says there is none.
