## 2026-11-28 19:10Z

Split docs/decisions.md into current rules and docs/decisions-history.md.

Decided: (this commit) a decision that still holds in part keeps its id and row with the current text, and its former row goes verbatim under "Former wording" in the history; only D66 and D87 leave the current table. Rows with nothing superseded are untouched, so later merges of main stay resolvable; D101 and D108 are left alone because main has edited them since (D121, D-t3-stop).
Decided: (this commit) added D0078.1, the base-reading rule 0078/D asked this item to record.
Found: main now has D121, D122, D123 and D-t3-stop plus log lines; merging it, their rows go into decisions.md and their log lines into decisions-history.md. D45's row had an unescaped pipe that broke its table row.
