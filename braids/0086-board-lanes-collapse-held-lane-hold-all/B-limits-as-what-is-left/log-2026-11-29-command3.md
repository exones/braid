## 2026-11-29 15:24Z

Built at 1d6793c7. Gate `npm run verify` passed (997 tests, 996 pass, 1 skipped; about 31 min).

Decided: `limits.session` and `limits.weekly` in code and `--json` stay percent used (their old meaning); `sessionLeft`, `weeklyLeft` and per window `leftPercent`, `thresholdLeft` are added, and the verdict compares the left values.
Decided: a new-form threshold is `0% left` to `99% left`, the range the old 1 to 100 used gives.
Decided: the old-form note is one line for both keys, after the readings; with `--json` it is a `note` field.
Decided: qap7: the chip takes the window of the pause that resumes first (the resume time it already showed), also merged.
Decided: pause records keep `usedPercent`; only the texts turn it into what is left.
